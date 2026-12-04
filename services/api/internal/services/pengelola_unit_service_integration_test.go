package services

import (
	"context"
	"errors"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// Harness integrasi modul penugasan pengelola (docs/api/07-usulan-pengelola.md
// #1/#2/#3 — AC11, docs/api/07-unit-usaha-endpoints.md #6/#7 — AC22).
//
// Yang dibuktikan hanya bisa dibuktikan terhadap Postgres sungguhan: filter
// daftar ter-scope koperasi, pembuatan pengelola/anggota dari INDIVIDU yang
// sudah ada, penugasan unit+template yang atomik dan diaudit, serta isolasi
// tenant.
const pengelolaUnitTestDBEnv = "PENGURUS_TEST_DATABASE_URL"

func pengelolaUnitTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv(pengelolaUnitTestDBEnv)
	if dsn == "" {
		dsn = os.Getenv(scopeTestDBEnv)
	}
	if dsn == "" {
		dsn = os.Getenv(notifikasiTestDBEnv)
	}
	if dsn == "" {
		t.Skipf("%s tidak diset; uji integrasi pengelola unit dilewati", pengelolaUnitTestDBEnv)
	}
	pool, err := pgxpool.New(context.Background(), dsn)
	if err != nil {
		t.Fatalf("buka pool: %v", err)
	}
	t.Cleanup(pool.Close)

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := pool.Ping(ctx); err != nil {
		t.Fatalf("ping test db: %v", err)
	}
	return pool
}

// pengelolaUnitTestService merangkai service persis seperti main.go.
func pengelolaUnitTestService(pool *pgxpool.Pool) *PengelolaUnitService {
	return NewPengelolaUnitService(pool,
		repositories.NewPengelolaUnitRepository(pool),
		repositories.NewPengurusRepository(pool),
		NewAuditService(pool))
}

// pengelolaUnitTestJabatan memakai baris `jabatan` global hasil seed scripts/02;
// jabatan.nama_jabatan UNIQUE sehingga uji tidak boleh menambah baris.
const pengelolaUnitTestJabatanKetua = 1

// pengelolaUnitTestTenant — koperasi A berisi pengurus ber-permission dan
// pengelola ter-seed; koperasi B hanya tenant asing untuk uji isolasi.
type pengelolaUnitTestTenant struct {
	KoperasiA, KoperasiB int
	UnitA, UnitNonaktifA int // unit milik koperasi A
	UnitB                int // unit milik koperasi B (tenant asing)
	PengurusA            int // user ketua koperasi A (pengelola.manage, anggota.update)
	AnggotaBiasaA        int // user anggota tanpa jabatan (tidak berwenang)
	KaryawanA            int // id_karyawan pengelola yang di-seed langsung
	JenisA               int
	IndividuIDs          []int // [pengurus, biasa, karyawan, targetPengelola, targetLain]
}

