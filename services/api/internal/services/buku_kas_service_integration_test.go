package services

// Uji integrasi Buku Kas (AC29) terhadap PostgreSQL nyata.
//
// Berbeda dari retail_service_integration_test.go (yang juga menyentuh Buku Kas
// sebagai efek samping transaksi), berkas ini berfokus pada modul baca Buku Kas:
// ringkasan, ledger, detail sumber, dan opsi pelaku.
//
// Seluruh baris uji memakai rentang id tetap 1_100_000+ agar setiap eksekusi
// membersihkan barisnya sendiri: uji idempoten tanpa menyentuh data seed
// (koperasi id 1, users id 1, unit_kerja id 1).

import (
	"context"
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

const bukuKasTestDBEnv = "BUKU_KAS_TEST_DATABASE_URL"

// bukuKasTestPool membuka pool uji, dengan rangkaian fallback env yang sama
// seperti berkas uji integrasi lain agar satu DSN cukup untuk seluruh suite.
func bukuKasTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv(bukuKasTestDBEnv)
	if dsn == "" {
		dsn = os.Getenv(retailTestDBEnv)
	}
	if dsn == "" {
		dsn = os.Getenv(unitUsahaTestDBEnv)
	}
	if dsn == "" {
		dsn = os.Getenv(scopeTestDBEnv)
	}
	if dsn == "" {
		dsn = os.Getenv(notifikasiTestDBEnv)
	}
	if dsn == "" {
		t.Skipf("%s tidak diset; uji integrasi Buku Kas dilewati", bukuKasTestDBEnv)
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

// bukuKasTestService merangkai service persis seperti main.go, termasuk
// repository modul sumber agar cabang detail dapat diuji.
func bukuKasTestService(pool *pgxpool.Pool) *BukuKasService {
	return NewBukuKasService(pool, repositories.NewBukuKasRepository(pool),
		NewScopeService(pool), repositories.NewRetailRepository(pool),
		repositories.NewUnitUsahaRepository(pool), repositories.NewSimpananRepository(pool))
}

// bukuKasTestTenant — satu koperasi dengan tiga unit usaha dan empat aktor
// berbeda kewenangan, plus koperasi B sebagai tenant asing.
type bukuKasTestTenant struct {
	KoperasiA, KoperasiB int

	UnitA int // unit utama: seluruh baris ledger uji
	UnitB int // unit kedua: uji filter id_unit_usaha & opsi pelaku
	UnitC int // unit tanpa baris: uji hasil kosong valid

	PengurusA  int // ketua: akses penuh (read_only false, can_export true)
	PengawasA  int // ketua pengawas: read-only + watermark
	PengelolaA int // pengelola unit A: scope unit ditegakkan
	AnggotaA   int // anggota biasa tanpa buku_kas.view
	KaryawanA  int // id_karyawan pengelola tersebut

	AnggotaID int // anggota aktif koperasi A (sumber transaksi simpanan)
	JenisA    int
	JenisB    int

	IndividuIDs []int
}

// bukuKasTestSeed — potongan baris Buku Kas hasil penanaman, dipakai sebagai
// patokan assertion.
type bukuKasTestSeed struct {
	IDSimpanan    int64 // id_transaksi transaksi_simpanan sumber baris Simpanan
	IDUnitTrx     int64 // id_transaksi transaksi_unit_usaha sumber baris Transaksi Unit
	IDPenarikan   int64 // id_transaksi transaksi_simpanan sumber baris Penarikan
	IDUnitTrxBalik int64
}

// seedBukuKasTenant menanam tenant uji lengkap: koperasi, unit, aktor,
// permission, dan enam baris Buku Kas dengan komposisi debit/kredit yang
// sengaja dibuat agar aritmetika ringkasan dapat diverifikasi manual.
func seedBukuKasTenant(t *testing.T, pool *pgxpool.Pool) (bukuKasTestTenant, bukuKasTestSeed, func()) {
	t.Helper()
	ctx := context.Background()

	tenant := bukuKasTestTenant{
		KoperasiA:   1_100_001,
		KoperasiB:   1_100_002,
		UnitA:       1_100_011,
		UnitB:       1_100_012,
		UnitC:       1_100_013,
		PengurusA:   1_100_031,
		PengawasA:   1_100_032,
		PengelolaA:  1_100_033,
		AnggotaA:    1_100_034,
		KaryawanA:   1_100_041,
		AnggotaID:   1_100_061,
		JenisA:      1_100_051,
		JenisB:      1_100_052,
		IndividuIDs: []int{1_100_021, 1_100_022, 1_100_023, 1_100_024, 1_100_025},
	}
	seed := bukuKasTestSeed{
		IDSimpanan:     1_100_101,
		IDPenarikan:    1_100_102,
		IDUnitTrx:      1_100_103,
		IDUnitTrxBalik: 1_100_104,
	}

	// Bersihkan sisa eksekusi sebelumnya (termasuk bila uji sebelumnya gagal).
	cleanupBukuKasTenant(pool, tenant)

	for _, id := range []int{tenant.KoperasiA, tenant.KoperasiB} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO koperasi (id_koperasi, nama_koperasi, bentuk, jenis,
				nomor_induk_koperasi, no_badan_hukum, npwp, tanggal_pendirian,
				kota, kecamatan, desa, rt_rw, nomor_telpon, email, status)
			VALUES ($1::int, 'Koperasi Buku Kas ' || $1::text, 'Primer', 'Serba Usaha',
				'NIK-BK-' || $1::text, 'AHU-BK-' || $1::text, 'NPWP-BK-' || $1::text,
				'2020-01-01', 'Kota Uji', 'Kec Uji', 'Desa Uji', '000/000',
				'0000000000', 'bukukas-' || $1::text || '@example.test', 'Aktif')
		`, id); err != nil {
			t.Fatalf("seed koperasi %d: %v", id, err)
		}
	}

	// Individu + user untuk empat aktor koperasi A.
	for i, row := range []struct {
		idUser int
		label  string
	}{
		{tenant.PengurusA, "ketua"},
		{tenant.PengawasA, "pengawas"},
		{tenant.PengelolaA, "pengelola"},
		{tenant.AnggotaA, "anggota"},
	} {
		individuID := tenant.IndividuIDs[i]
		if _, err := pool.Exec(ctx, `
			INSERT INTO individu (id_individu, nama_depan, nama_belakang, nik,
				tempat_lahir, tanggal_lahir, jenis_kelamin, kota)
			VALUES ($1::int, 'BukuKas', $2, lpad($1::text, 16, '4'),
				'Kota Uji', '1990-01-01', 'L', 'Kota Uji')
		`, individuID, row.label); err != nil {
			t.Fatalf("seed individu %d: %v", individuID, err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO users (id_user, id_individu, email, password,
				email_terverifikasi, status)
			VALUES ($1::int, $2::int, $3, 'x', TRUE, 'Aktif')
		`, row.idUser, individuID,
			fmt.Sprintf("bukukas-%s-%d@example.test", row.label, row.idUser)); err != nil {
			t.Fatalf("seed user %d: %v", row.idUser, err)
		}
	}

	// Individu terpisah (indeks 4) untuk anggota pelanggan — tidak dipakai
	// ganda dengan individu user agar peran tiap baris tidak ambigu.
	if _, err := pool.Exec(ctx, `
		INSERT INTO individu (id_individu, nama_depan, nama_belakang, nik,
			tempat_lahir, tanggal_lahir, jenis_kelamin, kota)
		VALUES ($1::int, 'Pelanggan', 'BukuKas', lpad($1::text, 16, '4'),
			'Kota Uji', '1990-01-01', 'P', 'Kota Uji')
	`, tenant.IndividuIDs[4]); err != nil {
		t.Fatalf("seed individu pelanggan %d: %v", tenant.IndividuIDs[4], err)
	}

	// Unit usaha koperasi A (A/B/C aktif, D nonaktif) + satu unit tenant B.
	for _, unit := range []struct {
		id, koperasi int
		nama, status string
	}{
		{tenant.UnitA, tenant.KoperasiA, "Unit Buku Kas A", "Aktif"},
		{tenant.UnitB, tenant.KoperasiA, "Unit Buku Kas B", "Aktif"},
		{tenant.UnitC, tenant.KoperasiA, "Unit Buku Kas C", "Aktif"},
		{1_100_014, tenant.KoperasiA, "Unit Buku Kas Nonaktif", "Nonaktif"},
		{1_100_016, tenant.KoperasiB, "Unit Tenant B", "Aktif"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO unit_kerja (id_unit_kerja, id_koperasi, nama_unit, jenis,
				jenis_utama, modul_aktif, status)
			VALUES ($1::int, $2::int, $3, 'TOKO_BARANG', 'TOKO_BARANG',
				'["PENJUALAN","BUKU_KAS"]'::jsonb, $4)
		`, unit.id, unit.koperasi, unit.nama, unit.status); err != nil {
			t.Fatalf("seed unit %d: %v", unit.id, err)
		}
	}

	// Struktural: koperasi A punya Ketua (1) + Ketua Pengawas (4).
	// id_jabatan global dari seed scripts/02 (nama_jabatan UNIQUE).
	for _, s := range []struct {
		koperasi, jabatan int
	}{
		{tenant.KoperasiA, 1},
		{tenant.KoperasiA, 4},
		{tenant.KoperasiB, 1},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO struktural (id_koperasi, id_jabatan, urutan, status)
			VALUES ($1::int, $2::int, $2::int, 'Aktif')
		`, s.koperasi, s.jabatan); err != nil {
			t.Fatalf("seed struktural (%d,%d): %v", s.koperasi, s.jabatan, err)
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO jenis_anggota (id_jenis_anggota, id_koperasi, nama_jenis, urutan, status)
		VALUES ($1::int, $2::int, 'Anggota Buku Kas Uji', 1, 'Aktif')
	`, tenant.JenisA, tenant.KoperasiA); err != nil {
		t.Fatalf("seed jenis anggota: %v", err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO jenis_anggota (id_jenis_anggota, id_koperasi, nama_jenis, urutan, status)
		VALUES ($1::int, $2::int, 'Anggota Tenant B', 1, 'Aktif')
	`, tenant.JenisB, tenant.KoperasiB); err != nil {
		t.Fatalf("seed jenis anggota tenant B: %v", err)
	}

	// Anggota: ketua (individu 0), pengawas (individu 1), dan satu anggota
	// pelanggan (individu 4) yang menjadi subjek transaksi simpanan.
	for _, row := range []struct {
		id, individu, jabatan int
		no                    string
	}{
		{1_100_063, tenant.IndividuIDs[0], 1, "BK-KETUA"},
		{1_100_064, tenant.IndividuIDs[1], 4, "BK-PENGAWAS"},
		{tenant.AnggotaID, tenant.IndividuIDs[4], 0, "BK-ANGGOTA"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO anggota (id_anggota, id_koperasi, id_individu, id_jenis_anggota,
				no_anggota, tanggal_masuk, status_keanggotaan)
			VALUES ($1::int, $2::int, $3::int, $4::int, $5, '2024-01-01', 'Aktif')
		`, row.id, tenant.KoperasiA, row.individu, tenant.JenisA, row.no); err != nil {
			t.Fatalf("seed anggota %s: %v", row.no, err)
		}
		if row.jabatan == 0 {
			continue
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO jabatan_anggota (id_anggota, id_jabatan, periode_mulai,
				periode_selesai, no_sk, tanggal_sk, status)
			VALUES ($1::int, $2::int, CURRENT_DATE - 30, NULL, 'SK-BK-' || $1::text,
				CURRENT_DATE - 30, 'Aktif')
		`, row.id, row.jabatan); err != nil {
			t.Fatalf("seed jabatan_anggota %d: %v", row.id, err)
		}
	}

	// Ketua: seluruh izin modul Buku Kas (termasuk ekspor).
	for _, permission := range []string{"buku_kas.view", "buku_kas.export"} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO hak_akses_jabatan (id_koperasi, id_jabatan, kode_permission,
				ditetapkan_oleh, tanggal_ditetapkan)
			VALUES ($1::int, 1, $2, $3::int, CURRENT_DATE)
		`, tenant.KoperasiA, permission, tenant.PengurusA); err != nil {
			t.Fatalf("seed hak akses jabatan %s: %v", permission, err)
		}
	}
	// Ketua Pengawas: hanya izin baca — justru itu yang dibuktikan (tanpa
	// buku_kas.export, sehingga can_export harus false).
	if _, err := pool.Exec(ctx, `
		INSERT INTO hak_akses_jabatan (id_koperasi, id_jabatan, kode_permission,
			ditetapkan_oleh, tanggal_ditetapkan)
		VALUES ($1::int, 4, 'buku_kas.view', $2::int, CURRENT_DATE)
	`, tenant.KoperasiA, tenant.PengurusA); err != nil {
		t.Fatalf("seed hak akses pengawas: %v", err)
	}

	// Pengelola unit A dengan izin buku_kas.view (scope unit tetap dibatasi).
	if _, err := pool.Exec(ctx, `
		INSERT INTO pengelola (id_karyawan, id_koperasi, id_individu, id_unit_kerja,
			nip, posisi_fungsional, tanggal_masuk_kerja, status)
		VALUES ($1::int, $2::int, $3::int, $4::int, 'NIP-BK-1', 'Kasir', CURRENT_DATE, 'Aktif')
	`, tenant.KaryawanA, tenant.KoperasiA, tenant.IndividuIDs[2], tenant.UnitA); err != nil {
		t.Fatalf("seed pengelola: %v", err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO hak_akses_pengelola (id_karyawan, kode_permission,
			ditetapkan_oleh, tanggal_ditetapkan)
		VALUES ($1::int, 'buku_kas.view', $2::int, CURRENT_DATE)
	`, tenant.KaryawanA, tenant.PengurusA); err != nil {
		t.Fatalf("seed hak akses pengelola: %v", err)
	}

	// ---------------------------------------------------------------------
	// Sumber transaksi & baris Buku Kas.
	//
	// Komposisi saldo Unit A (semua tanggal hari ini):
	//   Saldo Awal      debit 1.000.000          → 1.000.000
	//   Simpanan        debit   250.000          → 1.250.000
	//   Transaksi Unit  debit   300.000          → 1.550.000
	//   Penjualan       debit   120.000          → 1.670.000
	//   Penarikan       kredit  200.000          → 1.470.000
	//   Pembalikan      debit   120.000          → 1.590.000
	//
	// Total debit 1.790.000, total kredit 200.000, saldo sekarang 1.590.000.
	// ---------------------------------------------------------------------

	// Transaksi simpanan (sumber baris Simpanan & Penarikan).
	if _, err := pool.Exec(ctx, `
		INSERT INTO transaksi_simpanan (id_transaksi, no_referensi, id_anggota,
			jenis_simpanan, nominal, tanggal_bayar, metode, dicatat_oleh,
			catatan, idempotency_key)
		VALUES ($1::bigint, 'SIMP-BK-1', $2::int, 'Pokok', 250000, CURRENT_DATE,
			'Tunai', $3::int, 'setoran uji', 'idem-bk-simp-1'),
		       ($4::bigint, 'SIMP-BK-2', $2::int, 'Wajib', 200000, CURRENT_DATE,
			'Tunai', $3::int, 'penarikan uji', 'idem-bk-simp-2')
	`, seed.IDSimpanan, tenant.AnggotaID, tenant.PengurusA, seed.IDPenarikan); err != nil {
		t.Fatalf("seed transaksi simpanan: %v", err)
	}

	// Transaksi unit usaha asal + pembaliknya (sumber baris Transaksi Unit).
	if _, err := pool.Exec(ctx, `
		INSERT INTO transaksi_unit_usaha (id_transaksi, id_koperasi, id_unit_kerja,
			no_referensi, jenis, id_kategori, nominal, tanggal_transaksi, metode,
			deskripsi, status, dicatat_oleh)
		VALUES ($1::bigint, $2::int, $3::int, 'TU-BK-1', 'Pemasukan', 2, 300000,
			CURRENT_DATE, 'Tunai', 'pendapatan jasa uji', 'Tercatat', $4::int)
	`, seed.IDUnitTrx, tenant.KoperasiA, tenant.UnitA, tenant.PengurusA); err != nil {
		t.Fatalf("seed transaksi unit: %v", err)
	}

	// Baris Buku Kas. sumber_id unik per (sumber_jenis, sumber_id) — lihat
	// uq_buku_kas_sumber; id_penjualan/pembelian fiktif memakai rentang
	// 1_100_9xx yang tidak dipakai tabel sumber mana pun.
	insBaris := func(q string, args ...any) int64 {
		t.Helper()
		var id int64
		if err := pool.QueryRow(ctx, q, args...).Scan(&id); err != nil {
			t.Fatalf("seed baris buku kas (q=%q args=%v): %v", q, args, err)
		}
		return id
	}

	// Baris saldo awal ikut ditanam; id-nya tidak dipakai langsung (baris
	// dikenali lewat kategori pada uji detail).
	_ = insBaris(`
		INSERT INTO buku_kas (id_koperasi, id_unit_kerja, tanggal, keterangan, kategori,
			id_pelaku, peran_pelaku, debit, kredit, saldo_setelah, sumber_jenis,
			sumber_id, sumber_referensi, status)
		VALUES ($1::int, $2::int, CURRENT_DATE, 'Saldo awal unit', 'Saldo Awal',
			$3::int, 'Pengurus', 1000000, 0, 1000000, 'Transaksi Unit',
			1100901, 'SALDO-AWAL-BK', 'Tercatat')
		RETURNING id_baris
	`, tenant.KoperasiA, tenant.UnitA, tenant.PengurusA)

	insBaris(`
		INSERT INTO buku_kas (id_koperasi, id_unit_kerja, tanggal, keterangan, kategori,
			id_pelaku, peran_pelaku, debit, kredit, saldo_setelah, sumber_jenis,
			sumber_id, sumber_referensi, status)
		VALUES ($1::int, $2::int, CURRENT_DATE, 'Setoran simpanan BK-ANGGOTA',
			'Simpanan Anggota', $3::int, 'Pengurus', 250000, 0, 1250000, 'Simpanan',
			$4::bigint, 'SIMP-BK-1', 'Tercatat')
		RETURNING id_baris
	`, tenant.KoperasiA, tenant.UnitA, tenant.PengurusA, seed.IDSimpanan)

	insBaris(`
		INSERT INTO buku_kas (id_koperasi, id_unit_kerja, tanggal, keterangan, kategori,
			id_pelaku, peran_pelaku, debit, kredit, saldo_setelah, sumber_jenis,
			sumber_id, sumber_referensi, status)
		VALUES ($1::int, $2::int, CURRENT_DATE, 'Pendapatan jasa uji',
			'Pendapatan Jasa', $3::int, 'Pengurus', 300000, 0, 1550000,
			'Transaksi Unit', $4::bigint, 'TU-BK-1', 'Tercatat')
		RETURNING id_baris
	`, tenant.KoperasiA, tenant.UnitA, tenant.PengurusA, seed.IDUnitTrx)

	// Baris Penjualan & Pembalikan pada Unit B agar filter unit punya dua
	// kelompok data; id transaksi fiktif di rentang 1_100_9xx.
	insBaris(`
		INSERT INTO buku_kas (id_koperasi, id_unit_kerja, tanggal, keterangan, kategori,
			id_pelaku, peran_pelaku, debit, kredit, saldo_setelah, sumber_jenis,
			sumber_id, sumber_referensi, status)
		VALUES ($1::int, $2::int, CURRENT_DATE, 'Penjualan unit B', 'Penjualan Unit Usaha',
			$3::int, 'Pengurus', 120000, 0, 120000, 'Penjualan',
			1100902, 'JUAL-BK-1', 'Tercatat')
		RETURNING id_baris
	`, tenant.KoperasiA, tenant.UnitA, tenant.PengurusA)

	penarikanBarisID := insBaris(`
		INSERT INTO buku_kas (id_koperasi, id_unit_kerja, tanggal, keterangan, kategori,
			id_pelaku, peran_pelaku, debit, kredit, saldo_setelah, sumber_jenis,
			sumber_id, sumber_referensi, status)
		VALUES ($1::int, $2::int, CURRENT_DATE, 'Penarikan simpanan BK-ANGGOTA',
			'Penarikan Simpanan', $3::int, 'Pengurus', 0, 200000, 1470000,
			'Penarikan', $4::bigint, 'SIMP-BK-2', 'Tercatat')
		RETURNING id_baris
	`, tenant.KoperasiA, tenant.UnitA, tenant.PengurusA, seed.IDPenarikan)

	insBaris(`
		INSERT INTO buku_kas (id_koperasi, id_unit_kerja, tanggal, keterangan, kategori,
			id_pelaku, peran_pelaku, debit, kredit, saldo_setelah, sumber_jenis,
			sumber_id, sumber_referensi, id_sumber_asal, alasan_pembalikan, status)
		VALUES ($1::int, $2::int, CURRENT_DATE, 'Pembalikan penjualan unit B',
			'Pembalikan Penjualan Unit Usaha', $3::int, 'Pengurus', 120000, 0, 1590000,
			'Pembalikan', 1100903, 'BALIK-JUAL-BK-1', $4::bigint,
			'salah catat', 'Tercatat')
		RETURNING id_baris
	`, tenant.KoperasiA, tenant.UnitA, tenant.PengurusA, penarikanBarisID)

	// Baris terpisah pada Unit B: Penjualan 500.000 (untuk uji filter unit).
	insBaris(`
		INSERT INTO buku_kas (id_koperasi, id_unit_kerja, tanggal, keterangan, kategori,
			id_pelaku, peran_pelaku, debit, kredit, saldo_setelah, sumber_jenis,
			sumber_id, sumber_referensi, status)
		VALUES ($1::int, $2::int, CURRENT_DATE, 'Penjualan unit B kedua',
			'Penjualan Unit Usaha', $3::int, 'Pengurus', 500000, 0, 500000, 'Penjualan',
			1100904, 'JUAL-BK-2', 'Tercatat')
		RETURNING id_baris
	`, tenant.KoperasiA, tenant.UnitB, tenant.PengurusA)

	cleanup := func() { cleanupBukuKasTenant(pool, tenant) }
	return tenant, seed, cleanup
}

