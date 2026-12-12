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

// Harness integrasi modul pengurus-keanggotaan (docs/api/06 + 07-usulan-pengelola).
//
// Yang diuji di sini adalah aturan bisnis yang tidak bisa dibuktikan tanpa
// database: nomor anggota yang digenerate server-side, transisi status
// pendaftaran, full-replace konfigurasi, dan isolasi tenant.
const pengurusTestDBEnv = "PENGURUS_TEST_DATABASE_URL"

func pengurusTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv(pengurusTestDBEnv)
	if dsn == "" {
		dsn = os.Getenv(scopeTestDBEnv)
	}
	if dsn == "" {
		dsn = os.Getenv(notifikasiTestDBEnv)
	}
	if dsn == "" {
		t.Skipf("%s tidak diset; uji integrasi pengurus dilewati", pengurusTestDBEnv)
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

// pengurusTestTenant — dua koperasi: A dengan pengurus ber-permission dan
// pendaftar, B sebagai tenant asing untuk uji isolasi.
type pengurusTestTenant struct {
	KoperasiA, KoperasiB int
	PengurusA            int // user pengurus A (punya anggota.update)
	PendaftarA           int // user pemilik pendaftaran di A
	AnggotaA             int // anggota aktif A untuk uji jabatan/peran
	KaryawanA            int
	JenisA, JenisB       int
	UnitA                int
	PeranA, PeranB       int
	IndividuIDs          []int
	AnggotaIDs           []int
}

func pengurusTestService(pool *pgxpool.Pool) *PengurusService {
	return NewPengurusService(pool, repositories.NewPengurusRepository(pool),
		NewPermissionService(repositories.NewPermissionRepository(pool), nil), NewAuditService(pool))
}

func seedPengurusTenant(t *testing.T, pool *pgxpool.Pool) (pengurusTestTenant, func()) {
	t.Helper()
	ctx := context.Background()

	base := time.Now().UnixNano() % 600_000
	tenant := pengurusTestTenant{
		KoperasiA:   int(610_000 + base*2),
		KoperasiB:   int(610_000 + base*2 + 1),
		PengurusA:   int(620_000 + base*3),
		PendaftarA:  int(620_000 + base*3 + 1),
		AnggotaA:    int(620_000 + base*3 + 2),
		KaryawanA:   int(670_000 + base),
		JenisA:      int(640_000 + base*2),
		JenisB:      int(640_000 + base*2 + 1),
		UnitA:       int(650_000 + base),
		IndividuIDs: []int{int(630_000 + base*4), int(630_000 + base*4 + 1), int(630_000 + base*4 + 2), int(630_000 + base*4 + 3)},
	}
	cleanup := func() { cleanupPengurusTenant(pool, tenant) }
	cleanup()

	for _, id := range []int{tenant.KoperasiA, tenant.KoperasiB} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO koperasi (id_koperasi, nama_koperasi, bentuk, jenis,
				nomor_induk_koperasi, no_badan_hukum, npwp, tanggal_pendirian,
				kota, kecamatan, desa, rt_rw, nomor_telpon, email, status)
			VALUES ($1::int, 'Koperasi Pengurus ' || $1::text, 'Primer', 'Serba Usaha',
				'NIK-PG-' || $1::text, 'AHU-PG-' || $1::text, 'NPWP-PG-' || $1::text,
				'2020-01-01', 'Kota Uji', 'Kec Uji', 'Desa Uji', '000/000',
				'0000000000', 'pg-' || $1::text || '@example.test', 'Aktif')
		`, id); err != nil {
			t.Fatalf("seed koperasi %d: %v", id, err)
		}
	}

	users := []struct {
		idUser int
		label  string
	}{
		{tenant.PengurusA, "pengurus"},
		{tenant.PendaftarA, "pendaftar"},
		{tenant.AnggotaA, "anggota"},
	}
	for i, row := range users {
		if _, err := pool.Exec(ctx, `
			INSERT INTO individu (id_individu, nama_depan, nama_belakang, nik,
				tempat_lahir, tanggal_lahir, jenis_kelamin, kota, kecamatan, desa, rt_rw)
			VALUES ($1::int, 'Uji', $2, lpad($1::text, 16, '6'),
				'Kota Uji', '1990-01-01', 'L', 'Kota Uji', 'Kec Uji', 'Desa Uji', '001/002')
		`, tenant.IndividuIDs[i], row.label); err != nil {
			t.Fatalf("seed individu %d: %v", tenant.IndividuIDs[i], err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO individu_telepon (id_individu, no_telepon)
			VALUES ($1::int, '0812345678' || $2::text)
		`, tenant.IndividuIDs[i], fmt.Sprintf("%d", i)); err != nil {
			t.Fatalf("seed telepon %d: %v", tenant.IndividuIDs[i], err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO users (id_user, id_individu, email, password,
				email_terverifikasi, status)
			VALUES ($1::int, $2::int, $3, 'x', TRUE, 'Aktif')
		`, row.idUser, tenant.IndividuIDs[i],
			fmt.Sprintf("%s-%d@example.test", row.label, base)); err != nil {
			t.Fatalf("seed user %d: %v", row.idUser, err)
		}
	}

	for _, row := range []struct {
		id, koperasi int
		nama         string
	}{
		{tenant.JenisA, tenant.KoperasiA, "Anggota Penuh Uji"},
		{tenant.JenisB, tenant.KoperasiB, "Anggota B Uji"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO jenis_anggota (id_jenis_anggota, id_koperasi, nama_jenis, urutan, status)
			VALUES ($1::int, $2::int, $3, 1, 'Aktif')
		`, row.id, row.koperasi, row.nama); err != nil {
			t.Fatalf("seed jenis anggota %d: %v", row.id, err)
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO unit_kerja (id_unit_kerja, id_koperasi, nama_unit, jenis, status)
		VALUES ($1::int, $2::int, 'Unit Pengurus', 'Toko', 'Aktif')
	`, tenant.UnitA, tenant.KoperasiA); err != nil {
		t.Fatalf("seed unit: %v", err)
	}

	// Struktural Ketua (id_jabatan 1) untuk koperasi A, lalu pengurus A
	// didaftarkan sebagai anggota + jabatan aktif.
	if _, err := pool.Exec(ctx, `
		INSERT INTO struktural (id_koperasi, id_jabatan, urutan, status)
		VALUES ($1::int, 1, 1, 'Aktif')
	`, tenant.KoperasiA); err != nil {
		t.Fatalf("seed struktural: %v", err)
	}

	for _, row := range []struct {
		individu int
		no       string
	}{
		{tenant.IndividuIDs[0], "PG-PENGURUS"},
		{tenant.IndividuIDs[2], "PG-ANGGOTA"},
	} {
		var idAnggota int
		if err := pool.QueryRow(ctx, `
			INSERT INTO anggota (id_koperasi, id_individu, id_jenis_anggota, id_unit_kerja,
				no_anggota, tanggal_masuk, status_keanggotaan)
			VALUES ($1::int, $2::int, $3::int, $4::int, $5, '2024-01-01', 'Aktif')
			RETURNING id_anggota
		`, tenant.KoperasiA, row.individu, tenant.JenisA, tenant.UnitA, row.no).Scan(&idAnggota); err != nil {
			t.Fatalf("seed anggota %s: %v", row.no, err)
		}
		tenant.AnggotaIDs = append(tenant.AnggotaIDs, idAnggota)
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO jabatan_anggota (id_anggota, id_jabatan, periode_mulai,
			periode_selesai, no_sk, tanggal_sk, status)
		VALUES ($1::int, 1, '2024-01-01', NULL, $2, '2024-01-01', 'Aktif')
	`, tenant.AnggotaIDs[0], fmt.Sprintf("SK-PG-%d", tenant.KoperasiA)); err != nil {
		t.Fatalf("seed jabatan pengurus: %v", err)
	}

	// Permission `anggota.update` untuk jabatan Ketua koperasi A.
	if _, err := pool.Exec(ctx, `
		INSERT INTO hak_akses_jabatan (id_koperasi, id_jabatan, kode_permission,
			ditetapkan_oleh, tanggal_ditetapkan)
		VALUES ($1::int, 1, 'anggota.update', $2::int, CURRENT_DATE)
	`, tenant.KoperasiA, tenant.PengurusA); err != nil {
		t.Fatalf("seed hak akses: %v", err)
	}

	// Peran katalog untuk uji #20/#21.
	for _, row := range []struct {
		id     int
		nama   string
		urutan int
	}{
		{int(660_000 + base*2), "Penanggung Jawab Unit", 1},
		{int(660_000 + base*2 + 1), "Anggota Aktif", 2},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO peran (id_peran, id_koperasi, nama_peran, urutan, status)
			VALUES ($1::int, $2::int, $3, $4::int, 'Aktif')
		`, row.id, tenant.KoperasiA, row.nama, row.urutan); err != nil {
			t.Fatalf("seed peran %d: %v", row.id, err)
		}
	}
	tenant.PeranA = int(660_000 + base*2)
	tenant.PeranB = int(660_000 + base*2 + 1)

	return tenant, cleanup
}

func cleanupPengurusTenant(pool *pgxpool.Pool, tenant pengurusTestTenant) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	koperasiIDs := []int{tenant.KoperasiA, tenant.KoperasiB}
	userIDs := []int{tenant.PengurusA, tenant.PendaftarA, tenant.AnggotaA}

	queries := []string{
		// Notifikasi & outbox lebih dulu karena FK ke users/koperasi.
		fmt.Sprintf(`DELETE FROM notifikasi WHERE id_koperasi IN (%d, %d) OR id_user IN (%d, %d, %d)`,
			koperasiIDs[0], koperasiIDs[1], userIDs[0], userIDs[1], userIDs[2]),
		fmt.Sprintf(`DELETE FROM notification_outbox WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		// Dokumen & pendaftaran.
		fmt.Sprintf(`DELETE FROM dokumen WHERE id_individu IN (SELECT id_individu FROM individu WHERE id_individu >= %d AND id_individu <= %d)`,
			tenant.IndividuIDs[0], tenant.IndividuIDs[3]),
		fmt.Sprintf(`DELETE FROM dokumen WHERE id_pendaftaran IN (SELECT id_pendaftaran FROM pendaftaran_anggota WHERE id_individu IN (%d, %d, %d, %d))`,
			tenant.IndividuIDs[0], tenant.IndividuIDs[1], tenant.IndividuIDs[2], tenant.IndividuIDs[3]),
		fmt.Sprintf(`DELETE FROM pendaftaran_anggota WHERE id_individu IN (%d, %d, %d, %d)`,
			tenant.IndividuIDs[0], tenant.IndividuIDs[1], tenant.IndividuIDs[2], tenant.IndividuIDs[3]),
		fmt.Sprintf(`DELETE FROM konfigurasi_pendaftaran WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM syarat_berkas_pendaftaran WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		// Struktur & keanggotaan.
		fmt.Sprintf(`DELETE FROM riwayat_peran_anggota WHERE id_anggota IN (SELECT id_anggota FROM anggota WHERE id_koperasi IN (%d, %d))`,
			koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM hak_akses_pengelola WHERE id_karyawan = %d`, tenant.KaryawanA),
		fmt.Sprintf(`DELETE FROM pengelola WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM hak_akses_jabatan WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM jabatan_anggota WHERE id_anggota IN (SELECT id_anggota FROM anggota WHERE id_koperasi IN (%d, %d))`,
			koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM anggota WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM struktural WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM unit_kerja WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM jenis_anggota WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM peran WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		// Sisa tabel yang menahan FK koperasi.
		fmt.Sprintf(`DELETE FROM ketentuan_pengunduran_diri WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM konfigurasi_simpanan WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM nominal_simpanan_periode WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM riwayat_konfigurasi_simpanan WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM idempotency_key WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
	}
	for _, q := range queries {
		_, _ = pool.Exec(ctx, q)
	}

	for _, id := range userIDs {
		_, _ = pool.Exec(ctx, fmt.Sprintf(`DELETE FROM users WHERE id_user = %d`, id))
	}
	for _, id := range tenant.IndividuIDs {
		_, _ = pool.Exec(ctx, fmt.Sprintf(`DELETE FROM individu_telepon WHERE id_individu = %d`, id))
		_, _ = pool.Exec(ctx, fmt.Sprintf(`DELETE FROM individu WHERE id_individu = %d`, id))
	}
	_, _ = pool.Exec(ctx, fmt.Sprintf(`DELETE FROM koperasi WHERE id_koperasi IN (%d, %d)`,
		koperasiIDs[0], koperasiIDs[1]))
}

// TestPengurusPositionsFromSession (AC1): posisi diambil dari jabatan aktif
// milik user, dan user tanpa jabatan menerima daftar kosong (bukan error).
func TestPengurusPositionsFromSession(t *testing.T) {
	pool := pengurusTestPool(t)
	tenant, cleanup := seedPengurusTenant(t, pool)
	defer cleanup()

	svc := pengurusTestService(pool)
	ctx := context.Background()

	posisi, err := svc.Positions(ctx, tenant.PengurusA)
	if err != nil {
		t.Fatalf("Positions: %v", err)
	}
	if len(posisi) != 1 {
		t.Fatalf("posisi pengurus = %d, want 1: %+v", len(posisi), posisi)
	}
	if posisi[0].IDKoperasi != tenant.KoperasiA || posisi[0].IDJabatan != 1 {
		t.Fatalf("posisi tidak sesuai: %+v", posisi[0])
	}
	if posisi[0].Jabatan == "" || posisi[0].Koperasi.NamaKoperasi == "" {
		t.Fatalf("posisi harus memuat nama jabatan & koperasi: %+v", posisi[0])
	}

	kosong, err := svc.Positions(ctx, tenant.PendaftarA)
	if err != nil {
		t.Fatalf("Positions(user tanpa jabatan): %v", err)
	}
	if len(kosong) != 0 {
		t.Fatalf("user tanpa jabatan harus menerima daftar kosong, dapat %+v", kosong)
	}
}

// TestRegistrationConfigurationFullReplace (AC3): PUT mengganti seluruh daftar
// syarat dalam satu transaksi — elemen ber-id diperbarui, elemen baru disisipkan,
// elemen yang hilang dihapus, dan `urutan` dinomori ulang 1..n.
func TestRegistrationConfigurationFullReplace(t *testing.T) {
	pool := pengurusTestPool(t)
	tenant, cleanup := seedPengurusTenant(t, pool)
	defer cleanup()

	svc := pengurusTestService(pool)
	ctx := context.Background()

	awal, err := svc.RegistrationConfiguration(ctx, tenant.PengurusA, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("konfigurasi awal: %v", err)
	}
	if awal.Status == "" || awal.SyaratBerkas == nil {
		t.Fatalf("konfigurasi awal harus berstatus & bersyarat array: %+v", awal)
	}

	pertama, err := svc.SaveRegistrationConfiguration(ctx, tenant.PengurusA, tenant.KoperasiA,
		SaveConfigurationInput{
			Status: "Closed",
			SyaratBerkas: []models.SyaratBerkas{
				{NamaBerkas: "KTP", Wajib: true, TipeFile: []string{"jpg", "png", "pdf"}, MaxSizeKB: 2048},
				{NamaBerkas: "KK", Wajib: true, TipeFile: []string{"pdf"}, MaxSizeKB: 4096},
			},
		})
	if err != nil {
		t.Fatalf("simpan konfigurasi pertama: %v", err)
	}
	if pertama.Status != "Closed" || len(pertama.SyaratBerkas) != 2 {
		t.Fatalf("konfigurasi pertama salah: %+v", pertama)
	}
	for i, item := range pertama.SyaratBerkas {
		if item.Urutan != i+1 {
			t.Fatalf("urutan syarat[%d] = %d, want %d", i, item.Urutan, i+1)
		}
	}
	idKTP := pertama.SyaratBerkas[0].IDSyarat
	idKK := pertama.SyaratBerkas[1].IDSyarat

	// Full replace: KTP diubah ukurannya, KK dihapus, NPWP ditambahkan.
	kedua, err := svc.SaveRegistrationConfiguration(ctx, tenant.PengurusA, tenant.KoperasiA,
		SaveConfigurationInput{
			Status: "Open",
			SyaratBerkas: []models.SyaratBerkas{
				{IDSyarat: idKTP, NamaBerkas: "KTP", Wajib: true, TipeFile: []string{"pdf"}, MaxSizeKB: 1024},
				{NamaBerkas: "NPWP", Wajib: false, TipeFile: []string{"pdf"}, MaxSizeKB: 512},
			},
		})
	if err != nil {
		t.Fatalf("simpan konfigurasi kedua: %v", err)
	}
	if kedua.Status != "Open" || len(kedua.SyaratBerkas) != 2 {
		t.Fatalf("konfigurasi kedua salah: %+v", kedua)
	}
	if kedua.SyaratBerkas[0].IDSyarat != idKTP {
		t.Fatal("elemen ber-id harus diperbarui, bukan diganti baris baru")
	}
	if kedua.SyaratBerkas[0].MaxSizeKB != 1024 || len(kedua.SyaratBerkas[0].TipeFile) != 1 {
		t.Fatalf("KTP tidak diperbarui: %+v", kedua.SyaratBerkas[0])
	}
	if kedua.SyaratBerkas[1].NamaBerkas != "NPWP" {
		t.Fatalf("NPWP tidak disisipkan: %+v", kedua.SyaratBerkas[1])
	}
	for _, item := range kedua.SyaratBerkas {
		if item.IDSyarat == idKK {
			t.Fatal("KK seharusnya dihapus oleh full replace")
		}
	}

	// Daftar kosong valid dan menghapus seluruh syarat.
	kosong, err := svc.SaveRegistrationConfiguration(ctx, tenant.PengurusA, tenant.KoperasiA,
		SaveConfigurationInput{Status: "Open", SyaratBerkas: nil})
	if err != nil {
		t.Fatalf("simpan konfigurasi kosong: %v", err)
	}
	if len(kosong.SyaratBerkas) != 0 {
		t.Fatalf("daftar kosong harus menghapus semua syarat, dapat %+v", kosong.SyaratBerkas)
	}

	// Status di luar kontrak ditolak.
	if _, err := svc.SaveRegistrationConfiguration(ctx, tenant.PengurusA, tenant.KoperasiA,
		SaveConfigurationInput{Status: "Draft"}); !errors.Is(err, ErrPengurusInvalidInput) {
		t.Fatalf("status Draft harus ditolak, dapat %v", err)
	}

	// Koperasi lain tidak berwenang walau path menyebut idKoperasi-nya.
	if _, err := svc.SaveRegistrationConfiguration(ctx, tenant.PengurusA, tenant.KoperasiB,
		SaveConfigurationInput{Status: "Open"}); !errors.Is(err, ErrPengurusNoActiveRole) {
		t.Fatalf("lintas tenant harus ditolak, dapat %v", err)
	}
}

// TestRegistrationReviewFlow (AC4/AC5): list berfilter status, transisi
// Diajukan → Ditinjau, setujui membuat anggota sekali saja, tolak wajib alasan.
func TestRegistrationReviewFlow(t *testing.T) {
	pool := pengurusTestPool(t)
	tenant, cleanup := seedPengurusTenant(t, pool)
	defer cleanup()

	svc := pengurusTestService(pool)
	ctx := context.Background()

	var idPendaftaran int
	if err := pool.QueryRow(ctx, `
		INSERT INTO pendaftaran_anggota (id_individu, id_jenis_anggota, no_pendaftaran,
			status, tanggal_submit)
		VALUES ($1::int, $2::int, $3, 'Submitted', CURRENT_TIMESTAMP)
		RETURNING id_pendaftaran
	`, tenant.IndividuIDs[1], tenant.JenisA,
		fmt.Sprintf("REG-%d", tenant.KoperasiA)).Scan(&idPendaftaran); err != nil {
		t.Fatalf("seed pendaftaran: %v", err)
	}

	statusDiajukan := "Diajukan"
	list, total, err := svc.ListRegistrations(ctx, tenant.PengurusA, tenant.KoperasiA,
		&statusDiajukan, nil, 1, 20)
	if err != nil {
		t.Fatalf("ListRegistrations: %v", err)
	}
	if total != 1 || len(list) != 1 {
		t.Fatalf("list Diajukan = %d/%d, want 1/1", len(list), total)
	}
	if list[0].IDPendaftaran != idPendaftaran || list[0].NamaPendaftar == "" ||
		list[0].Email == nil || *list[0].Email == "" {
		t.Fatalf("item list tidak lengkap: %+v", list[0])
	}
	if list[0].Status != "Diajukan" {
		t.Fatalf("status list = %q, want Diajukan", list[0].Status)
	}

	// Status kontrak yang tidak dikenal tidak boleh membocorkan data.
	statusAneh := "Entah"
	aneh, totalAneh, err := svc.ListRegistrations(ctx, tenant.PengurusA, tenant.KoperasiA,
		&statusAneh, nil, 1, 20)
	if err != nil {
		t.Fatalf("ListRegistrations(status aneh): %v", err)
	}
	if totalAneh != 0 || len(aneh) != 0 {
		t.Fatalf("status tak dikenal harus kosong, dapat %d/%d", len(aneh), totalAneh)
	}

	detail, err := svc.RegistrationDetail(ctx, tenant.PengurusA, tenant.KoperasiA, idPendaftaran)
	if err != nil {
		t.Fatalf("RegistrationDetail: %v", err)
	}
	if detail.IDPendaftaran != idPendaftaran {
		t.Fatalf("detail salah: %+v", detail)
	}

	// Setujui sebelum Ditinjau harus 409-style transition error.
	if _, err := svc.ApproveRegistration(ctx, tenant.PengurusA, tenant.KoperasiA,
		idPendaftaran); !errors.Is(err, ErrPengurusTransition) {
		t.Fatalf("setujui dari Diajukan harus ErrPengurusTransition, dapat %v", err)
	}

	if err := svc.MoveRegistrationToReview(ctx, tenant.PengurusA, tenant.KoperasiA,
		idPendaftaran); err != nil {
		t.Fatalf("MoveRegistrationToReview: %v", err)
	}
	// Ulangan transisi yang sama juga harus 409.
	if err := svc.MoveRegistrationToReview(ctx, tenant.PengurusA, tenant.KoperasiA,
		idPendaftaran); !errors.Is(err, ErrPengurusTransition) {
		t.Fatalf("transisi berulang harus gagal, dapat %v", err)
	}

	approval, err := svc.ApproveRegistration(ctx, tenant.PengurusA, tenant.KoperasiA, idPendaftaran)
	if err != nil {
		t.Fatalf("ApproveRegistration: %v", err)
	}
	if approval.IDAnggota <= 0 || approval.NomorAnggota == "" {
		t.Fatalf("approval harus memuat anggota & nomor: %+v", approval)
	}

	var statusAnggota, statusPendaftaran string
	var jumlahAnggota int
	if err := pool.QueryRow(ctx, `
		SELECT a.status_keanggotaan, p.status FROM pendaftaran_anggota p
		JOIN anggota a ON a.id_anggota = p.id_anggota
		WHERE p.id_pendaftaran = $1::int
	`, idPendaftaran).Scan(&statusAnggota, &statusPendaftaran); err != nil {
		t.Fatalf("baca hasil approval: %v", err)
	}
	if statusAnggota != "Aktif" || statusPendaftaran != "Approved" {
		t.Fatalf("hasil approval = %q/%q, want Aktif/Approved", statusAnggota, statusPendaftaran)
	}
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM anggota WHERE id_koperasi = $1::int AND id_individu = $2::int
	`, tenant.KoperasiA, tenant.IndividuIDs[1]).Scan(&jumlahAnggota); err != nil {
		t.Fatalf("hitung anggota: %v", err)
	}
	if jumlahAnggota != 1 {
		t.Fatalf("anggota hasil approval = %d, want 1", jumlahAnggota)
	}

	// Re-approve idempoten: tidak menambah anggota kedua.
	ulang, err := svc.ApproveRegistration(ctx, tenant.PengurusA, tenant.KoperasiA, idPendaftaran)
	if err != nil {
		t.Fatalf("re-approve: %v", err)
	}
	if ulang.IDAnggota != approval.IDAnggota {
		t.Fatalf("re-approve mengembalikan anggota lain: %d vs %d", ulang.IDAnggota, approval.IDAnggota)
	}
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM anggota WHERE id_koperasi = $1::int AND id_individu = $2::int
	`, tenant.KoperasiA, tenant.IndividuIDs[1]).Scan(&jumlahAnggota); err != nil {
		t.Fatalf("hitung anggota ulang: %v", err)
	}
	if jumlahAnggota != 1 {
		t.Fatalf("re-approve membuat anggota ganda: %d", jumlahAnggota)
	}

	// Tolak tanpa alasan ditolak sebelum menyentuh DB.
	if err := svc.RejectRegistration(ctx, tenant.PengurusA, tenant.KoperasiA,
		idPendaftaran, "   "); !errors.Is(err, ErrPengurusAlasanRequired) {
		t.Fatalf("tolak tanpa alasan harus ErrPengurusAlasanRequired, dapat %v", err)
	}

	// Pendaftaran milik koperasi lain = not found (bukan data).
	if _, err := svc.RegistrationDetail(ctx, tenant.PengurusA, tenant.KoperasiB,
		idPendaftaran); !errors.Is(err, ErrPengurusNoActiveRole) {
		t.Fatalf("detail lintas tenant harus ditolak, dapat %v", err)
	}
}

// TestRejectRegistrationWritesReason (AC5): penolakan menyimpan alasan ke
// catatan_pengurus dan menandai status Ditolak.
func TestRejectRegistrationWritesReason(t *testing.T) {
	pool := pengurusTestPool(t)
	tenant, cleanup := seedPengurusTenant(t, pool)
	defer cleanup()

	svc := pengurusTestService(pool)
	ctx := context.Background()

	var idPendaftaran int
	if err := pool.QueryRow(ctx, `
		INSERT INTO pendaftaran_anggota (id_individu, id_jenis_anggota, no_pendaftaran,
			status, tanggal_submit)
		VALUES ($1::int, $2::int, $3, 'In_Review', CURRENT_TIMESTAMP)
		RETURNING id_pendaftaran
	`, tenant.IndividuIDs[1], tenant.JenisA,
		fmt.Sprintf("REG-REJ-%d", tenant.KoperasiA)).Scan(&idPendaftaran); err != nil {
		t.Fatalf("seed pendaftaran: %v", err)
	}

	if err := svc.RejectRegistration(ctx, tenant.PengurusA, tenant.KoperasiA,
		idPendaftaran, "Berkas KK tidak terbaca"); err != nil {
		t.Fatalf("RejectRegistration: %v", err)
	}

	var status string
	var catatan *string
	if err := pool.QueryRow(ctx, `
		SELECT status, catatan_pengurus FROM pendaftaran_anggota WHERE id_pendaftaran = $1::int
	`, idPendaftaran).Scan(&status, &catatan); err != nil {
		t.Fatalf("baca hasil penolakan: %v", err)
	}
	if status != "Rejected" {
		t.Fatalf("status = %q, want Rejected", status)
	}
	if catatan == nil || *catatan != "Berkas KK tidak terbaca" {
		t.Fatalf("catatan_pengurus = %v, want alasan penolakan", catatan)
	}

	// Menolak pendaftaran yang sudah ditolak = transisi tidak valid.
	if err := svc.RejectRegistration(ctx, tenant.PengurusA, tenant.KoperasiA,
		idPendaftaran, "lagi"); !errors.Is(err, ErrPengurusTransition) {
		t.Fatalf("tolak ulang harus ErrPengurusTransition, dapat %v", err)
	}
}

// TestBukuAnggotaListAndUpdate (AC7): list berpaginasi dengan meta, dan aturan
// tanggal keluar / unit ditegakkan server-side.
func TestBukuAnggotaListAndUpdate(t *testing.T) {
	pool := pengurusTestPool(t)
	tenant, cleanup := seedPengurusTenant(t, pool)
	defer cleanup()

	svc := pengurusTestService(pool)
	ctx := context.Background()

	items, total, err := svc.ListMembers(ctx, tenant.PengurusA, tenant.KoperasiA,
		MemberListFilters{Page: 1, Limit: 20})
	if err != nil {
		t.Fatalf("ListMembers: %v", err)
	}
	if total != 2 || len(items) != 2 {
		t.Fatalf("list anggota = %d/%d, want 2/2", len(items), total)
	}
	for _, item := range items {
		if item.NIK == "" || item.NIK == "3201234567890001" {
			t.Fatalf("NIK harus ter-mask: %+v", item)
		}
	}

	// Filter jenis anggota.
	jenisLain := tenant.JenisB
	kosong, totalKosong, err := svc.ListMembers(ctx, tenant.PengurusA, tenant.KoperasiA,
		MemberListFilters{JenisID: &jenisLain, Page: 1, Limit: 20})
	if err != nil {
		t.Fatalf("ListMembers(jenis lain): %v", err)
	}
	if totalKosong != 0 || len(kosong) != 0 {
		t.Fatalf("jenis anggota koperasi lain harus kosong, dapat %d/%d", len(kosong), totalKosong)
	}

	target := tenant.AnggotaIDs[1]

	// Status Keluar tanpa tanggal_keluar ditolak.
	keluar := "Keluar"
	if _, err := svc.UpdateMember(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		nil, nil, &keluar, nil, nil, false, nil, false); !errors.Is(err, ErrPengurusKeluarDate) {
		t.Fatalf("Keluar tanpa tanggal harus ErrPengurusKeluarDate, dapat %v", err)
	}

	// tanggal_keluar sebelum tanggal_masuk ditolak.
	sebelum := time.Date(2000, 1, 1, 0, 0, 0, 0, time.UTC)
	if _, err := svc.UpdateMember(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		nil, nil, &keluar, nil, &sebelum, true, nil, false); !errors.Is(err, ErrPengurusKeluarDate) {
		t.Fatalf("tanggal keluar sebelum masuk harus ditolak, dapat %v", err)
	}

	// Unit null (eksplisit) diizinkan.
	sesudah := time.Date(2026, 1, 15, 0, 0, 0, 0, time.UTC)
	detail, err := svc.UpdateMember(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		nil, nil, &keluar, nil, &sesudah, true, nil, true)
	if err != nil {
		t.Fatalf("UpdateMember(Keluar, unit null): %v", err)
	}
	if detail.StatusKeanggotaan != "Keluar" {
		t.Fatalf("status = %q, want Keluar", detail.StatusKeanggotaan)
	}
	if detail.NamaUnit != nil {
		t.Fatalf("unit harus kosong setelah di-null, dapat %v", detail.NamaUnit)
	}

	// Nomor anggota duplikat → konflik, bukan 500.
	duplikat := "PG-PENGURUS"
	if _, err := svc.UpdateMember(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		&duplikat, nil, nil, nil, nil, false, nil, false); !errors.Is(err, ErrPengurusMemberExists) {
		t.Fatalf("nomor duplikat harus ErrPengurusMemberExists, dapat %v", err)
	}

	// Nomor dengan karakter terlarang ditolak.
	buruk := "PG PENGURUS!"
	if _, err := svc.UpdateMember(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		&buruk, nil, nil, nil, nil, false, nil, false); !errors.Is(err, ErrPengurusInvalidInput) {
		t.Fatalf("nomor tidak valid harus ErrPengurusInvalidInput, dapat %v", err)
	}

	// Anggota koperasi lain = not found.
	if _, err := svc.MemberDetail(ctx, tenant.PengurusA, tenant.KoperasiB,
		target); !errors.Is(err, ErrPengurusNoActiveRole) {
		t.Fatalf("detail lintas tenant harus ditolak, dapat %v", err)
	}
}

// TestDropdownsAreTenantScoped (AC8): dropdown hanya berisi data koperasi itu
// dan mengembalikan daftar kosong (bukan error) bila tidak ada isi.
func TestDropdownsAreTenantScoped(t *testing.T) {
	pool := pengurusTestPool(t)
	tenant, cleanup := seedPengurusTenant(t, pool)
	defer cleanup()

	svc := pengurusTestService(pool)
	ctx := context.Background()

	jenis, err := svc.JenisAnggotaOptions(ctx, tenant.PengurusA, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("JenisAnggotaOptions: %v", err)
	}
	if len(jenis) != 1 || jenis[0].IDJenisAnggota != tenant.JenisA {
		t.Fatalf("jenis anggota A = %+v, want hanya %d", jenis, tenant.JenisA)
	}

	units, err := svc.UnitKerjaOptions(ctx, tenant.PengurusA, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("UnitKerjaOptions: %v", err)
	}
	if len(units) != 1 || units[0].IDUnitKerja != tenant.UnitA {
		t.Fatalf("unit kerja A = %+v, want hanya %d", units, tenant.UnitA)
	}

	jabatan, err := svc.JabatanOptions(ctx, tenant.PengurusA, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("JabatanOptions: %v", err)
	}
	if len(jabatan) != 1 {
		t.Fatalf("jabatan A = %+v, want 1 baris struktural", jabatan)
	}
	if jabatan[0].Kategori != "Pengurus" {
		t.Fatalf("kategori jabatan = %q, want Pengurus", jabatan[0].Kategori)
	}

	peran, err := svc.PeranOptions(ctx, tenant.PengurusA, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("PeranOptions: %v", err)
	}
	// Katalog global (Pengurus/Pengawas/Pengelola/Anggota) + 2 peran koperasi A
	// + opsi "Tanpa Peran" di akhir (docs/api/06 #20).
	if len(peran) < 3 {
		t.Fatalf("peran A = %d, want minimal 2 peran koperasi + opsi Tanpa Peran", len(peran))
	}
	terakhir := peran[len(peran)-1]
	if terakhir.IDPeran != nil || terakhir.NamaPeran != "Tanpa Peran" {
		t.Fatalf("opsi terakhir harus Tanpa Peran (id_peran null), dapat %+v", terakhir)
	}
	adaPeranKoperasi := 0
	for _, item := range peran[:len(peran)-1] {
		if item.IDPeran != nil && (*item.IDPeran == tenant.PeranA || *item.IDPeran == tenant.PeranB) {
			adaPeranKoperasi++
		}
	}
	if adaPeranKoperasi != 2 {
		t.Fatalf("peran koperasi A yang muncul = %d, want 2", adaPeranKoperasi)
	}

	// Koperasi B tidak punya struktural → semua dropdown kosong / ditolak.
	if _, err := svc.JenisAnggotaOptions(ctx, tenant.PengurusA, tenant.KoperasiB); !errors.Is(err, ErrPengurusNoActiveRole) {
		t.Fatalf("dropdown lintas tenant harus ditolak, dapat %v", err)
	}
}

// TestJabatanAnggotaRules (AC9): validasi field wajib, status turunan, dan
// duplikat jabatan aktif.
func TestJabatanAnggotaRules(t *testing.T) {
	pool := pengurusTestPool(t)
	tenant, cleanup := seedPengurusTenant(t, pool)
	defer cleanup()

	svc := pengurusTestService(pool)
	ctx := context.Background()

	target := tenant.AnggotaIDs[1]

	// Field wajib kurang.
	if _, err := svc.AddMemberPosition(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		JabatanPositionInput{IDJabatan: 1, PeriodeMulai: "2025-01-01", NoSK: ""}); !errors.Is(err, ErrPengurusInvalidInput) {
		t.Fatalf("no_sk kosong harus ErrPengurusInvalidInput, dapat %v", err)
	}

	// Jabatan di luar struktur koperasi.
	jabatanAsing := 999_999
	if _, err := svc.AddMemberPosition(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		JabatanPositionInput{IDJabatan: jabatanAsing, PeriodeMulai: "2025-01-01",
			NoSK: "SK-1", TanggalSK: "2025-01-01"}); !errors.Is(err, ErrPengurusJabatanNotFound) {
		t.Fatalf("jabatan asing harus ErrPengurusJabatanNotFound, dapat %v", err)
	}

	detail, err := svc.AddMemberPosition(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		JabatanPositionInput{IDJabatan: 1, PeriodeMulai: "2025-01-01",
			NoSK: "SK-2", TanggalSK: "2025-01-01"})
	if err != nil {
		t.Fatalf("AddMemberPosition: %v", err)
	}
	if len(detail.Jabatan) != 1 {
		t.Fatalf("jabatan anggota = %d, want 1: %+v", len(detail.Jabatan), detail.Jabatan)
	}
	if detail.Jabatan[0].Status != "Aktif" {
		t.Fatalf("periode_selesai null harus berstatus Aktif, dapat %q", detail.Jabatan[0].Status)
	}

	// Duplikat jabatan aktif (tanpa periode_selesai) ditolak.
	if _, err := svc.AddMemberPosition(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		JabatanPositionInput{IDJabatan: 1, PeriodeMulai: "2025-06-01",
			NoSK: "SK-3", TanggalSK: "2025-06-01"}); !errors.Is(err, ErrPengurusPositionExists) {
		t.Fatalf("duplikat jabatan aktif harus ErrPengurusPositionExists, dapat %v", err)
	}

	// Menutup periode mengubah status menjadi Selesai.
	selesai := "2025-12-31"
	tertutup, err := svc.UpdateMemberPosition(ctx, tenant.PengurusA, tenant.KoperasiA,
		target, 1, JabatanPositionPatch{PeriodeSelesai: &selesai})
	if err != nil {
		t.Fatalf("UpdateMemberPosition: %v", err)
	}
	if len(tertutup.Jabatan) != 1 || tertutup.Jabatan[0].Status != "Selesai" {
		t.Fatalf("jabatan harus berstatus Selesai: %+v", tertutup.Jabatan)
	}
	// Mengulang penutupan idempoten (200 no-op), bukan error 500.
	if _, err := svc.UpdateMemberPosition(ctx, tenant.PengurusA, tenant.KoperasiA,
		target, 1, JabatanPositionPatch{PeriodeSelesai: &selesai}); err != nil {
		t.Fatalf("penutupan berulang harus idempoten, dapat %v", err)
	}

	// Setelah tertutup, jabatan aktif baru boleh ditambahkan lagi.
	if _, err := svc.AddMemberPosition(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		JabatanPositionInput{IDJabatan: 1, PeriodeMulai: "2026-01-01",
			NoSK: "SK-4", TanggalSK: "2026-01-01"}); err != nil {
		t.Fatalf("jabatan aktif baru setelah penutupan: %v", err)
	}

	// Target anggota koperasi lain tidak ditemukan.
	if _, err := svc.AddMemberPosition(ctx, tenant.PengurusA, tenant.KoperasiA, 999_999,
		JabatanPositionInput{IDJabatan: 1, PeriodeMulai: "2025-01-01",
			NoSK: "SK-X", TanggalSK: "2025-01-01"}); !errors.Is(err, ErrPengurusNotFound) {
		t.Fatalf("anggota asing harus ErrPengurusNotFound, dapat %v", err)
	}
}

// TestChangeMemberRoleExclusiveAndIdempotent (AC10): peran eksklusif, idempoten,
// dan penutupan jabatan aktif saat peran benar-benar berganti.
func TestChangeMemberRoleExclusiveAndIdempotent(t *testing.T) {
	pool := pengurusTestPool(t)
	tenant, cleanup := seedPengurusTenant(t, pool)
	defer cleanup()

	svc := pengurusTestService(pool)
	ctx := context.Background()

	target := tenant.AnggotaIDs[1]
	var peranA, peranB int
	if err := pool.QueryRow(ctx, `
		SELECT MIN(id_peran), MAX(id_peran) FROM peran WHERE id_koperasi = $1::int
	`, tenant.KoperasiA).Scan(&peranA, &peranB); err != nil {
		t.Fatalf("baca peran: %v", err)
	}

	hasil, err := svc.ChangeMemberRole(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		PeranChangeInput{IDPeran: &peranA, PeriodeMulai: "2026-01-01",
			NoSK: strPtr("SK-ROLE-1"), TanggalSK: strPtr("2026-01-01")})
	if err != nil {
		t.Fatalf("ChangeMemberRole: %v", err)
	}
	if !hasil.Berubah {
		t.Fatal("perubahan peran pertama harus berubah=true")
	}

	// Ulangan dengan peran sama = idempoten, tanpa efek samping.
	ulang, err := svc.ChangeMemberRole(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		PeranChangeInput{IDPeran: &peranA, PeriodeMulai: "2026-02-01",
			NoSK: strPtr("SK-ROLE-2"), TanggalSK: strPtr("2026-02-01")})
	if err != nil {
		t.Fatalf("ChangeMemberRole ulang: %v", err)
	}
	if ulang.Berubah {
		t.Fatal("peran sama harus berubah=false")
	}
	var riwayat int
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM riwayat_peran_anggota WHERE id_anggota = $1::int
	`, target).Scan(&riwayat); err != nil {
		t.Fatalf("hitung riwayat peran: %v", err)
	}
	if riwayat != 1 {
		t.Fatalf("riwayat peran = %d, want 1 (idempoten tidak menambah baris)", riwayat)
	}

	// Ganti ke peran lain: peran lama ditutup, riwayat bertambah.
	ganti, err := svc.ChangeMemberRole(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		PeranChangeInput{IDPeran: &peranB, PeriodeMulai: "2026-03-01",
			NoSK: strPtr("SK-ROLE-3"), TanggalSK: strPtr("2026-03-01")})
	if err != nil {
		t.Fatalf("ChangeMemberRole ganti: %v", err)
	}
	if !ganti.Berubah {
		t.Fatal("ganti peran harus berubah=true")
	}
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM riwayat_peran_anggota WHERE id_anggota = $1::int
	`, target).Scan(&riwayat); err != nil {
		t.Fatalf("hitung riwayat peran: %v", err)
	}
	if riwayat != 2 {
		t.Fatalf("riwayat peran = %d, want 2", riwayat)
	}
	var aktif int
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM riwayat_peran_anggota
		WHERE id_anggota = $1::int AND periode_selesai IS NULL
	`, target).Scan(&aktif); err != nil {
		t.Fatalf("hitung peran aktif: %v", err)
	}
	if aktif != 1 {
		t.Fatalf("peran aktif = %d, want tepat 1 (eksklusif)", aktif)
	}

	// Peran di luar katalog = not found.
	asing := 999_999
	if _, err := svc.ChangeMemberRole(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		PeranChangeInput{IDPeran: &asing, PeriodeMulai: "2026-04-01"}); !errors.Is(err, ErrPengurusRoleNotFound) {
		t.Fatalf("peran asing harus ErrPengurusRoleNotFound, dapat %v", err)
	}

	// Melepas peran (id_peran null) tetap tercatat sebagai perubahan.
	lepas, err := svc.ChangeMemberRole(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		PeranChangeInput{PeriodeMulai: "2026-05-01"})
	if err != nil {
		t.Fatalf("ChangeMemberRole lepas: %v", err)
	}
	if !lepas.Berubah {
		t.Fatal("melepas peran harus berubah=true")
	}

	// tanggal_sk setelah periode_mulai ditolak (400 VALIDATION_ERROR).
	if _, err := svc.ChangeMemberRole(ctx, tenant.PengurusA, tenant.KoperasiA, target,
		PeranChangeInput{IDPeran: &peranA, PeriodeMulai: "2026-01-01",
			NoSK: strPtr("SK-ROLE-4"), TanggalSK: strPtr("2026-06-01")}); !errors.Is(err, ErrPengurusRoleIncomplete) {
		t.Fatalf("tanggal_sk > periode_mulai harus ditolak, dapat %v", err)
	}
}

// TestPengurusCrossTenantDenial (AC39): seluruh operasi modul menolak koperasi
// lain walaupun idKoperasi di path valid — kewenangan dari sesi, bukan path.
func TestPengurusCrossTenantDenial(t *testing.T) {
	pool := pengurusTestPool(t)
	tenant, cleanup := seedPengurusTenant(t, pool)
	defer cleanup()

	svc := pengurusTestService(pool)
	ctx := context.Background()

	type skenario struct {
		nama     string
		jalankan func() error
	}
	skenarioUji := []skenario{
		{"konfigurasi", func() error {
			_, err := svc.RegistrationConfiguration(ctx, tenant.PengurusA, tenant.KoperasiB)
			return err
		}},
		{"list pendaftaran", func() error {
			_, _, err := svc.ListRegistrations(ctx, tenant.PengurusA, tenant.KoperasiB, nil, nil, 1, 20)
			return err
		}},
		{"list anggota", func() error {
			_, _, err := svc.ListMembers(ctx, tenant.PengurusA, tenant.KoperasiB,
				MemberListFilters{Page: 1, Limit: 20})
			return err
		}},
		{"dropdown jenis", func() error {
			_, err := svc.JenisAnggotaOptions(ctx, tenant.PengurusA, tenant.KoperasiB)
			return err
		}},
		{"dropdown unit", func() error {
			_, err := svc.UnitKerjaOptions(ctx, tenant.PengurusA, tenant.KoperasiB)
			return err
		}},
		{"dropdown jabatan", func() error {
			_, err := svc.JabatanOptions(ctx, tenant.PengurusA, tenant.KoperasiB)
			return err
		}},
		{"dropdown peran", func() error {
			_, err := svc.PeranOptions(ctx, tenant.PengurusA, tenant.KoperasiB)
			return err
		}},
	}
	for _, op := range skenarioUji {
		t.Run(op.nama, func(t *testing.T) {
			if err := op.jalankan(); !errors.Is(err, ErrPengurusNoActiveRole) {
				t.Fatalf("operasi lintas tenant harus ErrPengurusNoActiveRole, dapat %v", err)
			}
		})
	}
}