func seedPengelolaUnitTenant(t *testing.T, pool *pgxpool.Pool) (pengelolaUnitTestTenant, func()) {
	t.Helper()
	ctx := context.Background()

	base := time.Now().UnixNano() % 10_000
	tenant := pengelolaUnitTestTenant{
		KoperasiA:     int(950_000 + base*4),
		KoperasiB:     int(950_000 + base*4 + 1),
		UnitA:         int(954_000 + base*4),
		UnitNonaktifA: int(954_000 + base*4 + 1),
		UnitB:         int(954_000 + base*4 + 2),
		PengurusA:     int(951_000 + base*4),
		AnggotaBiasaA: int(951_000 + base*4 + 1),
		KaryawanA:     int(955_000 + base*4),
		JenisA:        int(953_000 + base*4),
		IndividuIDs: []int{
			int(952_000 + base*4),
			int(952_000 + base*4 + 1),
			int(952_000 + base*4 + 2),
			int(952_000 + base*4 + 3),
			int(952_000 + base*4 + 4),
		},
	}

	cleanup := func() { cleanupPengelolaUnitTenant(pool, tenant) }
	cleanup()

	for _, id := range []int{tenant.KoperasiA, tenant.KoperasiB} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO koperasi (id_koperasi, nama_koperasi, bentuk, jenis,
				nomor_induk_koperasi, no_badan_hukum, npwp, tanggal_pendirian,
				kota, kecamatan, desa, rt_rw, nomor_telpon, email, status)
			VALUES ($1::int, 'Koperasi PengelolaUnit ' || $1::text, 'Primer', 'Serba Usaha',
				'NIK-PGU-' || $1::text, 'AHU-PGU-' || $1::text, 'NPWP-PGU-' || $1::text,
				'2020-01-01', 'Kota Uji', 'Kec Uji', 'Desa Uji', '000/000',
				'0000000000', 'pgu-' || $1::text || '@example.test', 'Aktif')
		`, id); err != nil {
			t.Fatalf("seed koperasi %d: %v", id, err)
		}
	}

	for i, row := range []struct {
		idUser int
		label  string
	}{
		{tenant.PengurusA, "ketua"},
		{tenant.AnggotaBiasaA, "anggota"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO individu (id_individu, nama_depan, nama_belakang, nik,
				tempat_lahir, tanggal_lahir, jenis_kelamin, kota)
			VALUES ($1::int, 'Uji', $2, lpad($1::text, 16, '5'),
				'Kota Uji', '1990-01-01', 'L', 'Kota Uji')
		`, tenant.IndividuIDs[i], row.label); err != nil {
			t.Fatalf("seed individu %d: %v", tenant.IndividuIDs[i], err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO users (id_user, id_individu, email, password,
				email_terverifikasi, status)
			VALUES ($1::int, $2::int, $3, 'x', TRUE, 'Aktif')
		`, row.idUser, tenant.IndividuIDs[i],
			fmt.Sprintf("%s-pgu-%d@example.test", row.label, base)); err != nil {
			t.Fatalf("seed user %d: %v", row.idUser, err)
		}
	}

	// Individu tanpa akun user: satu dipakai pengelola ter-seed, dua lagi
	// dipakai target Create (pengelola baru).
	for _, id := range tenant.IndividuIDs[2:] {
		if _, err := pool.Exec(ctx, `
			INSERT INTO individu (id_individu, nama_depan, nik)
			VALUES ($1::int, 'Uji', lpad($1::text, 16, '5'))
		`, id); err != nil {
			t.Fatalf("seed individu %d: %v", id, err)
		}
	}

	for _, unit := range []struct {
		id, koperasi int
		nama, status string
	}{
		{tenant.UnitA, tenant.KoperasiA, "Unit Pengelola A", "Aktif"},
		{tenant.UnitNonaktifA, tenant.KoperasiA, "Unit Pengelola Nonaktif", "Nonaktif"},
		{tenant.UnitB, tenant.KoperasiB, "Unit Pengelola B", "Aktif"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO unit_kerja (id_unit_kerja, id_koperasi, nama_unit, jenis,
				jenis_utama, status)
			VALUES ($1::int, $2::int, $3, 'TOKO_BARANG', 'TOKO_BARANG', $4)
		`, unit.id, unit.koperasi, unit.nama, unit.status); err != nil {
			t.Fatalf("seed unit %d: %v", unit.id, err)
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO jenis_anggota (id_jenis_anggota, id_koperasi, nama_jenis, urutan, status)
		VALUES ($1::int, $2::int, 'Anggota Pengelola Uji', 1, 'Aktif')
	`, tenant.JenisA, tenant.KoperasiA); err != nil {
		t.Fatalf("seed jenis anggota: %v", err)
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO struktural (id_koperasi, id_jabatan, urutan, status)
		VALUES ($1::int, $2::int, 1, 'Aktif')
	`, tenant.KoperasiA, pengelolaUnitTestJabatanKetua); err != nil {
		t.Fatalf("seed struktural: %v", err)
	}

	anggotaNo := map[int]string{
		tenant.IndividuIDs[0]: "PGU-KETUA",
		tenant.IndividuIDs[1]: "PGU-BIASA",
	}
	var idAnggotaKetua int
	for _, idIndividu := range tenant.IndividuIDs[:2] {
		var idAnggota int
		if err := pool.QueryRow(ctx, `
			INSERT INTO anggota (id_koperasi, id_individu, id_jenis_anggota,
				no_anggota, tanggal_masuk, status_keanggotaan)
			VALUES ($1::int, $2::int, $3::int, $4, '2024-01-01', 'Aktif')
			RETURNING id_anggota
		`, tenant.KoperasiA, idIndividu, tenant.JenisA, anggotaNo[idIndividu]).Scan(&idAnggota); err != nil {
			t.Fatalf("seed anggota %s: %v", anggotaNo[idIndividu], err)
		}
		if idIndividu == tenant.IndividuIDs[0] {
			idAnggotaKetua = idAnggota
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO jabatan_anggota (id_anggota, id_jabatan, periode_mulai,
			periode_selesai, no_sk, tanggal_sk, status)
		VALUES ($1::int, $2::int, '2024-01-01', NULL, $3, '2024-01-01', 'Aktif')
	`, idAnggotaKetua, pengelolaUnitTestJabatanKetua,
		fmt.Sprintf("SK-PGU-%d", tenant.KoperasiA)); err != nil {
		t.Fatalf("seed jabatan pengurus: %v", err)
	}

	for _, permission := range []string{"pengelola.manage", "anggota.update", "pengelola.view.all", "unit_usaha.manage"} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO hak_akses_jabatan (id_koperasi, id_jabatan, kode_permission,
				ditetapkan_oleh, tanggal_ditetapkan)
			VALUES ($1::int, $2::int, $3, $4::int, CURRENT_DATE)
		`, tenant.KoperasiA, pengelolaUnitTestJabatanKetua, permission, tenant.PengurusA); err != nil {
			t.Fatalf("seed hak akses jabatan %s: %v", permission, err)
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO pengelola (id_karyawan, id_koperasi, id_individu, id_unit_kerja,
			nip, posisi_fungsional, tanggal_masuk_kerja, status, id_template)
		VALUES ($1::int, $2::int, $3::int, $4::int, $5, 'Kasir Unit', '2024-03-01',
			'Aktif', 'system:petugas-operasional')
	`, tenant.KaryawanA, tenant.KoperasiA, tenant.IndividuIDs[2], tenant.UnitA,
		fmt.Sprintf("NIP-PGU-%d", tenant.KaryawanA)); err != nil {
		t.Fatalf("seed pengelola: %v", err)
	}

	return tenant, cleanup
}

func cleanupPengelolaUnitTenant(pool *pgxpool.Pool, tenant pengelolaUnitTestTenant) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	koperasi := fmt.Sprintf("%d, %d", tenant.KoperasiA, tenant.KoperasiB)
	userScope := fmt.Sprintf("%d, %d", tenant.PengurusA, tenant.AnggotaBiasaA)
	individuScope := fmt.Sprintf("%d, %d, %d, %d, %d",
		tenant.IndividuIDs[0], tenant.IndividuIDs[1], tenant.IndividuIDs[2],
		tenant.IndividuIDs[3], tenant.IndividuIDs[4])

	queries := []string{
		// Audit memakai id_user aktor; dihapus lebih dulu agar users bisa dihapus.
		fmt.Sprintf(`DELETE FROM audit_log WHERE id_user IN (%s)`, userScope),
		fmt.Sprintf(`DELETE FROM hak_akses_pengelola WHERE id_karyawan = %d`, tenant.KaryawanA),
		fmt.Sprintf(`DELETE FROM pengelola WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM hak_akses_jabatan WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM access_template_permission WHERE id_template IN (SELECT id_template FROM access_template WHERE id_koperasi IN (%s))`, koperasi),
		fmt.Sprintf(`DELETE FROM access_template WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM jabatan_anggota WHERE id_anggota IN (SELECT id_anggota FROM anggota WHERE id_koperasi IN (%s))`, koperasi),
		fmt.Sprintf(`DELETE FROM anggota WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM struktural WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM unit_kerja WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM jenis_anggota WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM notifikasi WHERE id_koperasi IN (%s) OR id_user IN (%s)`, koperasi, userScope),
		fmt.Sprintf(`DELETE FROM notification_outbox WHERE id_koperasi IN (%s)`, koperasi),
		// Trigger AFTER INSERT ON koperasi (scripts/06, scripts/08) membuat
		// baris konfigurasi default; semua harus dibersihkan sebelum koperasi.
		fmt.Sprintf(`DELETE FROM ketentuan_pengunduran_diri WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM konfigurasi_simpanan WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM nominal_simpanan_periode WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM riwayat_konfigurasi_simpanan WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM syarat_berkas_pendaftaran WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM konfigurasi_pendaftaran WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM peran WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM users WHERE id_user IN (%s)`, userScope),
		fmt.Sprintf(`DELETE FROM individu_telepon WHERE id_individu IN (%s)`, individuScope),
		fmt.Sprintf(`DELETE FROM individu WHERE id_individu IN (%s)`, individuScope),
		fmt.Sprintf(`DELETE FROM koperasi WHERE id_koperasi IN (%s)`, koperasi),
	}
	for _, q := range queries {
		_, _ = pool.Exec(ctx, q)
	}
}

func pengelolaUnitTestCount(t *testing.T, pool *pgxpool.Pool, query string, args ...any) int {
	t.Helper()
	var total int
	if err := pool.QueryRow(context.Background(), query, args...).Scan(&total); err != nil {
		t.Fatalf("hitung baris: %v", err)
	}
	return total
}

// TestPengelolaUnitAC11ListFiltersAndMeta (AC11): GET /koperasi/:idKoperasi/pengelola
// mendukung q/status/id_unit_usaha/tanpa_unit/id_individu/page/limit, selalu
// menyertakan meta {page,limit,total}, serta `id_anggota` null untuk yang
// bukan anggota aktif.
func TestPengelolaUnitAC11ListFiltersAndMeta(t *testing.T) {
	pool := pengelolaUnitTestPool(t)
	tenant, cleanup := seedPengelolaUnitTenant(t, pool)
	defer cleanup()

	svc := pengelolaUnitTestService(pool)
	ctx := context.Background()

	tanpaUnit, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.PengelolaCreate{
		IDIndividu:        tenant.IndividuIDs[4],
		NIP:               fmt.Sprintf("NIP-PGU-TANPA-%d", tenant.KoperasiA),
		PosisiFungsional:  "Staf Unit",
		TanggalMasukKerja: "2024-06-01",
	})
	if err != nil {
		t.Fatalf("Create pengelola tanpa unit: %v", err)
	}
	unitBeda, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.PengelolaCreate{
		IDIndividu:        tenant.IndividuIDs[3],
		NIP:               fmt.Sprintf("NIP-PGU-UNIT-%d", tenant.KoperasiA),
		PosisiFungsional:  "Kepala Unit",
		IDUnitUsaha:       &tenant.UnitA,
		TanggalMasukKerja: "2024-05-01",
	})
	if err != nil {
		t.Fatalf("Create pengelola dengan unit: %v", err)
	}

	// Seluruh daftar: 3 pengelola (1 seed + 2 baru).
	items, total, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, nil, false, nil, 1, 20)
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	if total != 3 || len(items) != 3 {
		t.Fatalf("List total=%d len=%d, want 3/3", total, len(items))
	}
	for _, item := range items {
		if item.IDIndividu == 0 {
			t.Fatalf("item tanpa id_individu: %+v", item)
		}
		switch item.IDPengelola {
		case tenant.KaryawanA:
			// Pengelola seed bukan anggota → id_anggota harus null.
			if item.IDAnggota != nil {
				t.Fatalf("id_anggota harus null untuk non-anggota: %+v", item)
			}
			if item.RoleUnit == nil || *item.RoleUnit != "PETUGAS_OPERASIONAL" {
				t.Fatalf("role_unit harus turunan template, dapat %+v", item.RoleUnit)
			}
			if item.IDUnitUsaha == nil || *item.IDUnitUsaha != tenant.UnitA {
				t.Fatalf("id_unit_usaha seed salah: %+v", item)
			}
		}
	}

	// Filter q (NIP).
	nip := fmt.Sprintf("NIP-PGU-TANPA-%d", tenant.KoperasiA)
	items, total, err = svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, &nip, nil, nil, false, nil, 1, 20)
	if err != nil {
		t.Fatalf("List q: %v", err)
	}
	if total != 1 || len(items) != 1 || items[0].IDPengelola != tanpaUnit.IDPengelola {
		t.Fatalf("filter q salah: total=%d items=%+v", total, items)
	}

	// Filter id_unit_usaha.
	items, total, err = svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, &tenant.UnitA, false, nil, 1, 20)
	if err != nil {
		t.Fatalf("List id_unit_usaha: %v", err)
	}
	if total != 2 || len(items) != 2 {
		t.Fatalf("filter id_unit_usaha salah: total=%d", total)
	}
	for _, item := range items {
		if item.IDUnitUsaha == nil || *item.IDUnitUsaha != tenant.UnitA {
			t.Fatalf("item di luar unit: %+v", item)
		}
	}

	// Filter tanpa_unit.
	items, total, err = svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, nil, true, nil, 1, 20)
	if err != nil {
		t.Fatalf("List tanpa_unit: %v", err)
	}
	if total != 1 || len(items) != 1 || items[0].IDPengelola != tanpaUnit.IDPengelola {
		t.Fatalf("filter tanpa_unit salah: total=%d items=%+v", total, items)
	}

	// Filter id_individu (dipakai dashboard untuk detail akses).
	idIndividu := tenant.IndividuIDs[2]
	items, total, err = svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, nil, false, &idIndividu, 1, 20)
	if err != nil {
		t.Fatalf("List id_individu: %v", err)
	}
	if total != 1 || len(items) != 1 || items[0].IDPengelola != tenant.KaryawanA {
		t.Fatalf("filter id_individu salah: total=%d items=%+v", total, items)
	}

	// Pagination: page 2, limit 1 → tepat satu item, total tetap 3.
	page1, total, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, nil, false, nil, 1, 1)
	if err != nil || total != 3 || len(page1) != 1 {
		t.Fatalf("halaman 1: total=%d len=%d err=%v", total, len(page1), err)
	}
	page2, total, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, nil, false, nil, 2, 1)
	if err != nil || total != 3 || len(page2) != 1 {
		t.Fatalf("halaman 2: total=%d len=%d err=%v", total, len(page2), err)
	}
	if page1[0].IDPengelola == page2[0].IDPengelola {
		t.Fatal("halaman berbeda tidak boleh mengembalikan item sama")
	}

	// Paginasi tidak valid ditolak sebelum menyentuh data.
	if _, _, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, nil, false, nil, 0, 20); !errors.Is(err, ErrPengelolaUnitInvalidInput) {
		t.Fatalf("page 0 = %v, want ErrPengelolaUnitInvalidInput", err)
	}
	if _, _, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, nil, false, nil, 1, 101); !errors.Is(err, ErrPengelolaUnitInvalidInput) {
		t.Fatalf("limit 101 = %v, want ErrPengelolaUnitInvalidInput", err)
	}

	// Detail satu pengelola; id lain → 404.
	detail, err := svc.ListDetail(ctx, tenant.PengurusA, tenant.KoperasiA, unitBeda.IDPengelola)
	if err != nil {
		t.Fatalf("ListDetail: %v", err)
	}
	if detail.IDPengelola != unitBeda.IDPengelola || detail.NamaUnit == nil {
		t.Fatalf("ListDetail salah: %+v", detail)
	}
	if _, err := svc.ListDetail(ctx, tenant.PengurusA, tenant.KoperasiA, 999_000); !errors.Is(err, ErrPengelolaUnitNotFound) {
		t.Fatalf("ListDetail(id asing) = %v, want ErrPengelolaUnitNotFound", err)
	}

	// Tanpa permission (anggota biasa) → forbidden.
	if _, _, err := svc.List(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, nil, nil, nil, false, nil, 1, 20); !errors.Is(err, ErrPengelolaUnitForbidden) {
		t.Fatalf("List tanpa permission = %v, want ErrPengelolaUnitForbidden", err)
	}
}

// TestPengelolaUnitAC11CreateFromExistingIndividu (AC11): POST /pengelola
// membuat pengelola dari INDIVIDU yang sudah ada, 201 dengan bentuk #1, dan
// seluruh tabel error (404 INDIVIDU_NOT_FOUND, 409 PENGELOLA_EXISTS,
// 409 NIP_DUPLICATE, 400 VALIDATION_ERROR, 403 FORBIDDEN).
func TestPengelolaUnitAC11CreateFromExistingIndividu(t *testing.T) {
	pool := pengelolaUnitTestPool(t)
	tenant, cleanup := seedPengelolaUnitTenant(t, pool)
	defer cleanup()

	svc := pengelolaUnitTestService(pool)
	ctx := context.Background()

	template := "system:kepala-unit"
	created, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.PengelolaCreate{
		IDIndividu:        tenant.IndividuIDs[3],
		NIP:               fmt.Sprintf("NIP-PGU-BARU-%d", tenant.KoperasiA),
		PosisiFungsional:  "Kepala Unit Baru",
		IDUnitUsaha:       &tenant.UnitA,
		TanggalMasukKerja: "2024-05-01",
		IDTemplate:        &template,
	})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if created.Status != "Aktif" || created.NIP == "" || created.PosisiFungsional != "Kepala Unit Baru" {
		t.Fatalf("bentuk 201 salah: %+v", created)
	}
	if created.IDUnitUsaha == nil || *created.IDUnitUsaha != tenant.UnitA || created.NamaUnit == nil {
		t.Fatalf("unit usaha tidak terproyeksi: %+v", created)
	}
	if created.RoleUnit == nil || *created.RoleUnit != "KEPALA_UNIT" {
		t.Fatalf("role_unit harus turunan template, dapat %+v", created.RoleUnit)
	}
	// Baris nyata tersimpan ter-scope koperasi.
	if got := pengelolaUnitTestCount(t, pool,
		`SELECT COUNT(*) FROM pengelola WHERE id_karyawan = $1 AND id_koperasi = $2 AND id_unit_kerja = $3 AND id_template = $4`,
		created.IDPengelola, tenant.KoperasiA, tenant.UnitA, template); got != 1 {
		t.Fatalf("baris pengelola = %d, want 1", got)
	}

	// Individu tidak dikenal → 404.
	if _, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.PengelolaCreate{
		IDIndividu: 999_999_000, NIP: "NIP-PGU-404", PosisiFungsional: "Staf",
		TanggalMasukKerja: "2024-05-01",
	}); !errors.Is(err, ErrPengelolaUnitIndividuMissing) {
		t.Fatalf("individu tidak ada = %v, want ErrPengelolaUnitIndividuMissing", err)
	}

	// Individu yang sama dua kali → 409 PENGELOLA_EXISTS.
	if _, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.PengelolaCreate{
		IDIndividu: tenant.IndividuIDs[3], NIP: "NIP-PGU-LAIN", PosisiFungsional: "Staf",
		TanggalMasukKerja: "2024-05-01",
	}); !errors.Is(err, ErrPengelolaUnitExists) {
		t.Fatalf("pengelola ganda = %v, want ErrPengelolaUnitExists", err)
	}

	// NIP sama pada individu lain → 409 NIP_DUPLICATE.
	if _, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.PengelolaCreate{
		IDIndividu: tenant.IndividuIDs[4],
		NIP:        fmt.Sprintf("NIP-PGU-BARU-%d", tenant.KoperasiA),
		PosisiFungsional: "Staf", TanggalMasukKerja: "2024-05-01",
	}); !errors.Is(err, ErrPengelolaUnitNIPDuplicate) {
		t.Fatalf("NIP ganda = %v, want ErrPengelolaUnitNIPDuplicate", err)
	}

	// Tanggal tidak valid → 400.
	if _, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.PengelolaCreate{
		IDIndividu: tenant.IndividuIDs[4], NIP: "NIP-PGU-TANGGAL", PosisiFungsional: "Staf",
		TanggalMasukKerja: "01-06-2024",
	}); !errors.Is(err, ErrPengelolaUnitInvalidInput) {
		t.Fatalf("tanggal tidak valid = %v, want ErrPengelolaUnitInvalidInput", err)
	}

	// Unit nonaktif ditolak.
	if _, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.PengelolaCreate{
		IDIndividu: tenant.IndividuIDs[4], NIP: "NIP-PGU-NONAKTIF", PosisiFungsional: "Staf",
		IDUnitUsaha: &tenant.UnitNonaktifA, TanggalMasukKerja: "2024-05-01",
	}); !errors.Is(err, ErrPengelolaUnitUnitInactive) {
		t.Fatalf("unit nonaktif = %v, want ErrPengelolaUnitUnitInactive", err)
	}

	// Template milik koperasi lain ditolak (hanya SYSTEM atau koperasi sama).
	templateAsing := fmt.Sprintf("tpl-pgu-asing-%d", tenant.KoperasiB)
	if _, err := pool.Exec(ctx, `
		INSERT INTO access_template (id_template, id_koperasi, code, name, source)
		VALUES ($1, $2::int, $1, 'Template Asing', 'CUSTOM')
	`, templateAsing, tenant.KoperasiB); err != nil {
		t.Fatalf("seed template asing: %v", err)
	}
	if _, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.PengelolaCreate{
		IDIndividu: tenant.IndividuIDs[4], NIP: "NIP-PGU-TEMPLATE", PosisiFungsional: "Staf",
		TanggalMasukKerja: "2024-05-01", IDTemplate: &templateAsing,
	}); !errors.Is(err, ErrPengelolaUnitTemplateInvalid) {
		t.Fatalf("template asing = %v, want ErrPengelolaUnitTemplateInvalid", err)
	}

	// Tanpa permission → 403.
	if _, err := svc.Create(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, models.PengelolaCreate{
		IDIndividu: tenant.IndividuIDs[4], NIP: "NIP-PGU-FORBIDDEN", PosisiFungsional: "Staf",
		TanggalMasukKerja: "2024-05-01",
	}); !errors.Is(err, ErrPengelolaUnitForbidden) {
		t.Fatalf("tanpa permission = %v, want ErrPengelolaUnitForbidden", err)
	}
}

// TestPengelolaUnitAC11CreateAnggotaAdditive (AC11): POST /anggota membuat
// anggota dari INDIVIDU yang sudah ada dengan nomor dibuat backend dan status
// 'Aktif'; menambah anggota dan menambah pengelola bersifat aditif — satu
// orang boleh menjadi keduanya.
func TestPengelolaUnitAC11CreateAnggotaAdditive(t *testing.T) {
	pool := pengelolaUnitTestPool(t)
	tenant, cleanup := seedPengelolaUnitTenant(t, pool)
	defer cleanup()

	svc := pengelolaUnitTestService(pool)
	ctx := context.Background()

	// Target = individu yang SUDAH menjadi pengelola ter-seed → aditif.
	detail, err := svc.CreateAnggota(ctx, tenant.PengurusA, tenant.KoperasiA, models.AnggotaCreate{
		IDIndividu:     tenant.IndividuIDs[2],
		IDJenisAnggota: tenant.JenisA,
		TanggalMasuk:   "2026-01-15",
	})
	if err != nil {
		t.Fatalf("CreateAnggota: %v", err)
	}
	if detail.StatusKeanggotaan != "Aktif" {
		t.Fatalf("status keanggotaan = %q, want Aktif", detail.StatusKeanggotaan)
	}
	if detail.NoAnggota != "A-0001" {
		t.Fatalf("nomor anggota dibuat backend = %q, want A-0001", detail.NoAnggota)
	}
	if detail.IDIndividu != tenant.IndividuIDs[2] {
		t.Fatalf("anggota salah individu: %+v", detail)
	}

	// Baris pengelola milik individu yang sama tetap ada (aditif, bukan ganti).
	if got := pengelolaUnitTestCount(t, pool,
		`SELECT COUNT(*) FROM pengelola WHERE id_karyawan = $1 AND id_koperasi = $2`,
		tenant.KaryawanA, tenant.KoperasiA); got != 1 {
		t.Fatalf("baris pengelola = %d, want 1 (aditif)", got)
	}
	// Baris anggota nyata dengan nomor + status backend.
	if got := pengelolaUnitTestCount(t, pool,
		`SELECT COUNT(*) FROM anggota WHERE id_anggota = $1 AND id_koperasi = $2 AND no_anggota = 'A-0001' AND status_keanggotaan = 'Aktif'`,
		detail.IDAnggota, tenant.KoperasiA); got != 1 {
		t.Fatalf("baris anggota = %d, want 1", got)
	}

	// Daftar kini memproyeksikan id_anggota untuk pengelola tersebut.
	idIndividu := tenant.IndividuIDs[2]
	items, total, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, nil, false, &idIndividu, 1, 20)
	if err != nil || total != 1 || len(items) != 1 {
		t.Fatalf("List setelah aditif: total=%d len=%d err=%v", total, len(items), err)
	}
	if items[0].IDAnggota == nil || *items[0].IDAnggota != detail.IDAnggota {
		t.Fatalf("id_anggota harus terisi untuk anggota aktif: %+v", items[0])
	}

	// Individu yang sama → 409 ANGGOTA_EXISTS.
	if _, err := svc.CreateAnggota(ctx, tenant.PengurusA, tenant.KoperasiA, models.AnggotaCreate{
		IDIndividu: tenant.IndividuIDs[2], IDJenisAnggota: tenant.JenisA, TanggalMasuk: "2026-01-15",
	}); !errors.Is(err, ErrPengelolaUnitAnggotaExists) {
		t.Fatalf("anggota ganda = %v, want ErrPengelolaUnitAnggotaExists", err)
	}

	// Individu tidak dikenal → 404.
	if _, err := svc.CreateAnggota(ctx, tenant.PengurusA, tenant.KoperasiA, models.AnggotaCreate{
		IDIndividu: 999_999_000, IDJenisAnggota: tenant.JenisA, TanggalMasuk: "2026-01-15",
	}); !errors.Is(err, ErrPengelolaUnitIndividuMissing) {
		t.Fatalf("individu tidak ada = %v, want ErrPengelolaUnitIndividuMissing", err)
	}

	// Jenis anggota yang tidak aktif/tidak ada pada tenant ini → 404.
	if _, err := svc.CreateAnggota(ctx, tenant.PengurusA, tenant.KoperasiA, models.AnggotaCreate{
		IDIndividu: tenant.IndividuIDs[4], IDJenisAnggota: 999_999_001, TanggalMasuk: "2026-01-15",
	}); !errors.Is(err, ErrPengelolaUnitJenisMissing) {
		t.Fatalf("jenis asing = %v, want ErrPengelolaUnitJenisMissing", err)
	}

	// Tanggal tidak valid → 400.
	if _, err := svc.CreateAnggota(ctx, tenant.PengurusA, tenant.KoperasiA, models.AnggotaCreate{
		IDIndividu: tenant.IndividuIDs[4], IDJenisAnggota: tenant.JenisA, TanggalMasuk: "15-01-2026",
	}); !errors.Is(err, ErrPengelolaUnitInvalidInput) {
		t.Fatalf("tanggal tidak valid = %v, want ErrPengelolaUnitInvalidInput", err)
	}

	// Tanpa permission → 403.
	if _, err := svc.CreateAnggota(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, models.AnggotaCreate{
		IDIndividu: tenant.IndividuIDs[4], IDJenisAnggota: tenant.JenisA, TanggalMasuk: "2026-01-15",
	}); !errors.Is(err, ErrPengelolaUnitForbidden) {
		t.Fatalf("tanpa permission = %v, want ErrPengelolaUnitForbidden", err)
	}
}

// TestPengelolaUnitAC22UpdatePenugasanAtomicAndAudited (AC22): PATCH pengelola
// mengubah unit dan/atau template dalam satu penulisan atomik, menulis audit,
// memperlakukan role_unit sebagai turunan template, memvalidasi template
// SYSTEM/koperasi-sama, dan memetakan seluruh error kontrak.
func TestPengelolaUnitAC22UpdatePenugasanAtomicAndAudited(t *testing.T) {
	pool := pengelolaUnitTestPool(t)
	tenant, cleanup := seedPengelolaUnitTenant(t, pool)
	defer cleanup()

	svc := pengelolaUnitTestService(pool)
	ctx := context.Background()

	// Ganti unit + template sekaligus; role_unit adalah turunan template.
	templateKepala := "system:kepala-unit"
	after, err := svc.UpdatePenugasan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.KaryawanA,
		models.PengelolaUnitPatch{IDUnitUsaha: &tenant.UnitA, IDTemplate: &templateKepala, GantiUnit: true})
	if err != nil {
		t.Fatalf("UpdatePenugasan: %v", err)
	}
	if after.IDUnitUsaha == nil || *after.IDUnitUsaha != tenant.UnitA {
		t.Fatalf("unit tidak berubah: %+v", after)
	}
	if after.RoleUnit == nil || *after.RoleUnit != "KEPALA_UNIT" {
		t.Fatalf("role_unit harus turunan template baru, dapat %+v", after.RoleUnit)
	}
	if got := pengelolaUnitTestCount(t, pool,
		`SELECT COUNT(*) FROM pengelola WHERE id_karyawan = $1 AND id_unit_kerja = $2 AND id_template = $3`,
		tenant.KaryawanA, tenant.UnitA, templateKepala); got != 1 {
		t.Fatalf("baris penugasan = %d, want 1 (atomik)", got)
	}
	// Perubahan diaudit (best-effort namun sinkron): data_baru memuat role_unit
	// hasil turunan template baru.
	if got := pengelolaUnitTestCount(t, pool,
		`SELECT COUNT(*) FROM audit_log WHERE aksi = 'UPDATE' AND entitas = 'pengelola'
		   AND id_entitas = $1 AND data_baru->>'role_unit' = 'KEPALA_UNIT'`,
		fmt.Sprintf("%d", tenant.KaryawanA)); got != 1 {
		t.Fatalf("baris audit = %d, want 1", got)
	}

	// Melepas unit: id_unit_usaha null → id_unit_kerja NULL.
	after, err = svc.UpdatePenugasan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.KaryawanA,
		models.PengelolaUnitPatch{GantiUnit: true})
	if err != nil {
		t.Fatalf("UpdatePenugasan (lepas unit): %v", err)
	}
	if after.IDUnitUsaha != nil || after.NamaUnit != nil {
		t.Fatalf("unit harus terlepas: %+v", after)
	}
	if got := pengelolaUnitTestCount(t, pool,
		`SELECT COUNT(*) FROM pengelola WHERE id_karyawan = $1 AND id_unit_kerja IS NULL`,
		tenant.KaryawanA); got != 1 {
		t.Fatalf("baris tanpa unit = %d, want 1", got)
	}

	// Mengirim id_template = "" menghapus template; unit tetap terlepas.
	kosong := ""
	after, err = svc.UpdatePenugasan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.KaryawanA,
		models.PengelolaUnitPatch{IDTemplate: &kosong})
	if err != nil {
		t.Fatalf("UpdatePenugasan (hapus template): %v", err)
	}
	if after.IDTemplate != nil || after.RoleUnit != nil {
		t.Fatalf("template harus terhapus: %+v", after)
	}

	// Template tidak sah → error DAN unit tidak ikut berubah (atomik).
	templateAsing := templateAsingPengelolaUnit(t, pool, tenant)
	if _, err := svc.UpdatePenugasan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.KaryawanA,
		models.PengelolaUnitPatch{IDUnitUsaha: &tenant.UnitA, IDTemplate: &templateAsing, GantiUnit: true}); !errors.Is(err, ErrPengelolaUnitTemplateInvalid) {
		t.Fatalf("template asing = %v, want ErrPengelolaUnitTemplateInvalid", err)
	}
	if got := pengelolaUnitTestCount(t, pool,
		`SELECT COUNT(*) FROM pengelola WHERE id_karyawan = $1 AND id_unit_kerja IS NULL AND id_template IS NULL`,
		tenant.KaryawanA); got != 1 {
		t.Fatalf("penugasan berubah pada request gagal (tidak atomik)")
	}

	// Unit nonaktif → 409; template lama tetap.
	if _, err := svc.UpdatePenugasan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.KaryawanA,
		models.PengelolaUnitPatch{IDUnitUsaha: &tenant.UnitNonaktifA, GantiUnit: true}); !errors.Is(err, ErrPengelolaUnitUnitInactive) {
		t.Fatalf("unit nonaktif = %v, want ErrPengelolaUnitUnitInactive", err)
	}
	// Unit milik koperasi lain → ditolak (UnitAktif ter-scope koperasi).
	if _, err := svc.UpdatePenugasan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.KaryawanA,
		models.PengelolaUnitPatch{IDUnitUsaha: &tenant.UnitB, GantiUnit: true}); !errors.Is(err, ErrPengelolaUnitUnitInactive) {
		t.Fatalf("unit tenant lain = %v, want ErrPengelolaUnitUnitInactive", err)
	}

	// Pengelola tidak aktif → 409.
	if _, err := pool.Exec(ctx, `UPDATE pengelola SET status = 'Cuti' WHERE id_karyawan = $1`, tenant.KaryawanA); err != nil {
		t.Fatalf("ubah status pengelola: %v", err)
	}
	if _, err := svc.UpdatePenugasan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.KaryawanA,
		models.PengelolaUnitPatch{IDUnitUsaha: &tenant.UnitA, GantiUnit: true}); !errors.Is(err, ErrPengelolaUnitInactive) {
		t.Fatalf("pengelola Cuti = %v, want ErrPengelolaUnitInactive", err)
	}
	if _, err := pool.Exec(ctx, `UPDATE pengelola SET status = 'Aktif' WHERE id_karyawan = $1`, tenant.KaryawanA); err != nil {
		t.Fatalf("pulihkan status pengelola: %v", err)
	}

	// Pengelola tidak dikenal → 404.
	if _, err := svc.UpdatePenugasan(ctx, tenant.PengurusA, tenant.KoperasiA, 999_000,
		models.PengelolaUnitPatch{GantiUnit: true}); !errors.Is(err, ErrPengelolaUnitNotFound) {
		t.Fatalf("pengelola tidak ada = %v, want ErrPengelolaUnitNotFound", err)
	}

	// Tanpa permission → 403.
	if _, err := svc.UpdatePenugasan(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, tenant.KaryawanA,
		models.PengelolaUnitPatch{GantiUnit: true}); !errors.Is(err, ErrPengelolaUnitForbidden) {
		t.Fatalf("tanpa permission = %v, want ErrPengelolaUnitForbidden", err)
	}
}

// templateAsingPengelolaUnit menanam template CUSTOM milik koperasi B untuk
// memastikan penugasan hanya menerima template SYSTEM atau koperasi sama.
func templateAsingPengelolaUnit(t *testing.T, pool *pgxpool.Pool, tenant pengelolaUnitTestTenant) string {
	t.Helper()
	id := fmt.Sprintf("tpl-pgu-asing-%d", tenant.KoperasiB)
	if _, err := pool.Exec(context.Background(), `
		INSERT INTO access_template (id_template, id_koperasi, code, name, source)
		VALUES ($1, $2::int, $1, 'Template Asing Uji', 'CUSTOM')
		ON CONFLICT (id_template) DO NOTHING
	`, id, tenant.KoperasiB); err != nil {
		t.Fatalf("seed template asing: %v", err)
	}
	return id
}

// TestPengelolaUnitAC11AC22TenantIsolation (AC11/AC22): koperasi dan pengelola
// diturunkan dari sesi, bukan path — aktor koperasi A tidak pernah melihat
// atau mengubah data koperasi B.
func TestPengelolaUnitAC11AC22TenantIsolation(t *testing.T) {
	pool := pengelolaUnitTestPool(t)
	tenant, cleanup := seedPengelolaUnitTenant(t, pool)
	defer cleanup()

	svc := pengelolaUnitTestService(pool)
	ctx := context.Background()

	// Daftar pengelola koperasi B oleh aktor koperasi A kosong (aktor A bukan
	// pengurus B sehingga tidak berwenang; daftar A tidak memuat baris B).
	items, total, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, nil, false, nil, 1, 20)
	if err != nil {
		t.Fatalf("List A: %v", err)
	}
	for _, item := range items {
		if item.IDKoperasi != tenant.KoperasiA {
			t.Fatalf("daftar A memuat baris koperasi lain: %+v", item)
		}
	}
	if total != 1 {
		t.Fatalf("total pengelola A = %d, want 1", total)
	}

	// Unit tenant asing tidak bisa ditugaskan (UnitAktif ter-scope koperasi).
	if _, err := svc.UpdatePenugasan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.KaryawanA,
		models.PengelolaUnitPatch{IDUnitUsaha: &tenant.UnitB, GantiUnit: true}); !errors.Is(err, ErrPengelolaUnitUnitInactive) {
		t.Fatalf("unit koperasi B oleh aktor A = %v, want ErrPengelolaUnitUnitInactive", err)
	}

	// Individu koperasi lain tetap bisa dibuatkan pengelola di A (INDIVIDU
	// bersifat global), tetapi baris pengelola terikat koperasi A.
	created, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.PengelolaCreate{
		IDIndividu:        tenant.IndividuIDs[3],
		NIP:               fmt.Sprintf("NIP-PGU-ISOLASI-%d", tenant.KoperasiA),
		PosisiFungsional:  "Staf",
		TanggalMasukKerja: "2024-05-01",
	})
	if err != nil {
		t.Fatalf("Create di A: %v", err)
	}
	if got := pengelolaUnitTestCount(t, pool,
		`SELECT COUNT(*) FROM pengelola WHERE id_karyawan = $1 AND id_koperasi = $2`,
		created.IDPengelola, tenant.KoperasiA); got != 1 {
		t.Fatalf("baris pengelola tidak terikat koperasi A")
	}

	// Pengelola milik A tidak dapat diubah bila koperasi yang disebut B: aktor
	// A tidak berwenang di B sehingga gerbang otorisasi menolak lebih dulu.
	if _, err := svc.UpdatePenugasan(ctx, tenant.PengurusA, tenant.KoperasiB, tenant.KaryawanA,
		models.PengelolaUnitPatch{IDUnitUsaha: &tenant.UnitB, GantiUnit: true}); !errors.Is(err, ErrPengelolaUnitForbidden) {
		t.Fatalf("UpdatePenugasan lintas tenant = %v, want ErrPengelolaUnitForbidden", err)
	}
}