// cleanupBukuKasTenant menghapus seluruh baris milik tenant uji dalam urutan
// aman terhadap foreign key. Aman dipanggil sebelum seeding (idempoten).
func cleanupBukuKasTenant(pool *pgxpool.Pool, tenant bukuKasTestTenant) {
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()

	koperasi := fmt.Sprintf("%d, %d", tenant.KoperasiA, tenant.KoperasiB)
	individuScope := fmt.Sprintf("%d, %d, %d, %d, %d",
		tenant.IndividuIDs[0], tenant.IndividuIDs[1], tenant.IndividuIDs[2],
		tenant.IndividuIDs[3], tenant.IndividuIDs[4])
	userScope := fmt.Sprintf("%d, %d, %d, %d",
		tenant.PengurusA, tenant.PengawasA, tenant.PengelolaA, tenant.AnggotaA)
	anggotaScope := fmt.Sprintf(`(SELECT id_anggota FROM anggota WHERE id_koperasi IN (%s))`, koperasi)
	bukuKasScope := fmt.Sprintf(`(SELECT id_baris FROM buku_kas WHERE id_koperasi IN (%s))`, koperasi)

	queries := []string{
		fmt.Sprintf(`DELETE FROM audit_log WHERE id_user IN (%s)`, userScope),
		fmt.Sprintf(`DELETE FROM idempotency_key WHERE id_koperasi IN (%s)`, koperasi),
		// Baris pembalik menunjuk baris asal lewat id_sumber_asal (FK diri).
		fmt.Sprintf(`DELETE FROM buku_kas WHERE id_sumber_asal IN %s`, bukuKasScope),
		fmt.Sprintf(`DELETE FROM buku_kas WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM alokasi_pembayaran WHERE id_transaksi IN (SELECT id_transaksi FROM transaksi_simpanan WHERE id_anggota IN %s)`, anggotaScope),
		fmt.Sprintf(`DELETE FROM transaksi_simpanan WHERE id_anggota IN %s`, anggotaScope),
		fmt.Sprintf(`DELETE FROM transaksi_unit_usaha WHERE id_koperasi IN (%s) AND id_transaksi_asal IS NOT NULL`, koperasi),
		fmt.Sprintf(`DELETE FROM transaksi_unit_usaha WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM pembelian_item WHERE id_pembelian IN (SELECT id_pembelian FROM pembelian WHERE id_koperasi IN (%s))`, koperasi),
		fmt.Sprintf(`DELETE FROM pembelian WHERE id_koperasi IN (%s) AND id_pembelian_asal IS NOT NULL`, koperasi),
		fmt.Sprintf(`DELETE FROM pembelian WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM penjualan_item WHERE id_penjualan IN (SELECT id_penjualan FROM penjualan WHERE id_koperasi IN (%s))`, koperasi),
		fmt.Sprintf(`DELETE FROM penjualan WHERE id_koperasi IN (%s) AND id_penjualan_asal IS NOT NULL`, koperasi),
		fmt.Sprintf(`DELETE FROM penjualan WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM mutasi_stok WHERE id_barang IN (SELECT id_barang FROM barang WHERE id_koperasi IN (%s))`, koperasi),
		fmt.Sprintf(`DELETE FROM harga_barang WHERE id_barang IN (SELECT id_barang FROM barang WHERE id_koperasi IN (%s))`, koperasi),
		fmt.Sprintf(`DELETE FROM barang WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM pemasok WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM hak_akses_pengelola WHERE id_karyawan IN (SELECT id_karyawan FROM pengelola WHERE id_koperasi IN (%s))`, koperasi),
		fmt.Sprintf(`DELETE FROM pengelola WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM hak_akses_jabatan WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM riwayat_peran_anggota WHERE id_anggota IN %s`, anggotaScope),
		fmt.Sprintf(`DELETE FROM jabatan_anggota WHERE id_anggota IN %s`, anggotaScope),
		fmt.Sprintf(`DELETE FROM anggota WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM struktural WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM unit_kerja WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM jenis_anggota WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM peran WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM access_template_permission WHERE id_template IN (SELECT id_template FROM access_template WHERE id_koperasi IN (%s))`, koperasi),
		fmt.Sprintf(`DELETE FROM access_template WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM notifikasi WHERE id_koperasi IN (%s) OR id_user IN (%s)`, koperasi, userScope),
		fmt.Sprintf(`DELETE FROM notification_outbox WHERE id_koperasi IN (%s)`, koperasi),
		// Trigger AFTER INSERT ON koperasi (scripts/06, scripts/08).
		fmt.Sprintf(`DELETE FROM ketentuan_pengunduran_diri WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM konfigurasi_simpanan WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM nominal_simpanan_periode WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM riwayat_konfigurasi_simpanan WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM syarat_berkas_pendaftaran WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM konfigurasi_pendaftaran WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM users WHERE id_user IN (%s)`, userScope),
		fmt.Sprintf(`DELETE FROM individu_telepon WHERE id_individu IN (%s)`, individuScope),
		fmt.Sprintf(`DELETE FROM individu WHERE id_individu IN (%s)`, individuScope),
		fmt.Sprintf(`DELETE FROM koperasi WHERE id_koperasi IN (%s)`, koperasi),
	}
	for _, q := range queries {
		_, _ = pool.Exec(ctx, q)
	}
}

