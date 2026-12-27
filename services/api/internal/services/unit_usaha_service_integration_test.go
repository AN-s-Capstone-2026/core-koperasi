package services

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// Harness integrasi modul Unit Usaha & Dana Koperasi
// (docs/api/07-unit-usaha-endpoints.md — AC21, AC23, AC24).
//
// Yang dibuktikan hanya bisa dibuktikan terhadap Postgres sungguhan: agregat
// saldo/ringkasan dihitung server, transaksi unit menulis tepat satu baris
// buku kas dalam transaksi DB yang sama, pembalikan bersifat append-only, dan
// rekonsiliasi dana koperasi integer-only.
const unitUsahaTestDBEnv = "UNIT_USAHA_TEST_DATABASE_URL"

func unitUsahaTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv(unitUsahaTestDBEnv)
	if dsn == "" {
		dsn = os.Getenv(scopeTestDBEnv)
	}
	if dsn == "" {
		dsn = os.Getenv(notifikasiTestDBEnv)
	}
	if dsn == "" {
		t.Skipf("%s tidak diset; uji integrasi unit usaha dilewati", unitUsahaTestDBEnv)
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

// unitUsahaTestService merangkai service persis seperti main.go.
func unitUsahaTestService(pool *pgxpool.Pool) *UnitUsahaService {
	return NewUnitUsahaService(pool,
		repositories.NewUnitUsahaRepository(pool),
		NewScopeService(pool),
		NewIdempotencyService(pool))
}

// unitUsahaTestJabatanKetua — baris `jabatan` global hasil seed scripts/02.
const unitUsahaTestJabatanKetua = 1

// unitUsahaTestTenant — koperasi A berisi pengurus ber-permission, satu unit
// aktif, satu unit nonaktif, dan satu anggota; koperasi B tenant asing.
type unitUsahaTestTenant struct {
	KoperasiA, KoperasiB int
	UnitA, UnitNonaktifA int // unit koperasi A
	UnitB                int // unit koperasi B (tenant asing)
	PengurusA            int // user ketua A (seluruh permission modul)
	AnggotaBiasaA        int // user anggota tanpa jabatan
	JenisA               int
	AnggotaA             int // id_anggota aktif di koperasi A
	IndividuIDs          []int
}

func seedUnitUsahaTenant(t *testing.T, pool *pgxpool.Pool) (unitUsahaTestTenant, func()) {
	t.Helper()
	ctx := context.Background()

	// Id mulai 900_000 sesuai pembagian berkas uji.
	base := time.Now().UnixNano() % 10_000
	tenant := unitUsahaTestTenant{
		KoperasiA:     int(900_000 + base*4),
		KoperasiB:     int(900_000 + base*4 + 1),
		UnitA:         int(904_000 + base*4),
		UnitNonaktifA: int(904_000 + base*4 + 1),
		UnitB:         int(904_000 + base*4 + 2),
		PengurusA:     int(901_000 + base*4),
		AnggotaBiasaA: int(901_000 + base*4 + 1),
		JenisA:        int(903_000 + base*4),
		IndividuIDs: []int{
			int(902_000 + base*4),
			int(902_000 + base*4 + 1),
		},
	}

	cleanup := func() { cleanupUnitUsahaTenant(pool, tenant) }
	cleanup()

	for _, id := range []int{tenant.KoperasiA, tenant.KoperasiB} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO koperasi (id_koperasi, nama_koperasi, bentuk, jenis,
				nomor_induk_koperasi, no_badan_hukum, npwp, tanggal_pendirian,
				kota, kecamatan, desa, rt_rw, nomor_telpon, email, status)
			VALUES ($1::int, 'Koperasi UnitUsaha ' || $1::text, 'Primer', 'Serba Usaha',
				'NIK-UU-' || $1::text, 'AHU-UU-' || $1::text, 'NPWP-UU-' || $1::text,
				'2020-01-01', 'Kota Uji', 'Kec Uji', 'Desa Uji', '000/000',
				'0000000000', 'uu-' || $1::text || '@example.test', 'Aktif')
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
			VALUES ($1::int, 'Uji', $2, lpad($1::text, 16, '4'),
				'Kota Uji', '1990-01-01', 'L', 'Kota Uji')
		`, tenant.IndividuIDs[i], row.label); err != nil {
			t.Fatalf("seed individu %d: %v", tenant.IndividuIDs[i], err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO users (id_user, id_individu, email, password,
				email_terverifikasi, status)
			VALUES ($1::int, $2::int, $3, 'x', TRUE, 'Aktif')
		`, row.idUser, tenant.IndividuIDs[i],
			fmt.Sprintf("%s-uu-%d@example.test", row.label, base)); err != nil {
			t.Fatalf("seed user %d: %v", row.idUser, err)
		}
	}

	for _, unit := range []struct {
		id, koperasi int
		nama, status string
	}{
		{tenant.UnitA, tenant.KoperasiA, "Unit Usaha A", "Aktif"},
		{tenant.UnitNonaktifA, tenant.KoperasiA, "Unit Usaha Nonaktif", "Nonaktif"},
		{tenant.UnitB, tenant.KoperasiB, "Unit Usaha B", "Aktif"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO unit_kerja (id_unit_kerja, id_koperasi, nama_unit, jenis,
				jenis_utama, modul_aktif, status)
			VALUES ($1::int, $2::int, $3, 'TOKO_BARANG', 'TOKO_BARANG',
				'["BUKU_KAS","TIM_PENGELOLA"]'::jsonb, $4)
		`, unit.id, unit.koperasi, unit.nama, unit.status); err != nil {
			t.Fatalf("seed unit %d: %v", unit.id, err)
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO jenis_anggota (id_jenis_anggota, id_koperasi, nama_jenis, urutan, status)
		VALUES ($1::int, $2::int, 'Anggota Unit Uji', 1, 'Aktif')
	`, tenant.JenisA, tenant.KoperasiA); err != nil {
		t.Fatalf("seed jenis anggota: %v", err)
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO struktural (id_koperasi, id_jabatan, urutan, status)
		VALUES ($1::int, $2::int, 1, 'Aktif')
	`, tenant.KoperasiA, unitUsahaTestJabatanKetua); err != nil {
		t.Fatalf("seed struktural: %v", err)
	}

	var idAnggotaKetua int
	if err := pool.QueryRow(ctx, `
		INSERT INTO anggota (id_koperasi, id_individu, id_jenis_anggota,
			no_anggota, tanggal_masuk, status_keanggotaan)
		VALUES ($1::int, $2::int, $3::int, 'UU-KETUA', '2024-01-01', 'Aktif')
		RETURNING id_anggota
	`, tenant.KoperasiA, tenant.IndividuIDs[0], tenant.JenisA).Scan(&idAnggotaKetua); err != nil {
		t.Fatalf("seed anggota ketua: %v", err)
	}
	if err := pool.QueryRow(ctx, `
		INSERT INTO anggota (id_koperasi, id_individu, id_jenis_anggota,
			no_anggota, tanggal_masuk, status_keanggotaan)
		VALUES ($1::int, $2::int, $3::int, 'UU-ANGGOTA', '2024-01-01', 'Aktif')
		RETURNING id_anggota
	`, tenant.KoperasiA, tenant.IndividuIDs[1], tenant.JenisA).Scan(&tenant.AnggotaA); err != nil {
		t.Fatalf("seed anggota biasa: %v", err)
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO jabatan_anggota (id_anggota, id_jabatan, periode_mulai,
			periode_selesai, no_sk, tanggal_sk, status)
		VALUES ($1::int, $2::int, '2024-01-01', NULL, $3, '2024-01-01', 'Aktif')
	`, idAnggotaKetua, unitUsahaTestJabatanKetua,
		fmt.Sprintf("SK-UU-%d", tenant.KoperasiA)); err != nil {
		t.Fatalf("seed jabatan pengurus: %v", err)
	}

	for _, permission := range []string{
		"unit_usaha.view", "unit_usaha.manage",
		"unit_usaha.transaksi.view", "unit_usaha.transaksi.create",
		"unit_usaha.transaksi.reverse", "dana_koperasi.view",
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO hak_akses_jabatan (id_koperasi, id_jabatan, kode_permission,
				ditetapkan_oleh, tanggal_ditetapkan)
			VALUES ($1::int, $2::int, $3, $4::int, CURRENT_DATE)
		`, tenant.KoperasiA, unitUsahaTestJabatanKetua, permission, tenant.PengurusA); err != nil {
			t.Fatalf("seed hak akses jabatan %s: %v", permission, err)
		}
	}

	return tenant, cleanup
}

func cleanupUnitUsahaTenant(pool *pgxpool.Pool, tenant unitUsahaTestTenant) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	koperasi := fmt.Sprintf("%d, %d", tenant.KoperasiA, tenant.KoperasiB)
	userScope := fmt.Sprintf("%d, %d", tenant.PengurusA, tenant.AnggotaBiasaA)
	individuScope := fmt.Sprintf("%d, %d", tenant.IndividuIDs[0], tenant.IndividuIDs[1])
	anggotaScope := fmt.Sprintf(`(SELECT id_anggota FROM anggota WHERE id_koperasi IN (%s))`, koperasi)

	queries := []string{
		fmt.Sprintf(`DELETE FROM audit_log WHERE id_user IN (%s)`, userScope),
		fmt.Sprintf(`DELETE FROM idempotency_key WHERE id_koperasi IN (%s)`, koperasi),
		// Ledger unit lebih dulu: buku_kas.id_sumber_asal menunjuk buku_kas lain
		// dan transaksi_unit_usaha.id_transaksi_asal menunjuk transaksi lain.
		fmt.Sprintf(`DELETE FROM buku_kas WHERE id_sumber_asal IN (SELECT id_baris FROM buku_kas WHERE id_koperasi IN (%s))`, koperasi),
		fmt.Sprintf(`DELETE FROM buku_kas WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM transaksi_unit_usaha WHERE id_transaksi_asal IN (SELECT id_transaksi FROM transaksi_unit_usaha WHERE id_koperasi IN (%s))`, koperasi),
		fmt.Sprintf(`DELETE FROM transaksi_unit_usaha WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM alokasi_pembayaran WHERE id_transaksi IN (SELECT id_transaksi FROM transaksi_simpanan WHERE id_anggota IN %s)`, anggotaScope),
		fmt.Sprintf(`DELETE FROM tagihan_simpanan WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM transaksi_simpanan WHERE id_anggota IN %s`, anggotaScope),
		fmt.Sprintf(`DELETE FROM pengelola WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM hak_akses_jabatan WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM jabatan_anggota WHERE id_anggota IN %s`, anggotaScope),
		fmt.Sprintf(`DELETE FROM anggota WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM struktural WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM unit_kerja WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM jenis_anggota WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM notifikasi WHERE id_koperasi IN (%s) OR id_user IN (%s)`, koperasi, userScope),
		fmt.Sprintf(`DELETE FROM notification_outbox WHERE id_koperasi IN (%s)`, koperasi),
		// Trigger AFTER INSERT ON koperasi (scripts/06, scripts/08).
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

func unitUsahaTestCount(t *testing.T, pool *pgxpool.Pool, query string, args ...any) int {
	t.Helper()
	var total int
	if err := pool.QueryRow(context.Background(), query, args...).Scan(&total); err != nil {
		t.Fatalf("hitung baris: %v", err)
	}
	return total
}

func unitUsahaTestStrPtr(value string) *string { return &value }

func unitUsahaTestIntPtr(value int) *int { return &value }

func unitUsahaTestInt64Ptr(value int64) *int64 { return &value }

// TestUnitUsahaAC21CRUDAndCatalog (AC21): #1 daftar (q/jenis/status/page/limit
// + meta), #2 create 201 status Aktif dengan nama unik per koperasi, #3 detail
// + 404, #4 partial update termasuk status Nonaktif, #5 ringkasan dihitung
// server, dan #5a katalog jenis dari server.
func TestUnitUsahaAC21CRUDAndCatalog(t *testing.T) {
	pool := unitUsahaTestPool(t)
	tenant, cleanup := seedUnitUsahaTenant(t, pool)
	defer cleanup()

	svc := unitUsahaTestService(pool)
	ctx := context.Background()

	// #1 Daftar seluruh unit koperasi A (unit A aktif + unit nonaktif).
	items, total, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, nil, 1, 20)
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	if total != 2 || len(items) != 2 {
		t.Fatalf("List total=%d len=%d, want 2/2", total, len(items))
	}
	for _, item := range items {
		if item.IDUnitUsaha == 0 || item.NamaUnit == "" || item.Status == "" {
			t.Fatalf("bentuk item tidak lengkap: %+v", item)
		}
		if item.JenisUtama == nil || *item.JenisUtama != "TOKO_BARANG" {
			t.Fatalf("jenis_utama tidak terproyeksi: %+v", item)
		}
		if item.JenisLabel == nil || *item.JenisLabel == "" {
			t.Fatalf("jenis_label tidak terproyeksi: %+v", item)
		}
		if len(item.ModulAktif) != 2 {
			t.Fatalf("modul_aktif tidak terproyeksi: %+v", item.ModulAktif)
		}
		if item.SaldoSaatIni != 0 || item.JumlahTransaksi != 0 {
			t.Fatalf("unit baru harus bersaldo 0: %+v", item)
		}
		if item.Pengelola == nil {
			t.Fatalf("pengelola harus array (bukan null): %+v", item)
		}
	}

	// Filter status + jenis + q, dan paginasi.
	aktif, total, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil,
		unitUsahaTestStrPtr("Aktif"), 1, 20)
	if err != nil || total != 1 || len(aktif) != 1 || aktif[0].IDUnitUsaha != tenant.UnitA {
		t.Fatalf("filter status Aktif: total=%d err=%v", total, err)
	}
	nonaktif, total, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil,
		unitUsahaTestStrPtr("Nonaktif"), 1, 20)
	if err != nil || total != 1 || nonaktif[0].IDUnitUsaha != tenant.UnitNonaktifA {
		t.Fatalf("filter status Nonaktif: total=%d err=%v", total, err)
	}
	if _, _, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil,
		unitUsahaTestStrPtr("TOKO_BARANG"), nil, 1, 20); err != nil {
		t.Fatalf("filter jenis: %v", err)
	}
	cari, total, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		unitUsahaTestStrPtr("Nonaktif"), nil, nil, 1, 20)
	if err != nil || total != 1 || len(cari) != 1 || cari[0].IDUnitUsaha != tenant.UnitNonaktifA {
		t.Fatalf("filter q: total=%d len=%d err=%v", total, len(cari), err)
	}
	// Filter nilai tidak dikenal ditolak (400), bukan diabaikan.
	if _, _, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil,
		unitUsahaTestStrPtr("BUKAN_JENIS"), nil, 1, 20); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Fatalf("jenis tidak dikenal = %v, want ErrUnitUsahaInvalidInput", err)
	}
	if _, _, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, nil, 0, 20); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Fatalf("page 0 = %v, want ErrUnitUsahaInvalidInput", err)
	}
	if _, _, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, nil, 1, 101); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Fatalf("limit 101 = %v, want ErrUnitUsahaInvalidInput", err)
	}

	// #2 Create → status "Aktif" dan detail lengkap.
	created, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.UnitUsahaCreateInput{
		NamaUnit:   "Unit Usaha Baru",
		JenisUtama: "JASA",
		ModulAktif: []string{"buku_kas", "BUKU_KAS", "TIM_PENGELOLA"},
		Deskripsi:  unitUsahaTestStrPtr("  Unit jasa uji  "),
	})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if created.Status != "Aktif" {
		t.Fatalf("status unit baru = %q, want Aktif", created.Status)
	}
	if created.NamaUnit != "Unit Usaha Baru" || created.JenisUtama == nil || *created.JenisUtama != "JASA" {
		t.Fatalf("bentuk 201 salah: %+v", created)
	}
	// Normalisasi modul: trim + uppercase + dedup.
	if len(created.ModulAktif) != 2 || created.ModulAktif[0] != "BUKU_KAS" || created.ModulAktif[1] != "TIM_PENGELOLA" {
		t.Fatalf("modul_aktif tidak dinormalkan: %+v", created.ModulAktif)
	}
	if created.Deskripsi == nil || *created.Deskripsi != "Unit jasa uji" {
		t.Fatalf("deskripsi tidak dinormalkan: %+v", created.Deskripsi)
	}
	if created.Ringkasan == nil {
		t.Fatalf("detail create harus memuat ringkasan: %+v", created)
	}

	// Nama duplikat per koperasi → 409.
	if _, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.UnitUsahaCreateInput{
		NamaUnit: "Unit Usaha Baru", JenisUtama: "JASA",
	}); !errors.Is(err, ErrUnitUsahaExists) {
		t.Fatalf("nama duplikat = %v, want ErrUnitUsahaExists", err)
	}
	// Jenis di luar katalog server → error jenis.
	if _, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.UnitUsahaCreateInput{
		NamaUnit: "Unit Jenis Salah", JenisUtama: "BUKAN_JENIS",
	}); !errors.Is(err, ErrUnitUsahaJenisUnknown) {
		t.Fatalf("jenis salah = %v, want ErrUnitUsahaJenisUnknown", err)
	}
	// Nama kosong → 400.
	if _, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.UnitUsahaCreateInput{
		NamaUnit: "   ", JenisUtama: "JASA",
	}); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Fatalf("nama kosong = %v, want ErrUnitUsahaInvalidInput", err)
	}

	// #3 Detail + 404 untuk unit tenant lain.
	detail, err := svc.Detail(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA)
	if err != nil {
		t.Fatalf("Detail: %v", err)
	}
	if detail.IDUnitUsaha != tenant.UnitA || detail.Ringkasan == nil {
		t.Fatalf("detail salah: %+v", detail)
	}
	if _, err := svc.Detail(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitB); !errors.Is(err, ErrUnitUsahaNotFound) {
		t.Fatalf("Detail unit tenant lain = %v, want ErrUnitUsahaNotFound", err)
	}
	if _, err := svc.Detail(ctx, tenant.PengurusA, tenant.KoperasiA, 0); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Fatalf("Detail(0) = %v, want ErrUnitUsahaInvalidInput", err)
	}

	// #5 Ringkasan dihitung server untuk rentang tanggal eksplisit.
	ringkasan, err := svc.Ringkasan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		unitUsahaTestStrPtr("2026-01-01"), unitUsahaTestStrPtr("2026-12-31"))
	if err != nil {
		t.Fatalf("Ringkasan: %v", err)
	}
	if ringkasan.Dari != "2026-01-01" || ringkasan.Sampai != "2026-12-31" {
		t.Fatalf("rentang ringkasan salah: %+v", ringkasan)
	}
	if ringkasan.SaldoAkhir != ringkasan.SaldoAwal+ringkasan.TotalPemasukan-ringkasan.TotalPengeluaran {
		t.Fatalf("rekonsiliasi ringkasan gagal: %+v", ringkasan)
	}
	if _, err := svc.Ringkasan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		unitUsahaTestStrPtr("2026-12-31"), unitUsahaTestStrPtr("2026-01-01")); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Fatalf("rentang terbalik = %v, want ErrUnitUsahaInvalidInput", err)
	}

	// #4 Partial update: hanya deskripsi berubah, lalu status Nonaktif; riwayat
	// transaksi/saldo tidak tersentuh.
	updated, err := svc.Update(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		models.UnitUsahaUpdateInput{Deskripsi: unitUsahaTestStrPtr("Deskripsi baru")})
	if err != nil {
		t.Fatalf("Update deskripsi: %v", err)
	}
	if updated.NamaUnit != "Unit Usaha A" || updated.Deskripsi == nil || *updated.Deskripsi != "Deskripsi baru" {
		t.Fatalf("partial update mengubah field lain: %+v", updated)
	}
	nonaktifDetail, err := svc.Update(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		models.UnitUsahaUpdateInput{Status: unitUsahaTestStrPtr("Nonaktif")})
	if err != nil {
		t.Fatalf("Update status Nonaktif: %v", err)
	}
	if nonaktifDetail.Status != "Nonaktif" {
		t.Fatalf("status unit = %q, want Nonaktif", nonaktifDetail.Status)
	}
	// Status di luar Aktif/Nonaktif ditolak.
	if _, err := svc.Update(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		models.UnitUsahaUpdateInput{Status: unitUsahaTestStrPtr("Dihapus")}); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Fatalf("status tidak sah = %v, want ErrUnitUsahaInvalidInput", err)
	}
	// Unit tidak dikenal → 404.
	if _, err := svc.Update(ctx, tenant.PengurusA, tenant.KoperasiA, 999_000,
		models.UnitUsahaUpdateInput{}); !errors.Is(err, ErrUnitUsahaNotFound) {
		t.Fatalf("Update unit tak dikenal = %v, want ErrUnitUsahaNotFound", err)
	}

	// #5a Katalog jenis dari server, lengkap dengan modul_default.
	catalog, err := svc.JenisCatalog(ctx, tenant.PengurusA, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("JenisCatalog: %v", err)
	}
	if len(catalog) == 0 {
		t.Fatal("katalog jenis unit usaha tidak boleh kosong")
	}
	ditemukan := false
	for _, item := range catalog {
		if item.Kode == "TOKO_BARANG" {
			ditemukan = true
			if len(item.ModulDefault) == 0 {
				t.Fatalf("modul_default kosong untuk TOKO_BARANG: %+v", item)
			}
			if item.Nama == "" || item.Status == "" {
				t.Fatalf("katalog tidak lengkap: %+v", item)
			}
		}
	}
	if !ditemukan {
		t.Fatal("katalog harus memuat TOKO_BARANG")
	}
}

// TestUnitUsahaAC23KategoriAndTransaksiLedger (AC23): #9 kategori berasal dari
// backend dan mengecualikan kategori simpanan anggota; #12 menulis tepat satu
// baris buku kas idempoten; #13 detail; #14 pembalikan append-only.
func TestUnitUsahaAC23KategoriAndTransaksiLedger(t *testing.T) {
	pool := unitUsahaTestPool(t)
	tenant, cleanup := seedUnitUsahaTenant(t, pool)
	defer cleanup()

	svc := unitUsahaTestService(pool)
	ctx := context.Background()

	// #9 Kategori: hanya non-simpanan, dapat difilter jenis.
	semua, err := svc.KategoriTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, nil)
	if err != nil {
		t.Fatalf("KategoriTransaksi: %v", err)
	}
	if len(semua) == 0 {
		t.Fatal("kategori transaksi tidak boleh kosong")
	}
	for _, item := range semua {
		if item.Kode == "SETORAN_SIMPANAN" || item.Kode == "PENARIKAN_SIMPANAN" {
			t.Fatalf("kategori simpanan harus dikecualikan: %+v", item)
		}
		if item.Jenis != "Pemasukan" && item.Jenis != "Pengeluaran" {
			t.Fatalf("jenis kategori tidak sah: %+v", item)
		}
	}
	if got := unitUsahaTestCount(t, pool,
		`SELECT COUNT(*) FROM kategori_transaksi_unit WHERE khusus_simpanan = TRUE AND status = 'Aktif'`); got == 0 {
		t.Fatal("fixture menyatakan ada kategori simpanan aktif; pengecualian tidak terbukti")
	}
	pemasukan, err := svc.KategoriTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA,
		unitUsahaTestStrPtr("Pemasukan"))
	if err != nil {
		t.Fatalf("KategoriTransaksi(Pemasukan): %v", err)
	}
	for _, item := range pemasukan {
		if item.Jenis != "Pemasukan" {
			t.Fatalf("filter jenis tidak diterapkan: %+v", item)
		}
	}
	if _, err := svc.KategoriTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA,
		unitUsahaTestStrPtr("Lainnya")); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Fatalf("jenis filter salah = %v, want ErrUnitUsahaInvalidInput", err)
	}
	// Kategori khusus simpanan juga ditolak sebagai id transaksi.
	if _, err := svc.CreateTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		"uu-kat-simpanan-0001", HashIdempotentRequest([]byte(`{"x":1}`)),
		models.UnitUsahaCreateTransaksiInput{
			Jenis: "Pemasukan", IDKategori: 8, Nominal: 1000,
			TanggalTransaksi: "2026-01-10", Metode: "Tunai", Deskripsi: "Setoran",
		}); !errors.Is(err, ErrUnitUsahaKategoriUnknown) {
		t.Fatalf("kategori simpanan sebagai transaksi unit = %v, want ErrUnitUsahaKategoriUnknown", err)
	}

	// #12 Transaksi pemasukan: tepat satu baris transaksi + satu baris buku kas.
	kasSebelum := unitUsahaTestCount(t, pool,
		`SELECT COUNT(*) FROM buku_kas WHERE id_unit_kerja = $1`, tenant.UnitA)
	body := []byte(`{"jenis":"Pemasukan","id_kategori":1,"nominal":750000,"tanggal_transaksi":"2026-01-10","metode":"Transfer","deskripsi":"Penjualan mingguan"}`)
	key := "uu-acc23-masuk-0001"
	result, err := svc.CreateTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		key, HashIdempotentRequest(body), models.UnitUsahaCreateTransaksiInput{
			Jenis: "Pemasukan", IDKategori: 1, Nominal: 750_000,
			TanggalTransaksi: "2026-01-10", Metode: "Transfer",
			Deskripsi: "Penjualan mingguan",
		})
	if err != nil {
		t.Fatalf("CreateTransaksi: %v", err)
	}
	if result.StatusCode != 201 || result.Replayed {
		t.Fatalf("hasil create = %+v, want 201 non-replay", result)
	}
	var created models.UnitUsahaTransaksiDetail
	if err := json.Unmarshal(result.Body, &struct {
		Success bool                            `json:"success"`
		Data    *models.UnitUsahaTransaksiDetail `json:"data"`
	}{Data: &created}); err != nil {
		t.Fatalf("decode body: %v", err)
	}
	if !strings.HasPrefix(created.NoReferensi, "UUT/2026/01/") {
		t.Fatalf("no_referensi tidak berprefix periode = %q", created.NoReferensi)
	}
	if created.Nominal != 750_000 || created.Jenis != "Pemasukan" || created.Status != "Tercatat" {
		t.Fatalf("transaksi tersimpan salah: %+v", created)
	}
	if created.Unit.IDUnitUsaha != tenant.UnitA || created.Kategori.IDKategori != 1 {
		t.Fatalf("relasi transaksi salah: %+v", created)
	}
	if got := unitUsahaTestCount(t, pool,
		`SELECT COUNT(*) FROM buku_kas WHERE id_unit_kerja = $1`, tenant.UnitA); got != kasSebelum+1 {
		t.Fatalf("baris buku kas = %d, want %d (tepat satu baris)", got, kasSebelum+1)
	}
	var debit, kredit, saldo int64
	var sumberJenis, sumberRef string
	if err := pool.QueryRow(ctx, `
		SELECT debit, kredit, saldo_setelah, sumber_jenis, sumber_referensi
		FROM buku_kas WHERE sumber_jenis = 'Transaksi Unit' AND sumber_id = $1
	`, created.IDTransaksi).Scan(&debit, &kredit, &saldo, &sumberJenis, &sumberRef); err != nil {
		t.Fatalf("baca buku kas: %v", err)
	}
	if debit != 750_000 || kredit != 0 {
		t.Fatalf("buku kas pemasukan salah: debit=%d kredit=%d", debit, kredit)
	}
	if saldo != 750_000 || sumberRef != created.NoReferensi {
		t.Fatalf("buku kas saldo/referensi salah: saldo=%d ref=%q", saldo, sumberRef)
	}

	// Replay key sama + payload sama → respons tersimpan, tanpa baris baru.
	replay, err := svc.CreateTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		key, HashIdempotentRequest(body), models.UnitUsahaCreateTransaksiInput{
			Jenis: "Pemasukan", IDKategori: 1, Nominal: 750_000,
			TanggalTransaksi: "2026-01-10", Metode: "Transfer",
			Deskripsi: "Penjualan mingguan",
		})
	if err != nil {
		t.Fatalf("CreateTransaksi replay: %v", err)
	}
	if !replay.Replayed || replay.StatusCode != 201 {
		t.Fatalf("replay = %+v, want Replayed 201", replay)
	}
	if got := unitUsahaTestCount(t, pool,
		`SELECT COUNT(*) FROM buku_kas WHERE id_unit_kerja = $1`, tenant.UnitA); got != kasSebelum+1 {
		t.Fatalf("replay menambah buku kas: %d", got)
	}

	// Key sama + payload beda → 422 IDEMPOTENCY_KEY_REUSED.
	reused, err := svc.CreateTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		key, HashIdempotentRequest([]byte(`{"nominal":999}`)),
		models.UnitUsahaCreateTransaksiInput{
			Jenis: "Pemasukan", IDKategori: 1, Nominal: 999,
			TanggalTransaksi: "2026-01-10", Metode: "Tunai", Deskripsi: "Beda",
		})
	if err != nil {
		t.Fatalf("CreateTransaksi payload beda: %v", err)
	}
	if reused.StatusCode != 422 || !strings.Contains(string(reused.Body), "IDEMPOTENCY_KEY_REUSED") {
		t.Fatalf("payload beda = %d %s, want 422 IDEMPOTENCY_KEY_REUSED", reused.StatusCode, reused.Body)
	}

	// Key masih in_progress → 409 REQUEST_IN_PROGRESS + Retry-After.
	keyInProgress := "uu-acc23-inprogress-0001"
	hashInProgress := HashIdempotentRequest([]byte(`{"nominal":5}`))
	if _, err := pool.Exec(ctx, `
		INSERT INTO idempotency_key (id_koperasi, kunci, request_hash, status, dibuat_pada, kedaluwarsa)
		VALUES ($1, $2, $3, 'in_progress', NOW(), NOW() + INTERVAL '30 days')
	`, tenant.KoperasiA, keyInProgress, hashInProgress); err != nil {
		t.Fatalf("seed idempotency in_progress: %v", err)
	}
	inProgress, err := svc.CreateTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		keyInProgress, hashInProgress, models.UnitUsahaCreateTransaksiInput{
			Jenis: "Pemasukan", IDKategori: 1, Nominal: 5,
			TanggalTransaksi: "2026-01-10", Metode: "Tunai", Deskripsi: "Progress",
		})
	if err != nil {
		t.Fatalf("CreateTransaksi in progress: %v", err)
	}
	if inProgress.StatusCode != 409 || !inProgress.RetryAfter ||
		!strings.Contains(string(inProgress.Body), "REQUEST_IN_PROGRESS") {
		t.Fatalf("in progress = %d retry=%v %s", inProgress.StatusCode, inProgress.RetryAfter, inProgress.Body)
	}

	// Validasi input: nominal nol/negatif, jenis salah, unit nonaktif.
	for _, kasus := range []struct {
		nama string
		in   models.UnitUsahaCreateTransaksiInput
		key  string
	}{
		{"nominal nol", models.UnitUsahaCreateTransaksiInput{
			Jenis: "Pemasukan", IDKategori: 1, Nominal: 0,
			TanggalTransaksi: "2026-01-10", Metode: "Tunai", Deskripsi: "Nol"}, "uu-acc23-nol-0001"},
		{"jenis salah", models.UnitUsahaCreateTransaksiInput{
			Jenis: "Transfer", IDKategori: 1, Nominal: 1000,
			TanggalTransaksi: "2026-01-10", Metode: "Tunai", Deskripsi: "Salah"}, "uu-acc23-jenis-0001"},
	} {
		if _, err := svc.CreateTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
			kasus.key, HashIdempotentRequest([]byte(kasus.nama)), kasus.in); !errors.Is(err, ErrUnitUsahaInvalidInput) {
			t.Fatalf("%s = %v, want ErrUnitUsahaInvalidInput", kasus.nama, err)
		}
	}
	// Klaim idempotency harus dilepas saat validasi gagal agar klien bisa ulang.
	if got := unitUsahaTestCount(t, pool,
		`SELECT COUNT(*) FROM idempotency_key WHERE id_koperasi = $1 AND kunci = 'uu-acc23-nol-0001'`,
		tenant.KoperasiA); got != 0 {
		t.Fatalf("klaim idempotency tidak dilepas setelah gagal validasi")
	}
	// Jenis/kategori tidak cocok → mismatch.
	if _, err := svc.CreateTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		"uu-acc23-mismatch-0001", HashIdempotentRequest([]byte(`{"m":1}`)),
		models.UnitUsahaCreateTransaksiInput{
			Jenis: "Pengeluaran", IDKategori: 1, Nominal: 1000,
			TanggalTransaksi: "2026-01-10", Metode: "Tunai", Deskripsi: "Mismatch",
		}); !errors.Is(err, ErrUnitUsahaKategoriMismatch) {
		t.Fatalf("jenis/kategori tidak cocok = %v, want ErrUnitUsahaKategoriMismatch", err)
	}
	// Unit nonaktif menolak transaksi baru.
	if _, err := svc.CreateTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitNonaktifA,
		"uu-acc23-nonaktif-0001", HashIdempotentRequest([]byte(`{"n":1}`)),
		models.UnitUsahaCreateTransaksiInput{
			Jenis: "Pemasukan", IDKategori: 1, Nominal: 1000,
			TanggalTransaksi: "2026-01-10", Metode: "Tunai", Deskripsi: "Nonaktif",
		}); !errors.Is(err, ErrUnitUsahaInactive) {
		t.Fatalf("unit nonaktif = %v, want ErrUnitUsahaInactive", err)
	}
	// Unit tenant lain → 404.
	if _, err := svc.CreateTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitB,
		"uu-acc23-tenant-0001", HashIdempotentRequest([]byte(`{"t":1}`)),
		models.UnitUsahaCreateTransaksiInput{
			Jenis: "Pemasukan", IDKategori: 1, Nominal: 1000,
			TanggalTransaksi: "2026-01-10", Metode: "Tunai", Deskripsi: "Tenant",
		}); !errors.Is(err, ErrUnitUsahaNotFound) {
		t.Fatalf("unit tenant lain = %v, want ErrUnitUsahaNotFound", err)
	}

	// #13 Detail transaksi; unit lain → 404 TRANSAKSI_NOT_FOUND.
	detail, err := svc.TransaksiDetail(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA, created.IDTransaksi)
	if err != nil {
		t.Fatalf("TransaksiDetail: %v", err)
	}
	if detail.IDTransaksi != created.IDTransaksi || detail.Pembalikan != nil {
		t.Fatalf("detail belum dibalik harus tanpa pembalikan: %+v", detail.Pembalikan)
	}
	if _, err := svc.TransaksiDetail(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitNonaktifA, created.IDTransaksi); !errors.Is(err, ErrUnitUsahaTransaksiNotFound) {
		t.Fatalf("detail unit salah = %v, want ErrUnitUsahaTransaksiNotFound", err)
	}
	byID, err := svc.TransaksiDetailByID(ctx, tenant.PengurusA, tenant.KoperasiA, created.IDTransaksi)
	if err != nil {
		t.Fatalf("TransaksiDetailByID: %v", err)
	}
	if byID.IDTransaksi != created.IDTransaksi {
		t.Fatalf("detail by id salah: %+v", byID)
	}
	if _, err := svc.TransaksiDetailByID(ctx, tenant.PengurusA, tenant.KoperasiA, 999_000); !errors.Is(err, ErrUnitUsahaTransaksiNotFound) {
		t.Fatalf("detail tak dikenal = %v, want ErrUnitUsahaTransaksiNotFound", err)
	}

	// #14 Pembalikan: append-only, transaksi asli tidak diubah nominalnya.
	kasSebelumBalik := unitUsahaTestCount(t, pool,
		`SELECT COUNT(*) FROM buku_kas WHERE id_unit_kerja = $1`, tenant.UnitA)
	balik, err := svc.ReverseTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		created.IDTransaksi, "uu-acc23-balik-0001", HashIdempotentRequest([]byte(`{"alasan":"Nominal salah"}`)),
		models.UnitUsahaReverseInput{Alasan: "Nominal salah"})
	if err != nil {
		t.Fatalf("ReverseTransaksi: %v", err)
	}
	if balik.StatusCode != 201 {
		t.Fatalf("pembalikan status = %d, want 201", balik.StatusCode)
	}
	var reversal models.UnitUsahaTransaksiDetail
	if err := json.Unmarshal(balik.Body, &struct {
		Data *models.UnitUsahaTransaksiDetail `json:"data"`
	}{Data: &reversal}); err != nil {
		t.Fatalf("decode pembalikan: %v", err)
	}
	if reversal.IDTransaksi == created.IDTransaksi {
		t.Fatal("pembalikan harus baris baru, bukan transaksi asal")
	}
	if reversal.Jenis != "Pengeluaran" || reversal.Nominal != 750_000 {
		t.Fatalf("pembalikan harus membalik arah dengan nominal sama: %+v", reversal)
	}
	// Transaksi asal: status Dibalik, nominal TIDAK berubah, masih ada.
	var asalStatus string
	var asalNominal int64
	if err := pool.QueryRow(ctx, `
		SELECT status, nominal FROM transaksi_unit_usaha WHERE id_transaksi = $1`, created.IDTransaksi,
	).Scan(&asalStatus, &asalNominal); err != nil {
		t.Fatalf("baca transaksi asal: %v", err)
	}
	if asalStatus != "Dibalik" || asalNominal != 750_000 {
		t.Fatalf("transaksi asal berubah: status=%q nominal=%d", asalStatus, asalNominal)
	}
	if got := unitUsahaTestCount(t, pool,
		`SELECT COUNT(*) FROM transaksi_unit_usaha WHERE id_transaksi_asal = $1`, created.IDTransaksi); got != 1 {
		t.Fatalf("baris pembalikan tertaut = %d, want 1", got)
	}
	// Buku kas pembalikan menautkan baris kas asal.
	if got := unitUsahaTestCount(t, pool, `
		SELECT COUNT(*) FROM buku_kas bk
		WHERE bk.sumber_jenis = 'Pembalikan' AND bk.sumber_id = $1
		  AND bk.id_sumber_asal = (SELECT id_baris FROM buku_kas
		                            WHERE sumber_jenis = 'Transaksi Unit' AND sumber_id = $2)
	`, reversal.IDTransaksi, created.IDTransaksi); got != 1 {
		t.Fatalf("buku kas pembalikan tidak menautkan kas asal")
	}
	if got := unitUsahaTestCount(t, pool,
		`SELECT COUNT(*) FROM buku_kas WHERE id_unit_kerja = $1`, tenant.UnitA); got != kasSebelumBalik+1 {
		t.Fatalf("pembalikan harus menambah tepat satu baris buku kas, dapat %d", got)
	}

	// Detail setelah dibalik memuat informasi pembalikan.
	afterReverse, err := svc.TransaksiDetail(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA, created.IDTransaksi)
	if err != nil {
		t.Fatalf("TransaksiDetail setelah balik: %v", err)
	}
	if afterReverse.Status != "Dibalik" || afterReverse.Pembalikan == nil {
		t.Fatalf("detail harus memuat pembalikan: %+v", afterReverse)
	}
	if afterReverse.Pembalikan.Alasan != "Nominal salah" || afterReverse.Pembalikan.IDTransaksi == nil ||
		*afterReverse.Pembalikan.IDTransaksi != reversal.IDTransaksi {
		t.Fatalf("info pembalikan salah: %+v", afterReverse.Pembalikan)
	}

	// Pembalikan kedua ditolak.
	if _, err := svc.ReverseTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		created.IDTransaksi, "uu-acc23-balik-0002", HashIdempotentRequest([]byte(`{"alasan":"Lagi"}`)),
		models.UnitUsahaReverseInput{Alasan: "Lagi"}); !errors.Is(err, ErrUnitUsahaAlreadyReversed) {
		t.Fatalf("pembalikan kedua = %v, want ErrUnitUsahaAlreadyReversed", err)
	}
	// Transaksi tak dikenal → 404.
	if _, err := svc.ReverseTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		999_000, "uu-acc23-balik-0003", HashIdempotentRequest([]byte(`{"alasan":"Tak ada"}`)),
		models.UnitUsahaReverseInput{Alasan: "Tak ada"}); !errors.Is(err, ErrUnitUsahaTransaksiNotFound) {
		t.Fatalf("pembalikan tak dikenal = %v, want ErrUnitUsahaTransaksiNotFound", err)
	}
	// Alasan kosong ditolak sebelum menulis.
	if _, err := svc.ReverseTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		created.IDTransaksi, "uu-acc23-balik-0004", HashIdempotentRequest([]byte(`{"alasan":" "}`)),
		models.UnitUsahaReverseInput{Alasan: "  "}); !errors.Is(err, ErrUnitUsahaAlasanRequired) {
		t.Fatalf("alasan kosong = %v, want ErrUnitUsahaAlasanRequired", err)
	}
	// Pengelola (non-pengurus) tidak boleh membalik.
	if _, err := pool.Exec(ctx, `
		INSERT INTO pengelola (id_koperasi, id_individu, id_unit_kerja, nip,
			posisi_fungsional, tanggal_masuk_kerja, status)
		VALUES ($1, $2, $3, $4, 'Kasir', '2024-01-01', 'Aktif')
	`, tenant.KoperasiA, tenant.IndividuIDs[1], tenant.UnitA,
		fmt.Sprintf("NIP-UU-PENGELOLA-%d", tenant.KoperasiA)); err != nil {
		t.Fatalf("seed pengelola: %v", err)
	}
	if _, err := svc.ReverseTransaksi(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, tenant.UnitA,
		created.IDTransaksi, "uu-acc23-balik-0005", HashIdempotentRequest([]byte(`{"alasan":"Coba"}`)),
		models.UnitUsahaReverseInput{Alasan: "Coba"}); !errors.Is(err, ErrUnitUsahaForbidden) {
		t.Fatalf("pembalikan oleh non-pengurus = %v, want ErrUnitUsahaForbidden", err)
	}
}

// TestUnitUsahaAC24DanaRingkasanReconciliation (AC24): #15 hanya Pengurus
// dengan dana_koperasi.view, bentuk lengkap, dan rekonsiliasi integer-only
// tanpa penghitungan ganda atas perpindahan internal.
func TestUnitUsahaAC24DanaRingkasanReconciliation(t *testing.T) {
	pool := unitUsahaTestPool(t)
	tenant, cleanup := seedUnitUsahaTenant(t, pool)
	defer cleanup()

	svc := unitUsahaTestService(pool)
	ctx := context.Background()

	// Fixture simpanan anggota: Pokok + Wajib + Sukarela.
	for i, row := range []struct {
		jenis   string
		nominal int64
		saldo   *int64
	}{
		{"Pokok", 500_000, nil},
		{"Wajib", 120_000, nil},
		{"Sukarela", 380_000, unitUsahaTestInt64Ptr(380_000)},
	} {
		ref := fmt.Sprintf("UU-SIMP-%d-%d", tenant.KoperasiA, i)
		if _, err := pool.Exec(ctx, `
			INSERT INTO transaksi_simpanan (no_referensi, id_anggota, jenis_simpanan,
				nominal, tanggal_bayar, metode, dicatat_oleh, saldo_sebelum, saldo_sesudah,
				idempotency_key)
			VALUES ($1, $2, $3, $4, '2026-02-01', 'Tunai', $5, $6, $6, $1)
		`, ref, tenant.AnggotaA, row.jenis, row.nominal, tenant.PengurusA, row.saldo); err != nil {
			t.Fatalf("seed transaksi_simpanan %s: %v", row.jenis, err)
		}
	}

	// Fixture dana unit: satu unit bersaldo positif, satu unit kedua dengan
	// pengeluaran (unit dibuat lewat service — transaksi hanya diterima unit
	// aktif, dan dana dihitung dari seluruh buku kas unit).
	unitDua, err := svc.Create(ctx, tenant.PengurusA, tenant.KoperasiA, models.UnitUsahaCreateInput{
		NamaUnit:   "Unit Dana Kedua",
		JenisUtama: "PEMASARAN",
	})
	if err != nil {
		t.Fatalf("Create unit kedua: %v", err)
	}
	for i, row := range []struct {
		unit  int
		jenis string
		nom   int64
	}{
		{tenant.UnitA, "Pemasukan", 900_000},
		{unitDua.IDUnitUsaha, "Pemasukan", 200_000},
		{unitDua.IDUnitUsaha, "Pengeluaran", 150_000},
	} {
		key := fmt.Sprintf("uu-acc24-unit-%d", i)
		if _, err := svc.CreateTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, row.unit,
			key, HashIdempotentRequest([]byte(key)), models.UnitUsahaCreateTransaksiInput{
				Jenis:            row.jenis,
				IDKategori:       map[bool]int{true: 1, false: 5}[row.jenis == "Pemasukan"],
				Nominal:          row.nom,
				TanggalTransaksi: "2026-03-05",
				Metode:           "Tunai",
				Deskripsi:        "Dana unit " + key,
			}); err != nil {
			t.Fatalf("seed transaksi unit %s: %v", key, err)
		}
	}

	dana, err := svc.DanaRingkasan(ctx, tenant.PengurusA, tenant.KoperasiA, unitUsahaTestStrPtr("2026-12-31"))
	if err != nil {
		t.Fatalf("DanaRingkasan: %v", err)
	}

	// Bentuk respons kontrak #15.
	if dana.MataUang != "IDR" {
		t.Fatalf("mata_uang = %q, want IDR", dana.MataUang)
	}
	if dana.VersiPerhitungan != DanaKoperasiVersion {
		t.Fatalf("versi_perhitungan = %q, want %q", dana.VersiPerhitungan, DanaKoperasiVersion)
	}
	if !strings.HasPrefix(dana.AsOf, "2026-12-31T") {
		t.Fatalf("as_of harus pada tanggal yang diminta: %q", dana.AsOf)
	}

	// Komponen simpanan: total = pokok + wajib + sukarela.
	if dana.TotalSimpananAnggota.Pokok != 500_000 ||
		dana.TotalSimpananAnggota.Wajib != 120_000 ||
		dana.TotalSimpananAnggota.Sukarela != 380_000 {
		t.Fatalf("komponen simpanan salah: %+v", dana.TotalSimpananAnggota)
	}
	if dana.TotalSimpananAnggota.Total != 1_000_000 {
		t.Fatalf("total simpanan = %d, want 1000000", dana.TotalSimpananAnggota.Total)
	}

	// Dana operasional unit dihitung per unit dari buku kas: 900000 + (200000 - 150000).
	if dana.DanaOperasionalUnit.Total != 950_000 {
		t.Fatalf("total dana unit = %d, want 950000", dana.DanaOperasionalUnit.Total)
	}
	var jumlahPerUnit int64
	saldoUnitA := int64(-1)
	for _, item := range dana.DanaOperasionalUnit.PerUnit {
		jumlahPerUnit += item.Saldo
		if item.IDUnitUsaha == tenant.UnitA {
			saldoUnitA = item.Saldo
		}
	}
	if saldoUnitA != 900_000 {
		t.Fatalf("saldo Unit A = %d, want 900000", saldoUnitA)
	}
	if jumlahPerUnit != dana.DanaOperasionalUnit.Total {
		t.Fatalf("per_unit tidak konsisten dengan total: %d vs %d",
			jumlahPerUnit, dana.DanaOperasionalUnit.Total)
	}

	// Rekonsiliasi integer-only: total = simpanan + unit - eliminasi.
	harapan := dana.TotalSimpananAnggota.Total + dana.DanaOperasionalUnit.Total - dana.EliminasiInternal
	if dana.TotalDanaKoperasi != harapan {
		t.Fatalf("rekonsiliasi gagal: total=%d want=%d", dana.TotalDanaKoperasi, harapan)
	}
	if dana.TotalDanaKoperasi != 1_950_000 {
		t.Fatalf("total dana koperasi = %d, want 1950000", dana.TotalDanaKoperasi)
	}

	// Tidak ada penghitungan ganda: perpindahan internal tidak pernah tercatat
	// sebagai baris buku kas unit bersumber simpanan.
	if got := unitUsahaTestCount(t, pool,
		`SELECT COUNT(*) FROM buku_kas WHERE id_koperasi = $1 AND sumber_jenis IN ('Simpanan','Penarikan')`,
		tenant.KoperasiA); got != 0 {
		t.Fatalf("ada %d baris buku kas bersumber simpanan (potensi dobel)", got)
	}
	// Kategori simpanan memang tidak dapat dipakai transaksi unit, sehingga
	// tidak ada jalur dobel pada skema saat ini.
	if got := unitUsahaTestCount(t, pool,
		`SELECT COUNT(*) FROM kategori_transaksi_unit WHERE khusus_simpanan = TRUE AND status = 'Aktif'`); got == 0 {
		t.Fatal("fixture kategori simpanan tidak ada; asersi anti-dobel tidak bermakna")
	}

	// as_of membatasi perhitungan: sebelum tanggal transaksi → 0.
	awal, err := svc.DanaRingkasan(ctx, tenant.PengurusA, tenant.KoperasiA, unitUsahaTestStrPtr("2026-01-01"))
	if err != nil {
		t.Fatalf("DanaRingkasan(as_of awal): %v", err)
	}
	if awal.TotalSimpananAnggota.Total != 0 || awal.TotalDanaKoperasi != 0 {
		t.Fatalf("as_of awal harus 0, dapat %+v", awal)
	}

	// Format as_of tidak sah → 400.
	if _, err := svc.DanaRingkasan(ctx, tenant.PengurusA, tenant.KoperasiA,
		unitUsahaTestStrPtr("31-12-2026")); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Fatalf("as_of tidak sah = %v, want ErrUnitUsahaInvalidInput", err)
	}
	// Hanya Pengurus: anggota biasa ditolak.
	if _, err := svc.DanaRingkasan(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, nil); !errors.Is(err, ErrUnitUsahaForbidden) {
		t.Fatalf("DanaRingkasan non-pengurus = %v, want ErrUnitUsahaForbidden", err)
	}
	// Tenant asing: otorisasi didahulukan sehingga tidak membocorkan keberadaan
	// koperasi lain.
	if _, err := svc.DanaRingkasan(ctx, tenant.PengurusA, tenant.KoperasiB, nil); !errors.Is(err, ErrUnitUsahaForbidden) {
		t.Fatalf("DanaRingkasan tenant asing = %v, want ErrUnitUsahaForbidden", err)
	}
}

// TestUnitUsahaAC21AC23TenantIsolation (AC21/AC23): unit dan ledger diturunkan
// dari sesi; path/parameter tidak pernah menjadi bukti kewenangan.
func TestUnitUsahaAC21AC23TenantIsolation(t *testing.T) {
	pool := unitUsahaTestPool(t)
	tenant, cleanup := seedUnitUsahaTenant(t, pool)
	defer cleanup()

	svc := unitUsahaTestService(pool)
	ctx := context.Background()

	// Daftar koperasi A tidak pernah memuat unit koperasi B.
	items, total, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA, nil, nil, nil, 1, 100)
	if err != nil {
		t.Fatalf("List A: %v", err)
	}
	for _, item := range items {
		if item.IDUnitUsaha == tenant.UnitB {
			t.Fatal("daftar koperasi A memuat unit koperasi B")
		}
	}
	if total != 2 {
		t.Fatalf("total unit A = %d, want 2", total)
	}

	// Detail/ringkasan/ledger unit tenant lain → 404.
	if _, err := svc.Detail(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitB); !errors.Is(err, ErrUnitUsahaNotFound) {
		t.Fatalf("Detail unit B = %v, want ErrUnitUsahaNotFound", err)
	}
	if _, err := svc.Ringkasan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitB, nil, nil); !errors.Is(err, ErrUnitUsahaNotFound) {
		t.Fatalf("Ringkasan unit B = %v, want ErrUnitUsahaNotFound", err)
	}
	if _, _, err := svc.ListUnitTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitB,
		models.UnitUsahaTransaksiFilter{Limit: 20}); !errors.Is(err, ErrUnitUsahaNotFound) {
		t.Fatalf("ledger unit B = %v, want ErrUnitUsahaNotFound", err)
	}

	// Transaksi di koperasi A tidak terlihat dari koperasi B.
	result, err := svc.CreateTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		"uu-iso-masuk-0001", HashIdempotentRequest([]byte(`{"i":1}`)),
		models.UnitUsahaCreateTransaksiInput{
			Jenis: "Pemasukan", IDKategori: 1, Nominal: 100_000,
			TanggalTransaksi: "2026-04-01", Metode: "Tunai", Deskripsi: "Isolasi",
		})
	if err != nil {
		t.Fatalf("CreateTransaksi: %v", err)
	}
	var dibuat models.UnitUsahaTransaksiDetail
	if err := json.Unmarshal(result.Body, &struct {
		Data *models.UnitUsahaTransaksiDetail `json:"data"`
	}{Data: &dibuat}); err != nil {
		t.Fatalf("decode: %v", err)
	}
	// Detail transaksi di koperasi lain: otorisasi didahulukan sebelum
	// pengungkapan, sehingga aktor A ditolak (bukan bocor lewat 404).
	if _, err := svc.TransaksiDetailByID(ctx, tenant.PengurusA, tenant.KoperasiB, dibuat.IDTransaksi); !errors.Is(err, ErrUnitUsahaForbidden) {
		t.Fatalf("detail transaksi lintas tenant = %v, want ErrUnitUsahaForbidden", err)
	}
	// Terhadap koperasi yang sama, id transaksi di luar scope tetap 404.
	if _, err := svc.TransaksiDetailByID(ctx, tenant.PengurusA, tenant.KoperasiA, 999_000); !errors.Is(err, ErrUnitUsahaTransaksiNotFound) {
		t.Fatalf("detail transaksi tak dikenal = %v, want ErrUnitUsahaTransaksiNotFound", err)
	}

	// Ledger lintas unit hanya untuk Pengurus.
	rows, total, err := svc.ListAllTransaksi(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.UnitUsahaTransaksiFilter{Limit: 20})
	if err != nil {
		t.Fatalf("ListAllTransaksi: %v", err)
	}
	if total != 1 || len(rows) != 1 || rows[0].IDTransaksi != dibuat.IDTransaksi {
		t.Fatalf("ledger lintas unit salah: total=%d rows=%+v", total, rows)
	}
	for _, row := range rows {
		if row.Unit.IDUnitUsaha == tenant.UnitB {
			t.Fatal("ledger memuat unit tenant lain")
		}
	}
}