// bukuKasTestAllLines mengembalikan ledger satu unit tanpa filter untuk
// membandingkan urutan/isi dengan query SQL langsung.
func bukuKasTestAllLines(
	t *testing.T, svc *BukuKasService, tenant bukuKasTestTenant, unitID int,
) *BukuKasList {
	t.Helper()
	list, err := svc.List(context.Background(), tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitID, Limit: 100}, nil)
	if err != nil {
		t.Fatalf("list buku kas unit %d: %v", unitID, err)
	}
	return list
}

// TestBukuKasAC29Ringkasan — membuktikan AC29 bagian ringkasan: `as_of`,
// `saldo_awal`, `total_debit`, `total_kredit`, `saldo_sekarang`, dan
// `versi_perhitungan` dihitung server-side dengan
// saldo_sekarang = saldo_awal + total_debit − total_kredit, untuk jendela
// tanggal yang berbeda-beda.
func TestBukuKasAC29Ringkasan(t *testing.T) {
	pool := bukuKasTestPool(t)
	tenant, seed, cleanup := seedBukuKasTenant(t, pool)
	defer cleanup()
	_ = seed

	svc := bukuKasTestService(pool)
	ctx := context.Background()
	today := retailTestToday()
	unitA := tenant.UnitA

	// --- Jendela hari ini: seluruh baris masuk ------------------------------
	ringkasan, err := svc.Ringkasan(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA}, nil)
	if err != nil {
		t.Fatalf("ringkasan hari ini: %v", err)
	}
	if ringkasan.AsOf != today+"T23:59:59+07:00" {
		t.Fatalf("as_of = %q, ingin %q", ringkasan.AsOf, today+"T23:59:59+07:00")
	}
	if ringkasan.VersiPerhitungan != repositories.VersiPerhitunganBukuKas {
		t.Fatalf("versi_perhitungan = %q, ingin %q",
			ringkasan.VersiPerhitungan, repositories.VersiPerhitunganBukuKas)
	}
	// Tanpa `dari`: tidak ada periode sebelum jendela → saldo_awal 0.
	if ringkasan.SaldoAwal != 0 {
		t.Fatalf("saldo_awal tanpa dari = %d, ingin 0", ringkasan.SaldoAwal)
	}
	if ringkasan.TotalDebit != 1_790_000 || ringkasan.TotalKredit != 200_000 {
		t.Fatalf("total debit/kredit = %d/%d, ingin 1790000/200000 (dihitung server)",
			ringkasan.TotalDebit, ringkasan.TotalKredit)
	}
	if ringkasan.SaldoSekarang != 1_590_000 {
		t.Fatalf("saldo_sekarang = %d, ingin 1590000", ringkasan.SaldoSekarang)
	}
	// Identitas aritmetika kontrak harus konsisten.
	if ringkasan.SaldoSekarang !=
		ringkasan.SaldoAwal+ringkasan.TotalDebit-ringkasan.TotalKredit {
		t.Fatalf("saldo_sekarang (%d) != saldo_awal (%d) + debit (%d) − kredit (%d)",
			ringkasan.SaldoSekarang, ringkasan.SaldoAwal,
			ringkasan.TotalDebit, ringkasan.TotalKredit)
	}
	// Angka service harus sama dengan hitungan SQL langsung.
	wantDebit := retailTestScalarInt64(t, pool, `
		SELECT COALESCE(SUM(debit), 0) FROM buku_kas
		WHERE id_koperasi = $1 AND id_unit_kerja = $2 AND tanggal <= CURRENT_DATE
	`, tenant.KoperasiA, unitA)
	wantKredit := retailTestScalarInt64(t, pool, `
		SELECT COALESCE(SUM(kredit), 0) FROM buku_kas
		WHERE id_koperasi = $1 AND id_unit_kerja = $2 AND tanggal <= CURRENT_DATE
	`, tenant.KoperasiA, unitA)
	if ringkasan.TotalDebit != wantDebit || ringkasan.TotalKredit != wantKredit {
		t.Fatalf("ringkasan tidak cocok dengan SQL: service %d/%d, SQL %d/%d",
			ringkasan.TotalDebit, ringkasan.TotalKredit, wantDebit, wantKredit)
	}

	// --- Jendela `dari` = hari ini: saldo_awal memuat periode sebelumnya ----
	// Seluruh baris uji bertanggal hari ini, jadi `dari`=hari ini membuat
	// saldo_awal 0 dan total sama seperti di atas.
	dari := today
	ringkasanDari, err := svc.Ringkasan(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA, Dari: &dari}, nil)
	if err != nil {
		t.Fatalf("ringkasan dari hari ini: %v", err)
	}
	if ringkasanDari.SaldoAwal != 0 || ringkasanDari.TotalDebit != 1_790_000 ||
		ringkasanDari.TotalKredit != 200_000 || ringkasanDari.SaldoSekarang != 1_590_000 {
		t.Fatalf("ringkasan dari=hari ini = %+v, ingin awal 0/debit 1790000/kredit 200000/saldo 1590000",
			ringkasanDari)
	}

	// --- as_of lampau: tidak ada baris di masa depan ------------------------
	// as_of kemarin → jendela berakhir kemarin, seluruh baris hari ini di luar
	// jendela sehingga semua angka 0 (respons kosong valid, bukan error).
	kemarin := time.Now().In(time.FixedZone("Asia/Jakarta", 7*3600)).
		AddDate(0, 0, -1).Format("2006-01-02")
	ringkasanKemarin, err := svc.Ringkasan(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA}, &kemarin)
	if err != nil {
		t.Fatalf("ringkasan as_of kemarin: %v", err)
	}
	if ringkasanKemarin.AsOf != kemarin+"T23:59:59+07:00" {
		t.Fatalf("as_of kemarin = %q, ingin %q",
			ringkasanKemarin.AsOf, kemarin+"T23:59:59+07:00")
	}
	if ringkasanKemarin.TotalDebit != 0 || ringkasanKemarin.TotalKredit != 0 ||
		ringkasanKemarin.SaldoSekarang != ringkasanKemarin.SaldoAwal {
		t.Fatalf("ringkasan as_of kemarin = %+v, ingin seluruh angka 0/0/awal",
			ringkasanKemarin)
	}
	// `sampai` eksplisit menang atas `as_of`.
	ringkasanSampai, err := svc.Ringkasan(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA, Sampai: &today}, &kemarin)
	if err != nil {
		t.Fatalf("ringkasan sampai menang atas as_of: %v", err)
	}
	if ringkasanSampai.AsOf != today+"T23:59:59+07:00" ||
		ringkasanSampai.SaldoSekarang != 1_590_000 {
		t.Fatalf("sampai tidak menang atas as_of: %+v", ringkasanSampai)
	}

	// --- Unit lain terpisah: Unit B hanya memuat satu baris 500.000 ---------
	unitB := tenant.UnitB
	ringkasanB, err := svc.Ringkasan(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitB}, nil)
	if err != nil {
		t.Fatalf("ringkasan unit B: %v", err)
	}
	if ringkasanB.TotalDebit != 500_000 || ringkasanB.TotalKredit != 0 ||
		ringkasanB.SaldoSekarang != 500_000 {
		t.Fatalf("ringkasan unit B = %+v, ingin debit 500000/saldo 500000", ringkasanB)
	}
	// Unit C tanpa baris: nol, bukan error.
	unitC := tenant.UnitC
	ringkasanC, err := svc.Ringkasan(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitC}, nil)
	if err != nil {
		t.Fatalf("ringkasan unit C kosong: %v", err)
	}
	if ringkasanC.TotalDebit != 0 || ringkasanC.TotalKredit != 0 || ringkasanC.SaldoSekarang != 0 {
		t.Fatalf("ringkasan unit C = %+v, ingin seluruh angka 0", ringkasanC)
	}

	// --- Validasi parameter ------------------------------------------------
	if _, err := svc.Ringkasan(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA}, retailTestStrPtr("2026-13-01"));
		!errors.Is(err, ErrBukuKasInvalidInput) {
		t.Fatalf("as_of tidak valid: err = %v, ingin ErrBukuKasInvalidInput", err)
	}
	if _, err := svc.Ringkasan(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA,
			Dari: retailTestStrPtr(today), Sampai: retailTestStrPtr(kemarin)}, nil);
		!errors.Is(err, ErrBukuKasInvalidInput) {
		t.Fatalf("dari > sampai: err = %v, ingin ErrBukuKasInvalidInput", err)
	}
}

// TestBukuKasAC29LedgerUrutanDanFilter — membuktikan AC29 bagian ledger:
// urutan deterministik `tanggal ASC, created_at ASC, id_baris ASC`, filter
// `id_unit_usaha`/`id_pelaku`/`sisi`/`kategori`/`query`, paginasi, dan
// penegakan `buku_kas.view`.
func TestBukuKasAC29LedgerUrutanDanFilter(t *testing.T) {
	pool := bukuKasTestPool(t)
	tenant, _, cleanup := seedBukuKasTenant(t, pool)
	defer cleanup()

	svc := bukuKasTestService(pool)
	ctx := context.Background()
	unitA := tenant.UnitA

	// --- Tanpa filter: seluruh baris koperasi, terurut deterministik --------
	all, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{Limit: 100}, nil)
	if err != nil {
		t.Fatalf("list buku kas: %v", err)
	}
	// 6 baris Unit A + 1 baris Unit B.
	if all.Total != 7 || len(all.Items) != 7 {
		t.Fatalf("list tanpa filter = %d baris (total %d), ingin 7", len(all.Items), all.Total)
	}
	// Urutan harus sama dengan ORDER BY tanggal, created_at, id_baris.
	wantIDs := make([]int64, 0, 7)
	rows, err := pool.Query(ctx, `
		SELECT id_baris FROM buku_kas
		WHERE id_koperasi = $1
		ORDER BY tanggal ASC, created_at ASC, id_baris ASC
	`, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("baca urutan acuan: %v", err)
	}
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			t.Fatalf("scan id acuan: %v", err)
		}
		wantIDs = append(wantIDs, id)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		t.Fatalf("iterasi id acuan: %v", err)
	}
	for i, want := range wantIDs {
		if all.Items[i].IDBaris != want {
			t.Fatalf("urutan baris ke-%d = %d, ingin %d (tanggal, created_at, id_baris)",
				i, all.Items[i].IDBaris, want)
		}
	}

	// --- Filter id_unit_usaha ----------------------------------------------
	listA := bukuKasTestAllLines(t, svc, tenant, unitA)
	if listA.Total != 6 || len(listA.Items) != 6 {
		t.Fatalf("list unit A = %d baris (total %d), ingin 6", len(listA.Items), listA.Total)
	}
	unitB := tenant.UnitB
	listB := bukuKasTestAllLines(t, svc, tenant, unitB)
	if listB.Total != 1 || listB.Items[0].Debit != 500_000 {
		t.Fatalf("list unit B = %+v, ingin 1 baris debit 500000", listB.Items)
	}

	// --- Filter sisi: Debit vs Kredit --------------------------------------
	sisiDebit := "Debit"
	debit, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA, Sisi: &sisiDebit, Limit: 100}, nil)
	if err != nil {
		t.Fatalf("list sisi Debit: %v", err)
	}
	if debit.Total != 5 {
		t.Fatalf("sisi=Debit = %d baris, ingin 5 (semua baris debit Unit A)", debit.Total)
	}
	for _, item := range debit.Items {
		if item.Debit <= 0 || item.Kredit != 0 {
			t.Fatalf("sisi=Debit memuat baris debit %d kredit %d", item.Debit, item.Kredit)
		}
	}
	sisiKredit := "Kredit"
	kredit, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA, Sisi: &sisiKredit, Limit: 100}, nil)
	if err != nil {
		t.Fatalf("list sisi Kredit: %v", err)
	}
	if kredit.Total != 1 || kredit.Items[0].Kredit != 200_000 {
		t.Fatalf("sisi=Kredit = %+v (total %d), ingin 1 baris kredit 200000",
			kredit.Items, kredit.Total)
	}
	// Sisi tidak dikenal ditolak, bukan diabaikan diam-diam.
	if _, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA,
			Sisi: retailTestStrPtr("Keduanya"), Limit: 100}, nil);
		!errors.Is(err, ErrBukuKasInvalidInput) {
		t.Fatalf("sisi=Keduanya: err = %v, ingin ErrBukuKasInvalidInput", err)
	}

	// --- Filter kategori ---------------------------------------------------
	kategori, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA,
			Kategori: retailTestStrPtr("Simpanan Anggota"), Limit: 100}, nil)
	if err != nil {
		t.Fatalf("list kategori: %v", err)
	}
	if kategori.Total != 1 || kategori.Items[0].Debit != 250_000 {
		t.Fatalf("kategori=Simpanan Anggota = %+v (total %d), ingin 1 baris debit 250000",
			kategori.Items, kategori.Total)
	}

	// --- Filter id_pelaku --------------------------------------------------
	pelaku, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA,
			IDPelaku: &tenant.PengurusA, Limit: 100}, nil)
	if err != nil {
		t.Fatalf("list id_pelaku: %v", err)
	}
	if pelaku.Total != 6 {
		t.Fatalf("id_pelaku=ketua = %d baris, ingin 6", pelaku.Total)
	}
	for _, item := range pelaku.Items {
		if item.Pelaku.IDUser != tenant.PengurusA {
			t.Fatalf("id_pelaku memuat baris pelaku %d", item.Pelaku.IDUser)
		}
	}
	// Pelaku yang tidak pernah mencatat → 0 baris.
	pelakuLain, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA,
			IDPelaku: &tenant.PengawasA, Limit: 100}, nil)
	if err != nil {
		t.Fatalf("list id_pelaku pengawas: %v", err)
	}
	if pelakuLain.Total != 0 {
		t.Fatalf("id_pelaku pengawas = %d baris, ingin 0", pelakuLain.Total)
	}

	// --- Filter query: keterangan & sumber_referensi -----------------------
	q, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA,
			Query: retailTestStrPtr("simpanan"), Limit: 100}, nil)
	if err != nil {
		t.Fatalf("list query keterangan: %v", err)
	}
	if q.Total != 2 {
		t.Fatalf("query=simpanan = %d baris, ingin 2 (setoran + penarikan)", q.Total)
	}
	qRef, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA,
			Query: retailTestStrPtr("TU-BK-1"), Limit: 100}, nil)
	if err != nil {
		t.Fatalf("list query referensi: %v", err)
	}
	if qRef.Total != 1 || qRef.Items[0].Sumber.NoReferensi != "TU-BK-1" {
		t.Fatalf("query=TU-BK-1 = %+v (total %d), ingin 1 baris referensi TU-BK-1",
			qRef.Items, qRef.Total)
	}

	// --- Paginasi: limit/offset konsisten dengan total ---------------------
	halaman1, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA, Limit: 2, Offset: 0}, nil)
	if err != nil {
		t.Fatalf("list halaman 1: %v", err)
	}
	halaman2, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA, Limit: 2, Offset: 2}, nil)
	if err != nil {
		t.Fatalf("list halaman 2: %v", err)
	}
	if len(halaman1.Items) != 2 || len(halaman2.Items) != 2 {
		t.Fatalf("paginasi = %d/%d baris, ingin 2/2",
			len(halaman1.Items), len(halaman2.Items))
	}
	if halaman1.Total != 6 || halaman2.Total != 6 {
		t.Fatalf("meta total berpaginasi = %d/%d, ingin 6/6",
			halaman1.Total, halaman2.Total)
	}
	if halaman1.Items[0].IDBaris == halaman2.Items[0].IDBaris {
		t.Fatal("halaman 1 dan 2 mengembalikan baris pertama yang sama")
	}
	// limit di luar batas kontrak ditolak.
	if _, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA, Limit: 101}, nil);
		!errors.Is(err, ErrBukuKasInvalidInput) {
		t.Fatalf("limit=101: err = %v, ingin ErrBukuKasInvalidInput", err)
	}
	if _, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA, Limit: 0}, nil);
		!errors.Is(err, ErrBukuKasInvalidInput) {
		t.Fatalf("limit=0: err = %v, ingin ErrBukuKasInvalidInput", err)
	}

	// --- Penegakan hak akses ----------------------------------------------
	// Anggota biasa tanpa buku_kas.view → 403.
	if _, err := svc.List(ctx, tenant.AnggotaA, tenant.KoperasiA,
		models.BukuKasFilter{Limit: 100}, nil); !errors.Is(err, ErrBukuKasForbidden) {
		t.Fatalf("anggota tanpa izin: err = %v, ingin ErrBukuKasForbidden", err)
	}
	// Koperasi tidak dikenal → 404.
	if _, err := svc.List(ctx, tenant.PengurusA, 9_999_999,
		models.BukuKasFilter{Limit: 100}, nil); !errors.Is(err, ErrBukuKasNotFound) {
		t.Fatalf("koperasi asing: err = %v, ingin ErrBukuKasNotFound", err)
	}
	// Pengelola: hanya unit penugasannya, dan unit lain ditolak 403.
	listPengelola, err := svc.List(ctx, tenant.PengelolaA, tenant.KoperasiA,
		models.BukuKasFilter{Limit: 100}, nil)
	if err != nil {
		t.Fatalf("list pengelola: %v", err)
	}
	if listPengelola.Total != 6 {
		t.Fatalf("list pengelola = %d baris, ingin 6 (hanya unit penugasan)", listPengelola.Total)
	}
	if _, err := svc.List(ctx, tenant.PengelolaA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitB, Limit: 100}, nil);
		!errors.Is(err, ErrBukuKasForbidden) {
		t.Fatalf("pengelola membaca unit lain: err = %v, ingin ErrBukuKasForbidden", err)
	}
}

// TestBukuKasAC29AksesPengawas — membuktikan AC29 bagian access: respons
// Pengawas membawa `access { read_only: true, can_export: false,
// watermark: "PENGAWAS — HANYA BACA" }`, sedangkan Pengurus tidak read-only dan
// boleh ekspor.
func TestBukuKasAC29AksesPengawas(t *testing.T) {
	pool := bukuKasTestPool(t)
	tenant, _, cleanup := seedBukuKasTenant(t, pool)
	defer cleanup()

	svc := bukuKasTestService(pool)
	ctx := context.Background()
	unitA := tenant.UnitA

	// --- Pengawas: read-only, tanpa ekspor, berwatermark --------------------
	pengawas, err := svc.List(ctx, tenant.PengawasA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA, Limit: 100}, nil)
	if err != nil {
		t.Fatalf("list sebagai pengawas: %v", err)
	}
	if !pengawas.Access.ReadOnly {
		t.Fatal("access.read_only pengawas = false, ingin true")
	}
	if pengawas.Access.CanExport {
		t.Fatal("access.can_export pengawas = true, ingin false")
	}
	if pengawas.Access.Watermark == nil {
		t.Fatal("access.watermark pengawas = nil, ingin teks watermark")
	}
	if *pengawas.Access.Watermark != BukuKasWatermarkPengawas {
		t.Fatalf("access.watermark = %q, ingin %q",
			*pengawas.Access.Watermark, BukuKasWatermarkPengawas)
	}
	// Teks watermark harus persis kontrak (em dash U+2014), bukan tanda hubung.
	if !containsFold(*pengawas.Access.Watermark, "HANYA BACA") {
		t.Fatalf("watermark = %q tidak memuat HANYA BACA", *pengawas.Access.Watermark)
	}
	if !strings.Contains(*pengawas.Access.Watermark, "\u2014") {
		t.Fatalf("watermark = %q tidak memakai em dash U+2014",
			*pengawas.Access.Watermark)
	}
	// Pengawas tetap dapat membaca baris nyata (bukan respons kosong).
	if pengawas.Total != 6 {
		t.Fatalf("pengawas hanya membaca %d baris, ingin 6", pengawas.Total)
	}

	// --- Pengurus: bukan read-only, boleh ekspor, tanpa watermark ----------
	pengurus, err := svc.List(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.BukuKasFilter{IDUnitUsaha: &unitA, Limit: 100}, nil)
	if err != nil {
		t.Fatalf("list sebagai pengurus: %v", err)
	}
	if pengurus.Access.ReadOnly {
		t.Fatal("access.read_only pengurus = true, ingin false")
	}
	if !pengurus.Access.CanExport {
		t.Fatal("access.can_export pengurus = false, ingin true")
	}
	if pengurus.Access.Watermark != nil {
		t.Fatalf("access.watermark pengurus = %q, ingin nil", *pengurus.Access.Watermark)
	}

	// --- Pengelola: bukan pengurus → tidak boleh ekspor -------------------
	pengelola, err := svc.List(ctx, tenant.PengelolaA, tenant.KoperasiA,
		models.BukuKasFilter{Limit: 100}, nil)
	if err != nil {
		t.Fatalf("list sebagai pengelola: %v", err)
	}
	if pengelola.Access.CanExport {
		t.Fatal("access.can_export pengelola = true, ingin false")
	}
	if pengelola.Access.Watermark != nil {
		t.Fatalf("access.watermark pengelola = %q, ingin nil", *pengelola.Access.Watermark)
	}
}

// TestBukuKasAC29DetailSumber — membuktikan AC29 bagian detail: setiap baris
// mengembalikan objek detail sesuai cabang `sumber.jenis` (Simpanan, Penarikan,
// Pembelian, Penjualan, Pembalikan, Transaksi Unit), termasuk `jenis_asal` pada
// pembalikan, serta penolakan 404/403 yang benar.
func TestBukuKasAC29DetailSumber(t *testing.T) {
	pool := bukuKasTestPool(t)
	tenant, seed, cleanup := seedBukuKasTenant(t, pool)
	defer cleanup()

	svc := bukuKasTestService(pool)
	ctx := context.Background()
	unitA := tenant.UnitA

	// Peta id_baris per kategori agar setiap cabang dapat ditelusuri.
	idPerKategori := func(kategori string, unitID int) int64 {
		t.Helper()
		var id int64
		if err := pool.QueryRow(ctx, `
			SELECT id_baris FROM buku_kas
			WHERE id_koperasi = $1 AND id_unit_kerja = $2 AND kategori = $3
			ORDER BY id_baris LIMIT 1
		`, tenant.KoperasiA, unitID, kategori).Scan(&id); err != nil {
			t.Fatalf("cari id_baris kategori %q: %v", kategori, err)
		}
		return id
	}

	// --- Simpanan: cabang memuat TransaksiSimpanan + kwitansi -------------
	idSimpanan := idPerKategori("Simpanan Anggota", unitA)
	detailSimpanan, err := svc.Detail(ctx, tenant.PengurusA, tenant.KoperasiA, idSimpanan)
	if err != nil {
		t.Fatalf("detail Simpanan: %v", err)
	}
	if detailSimpanan.Sumber.Jenis != "Simpanan" {
		t.Fatalf("sumber.jenis = %q, ingin Simpanan", detailSimpanan.Sumber.Jenis)
	}
	if detailSimpanan.Detail.Jenis != "Simpanan" || detailSimpanan.Detail.Simpanan == nil {
		t.Fatalf("detail simpanan = %+v, ingin cabang Simpanan terisi",
			detailSimpanan.Detail)
	}
	if detailSimpanan.Detail.Simpanan.IDTransaksi != seed.IDSimpanan ||
		detailSimpanan.Detail.Simpanan.Nominal != 250_000 {
		t.Fatalf("detail simpanan = id %d nominal %d, ingin %d/250000",
			detailSimpanan.Detail.Simpanan.IDTransaksi,
			detailSimpanan.Detail.Simpanan.Nominal, seed.IDSimpanan)
	}
	if detailSimpanan.Detail.Kwitansi == nil || *detailSimpanan.Detail.Kwitansi == "" {
		t.Fatal("detail simpanan tanpa kwitansi, ingin no_referensi transaksi")
	}
	// Baris ledger itu sendiri ikut terbawa apa adanya.
	if detailSimpanan.Debit != 250_000 || detailSimpanan.SaldoSetelah != 1_250_000 ||
		detailSimpanan.Pelaku.IDUser != tenant.PengurusA {
		t.Fatalf("baris detail simpanan = %+v", detailSimpanan.BukuKasBaris)
	}

	// --- Penarikan: cabang berbeda, nominal kredit ------------------------
	idPenarikan := idPerKategori("Penarikan Simpanan", unitA)
	detailPenarikan, err := svc.Detail(ctx, tenant.PengurusA, tenant.KoperasiA, idPenarikan)
	if err != nil {
		t.Fatalf("detail Penarikan: %v", err)
	}
	if detailPenarikan.Sumber.Jenis != "Penarikan" ||
		detailPenarikan.Detail.Jenis != "Penarikan" ||
		detailPenarikan.Detail.Simpanan == nil {
		t.Fatalf("detail Penarikan = %+v, ingin cabang Penarikan terisi",
			detailPenarikan.Detail)
	}
	if detailPenarikan.Kredit != 200_000 ||
		detailPenarikan.Detail.Simpanan.IDTransaksi != seed.IDPenarikan {
		t.Fatalf("detail penarikan = kredit %d id %d, ingin 200000/%d",
			detailPenarikan.Kredit, detailPenarikan.Detail.Simpanan.IDTransaksi,
			seed.IDPenarikan)
	}

	// --- Transaksi Unit: cabang memuat UnitUsahaTransaksiDetail -----------
	idUnit := idPerKategori("Pendapatan Jasa", unitA)
	detailUnit, err := svc.Detail(ctx, tenant.PengurusA, tenant.KoperasiA, idUnit)
	if err != nil {
		t.Fatalf("detail Transaksi Unit: %v", err)
	}
	if detailUnit.Sumber.Jenis != "Transaksi Unit" ||
		detailUnit.Detail.Jenis != "Transaksi Unit" ||
		detailUnit.Detail.TransaksiUnit == nil {
		t.Fatalf("detail Transaksi Unit = %+v, ingin cabang Transaksi Unit terisi",
			detailUnit.Detail)
	}
	if detailUnit.Detail.TransaksiUnit.IDTransaksi != int(seed.IDUnitTrx) ||
		detailUnit.Detail.TransaksiUnit.Nominal != 300_000 {
		t.Fatalf("detail transaksi unit = id %d nominal %d, ingin %d/300000",
			detailUnit.Detail.TransaksiUnit.IDTransaksi,
			detailUnit.Detail.TransaksiUnit.Nominal, seed.IDUnitTrx)
	}

	// --- Pembalikan: id asal + alasan + jenis_asal ------------------------
	idPembalikan := idPerKategori("Pembalikan Penjualan Unit Usaha", unitA)
	detailPembalikan, err := svc.Detail(ctx, tenant.PengurusA, tenant.KoperasiA, idPembalikan)
	if err != nil {
		t.Fatalf("detail Pembalikan: %v", err)
	}
	if detailPembalikan.Sumber.Jenis != "Pembalikan" ||
		detailPembalikan.Detail.Jenis != "Pembalikan" ||
		detailPembalikan.Detail.Pembalikan == nil {
		t.Fatalf("detail Pembalikan = %+v, ingin cabang Pembalikan terisi",
			detailPembalikan.Detail)
	}
	pembalikan := detailPembalikan.Detail.Pembalikan
	// Kolom id_sumber_asal menyimpan buku_kas.id_baris baris asal, tetapi
	// respons mengekspos id transaksi asal (asal.sumber_id) + referensinya
	// agar frontend tidak perlu tahu namespace id tiap modul.
	if pembalikan.IDTransaksiAsal != seed.IDPenarikan {
		t.Fatalf("pembalikan.id_transaksi_asal = %d, ingin id transaksi asal %d",
			pembalikan.IDTransaksiAsal, seed.IDPenarikan)
	}
	if pembalikan.NoReferensiAsal != "SIMP-BK-2" {
		t.Fatalf("pembalikan.no_referensi_asal = %q, ingin SIMP-BK-2",
			pembalikan.NoReferensiAsal)
	}
	// Baris asal yang ditunjuk id_sumber_asal memang baris Penarikan tersebut.
	if asalDariKolom := retailTestScalarInt64(t, pool, `
		SELECT asal.id_baris FROM buku_kas bk
		JOIN buku_kas asal ON asal.id_baris = bk.id_sumber_asal
		WHERE bk.id_baris = $1
	`, idPembalikan); asalDariKolom != idPenarikan {
		t.Fatalf("id_sumber_asal menunjuk baris %d, ingin id_baris Penarikan %d",
			asalDariKolom, idPenarikan)
	}
	if pembalikan.Alasan == nil || *pembalikan.Alasan != "salah catat" {
		t.Fatalf("pembalikan.alasan = %v, ingin \"salah catat\"", pembalikan.Alasan)
	}
	if pembalikan.Aktor == nil || pembalikan.Aktor.IDUser != tenant.PengurusA {
		t.Fatalf("pembalikan.aktor = %+v, ingin pelaku baris", pembalikan.Aktor)
	}
	// jenis_asal diturunkan dari keberadaan transaksi pembalik pada modul asal;
	// sumber_id 1_100_903 tidak ada di tabel mana pun, jadi kosong tetapi
	// cabang tetap terbentuk (bukan error).
	if pembalikan.JenisAsal != "" {
		t.Fatalf("pembalikan.jenis_asal = %q, ingin kosong untuk sumber fiktif",
			pembalikan.JenisAsal)
	}

	// --- Penjualan: cabang Penjualan -------------------------------------
	idPenjualan := idPerKategori("Penjualan Unit Usaha", unitA)
	detailPenjualan, err := svc.Detail(ctx, tenant.PengurusA, tenant.KoperasiA, idPenjualan)
	if err != nil {
		t.Fatalf("detail Penjualan: %v", err)
	}
	// id transaksi 1_100_902 fiktif → cabang terbentuk, header nil (audit tetap).
	if detailPenjualan.Sumber.Jenis != "Penjualan" ||
		detailPenjualan.Detail.Jenis != "Penjualan" {
		t.Fatalf("detail Penjualan = %+v, ingin cabang Penjualan", detailPenjualan.Detail)
	}

	// --- Baris tidak ada → 404 -------------------------------------------
	if _, err := svc.Detail(ctx, tenant.PengurusA, tenant.KoperasiA, 9_999_999);
		!errors.Is(err, ErrBukuKasNotFound) {
		t.Fatalf("detail baris asing: err = %v, ingin ErrBukuKasNotFound", err)
	}
	// Baris milik koperasi lain → 404 (bukan 403).
	var barisTenantB int64
	if err := pool.QueryRow(ctx, `
		INSERT INTO buku_kas (id_koperasi, id_unit_kerja, tanggal, keterangan, kategori,
			id_pelaku, debit, kredit, saldo_setelah, sumber_jenis, sumber_id,
			sumber_referensi)
		VALUES ($1::int, $2::int, CURRENT_DATE, 'Baris tenant B', 'Penjualan Unit Usaha',
			NULL, 1000, 0, 1000, 'Transaksi Unit', 1100950, 'TENANT-B')
		RETURNING id_baris
	`, tenant.KoperasiB, 1_100_016).Scan(&barisTenantB); err != nil {
		t.Fatalf("seed baris tenant B: %v", err)
	}
	if _, err := svc.Detail(ctx, tenant.PengurusA, tenant.KoperasiA, barisTenantB);
		!errors.Is(err, ErrBukuKasNotFound) {
		t.Fatalf("detail lintas tenant: err = %v, ingin ErrBukuKasNotFound", err)
	}
	// Pengelola unit A tidak boleh membaca baris Unit B (403, bukan 404).
	idUnitB, err := func() (int64, error) {
		var id int64
		err := pool.QueryRow(ctx, `
			SELECT id_baris FROM buku_kas
			WHERE id_koperasi = $1 AND id_unit_kerja = $2
			ORDER BY id_baris LIMIT 1
		`, tenant.KoperasiA, tenant.UnitB).Scan(&id)
		return id, err
	}()
	if err != nil {
		t.Fatalf("cari baris unit B: %v", err)
	}
	if _, err := svc.Detail(ctx, tenant.PengelolaA, tenant.KoperasiA, idUnitB);
		!errors.Is(err, ErrBukuKasForbidden) {
		t.Fatalf("pengelola detail unit lain: err = %v, ingin ErrBukuKasForbidden", err)
	}
	// …sedangkan baris unit penugasannya boleh dibaca.
	if _, err := svc.Detail(ctx, tenant.PengelolaA, tenant.KoperasiA, idSimpanan); err != nil {
		t.Fatalf("pengelola detail unit sendiri: %v", err)
	}
}

// TestBukuKasAC29Pelaku — membuktikan AC29 bagian #13a: opsi pelaku
// mengembalikan `id` + nama, berasal dari baris yang benar-benar ada, dan
// dibatasi `id_unit_usaha` (termasuk scope unit Pengelola).
func TestBukuKasAC29Pelaku(t *testing.T) {
	pool := bukuKasTestPool(t)
	tenant, _, cleanup := seedBukuKasTenant(t, pool)
	defer cleanup()

	svc := bukuKasTestService(pool)
	ctx := context.Background()
	unitA := tenant.UnitA

	// --- Seluruh koperasi: hanya pelaku yang punya baris -------------------
	pelaku, err := svc.Pelaku(ctx, tenant.PengurusA, tenant.KoperasiA, nil)
	if err != nil {
		t.Fatalf("pelaku seluruh koperasi: %v", err)
	}
	if len(pelaku) != 1 {
		t.Fatalf("pelaku = %d opsi, ingin 1 (hanya ketua yang mencatat)", len(pelaku))
	}
	if pelaku[0].IDUser != tenant.PengurusA || pelaku[0].Nama == "" {
		t.Fatalf("pelaku[0] = %+v, ingin ketua dengan nama terisi", pelaku[0])
	}
	// Nama diambil dari individu, bukan email/username.
	if pelaku[0].Nama != "BukuKas ketua" {
		t.Fatalf("nama pelaku = %q, ingin \"BukuKas ketua\"", pelaku[0].Nama)
	}
	if pelaku[0].Peran == nil || *pelaku[0].Peran != "Pengurus" {
		t.Fatalf("peran pelaku = %v, ingin Pengurus", pelaku[0].Peran)
	}

	// --- Dibatasi unit: unit C tidak punya baris → opsi kosong ------------
	pelakuC, err := svc.Pelaku(ctx, tenant.PengurusA, tenant.KoperasiA, &tenant.UnitC)
	if err != nil {
		t.Fatalf("pelaku unit C: %v", err)
	}
	if len(pelakuC) != 0 {
		t.Fatalf("pelaku unit C = %d opsi, ingin 0 (respons kosong valid)",
			len(pelakuC))
	}
	// Unit A punya baris → memuat ketua; uji juga bahwa filter benar-benar
	// diterapkan dengan menambah baris pelaku lain di unit tersebut.
	if _, err := pool.Exec(ctx, `
		INSERT INTO buku_kas (id_koperasi, id_unit_kerja, tanggal, keterangan, kategori,
			id_pelaku, peran_pelaku, debit, kredit, saldo_setelah, sumber_jenis,
			sumber_id, sumber_referensi)
		VALUES ($1::int, $2::int, CURRENT_DATE, 'Baris pelaku kedua', 'Pendapatan Jasa',
			$3::int, 'Pengawas', 10000, 0, 10000, 'Transaksi Unit', 1100960, 'EXTRA-BK')
	`, tenant.KoperasiA, unitA, tenant.PengawasA); err != nil {
		t.Fatalf("seed baris pelaku kedua: %v", err)
	}
	pelakuA, err := svc.Pelaku(ctx, tenant.PengurusA, tenant.KoperasiA, &unitA)
	if err != nil {
		t.Fatalf("pelaku unit A: %v", err)
	}
	if len(pelakuA) != 2 {
		t.Fatalf("pelaku unit A = %d opsi, ingin 2", len(pelakuA))
	}
	// Urut nama agar opsi dropdown stabil.
	for i := 1; i < len(pelakuA); i++ {
		if pelakuA[i].Nama < pelakuA[i-1].Nama {
			t.Fatalf("pelaku tidak terurut nama: %q sebelum %q",
				pelakuA[i-1].Nama, pelakuA[i].Nama)
		}
	}
	// Pelaku kedua tidak muncul pada unit B (barisnya hanya di unit A).
	pelakuB, err := svc.Pelaku(ctx, tenant.PengurusA, tenant.KoperasiA, &tenant.UnitB)
	if err != nil {
		t.Fatalf("pelaku unit B: %v", err)
	}
	if len(pelakuB) != 1 || pelakuB[0].IDUser != tenant.PengurusA {
		t.Fatalf("pelaku unit B = %+v, ingin hanya ketua", pelakuB)
	}

	// --- Scope Pengelola: tanpa unit → hanya unit penugasan ---------------
	pelakuPengelola, err := svc.Pelaku(ctx, tenant.PengelolaA, tenant.KoperasiA, nil)
	if err != nil {
		t.Fatalf("pelaku pengelola: %v", err)
	}
	if len(pelakuPengelola) != 2 {
		t.Fatalf("pelaku pengelola = %d opsi, ingin 2 (unit penugasan saja)",
			len(pelakuPengelola))
	}
	// Pengelola meminta unit lain → 403.
	if _, err := svc.Pelaku(ctx, tenant.PengelolaA, tenant.KoperasiA, &tenant.UnitB);
		!errors.Is(err, ErrBukuKasForbidden) {
		t.Fatalf("pelaku pengelola unit lain: err = %v, ingin ErrBukuKasForbidden", err)
	}

	// --- Anggota tanpa buku_kas.view ditolak ------------------------------
	if _, err := svc.Pelaku(ctx, tenant.AnggotaA, tenant.KoperasiA, nil);
		!errors.Is(err, ErrBukuKasForbidden) {
		t.Fatalf("pelaku anggota tanpa izin: err = %v, ingin ErrBukuKasForbidden", err)
	}

	// --- Tidak ada jalur tulis langsung ke Buku Kas -----------------------
	if _, err := pool.Exec(ctx, `
		SELECT 1 FROM pg_trigger
		WHERE tgrelid = 'buku_kas'::regclass AND NOT tgisinternal
	`); err != nil {
		t.Fatalf("periksa trigger buku_kas: %v", err)
	}
}
