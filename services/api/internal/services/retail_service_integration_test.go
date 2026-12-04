package services

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// Harness integrasi modul retail / unit usaha (docs/api/09-retail-endpoints.md
// — AC25, AC26, AC27, AC28, AC30).
//
// Yang dibuktikan di sini hanya bisa dibuktikan terhadap Postgres sungguhan:
// stok, subtotal/total, HPP rata-rata bergerak, saldo Buku Kas, nilai
// persediaan, dan snapshot pelanggan seluruhnya dihitung server lalu disimpan,
// sehingga assertion membaca kembali baris database — bukan mock.
//
// Id memakai rentang tetap 1_000_000+ (bukan turunan waktu) agar setiap
// eksekusi membersihkan baris miliknya sendiri sebelum menanam ulang, sehingga
// uji idempoten: dijalankan dua kali tetap lulus dan DB kembali ke baseline.
const retailTestDBEnv = "RETAIL_TEST_DATABASE_URL"

func retailTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv(retailTestDBEnv)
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
		t.Skipf("%s tidak diset; uji integrasi retail dilewati", retailTestDBEnv)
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

// retailTestService merangkai service persis seperti main.go.
func retailTestService(pool *pgxpool.Pool) *RetailService {
	return NewRetailService(pool, repositories.NewRetailRepository(pool),
		NewScopeService(pool), NewIdempotencyService(pool))
}

func retailTestBukuKasService(pool *pgxpool.Pool) *BukuKasService {
	return NewBukuKasService(pool, repositories.NewBukuKasRepository(pool),
		NewScopeService(pool), repositories.NewRetailRepository(pool),
		repositories.NewUnitUsahaRepository(pool), repositories.NewSimpananRepository(pool))
}

func retailTestShuService(pool *pgxpool.Pool) *ShuService {
	return NewShuService(pool, repositories.NewShuRepository(pool),
		NewScopeService(pool), NewIdempotencyService(pool))
}

// retailTestTenant — satu koperasi A dengan empat unit usaha terpisah agar
// setiap kelompok uji bekerja pada stoknya sendiri (tidak saling mengganggu),
// plus koperasi B sebagai tenant asing untuk uji isolasi.
type retailTestTenant struct {
	KoperasiA, KoperasiB int

	// UnitA tetap (tanpa mutasi stok) untuk uji filter daftar barang.
	UnitA int
	// UnitB dipakai uji create/detail/patch barang dan ledger mutasi.
	UnitB int
	// UnitC dipakai uji pembelian, reversal, dan idempotensi.
	UnitC int
	// UnitD dipakai uji penjualan, reversal, dan agregat SHU.
	UnitD int
	// UnitNonaktif untuk 409 UNIT_USAHA_NONAKTIF.
	UnitNonaktif int
	// UnitTenantB milik koperasi B.
	UnitTenantB int

	PengurusA   int // user ketua A: seluruh permission modul retail
	PengelolaA  int // user pengelola unit B: hanya view/manage barang
	KaryawanA   int // id_karyawan pengelola tersebut
	PengawasA   int // user ketua pengawas A: read-only Buku Kas
	PengurusB   int // user ketua koperasi B (tenant asing)

	JenisA      int
	JenisB      int
	AnggotaA    int // anggota aktif koperasi A (pelanggan)
	AnggotaOff  int // anggota nonaktif koperasi A
	IndividuIDs []int
}

// retailTestBarang — potongan master barang hasil seed.
type retailTestBarang struct {
	IDBarang int
	Kode     string
	Nama     string
	Stok     int
	Harga    int64
	Status   string
}

func seedRetailTenant(t *testing.T, pool *pgxpool.Pool) (retailTestTenant, []retailTestBarang, func()) {
	t.Helper()
	ctx := context.Background()

	tenant := retailTestTenant{
		KoperasiA:    1_000_001,
		KoperasiB:    1_000_002,
		UnitA:        1_000_011,
		UnitB:        1_000_012,
		UnitC:        1_000_013,
		UnitD:        1_000_014,
		UnitNonaktif: 1_000_015,
		UnitTenantB:  1_000_016,
		PengurusA:    1_000_031,
		PengelolaA:   1_000_032,
		KaryawanA:    1_000_041,
		PengawasA:    1_000_033,
		PengurusB:    1_000_034,
		JenisA:       1_000_051,
		JenisB:       1_000_052,
		AnggotaA:     1_000_061,
		AnggotaOff:   1_000_062,
		IndividuIDs: []int{1_000_021, 1_000_022, 1_000_023, 1_000_024, 1_000_025, 1_000_026},
	}

	cleanup := func() { cleanupRetailTenant(pool, tenant) }
	cleanup()

	for _, id := range []int{tenant.KoperasiA, tenant.KoperasiB} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO koperasi (id_koperasi, nama_koperasi, bentuk, jenis,
				nomor_induk_koperasi, no_badan_hukum, npwp, tanggal_pendirian,
				kota, kecamatan, desa, rt_rw, nomor_telpon, email, status)
			VALUES ($1::int, 'Koperasi Retail ' || $1::text, 'Primer', 'Serba Usaha',
				'NIK-RTL-' || $1::text, 'AHU-RTL-' || $1::text, 'NPWP-RTL-' || $1::text,
				'2020-01-01', 'Kota Uji', 'Kec Uji', 'Desa Uji', '000/000',
				'0000000000', 'rtl-' || $1::text || '@example.test', 'Aktif')
		`, id); err != nil {
			t.Fatalf("seed koperasi %d: %v", id, err)
		}
	}

	for _, unit := range []struct {
		id, koperasi int
		nama, status string
	}{
		{tenant.UnitA, tenant.KoperasiA, "Unit Retail A", "Aktif"},
		{tenant.UnitB, tenant.KoperasiA, "Unit Retail B", "Aktif"},
		{tenant.UnitC, tenant.KoperasiA, "Unit Retail C", "Aktif"},
		{tenant.UnitD, tenant.KoperasiA, "Unit Retail D", "Aktif"},
		{tenant.UnitNonaktif, tenant.KoperasiA, "Unit Retail Nonaktif", "Nonaktif"},
		{tenant.UnitTenantB, tenant.KoperasiB, "Unit Retail Tenant B", "Aktif"},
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

	// Individu untuk empat user (0..3), lalu dua pelanggan anggota (4..5).
	// Satu individu tidak dipakai ganda agar peran tiap baris tidak ambigu.
	for i, row := range []struct {
		idUser int
		label  string
	}{
		{tenant.PengurusA, "ketua"},
		{tenant.PengelolaA, "pengelola"},
		{tenant.PengawasA, "pengawas"},
		{tenant.PengurusB, "ketua-b"},
	} {
		individuID := tenant.IndividuIDs[i]
		if _, err := pool.Exec(ctx, `
			INSERT INTO individu (id_individu, nama_depan, nama_belakang, nik,
				tempat_lahir, tanggal_lahir, jenis_kelamin, kota)
			VALUES ($1::int, 'Retail', $2, lpad($1::text, 16, '5'),
				'Kota Uji', '1990-01-01', 'L', 'Kota Uji')
		`, individuID, row.label); err != nil {
			t.Fatalf("seed individu %d: %v", individuID, err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO users (id_user, id_individu, email, password,
				email_terverifikasi, status)
			VALUES ($1::int, $2::int, $3, 'x', TRUE, 'Aktif')
		`, row.idUser, individuID,
			fmt.Sprintf("retail-%s-%d@example.test", row.label, row.idUser)); err != nil {
			t.Fatalf("seed user %d: %v", row.idUser, err)
		}
	}

	// Anggota pelanggan: satu aktif, satu nonaktif (individu 4 dan 5; individu
	// 0 dan 2 sudah menjadi anggota pengurus/pengawas di bawah).
	for i, row := range []struct {
		id, individu int
		no, status   string
	}{
		{tenant.AnggotaA, tenant.IndividuIDs[4], "RTL-ANGGOTA", "Aktif"},
		{tenant.AnggotaOff, tenant.IndividuIDs[5], "RTL-NONAKTIF", "Tidak Aktif"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO individu (id_individu, nama_depan, nama_belakang, nik,
				tempat_lahir, tanggal_lahir, jenis_kelamin, kota)
			VALUES ($1::int, 'Pelanggan', $2, lpad($1::text, 16, '5'),
				'Kota Uji', '1990-01-01', 'P', 'Kota Uji')
		`, row.individu, fmt.Sprintf("Retail%d", i)); err != nil {
			t.Fatalf("seed individu pelanggan %d: %v", row.individu, err)
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO jenis_anggota (id_jenis_anggota, id_koperasi, nama_jenis, urutan, status)
		VALUES ($1::int, $2::int, 'Anggota Retail Uji', 1, 'Aktif')
	`, tenant.JenisA, tenant.KoperasiA); err != nil {
		t.Fatalf("seed jenis anggota: %v", err)
	}

	for _, row := range []struct {
		id, individu int
		no, status   string
	}{
		{tenant.AnggotaA, tenant.IndividuIDs[4], "RTL-ANGGOTA", "Aktif"},
		{tenant.AnggotaOff, tenant.IndividuIDs[5], "RTL-NONAKTIF", "Tidak Aktif"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO anggota (id_anggota, id_koperasi, id_individu, id_jenis_anggota,
				no_anggota, tanggal_masuk, status_keanggotaan)
			VALUES ($1::int, $2::int, $3::int, $4::int, $5, '2024-01-01', $6)
		`, row.id, tenant.KoperasiA, row.individu, tenant.JenisA, row.no, row.status); err != nil {
			t.Fatalf("seed anggota %d: %v", row.id, err)
		}
	}

	// Struktural: koperasi A punya Ketua (id 1) + Ketua Pengawas (id 4),
	// koperasi B hanya Ketua. id_jabatan global dari seed scripts/02.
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

	// Anggota ketua A (id 1_000_063) dan anggota ketua pengawas A
	// (id 1_000_064) menautkan user pengurus/pengawas ke jabatan mereka.
	// (individu 0 = ketua, individu 2 = pengawas; masing-masing satu anggota.)
	for _, row := range []struct {
		id, individu, jabatan int
		no                    string
	}{
		{1_000_063, tenant.IndividuIDs[0], 1, "RTL-KETUA"},
		{1_000_064, tenant.IndividuIDs[2], 4, "RTL-PENGAWAS"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO anggota (id_anggota, id_koperasi, id_individu, id_jenis_anggota,
				no_anggota, tanggal_masuk, status_keanggotaan)
			VALUES ($1::int, $2::int, $3::int, $4::int, $5, '2024-01-01', 'Aktif')
		`, row.id, tenant.KoperasiA, row.individu, tenant.JenisA, row.no); err != nil {
			t.Fatalf("seed anggota %s: %v", row.no, err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO jabatan_anggota (id_anggota, id_jabatan, periode_mulai,
				periode_selesai, no_sk, tanggal_sk, status)
			VALUES ($1::int, $2::int, CURRENT_DATE - 30, NULL, 'SK-RTL-' || $1::text,
				CURRENT_DATE - 30, 'Aktif')
		`, row.id, row.jabatan); err != nil {
			t.Fatalf("seed jabatan_anggota %d: %v", row.id, err)
		}
	}

	for _, permission := range []string{
		"unit_usaha.barang.view", "unit_usaha.barang.manage",
		"unit_usaha.pembelian.view", "unit_usaha.pembelian.create", "unit_usaha.pembelian.reverse",
		"unit_usaha.penjualan.view", "unit_usaha.penjualan.create", "unit_usaha.penjualan.reverse",
		"pemasok.manage", "buku_kas.view", "shu.view",
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO hak_akses_jabatan (id_koperasi, id_jabatan, kode_permission,
				ditetapkan_oleh, tanggal_ditetapkan)
			VALUES ($1::int, 1, $2, $3::int, CURRENT_DATE)
		`, tenant.KoperasiA, permission, tenant.PengurusA); err != nil {
			t.Fatalf("seed hak akses jabatan %s: %v", permission, err)
		}
	}

	// Ketua Pengawas: hanya izin baca (sesuai scripts/09), tanpa izin tulis.
	for _, permission := range []string{"buku_kas.view", "shu.view"} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO hak_akses_jabatan (id_koperasi, id_jabatan, kode_permission,
				ditetapkan_oleh, tanggal_ditetapkan)
			VALUES ($1::int, 4, $2, $3::int, CURRENT_DATE)
		`, tenant.KoperasiA, permission, tenant.PengurusA); err != nil {
			t.Fatalf("seed hak akses pengawas %s: %v", permission, err)
		}
	}

	// Ketua koperasi B — untuk uji isolasi tenant pada baris milik A.
	if _, err := pool.Exec(ctx, `
		INSERT INTO jenis_anggota (id_jenis_anggota, id_koperasi, nama_jenis, urutan, status)
		VALUES ($1::int, $2::int, 'Anggota Retail Tenant B', 1, 'Aktif')
	`, tenant.JenisB, tenant.KoperasiB); err != nil {
		t.Fatalf("seed jenis anggota tenant B: %v", err)
	}
	// User ketua B tidak punya izin apa pun di koperasi A; justru itu yang
	// dibuktikan (isolasi tenant, bukan kelengkapan permission).
	_ = tenant.PengurusB

	// Pengelola unit B — kewenangan hanya pada unit yang ditetapkan.
	if _, err := pool.Exec(ctx, `
		INSERT INTO pengelola (id_karyawan, id_koperasi, id_individu, id_unit_kerja,
			nip, posisi_fungsional, tanggal_masuk_kerja, status)
		VALUES ($1::int, $2::int, $3::int, $4::int, 'NIP-RTL-1', 'Kasir', CURRENT_DATE, 'Aktif')
	`, tenant.KaryawanA, tenant.KoperasiA, tenant.IndividuIDs[1], tenant.UnitB); err != nil {
		t.Fatalf("seed pengelola: %v", err)
	}
	for _, permission := range []string{"unit_usaha.barang.view", "unit_usaha.barang.manage"} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO hak_akses_pengelola (id_karyawan, kode_permission,
				ditetapkan_oleh, tanggal_ditetapkan)
			VALUES ($1::int, $2, $3::int, CURRENT_DATE)
		`, tenant.KaryawanA, permission, tenant.PengurusA); err != nil {
			t.Fatalf("seed hak akses pengelola %s: %v", permission, err)
		}
	}

	// Master barang. Unit A sengaja tanpa mutasi agar filter stok stabil.
	barang := []retailTestBarang{
		{IDBarang: 1_000_071, Kode: "RTL-APL", Nama: "Apel Fuji", Stok: 0, Harga: 5_000, Status: "Aktif"},
		{IDBarang: 1_000_072, Kode: "RTL-BRS", Nama: "Beras Premium", Stok: 3, Harga: 70_000, Status: "Aktif"},
		{IDBarang: 1_000_073, Kode: "RTL-CKL", Nama: "Cokelat Batang", Stok: 20, Harga: 15_000, Status: "Aktif"},
		{IDBarang: 1_000_074, Kode: "RTL-DTG", Nama: "Deterjen Bubuk", Stok: 0, Harga: 25_000, Status: "Nonaktif"},
		{IDBarang: 1_000_075, Kode: "RTL-EKS", Nama: "Ekstrak Vanila", Stok: 5, Harga: 30_000, Status: "Aktif"},
		{IDBarang: 1_000_076, Kode: "RTL-FTK", Nama: "Fotokopi Kertas", Stok: 6, Harga: 500, Status: "Aktif"},

		{IDBarang: 1_000_077, Kode: "RTL-GLA", Nama: "Gula Pasir", Stok: 0, Harga: 14_000, Status: "Aktif"},
		{IDBarang: 1_000_078, Kode: "RTL-HLM", Nama: "Helm Standar", Stok: 0, Harga: 120_000, Status: "Aktif"},
		{IDBarang: 1_000_079, Kode: "RTL-ISL", Nama: "Isolasi Listrik", Stok: 0, Harga: 8_000, Status: "Nonaktif"},
		{IDBarang: 1_000_080, Kode: "RTL-JGM", Nama: "Jagung Manis", Stok: 0, Harga: 6_000, Status: "Aktif"},
		{IDBarang: 1_000_081, Kode: "RTL-KPI", Nama: "Kopi Bubuk", Stok: 0, Harga: 20_000, Status: "Aktif"},
	}
	unitOf := func(idBarang int) int {
		switch idBarang {
		case 1_000_077:
			return tenant.UnitB
		case 1_000_078, 1_000_079:
			return tenant.UnitC
		case 1_000_080, 1_000_081:
			return tenant.UnitD
		default:
			return tenant.UnitA
		}
	}
	for _, item := range barang {
		if _, err := pool.Exec(ctx, `
			INSERT INTO barang (id_barang, id_koperasi, id_unit_kerja, kode_barang,
				nama_barang, satuan, harga_jual_aktif, stok_saat_ini, status)
			VALUES ($1::int, $2::int, $3::int, $4, $5, 'pcs', $6::bigint, $7::int, $8)
		`, item.IDBarang, tenant.KoperasiA, unitOf(item.IDBarang), item.Kode,
			item.Nama, item.Harga, item.Stok, item.Status); err != nil {
			t.Fatalf("seed barang %d: %v", item.IDBarang, err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO harga_barang (id_barang, harga_jual, ditetapkan_oleh)
			VALUES ($1::int, $2::bigint, $3::int)
		`, item.IDBarang, item.Harga, tenant.PengurusA); err != nil {
			t.Fatalf("seed harga barang %d: %v", item.IDBarang, err)
		}
	}

	// Saldo awal Buku Kas untuk unit yang menerima transaksi. Tanpa saldo,
	// pembelian ditolak 409 SALDO_BUKU_KAS_TIDAK_CUKUP oleh desain kontrak.
	for _, unit := range []struct {
		id      int
		nominal int64
	}{
		{tenant.UnitB, 2_000_000},
		{tenant.UnitC, 5_000_000},
		{tenant.UnitD, 2_000_000},
	} {
		seedRetailSaldoAwal(t, pool, tenant.KoperasiA, unit.id, unit.nominal)
	}

	return tenant, barang, cleanup
}

// seedRetailSaldoAwal menanam satu baris Buku Kas pembuka unit. sumber_id
// memakai rentang 9_000_000_000+ agar tidak bertabrakan dengan id transaksi
// modul lain pada unique index (sumber_jenis, sumber_id).
func seedRetailSaldoAwal(
	t *testing.T, pool *pgxpool.Pool, koperasiID, unitID int, nominal int64,
) int64 {
	t.Helper()
	var idBaris int64
	if err := pool.QueryRow(context.Background(), `
		INSERT INTO buku_kas (id_koperasi, id_unit_kerja, tanggal, keterangan, kategori,
			id_pelaku, debit, kredit, saldo_setelah, sumber_jenis, sumber_id, sumber_referensi)
		VALUES ($1::int, $2::int, CURRENT_DATE, 'Saldo awal unit usaha', 'Saldo Awal',
			NULL, $3::bigint, 0, $3::bigint, 'Transaksi Unit', $4::bigint, 'SALDO-AWAL')
		RETURNING id_baris
	`, koperasiID, unitID, nominal, int64(9_000_000_000)+int64(unitID)).Scan(&idBaris); err != nil {
		t.Fatalf("seed saldo awal unit %d: %v", unitID, err)
	}
	return idBaris
}

func cleanupRetailTenant(pool *pgxpool.Pool, tenant retailTestTenant) {
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()

	koperasi := fmt.Sprintf("%d, %d", tenant.KoperasiA, tenant.KoperasiB)
	individuScope := fmt.Sprintf("%d, %d, %d, %d, %d, %d",
		tenant.IndividuIDs[0], tenant.IndividuIDs[1], tenant.IndividuIDs[2],
		tenant.IndividuIDs[3], tenant.IndividuIDs[4], tenant.IndividuIDs[5])
	userScope := fmt.Sprintf("%d, %d, %d, %d",
		tenant.PengurusA, tenant.PengelolaA, tenant.PengawasA, tenant.PengurusB)
	anggotaScope := fmt.Sprintf(`(SELECT id_anggota FROM anggota WHERE id_koperasi IN (%s))`, koperasi)
	barangScope := fmt.Sprintf(`(SELECT id_barang FROM barang WHERE id_koperasi IN (%s))`, koperasi)
	bukuKasScope := fmt.Sprintf(`(SELECT id_baris FROM buku_kas WHERE id_koperasi IN (%s))`, koperasi)

	queries := []string{
		fmt.Sprintf(`DELETE FROM audit_log WHERE id_user IN (%s)`, userScope),
		fmt.Sprintf(`DELETE FROM idempotency_key WHERE id_koperasi IN (%s)`, koperasi),
		// Baris Buku Kas pembalik menunjuk baris asal lewat id_sumber_asal (FK diri).
		fmt.Sprintf(`DELETE FROM buku_kas WHERE id_sumber_asal IN %s`, bukuKasScope),
		fmt.Sprintf(`DELETE FROM buku_kas WHERE id_koperasi IN (%s)`, koperasi),
		// Sumber baris Buku Kas modul lain yang ditanam langsung oleh uji Buku Kas.
		fmt.Sprintf(`DELETE FROM alokasi_pembayaran WHERE id_transaksi IN (SELECT id_transaksi FROM transaksi_simpanan WHERE id_anggota IN %s)`, anggotaScope),
		fmt.Sprintf(`DELETE FROM transaksi_simpanan WHERE id_anggota IN %s`, anggotaScope),
		fmt.Sprintf(`DELETE FROM transaksi_unit_usaha WHERE id_koperasi IN (%s) AND id_transaksi_asal IS NOT NULL`, koperasi),
		fmt.Sprintf(`DELETE FROM transaksi_unit_usaha WHERE id_koperasi IN (%s)`, koperasi),
		// Rincian dulu, lalu baris pembalik (FK diri), lalu transaksi asal.
		fmt.Sprintf(`DELETE FROM pembelian_item WHERE id_pembelian IN (SELECT id_pembelian FROM pembelian WHERE id_koperasi IN (%s))`, koperasi),
		fmt.Sprintf(`DELETE FROM pembelian WHERE id_koperasi IN (%s) AND id_pembelian_asal IS NOT NULL`, koperasi),
		fmt.Sprintf(`DELETE FROM pembelian WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM penjualan_item WHERE id_penjualan IN (SELECT id_penjualan FROM penjualan WHERE id_koperasi IN (%s))`, koperasi),
		fmt.Sprintf(`DELETE FROM penjualan WHERE id_koperasi IN (%s) AND id_penjualan_asal IS NOT NULL`, koperasi),
		fmt.Sprintf(`DELETE FROM penjualan WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM mutasi_stok WHERE id_barang IN %s`, barangScope),
		fmt.Sprintf(`DELETE FROM harga_barang WHERE id_barang IN %s`, barangScope),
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

// ----------------------------------------------------------------------------
// Helper assertion
// ----------------------------------------------------------------------------

func retailTestCount(t *testing.T, pool *pgxpool.Pool, query string, args ...any) int {
	t.Helper()
	var total int
	if err := pool.QueryRow(context.Background(), query, args...).Scan(&total); err != nil {
		t.Fatalf("hitung baris (%s): %v", query, err)
	}
	return total
}

func retailTestScalarInt64(t *testing.T, pool *pgxpool.Pool, query string, args ...any) int64 {
	t.Helper()
	var value int64
	if err := pool.QueryRow(context.Background(), query, args...).Scan(&value); err != nil {
		t.Fatalf("baca skalar (%s): %v", query, err)
	}
	return value
}

func retailTestScalarString(t *testing.T, pool *pgxpool.Pool, query string, args ...any) string {
	t.Helper()
	var value string
	if err := pool.QueryRow(context.Background(), query, args...).Scan(&value); err != nil {
		t.Fatalf("baca skalar (%s): %v", query, err)
	}
	return value
}

// retailTestOpError memastikan error adalah kegagalan bisnis retail dan
// mengembalikan struktur kode/status/detail kontrak.
func retailTestOpError(t *testing.T, err error, wantStatus int, wantCode string) *RetailOperationError {
	t.Helper()
	if err == nil {
		t.Fatalf("err = nil, ingin %d %s", wantStatus, wantCode)
	}
	var opErr *RetailOperationError
	if !errors.As(err, &opErr) {
		t.Fatalf("err = %v (%T), ingin *RetailOperationError", err, err)
	}
	if opErr.HTTPStatus != wantStatus || opErr.Code != wantCode {
		t.Fatalf("op error = %d %s, ingin %d %s (%s)",
			opErr.HTTPStatus, opErr.Code, wantStatus, wantCode, opErr.Message)
	}
	// Sentinels harus tetap dapat dicocokkan lewat errors.Is untuk handler.
	if mapped := opErr.Unwrap(); mapped == nil {
		t.Fatalf("kode %s tidak dipetakan ke sentinel", wantCode)
	}
	return opErr
}

// retailTestBody mem-parse body hasil tulis idempoten menjadi data bertipe T.
func retailTestBody[T any](t *testing.T, result *RetailHTTPResult, wantStatus int) T {
	t.Helper()
	if result == nil {
		t.Fatal("hasil tulis nil")
	}
	if result.StatusCode != wantStatus {
		t.Fatalf("status = %d, ingin %d (body=%s)", result.StatusCode, wantStatus, string(result.Body))
	}
	var envelope struct {
		Success bool            `json:"success"`
		Data    json.RawMessage `json:"data"`
	}
	if err := json.Unmarshal(result.Body, &envelope); err != nil {
		t.Fatalf("baca envelope: %v (body=%s)", err, string(result.Body))
	}
	if !envelope.Success {
		t.Fatalf("success = false pada body %s", string(result.Body))
	}
	var data T
	if err := json.Unmarshal(envelope.Data, &data); err != nil {
		t.Fatalf("baca data: %v (body=%s)", err, string(result.Body))
	}
	return data
}

func retailTestStrPtr(value string) *string { return &value }
func retailTestIntPtr(value int) *int       { return &value }
func retailTestInt64Ptr(value int64) *int64 { return &value }

// retailTestToday — tanggal Jakarta, zona yang dipakai kontrak retail.
func retailTestToday() string {
	return time.Now().In(time.FixedZone("Asia/Jakarta", 7*3600)).Format("2006-01-02")
}

// retailTestHash menghitung hash idempotensi kanonik dari body JSON.
func retailTestHash(t *testing.T, body any) string {
	t.Helper()
	encoded, err := json.Marshal(body)
	if err != nil {
		t.Fatalf("marshal body idempotensi: %v", err)
	}
	return HashIdempotentRequest(encoded)
}

// retailTestJSONFields mengembalikan himpunan nama field JSON sebuah struct.
func retailTestJSONFields(value any) map[string]bool {
	typ := reflect.TypeOf(value)
	fields := make(map[string]bool, typ.NumField())
	for i := 0; i < typ.NumField(); i++ {
		name := strings.Split(typ.Field(i).Tag.Get("json"), ",")[0]
		if name != "" && name != "-" {
			fields[name] = true
		}
	}
	return fields
}

// TestRetailAC25BarangMaster — membuktikan AC25: daftar barang mendukung
// filter q/status/stok berpaginasi dengan ambang server, create selalu
// berstok 0 dan menolak kode duplikat per unit, detail memuat master + stok
// berjalan + harga aktif + mutasi terakhir, patch bersifat parsial dan tidak
// menerima field stok, penonaktifan tidak menghapus histori, dan kewenangan
// Pengelola diperiksa server-side per unit.
func TestRetailAC25BarangMaster(t *testing.T) {
	pool := retailTestPool(t)
	tenant, _, cleanup := seedRetailTenant(t, pool)
	defer cleanup()

	svc := retailTestService(pool)
	ctx := context.Background()
	today := retailTestToday()

	// --- Daftar barang: filter q / status / stok (ambang dari server) -------
	listUnitA := func(query, status, stok *string) ([]models.RetailBarang, int) {
		t.Helper()
		items, total, err := svc.ListBarang(ctx, tenant.PengurusA, tenant.KoperasiA,
			tenant.UnitA, query, status, stok, 1, 100)
		if err != nil {
			t.Fatalf("list barang unit A: %v", err)
		}
		return items, total
	}

	all, total := listUnitA(nil, nil, nil)
	if total != 6 || len(all) != 6 {
		t.Fatalf("list tanpa filter = %d baris (total %d), ingin 6", len(all), total)
	}
	// Urutan deterministik kontrak: nama_barang ASC, lalu id_barang ASC.
	wantOrder := []string{"Apel Fuji", "Beras Premium", "Cokelat Batang",
		"Deterjen Bubuk", "Ekstrak Vanila", "Fotokopi Kertas"}
	for i, want := range wantOrder {
		if all[i].NamaBarang != want {
			t.Fatalf("urutan[%d] = %q, ingin %q", i, all[i].NamaBarang, want)
		}
	}

	habis, totalHabis := listUnitA(nil, nil, retailTestStrPtr("habis"))
	if totalHabis != 2 || len(habis) != 2 {
		t.Fatalf("stok=habis = %d baris (total %d), ingin 2", len(habis), totalHabis)
	}
	for _, item := range habis {
		if item.StokSaatIni != 0 {
			t.Fatalf("stok=habis memuat %q dengan stok %d", item.NamaBarang, item.StokSaatIni)
		}
	}

	menipis, totalMenipis := listUnitA(nil, nil, retailTestStrPtr("menipis"))
	if totalMenipis != 2 || len(menipis) != 2 {
		t.Fatalf("stok=menipis = %d baris (total %d), ingin 2", len(menipis), totalMenipis)
	}
	// Ambang berasal dari konfigurasi server (RetailStokMenipisAmbang), bukan
	// dari angka yang dikirim klien: 1..ambang masuk "menipis".
	for _, item := range menipis {
		if item.StokSaatIni <= 0 || item.StokSaatIni > RetailStokMenipisAmbang {
			t.Fatalf("stok=menipis memuat %q dengan stok %d (ambang %d)",
				item.NamaBarang, item.StokSaatIni, RetailStokMenipisAmbang)
		}
	}

	// `tersedia` berarti stok > 0 (bukan > ambang), sehingga himpunan
	// menipis ⊂ tersedia: 3 dari 6 barang unit A berstok, sisanya habis.
	tersedia, totalTersedia := listUnitA(nil, nil, retailTestStrPtr("tersedia"))
	if totalTersedia != 4 || len(tersedia) != 4 {
		t.Fatalf("stok=tersedia = %d baris (total %d), ingin 4", len(tersedia), totalTersedia)
	}
	for _, item := range tersedia {
		if item.StokSaatIni <= 0 {
			t.Fatalf("stok=tersedia memuat %q dengan stok %d", item.NamaBarang, item.StokSaatIni)
		}
	}

	nonaktif, totalNonaktif := listUnitA(nil, retailTestStrPtr("Nonaktif"), nil)
	if totalNonaktif != 1 || len(nonaktif) != 1 || nonaktif[0].KodeBarang != "RTL-DTG" {
		t.Fatalf("status=Nonaktif = %+v (total %d), ingin hanya RTL-DTG", nonaktif, totalNonaktif)
	}

	cari, totalCari := listUnitA(retailTestStrPtr("beras"), nil, nil)
	if totalCari != 1 || len(cari) != 1 || cari[0].IDBarang != 1_000_072 {
		t.Fatalf("q=beras = %+v (total %d), ingin hanya Beras Premium", cari, totalCari)
	}

	// Paginasi + meta.total: halaman kedua berisi 2 dari 6 baris.
	halaman2, totalHalaman := listUnitA(nil, nil, nil)
	_ = halaman2
	items2, total2, err := svc.ListBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		nil, nil, nil, 3, 2)
	if err != nil {
		t.Fatalf("list barang halaman 3: %v", err)
	}
	if total2 != totalHalaman || len(items2) != 2 {
		t.Fatalf("halaman 3 limit 2 = %d baris (total %d), ingin 2 dari %d",
			len(items2), total2, totalHalaman)
	}
	if items2[0].NamaBarang != wantOrder[4] || items2[1].NamaBarang != wantOrder[5] {
		t.Fatalf("halaman 3 = [%q %q], ingin [%q %q]",
			items2[0].NamaBarang, items2[1].NamaBarang, wantOrder[4], wantOrder[5])
	}

	// Nilai filter di luar kontrak ditolak sebagai input tidak valid.
	if _, _, err := svc.ListBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		nil, retailTestStrPtr("Arsip"), nil, 1, 20); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("status=Arsip: err = %v, ingin ErrRetailInvalidInput", err)
	}
	if _, _, err := svc.ListBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitA,
		nil, nil, retailTestStrPtr("kosong"), 1, 20); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("stok=kosong: err = %v, ingin ErrRetailInvalidInput", err)
	}

	// --- Create: 201, stok selalu 0, kode duplikat ditolak ------------------
	// Kontrak #5.2: stok tidak dapat dikirim klien. Tipe input service tidak
	// memiliki field stok sama sekali, sehingga tidak ada jalur menulis stok.
	for _, forbidden := range []string{"stok", "stok_saat_ini", "stok_awal", "stok_minimum"} {
		if retailTestJSONFields(models.RetailBarangInput{})[forbidden] {
			t.Fatalf("RetailBarangInput masih menerima field %q", forbidden)
		}
		if retailTestJSONFields(models.RetailBarangPatch{})[forbidden] {
			t.Fatalf("RetailBarangPatch masih menerima field %q", forbidden)
		}
	}

	dibuat, err := svc.CreateBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitB,
		models.RetailBarangInput{
			KodeBarang: "  RTL-NEW  ", NamaBarang: "  Minyak Goreng  ", Satuan: "botol",
			HargaJualAktif: retailTestInt64Ptr(12_000),
		})
	if err != nil {
		t.Fatalf("create barang: %v", err)
	}
	if dibuat.StokSaatIni != 0 {
		t.Fatalf("create barang stok = %d, ingin 0 (stok hanya dari transaksi)", dibuat.StokSaatIni)
	}
	if dibuat.KodeBarang != "RTL-NEW" || dibuat.NamaBarang != "Minyak Goreng" {
		t.Fatalf("create barang tidak di-trim: %+v", dibuat)
	}
	if dibuat.Status != "Aktif" {
		t.Fatalf("create barang status = %q, ingin Aktif", dibuat.Status)
	}
	if dibuat.HargaJualAktif == nil || *dibuat.HargaJualAktif != 12_000 {
		t.Fatalf("create barang harga = %v, ingin 12000", dibuat.HargaJualAktif)
	}
	// Stok benar-benar 0 di database, bukan hanya di respons.
	if stokDB := retailTestScalarInt64(t, pool,
		`SELECT stok_saat_ini FROM barang WHERE id_barang = $1`, dibuat.IDBarang); stokDB != 0 {
		t.Fatalf("stok DB barang baru = %d, ingin 0", stokDB)
	}

	// Kode duplikat pada unit yang sama → 409 BARANG_EXISTS. Keunikan ditegakkan
	// unique index (id_unit_kerja, kode_barang) sehingga kode identik ditolak.
	_, err = svc.CreateBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitB,
		models.RetailBarangInput{
			KodeBarang: "RTL-NEW", NamaBarang: "Duplikat", Satuan: "pcs",
		})
	retailTestOpError(t, err, 409, "BARANG_EXISTS")
	if !errors.Is(err, ErrRetailBarangExists) {
		t.Fatalf("errors.Is(err, ErrRetailBarangExists) = false: %v", err)
	}
	if n := retailTestCount(t, pool,
		`SELECT count(*) FROM barang WHERE id_unit_kerja = $1`, tenant.UnitB); n != 2 {
		t.Fatalf("barang unit B = %d, ingin 2 (duplikat tidak tersimpan)", n)
	}

	// Unit nonaktif tidak menerima barang baru.
	_, err = svc.CreateBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitNonaktif,
		models.RetailBarangInput{KodeBarang: "RTL-X", NamaBarang: "X", Satuan: "pcs"})
	retailTestOpError(t, err, 409, "UNIT_USAHA_NONAKTIF")

	// --- Mutasi nyata lewat pembelian, lalu detail membaca mutasi terakhir --
	beliInput := models.RetailPembelianInput{
		TanggalPembelian: today,
		NamaPemasok:      retailTestStrPtr("Pemasok Uji AC25"),
		NomorFaktur:      retailTestStrPtr("FAK-AC25"),
		Items: []models.RetailPembelianItemInput{{
			IDBarang: dibuat.IDBarang, Jumlah: 10, HargaBeliPerUnit: 10_000,
		}},
	}
	beli, err := svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitB,
		"ac25-beli-0001", retailTestHash(t, beliInput), beliInput)
	if err != nil {
		t.Fatalf("create pembelian unit B: %v", err)
	}
	beliData := retailTestBody[models.RetailPembelian](t, beli, 201)

	detail, err := svc.BarangDetail(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitB,
		dibuat.IDBarang)
	if err != nil {
		t.Fatalf("detail barang: %v", err)
	}
	if detail.StokSaatIni != 10 {
		t.Fatalf("detail stok = %d, ingin 10", detail.StokSaatIni)
	}
	if detail.IDUnitUsaha != tenant.UnitB {
		t.Fatalf("detail id_unit_usaha = %d, ingin %d", detail.IDUnitUsaha, tenant.UnitB)
	}
	if detail.HargaJualAktif == nil || *detail.HargaJualAktif != 12_000 {
		t.Fatalf("detail harga aktif = %v, ingin 12000", detail.HargaJualAktif)
	}
	if detail.MutasiTerakhir == nil {
		t.Fatal("detail mutasi_terakhir nil, ingin mutasi Pembelian")
	}
	if detail.MutasiTerakhir.Jenis != "Pembelian" {
		t.Fatalf("mutasi_terakhir.jenis = %q, ingin Pembelian", detail.MutasiTerakhir.Jenis)
	}
	if detail.MutasiTerakhir.JumlahMasuk != 10 || detail.MutasiTerakhir.StokSetelah != 10 {
		t.Fatalf("mutasi_terakhir = masuk %d stok_setelah %d, ingin 10/10",
			detail.MutasiTerakhir.JumlahMasuk, detail.MutasiTerakhir.StokSetelah)
	}
	if detail.MutasiTerakhir.Sumber.IDTransaksi != int64(beliData.IDPembelian) ||
		detail.MutasiTerakhir.Sumber.Jenis != "Pembelian" {
		t.Fatalf("mutasi_terakhir.sumber = %+v, ingin Pembelian/%d",
			detail.MutasiTerakhir.Sumber, beliData.IDPembelian)
	}
	if len(detail.RiwayatHarga) != 1 || detail.RiwayatHarga[0].HargaJual != 12_000 {
		t.Fatalf("riwayat harga awal = %+v, ingin satu baris 12000", detail.RiwayatHarga)
	}

	// --- Patch parsial: hanya nama, lalu harga (histori harga bertambah) ----
	diPatch, err := svc.UpdateBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitB,
		dibuat.IDBarang, models.RetailBarangPatch{NamaBarang: retailTestStrPtr("Minyak Goreng Premium")})
	if err != nil {
		t.Fatalf("patch nama barang: %v", err)
	}
	if diPatch.NamaBarang != "Minyak Goreng Premium" {
		t.Fatalf("nama setelah patch = %q", diPatch.NamaBarang)
	}
	// Field yang tidak dikirim tidak berubah.
	if diPatch.KodeBarang != "RTL-NEW" || diPatch.Satuan != "botol" ||
		diPatch.HargaJualAktif == nil || *diPatch.HargaJualAktif != 12_000 {
		t.Fatalf("patch parsial merusak field lain: %+v", diPatch.RetailBarang)
	}

	diPatch, err = svc.UpdateBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitB,
		dibuat.IDBarang, models.RetailBarangPatch{HargaJualAktif: retailTestInt64Ptr(13_500)})
	if err != nil {
		t.Fatalf("patch harga barang: %v", err)
	}
	if diPatch.HargaJualAktif == nil || *diPatch.HargaJualAktif != 13_500 {
		t.Fatalf("harga setelah patch = %v, ingin 13500", diPatch.HargaJualAktif)
	}
	if len(diPatch.RiwayatHarga) != 2 {
		t.Fatalf("riwayat harga = %d baris, ingin 2", len(diPatch.RiwayatHarga))
	}
	if diPatch.RiwayatHarga[0].HargaJual != 13_500 {
		t.Fatalf("riwayat harga terbaru = %d, ingin 13500", diPatch.RiwayatHarga[0].HargaJual)
	}
	if n := retailTestCount(t, pool,
		`SELECT count(*) FROM harga_barang WHERE id_barang = $1`, dibuat.IDBarang); n != 2 {
		t.Fatalf("harga_barang = %d baris, ingin 2", n)
	}
	// harga_jual_aktif di master ikut berubah.
	if hargaDB := retailTestScalarInt64(t, pool,
		`SELECT harga_jual_aktif FROM barang WHERE id_barang = $1`, dibuat.IDBarang); hargaDB != 13_500 {
		t.Fatalf("harga_jual_aktif DB = %d, ingin 13500", hargaDB)
	}

	// --- Penonaktifan tidak menghapus histori ------------------------------
	nonaktifBarang, err := svc.UpdateBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitB,
		dibuat.IDBarang, models.RetailBarangPatch{Status: retailTestStrPtr("Nonaktif")})
	if err != nil {
		t.Fatalf("nonaktifkan barang: %v", err)
	}
	if nonaktifBarang.Status != "Nonaktif" {
		t.Fatalf("status setelah nonaktif = %q", nonaktifBarang.Status)
	}
	// Barang, histori harga, dan mutasi stok tetap utuh.
	if n := retailTestCount(t, pool,
		`SELECT count(*) FROM barang WHERE id_barang = $1`, dibuat.IDBarang); n != 1 {
		t.Fatalf("barang setelah nonaktif = %d baris, ingin 1 (histori tidak dihapus)", n)
	}
	if len(nonaktifBarang.RiwayatHarga) != 2 {
		t.Fatalf("riwayat harga setelah nonaktif = %d, ingin 2", len(nonaktifBarang.RiwayatHarga))
	}
	if nonaktifBarang.MutasiTerakhir == nil || nonaktifBarang.MutasiTerakhir.Jenis != "Pembelian" {
		t.Fatalf("mutasi terakhir hilang setelah nonaktif: %+v", nonaktifBarang.MutasiTerakhir)
	}
	if nonaktifBarang.StokSaatIni != 10 {
		t.Fatalf("stok setelah nonaktif = %d, ingin tetap 10", nonaktifBarang.StokSaatIni)
	}
	// Filter status=Nonaktif pada unit B menemukan barang tersebut.
	daftarNonaktifB, totalB, err := svc.ListBarang(ctx, tenant.PengurusA, tenant.KoperasiA,
		tenant.UnitB, nil, retailTestStrPtr("Nonaktif"), nil, 1, 50)
	if err != nil {
		t.Fatalf("list barang nonaktif unit B: %v", err)
	}
	if totalB != 1 || len(daftarNonaktifB) != 1 || daftarNonaktifB[0].IDBarang != dibuat.IDBarang {
		t.Fatalf("list nonaktif unit B = %+v (total %d), ingin hanya barang yang dinonaktifkan",
			daftarNonaktifB, totalB)
	}

	// --- Kewenangan: Pengelola hanya pada unit yang ditetapkan --------------
	// Pengelola A ditetapkan pada unit B sehingga boleh membaca dan menulis.
	if _, _, err := svc.ListBarang(ctx, tenant.PengelolaA, tenant.KoperasiA, tenant.UnitB,
		nil, nil, nil, 1, 10); err != nil {
		t.Fatalf("pengelola list barang unit sendiri: %v", err)
	}
	_, _, err = svc.ListBarang(ctx, tenant.PengelolaA, tenant.KoperasiA, tenant.UnitC,
		nil, nil, nil, 1, 10)
	retailTestOpError(t, err, 403, "FORBIDDEN")
	_, err = svc.CreateBarang(ctx, tenant.PengelolaA, tenant.KoperasiA, tenant.UnitC,
		models.RetailBarangInput{KodeBarang: "RTL-SCOPE", NamaBarang: "Scope", Satuan: "pcs"})
	retailTestOpError(t, err, 403, "FORBIDDEN")
	// Barang pada unit tenant lain diperlakukan sebagai tidak ditemukan.
	_, err = svc.BarangDetail(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitTenantB,
		dibuat.IDBarang)
	retailTestOpError(t, err, 404, "UNIT_USAHA_NOT_FOUND")
	// Pengguna tanpa permission baca barang (anggota) ditolak.
	if _, _, err := svc.ListBarang(ctx, tenant.AnggotaA, tenant.KoperasiA, tenant.UnitB,
		nil, nil, nil, 1, 10); err == nil {
		t.Fatal("anggota tanpa permission berhasil membaca daftar barang")
	}
}

// TestRetailAC26PembelianAtomicAndReversal — membuktikan AC26: list pembelian
// tanpa rincian item, create atomik sepuluh langkah (subtotal/total server,
// cek saldo, header+item, stok naik dengan mutasi Pembelian, satu baris Buku
// Kas debit 0/kredit total), saldo tidak cukup → 409 SALDO_BUKU_KAS_TIDAK_CUKUP
// tanpa apa pun tersimpan, detail lengkap, idempotensi replay, serta reversal
// dengan stok tidak cukup ditolak 409 STOK_TIDAK_CUKUP_UNTUK_REVERSAL.
func TestRetailAC26PembelianAtomicAndReversal(t *testing.T) {
	pool := retailTestPool(t)
	tenant, _, cleanup := seedRetailTenant(t, pool)
	defer cleanup()

	svc := retailTestService(pool)
	ctx := context.Background()
	today := retailTestToday()

	// Barang khusus unit C untuk seluruh skenario uji ini.
	brg1, err := svc.CreateBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		models.RetailBarangInput{KodeBarang: "RTL-C1", NamaBarang: "Beras C1", Satuan: "sak"})
	if err != nil {
		t.Fatalf("create barang C1: %v", err)
	}
	brg2, err := svc.CreateBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		models.RetailBarangInput{KodeBarang: "RTL-C2", NamaBarang: "Gula C2", Satuan: "kg"})
	if err != nil {
		t.Fatalf("create barang C2: %v", err)
	}

	// Pemasok master untuk pembelian ber-ref pemasok.
	pemasok, err := svc.CreatePemasok(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.RetailPemasokInput{Nama: "PT Sumber Pangan"})
	if err != nil {
		t.Fatalf("create pemasok: %v", err)
	}

	// --- Create: 201, total dihitung server, satu baris Buku Kas kredit -----
	in1 := models.RetailPembelianInput{
		TanggalPembelian: today,
		IDPemasok:        &pemasok.IDPemasok,
		NomorFaktur:      retailTestStrPtr("FAK-26-0001"),
		Items: []models.RetailPembelianItemInput{
			{IDBarang: brg1.IDBarang, Jumlah: 10, HargaBeliPerUnit: 20_000},
			{IDBarang: brg2.IDBarang, Jumlah: 5, HargaBeliPerUnit: 10_000,
				HargaJualBaru: retailTestInt64Ptr(12_500)},
		},
	}
	beli1, err := svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		"ac26-beli-0001", retailTestHash(t, in1), in1)
	if err != nil {
		t.Fatalf("create pembelian 1: %v", err)
	}
	beli1Data := retailTestBody[models.RetailPembelian](t, beli1, 201)
	if beli1Data.TotalPembelian != 250_000 { // 10×20k + 5×10k, dihitung server
		t.Fatalf("total_pembelian = %d, ingin 250000 (dihitung server)", beli1Data.TotalPembelian)
	}
	if len(beli1Data.Items) != 2 || beli1Data.Items[0].Subtotal != 200_000 {
		t.Fatalf("items = %+v, ingin subtotal 200000 + 50000", beli1Data.Items)
	}
	// Saldo awal 5.000.000 − 250.000 = 4.750.000.
	if beli1Data.BarisBukuKas == nil || beli1Data.BarisBukuKas.Debit != 0 ||
		beli1Data.BarisBukuKas.Kredit != 250_000 ||
		beli1Data.BarisBukuKas.SaldoSetelah != 4_750_000 {
		t.Fatalf("baris buku kas = %+v, ingin debit 0/kredit 250000/saldo 4750000",
			beli1Data.BarisBukuKas)
	}
	if beli1Data.BarisBukuKas.Kategori != "Pembelian Stok Unit Usaha" {
		t.Fatalf("kategori buku kas = %q", beli1Data.BarisBukuKas.Kategori)
	}
	if beli1Data.Pemasok.IDPemasok == nil || *beli1Data.Pemasok.IDPemasok != pemasok.IDPemasok {
		t.Fatalf("pemasok header = %+v, ingin id %d", beli1Data.Pemasok, pemasok.IDPemasok)
	}
	// Harga jual baru diterapkan pada master + histori.
	if hargaDB := retailTestScalarInt64(t, pool,
		`SELECT harga_jual_aktif FROM barang WHERE id_barang = $1`, brg2.IDBarang); hargaDB != 12_500 {
		t.Fatalf("harga jual baru = %d, ingin 12500", hargaDB)
	}
	// Stok benar-benar naik di database.
	if stok := retailTestScalarInt64(t, pool,
		`SELECT stok_saat_ini FROM barang WHERE id_barang = $1`, brg1.IDBarang); stok != 10 {
		t.Fatalf("stok C1 = %d, ingin 10", stok)
	}
	// Satu transaksi = satu baris buku kas (uq_buku_kas_sumber menegakkan).
	if n := retailTestCount(t, pool,
		`SELECT count(*) FROM buku_kas WHERE sumber_jenis='Pembelian' AND sumber_id = $1`,
		beli1Data.IDPembelian); n != 1 {
		t.Fatalf("baris buku kas pembelian = %d, ingin 1", n)
	}

	// --- List: tanpa rincian item, filter id_pemasok/q/status ---------------
	list, totalList, err := svc.ListPembelian(ctx, tenant.PengurusA, tenant.KoperasiA,
		tenant.UnitC, nil, nil, nil, nil, &pemasok.IDPemasok, 1, 20)
	if err != nil {
		t.Fatalf("list pembelian: %v", err)
	}
	if totalList != 1 || len(list) != 1 || list[0].IDPembelian != beli1Data.IDPembelian {
		t.Fatalf("list pembelian = %+v (total %d), ingin 1 baris id %d",
			list, totalList, beli1Data.IDPembelian)
	}
	if list[0].Pemasok.IDPemasok == nil || *list[0].Pemasok.IDPemasok != pemasok.IDPemasok {
		t.Fatalf("list pemasok ref = %+v", list[0].Pemasok)
	}
	// q mencocokkan nomor faktur.
	if _, n := func() ([]models.RetailPembelianListItem, int) {
		items, tot, err := svc.ListPembelian(ctx, tenant.PengurusA, tenant.KoperasiA,
			tenant.UnitC, nil, nil, retailTestStrPtr("FAK-26-0001"), nil, nil, 1, 20)
		if err != nil {
			t.Fatalf("list q: %v", err)
		}
		return items, tot
	}(); n != 1 {
		t.Fatalf("q=FAK-26-0001 = %d baris, ingin 1", n)
	}
	if _, n := func() ([]models.RetailPembelianListItem, int) {
		items, tot, err := svc.ListPembelian(ctx, tenant.PengurusA, tenant.KoperasiA,
			tenant.UnitC, nil, nil, nil, retailTestStrPtr("Dibalik"), nil, 1, 20)
		if err != nil {
			t.Fatalf("list status Dibalik: %v", err)
		}
		return items, tot
	}(); n != 0 {
		t.Fatalf("status=Dibalik sebelum reversal = %d baris, ingin 0", n)
	}

	// --- Saldo tidak cukup: 409, detail, dan tidak ada yang tersimpan -------
	inSaldo := models.RetailPembelianInput{
		TanggalPembelian: today,
		NamaPemasok:      retailTestStrPtr("Pemasok Mahal"),
		Items: []models.RetailPembelianItemInput{{
			IDBarang: brg1.IDBarang, Jumlah: 1000, HargaBeliPerUnit: 100_000, // 100jt > saldo
		}},
	}
	err = func() error {
		_, e := svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
			"ac26-beli-saldo", retailTestHash(t, inSaldo), inSaldo)
		return e
	}()
	opSaldo := retailTestOpError(t, err, 409, "SALDO_BUKU_KAS_TIDAK_CUKUP")
	if !errors.Is(err, ErrRetailSaldoTidakCukup) {
		t.Fatalf("errors.Is saldo tidak cukup = false: %v", err)
	}
	detailSaldo, ok := opSaldo.Details.(RetailSaldoErrorDetail)
	if !ok {
		t.Fatalf("details saldo = %T, ingin RetailSaldoErrorDetail", opSaldo.Details)
	}
	if detailSaldo.SaldoSaatIni != 4_750_000 || detailSaldo.TotalPembelian != 100_000_000 ||
		detailSaldo.Kekurangan != 95_250_000 {
		t.Fatalf("detail saldo = %+v, ingin saldo 4750000/total 100000000/kurang 95250000",
			detailSaldo)
	}
	// Tidak ada apa pun tersimpan: jumlah pembelian & buku kas tidak berubah.
	if n := retailTestCount(t, pool,
		`SELECT count(*) FROM pembelian WHERE id_koperasi = $1`, tenant.KoperasiA); n != 1 {
		t.Fatalf("pembelian tersimpan setelah gagal = %d, ingin 1 (atomik)", n)
	}
	if n := retailTestCount(t, pool,
		`SELECT count(*) FROM buku_kas WHERE id_koperasi = $1 AND sumber_jenis='Pembelian'`,
		tenant.KoperasiA); n != 1 {
		t.Fatalf("buku kas setelah gagal = %d, ingin 1 (atomik)", n)
	}
	// Klaim idempotensi pada kegagalan dilepas sehingga retry berikutnya jalan.
	if n := retailTestCount(t, pool,
		`SELECT count(*) FROM idempotency_key WHERE id_koperasi = $1 AND kunci = 'ac26-beli-saldo'`,
		tenant.KoperasiA); n != 0 {
		t.Fatalf("klaim idempotensi gagal tidak dilepas (%d baris)", n)
	}

	// --- Idempotensi: replay respons tersimpan, tanpa baris baru ------------
	replay, err := svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		"ac26-beli-0001", retailTestHash(t, in1), in1)
	if err != nil {
		t.Fatalf("replay pembelian 1: %v", err)
	}
	if !replay.Replayed {
		t.Fatal("replay.Replayed = false, ingin true")
	}
	if replay.StatusCode != 201 || !bytesEqualJSON(t, replay.Body, beli1.Body) {
		t.Fatalf("replay body berbeda dari respons asli: %s vs %s", replay.Body, beli1.Body)
	}
	if n := retailTestCount(t, pool,
		`SELECT count(*) FROM pembelian WHERE id_koperasi = $1`, tenant.KoperasiA); n != 1 {
		t.Fatalf("replay membuat pembelian baru (%d baris), ingin tetap 1", n)
	}
	// Key sama + body beda → 422 IDEMPOTENCY_KEY_REUSED.
	in1Diubah := in1
	in1Diubah.NomorFaktur = retailTestStrPtr("FAK-26-BEDA")
	_, err = svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		"ac26-beli-0001", retailTestHash(t, in1Diubah), in1Diubah)
	retailTestOpError(t, err, 422, "IDEMPOTENCY_KEY_REUSED")

	// Key tanpa klaim bila kosong → 400 MISSING_IDEMPOTENCY_KEY.
	_, err = svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		"", retailTestHash(t, in1), in1)
	retailTestOpError(t, err, 400, "MISSING_IDEMPOTENCY_KEY")

	// --- Detail: supplier, invoice, items, buku kas, aktor, pembalikan ------
	detail, err := svc.PembelianDetail(ctx, tenant.PengurusA, tenant.KoperasiA,
		tenant.UnitC, beli1Data.IDPembelian)
	if err != nil {
		t.Fatalf("detail pembelian: %v", err)
	}
	if detail.Pemasok.Nama != "PT Sumber Pangan" || detail.NomorFaktur == nil ||
		*detail.NomorFaktur != "FAK-26-0001" {
		t.Fatalf("detail header = pemasok %+v faktur %v", detail.Pemasok, detail.NomorFaktur)
	}
	if detail.DicatatOleh.IDUser != tenant.PengurusA {
		t.Fatalf("dicatat_oleh = %+v, ingin user %d", detail.DicatatOleh, tenant.PengurusA)
	}
	if detail.Pembalikan != nil {
		t.Fatalf("pembalikan sebelum reversal = %+v, ingin nil", detail.Pembalikan)
	}

	// --- Reversal pembelian: stok turun, mutasi Pembalikan, kas debit -------
	inJual := models.RetailPenjualanInput{
		TanggalPenjualan: today, Metode: "Tunai", JenisPelanggan: "Umum",
		Items: []models.RetailPenjualanItemInput{{
			IDBarang: brg1.IDBarang, Jumlah: 9, HargaJualPerUnit: 25_000,
		}},
	}
	jual, err := svc.CreatePenjualan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		"ac26-jual-0001", retailTestHash(t, inJual), inJual)
	if err != nil {
		t.Fatalf("create penjualan prasyarat reversal: %v", err)
	}
	jualData := retailTestBody[models.RetailPenjualan](t, jual, 201)

	// Stok C1 tinggal 1; membalik pembelian 10 unit harus ditolak.
	err = func() error {
		_, e := svc.ReversePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
			beli1Data.IDPembelian, "ac26-balik-0001", retailTestHash(t,
				models.RetailPembalikanInput{Alasan: "uji stok kurang"}), "uji stok kurang")
		return e
	}()
	opStokRev := retailTestOpError(t, err, 409, "STOK_TIDAK_CUKUP_UNTUK_REVERSAL")
	if !errors.Is(err, ErrRetailStokTidakCukupReversal) {
		t.Fatalf("errors.Is stok reversal = false: %v", err)
	}
	detailStokRev, ok := opStokRev.Details.(RetailStockErrorDetail)
	if !ok || detailStokRev.IDBarang != brg1.IDBarang || detailStokRev.Diminta != 10 ||
		detailStokRev.Tersedia != 1 {
		t.Fatalf("detail stok reversal = %+v, ingin diminta 10 tersedia 1", opStokRev.Details)
	}
	if n := retailTestCount(t, pool,
		`SELECT count(*) FROM pembelian WHERE id_pembelian_asal = $1`, beli1Data.IDPembelian); n != 0 {
		t.Fatalf("pembalikan tersimpan meski stok tidak cukup (%d baris)", n)
	}

	// Penjualan dibalik dulu agar stok kembali 10, lalu reversal pembelian jalan.
	_, err = svc.ReversePenjualan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		int(jualData.IDPenjualan), "ac26-balik-jual-1", retailTestHash(t,
			models.RetailPembalikanInput{Alasan: "persiapan uji pembalikan pembelian"}),
		"persiapan uji pembalikan pembelian")
	if err != nil {
		t.Fatalf("reversal penjualan prasyarat: %v", err)
	}
	balik, err := svc.ReversePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		beli1Data.IDPembelian, "ac26-balik-0002", retailTestHash(t,
			models.RetailPembalikanInput{Alasan: "barang rusak"}), "barang rusak")
	if err != nil {
		t.Fatalf("reversal pembelian: %v", err)
	}
	balikData := retailTestBody[models.RetailPembelian](t, balik, 200)
	if balikData.IDPembelian == beli1Data.IDPembelian || balikData.Pembalikan == nil ||
		balikData.Pembalikan.IDTransaksiAsal != int64(beli1Data.IDPembelian) {
		t.Fatalf("respons reversal = %+v, ingin baris baru menunjuk asal %d",
			balikData.Pembalikan, beli1Data.IDPembelian)
	}
	// Status asal Dibalik di database, bukan dihapus.
	if statusDB := retailTestScalarString(t, pool,
		`SELECT status FROM pembelian WHERE id_pembelian = $1`, beli1Data.IDPembelian); statusDB != "Dibalik" {
		t.Fatalf("status pembelian asal = %q, ingin Dibalik", statusDB)
	}
	// Stok kembali 0; mutasi 'Pembalikan Pembelian' tercatat.
	if stok := retailTestScalarInt64(t, pool,
		`SELECT stok_saat_ini FROM barang WHERE id_barang = $1`, brg1.IDBarang); stok != 0 {
		t.Fatalf("stok C1 setelah reversal = %d, ingin 0", stok)
	}
	if n := retailTestCount(t, pool,
		`SELECT count(*) FROM mutasi_stok WHERE id_barang = $1 AND jenis = 'Pembalikan Pembelian'`,
		brg1.IDBarang); n != 1 {
		t.Fatalf("mutasi Pembalikan Pembelian = %d baris, ingin 1", n)
	}
	// Baris kas pembalik: debit=total, kredit=0, sumber_jenis Pembalikan.
	var debitRev, kreditRev int64
	if err := pool.QueryRow(ctx, `
		SELECT debit, kredit FROM buku_kas
		WHERE sumber_jenis = 'Pembalikan' AND sumber_id = $1
	`, balikData.IDPembelian).Scan(&debitRev, &kreditRev); err != nil {
		t.Fatalf("baca baris kas pembalik: %v", err)
	}
	if debitRev != 250_000 || kreditRev != 0 {
		t.Fatalf("kas pembalik = debit %d kredit %d, ingin 250000/0", debitRev, kreditRev)
	}
	// Pembalikan kedua pada transaksi yang sama → 409 PEMBELIAN_ALREADY_REVERSED.
	_, err = svc.ReversePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		beli1Data.IDPembelian, "ac26-balik-0003", retailTestHash(t,
			models.RetailPembalikanInput{Alasan: "ganda"}), "ganda")
	retailTestOpError(t, err, 409, "PEMBELIAN_ALREADY_REVERSED")

	// Status filter list sekarang membedakan Tercatat vs Dibalik.
	if _, n := func() ([]models.RetailPembelianListItem, int) {
		items, tot, err := svc.ListPembelian(ctx, tenant.PengurusA, tenant.KoperasiA,
			tenant.UnitC, nil, nil, nil, retailTestStrPtr("Dibalik"), nil, 1, 20)
		if err != nil {
			t.Fatalf("list Dibalik: %v", err)
		}
		return items, tot
	}(); n != 1 {
		t.Fatalf("status=Dibalik setelah reversal = %d baris, ingin 1", n)
	}

	// --- Barang tidak ada pada unit → 404 BARANG_NOT_FOUND ------------------
	inAsing := models.RetailPembelianInput{
		TanggalPembelian: today, NamaPemasok: retailTestStrPtr("Pemasok Lain"),
		Items: []models.RetailPembelianItemInput{{
			IDBarang: brg1.IDBarang, Jumlah: 1, HargaBeliPerUnit: 1_000,
		}},
	}
	// brg1 milik unit C; pada unit B barang tidak ditemukan.
	_, err = svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitB,
		"ac26-beli-asing", retailTestHash(t, inAsing), inAsing)
	retailTestOpError(t, err, 404, "BARANG_NOT_FOUND")
}

// TestRetailAC27StokDanMutasiStok — membuktikan AC27: daftar stok mengembalikan
// identitas barang, stok_saat_ini, harga jual aktif, nilai persediaan
// dihitung server (stok × harga), serta mutasi terakhir; ledger mutasi mendukung
// filter id_barang/jenis/dari/sampai berpaginasi dan bersifat read-only
// (service tidak menyediakan jalur tulis apa pun di luar transaksi).
func TestRetailAC27StokDanMutasiStok(t *testing.T) {
	pool := retailTestPool(t)
	tenant, _, cleanup := seedRetailTenant(t, pool)
	defer cleanup()

	svc := retailTestService(pool)
	ctx := context.Background()
	today := retailTestToday()

	// Dua barang di unit D; satu dibeli, satu tidak pernah bergerak.
	brgA, err := svc.CreateBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		models.RetailBarangInput{KodeBarang: "RTL-D1", NamaBarang: "Kopi D1", Satuan: "pcs"})
	if err != nil {
		t.Fatalf("create barang D1: %v", err)
	}
	if _, err := pool.Exec(ctx, `
		UPDATE barang SET harga_jual_aktif = $2 WHERE id_barang = $1
	`, brgA.IDBarang, int64(9_000)); err != nil {
		t.Fatalf("set harga jual: %v", err)
	}
	brgB, err := svc.CreateBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		models.RetailBarangInput{KodeBarang: "RTL-D2", NamaBarang: "Teh D2", Satuan: "pcs"})
	if err != nil {
		t.Fatalf("create barang D2: %v", err)
	}

	// Pembelian menaikkan stok A menjadi 7; stok B tetap 0.
	in := models.RetailPembelianInput{
		TanggalPembelian: today, NamaPemasok: retailTestStrPtr("Pemasok D"),
		Items: []models.RetailPembelianItemInput{{
			IDBarang: brgA.IDBarang, Jumlah: 7, HargaBeliPerUnit: 6_000,
		}},
	}
	beli, err := svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		"ac27-beli-0001", retailTestHash(t, in), in)
	if err != nil {
		t.Fatalf("create pembelian unit D: %v", err)
	}
	beliData := retailTestBody[models.RetailPembelian](t, beli, 201)

	// --- Stok list: nilai persediaan dihitung server ------------------------
	// Unit D juga memuat barang seed (1_000_080, 1_000_081) sehingga list
	// memuat 4 baris; fokus assertion pada dua barang yang dikelola uji ini.
	stok, totalStok, err := svc.ListStok(ctx, tenant.PengurusA, tenant.KoperasiA,
		tenant.UnitD, nil, nil, nil, 1, 50)
	if err != nil {
		t.Fatalf("list stok: %v", err)
	}
	if totalStok != 4 || len(stok) != 4 {
		t.Fatalf("list stok = %d baris (total %d), ingin 4", len(stok), totalStok)
	}
	byBarang := map[int]models.RetailStokRow{}
	for _, row := range stok {
		byBarang[row.Barang.IDBarang] = row
	}
	barangA := byBarang[brgA.IDBarang]
	barangB := byBarang[brgB.IDBarang]
	if barangA.StokSaatIni != 7 || barangA.HargaJualAktif == nil || *barangA.HargaJualAktif != 9_000 ||
		barangA.NilaiPersediaan != 63_000 {
		t.Fatalf("stok A = %+v, ingin stok 7 harga 9000 nilai 63000 (dihitung server)",
			barangA)
	}
	if barangB.StokSaatIni != 0 || barangB.NilaiPersediaan != 0 {
		t.Fatalf("stok B = %+v, ingin stok 0 nilai 0", barangB)
	}
	if barangA.MutasiTerakhir == nil || *barangA.MutasiTerakhir == "" {
		t.Fatal("mutasi_terakhir A kosong, ingin timestamp mutasi pembelian")
	}
	if barangB.MutasiTerakhir != nil {
		t.Fatalf("mutasi_terakhir B = %q, ingin nil (tanpa mutasi)", *barangB.MutasiTerakhir)
	}

	// Filter stok pada daftar stok konsisten dengan daftar barang: unit D
	// memuat 2 barang seed berstok 0 + brgB yang belum bergerak = 3 habis.
	if _, n := func() ([]models.RetailStokRow, int) {
		rows, tot, err := svc.ListStok(ctx, tenant.PengurusA, tenant.KoperasiA,
			tenant.UnitD, nil, nil, retailTestStrPtr("habis"), 1, 50)
		if err != nil {
			t.Fatalf("list stok habis: %v", err)
		}
		return rows, tot
	}(); n != 3 {
		t.Fatalf("stok=habis = %d baris, ingin 3", n)
	}

	// --- Ledger mutasi: filter id_barang / jenis / tanggal -------------------
	all, totalMutasi, err := svc.ListMutasiStok(ctx, tenant.PengurusA, tenant.KoperasiA,
		tenant.UnitD, nil, nil, nil, nil, 1, 50)
	if err != nil {
		t.Fatalf("list mutasi: %v", err)
	}
	if totalMutasi != 1 || len(all) != 1 {
		t.Fatalf("mutasi unit D = %d baris (total %d), ingin 1", len(all), totalMutasi)
	}
	if all[0].Jenis != "Pembelian" || all[0].JumlahMasuk != 7 || all[0].StokSetelah != 7 ||
		all[0].HppPerUnit == nil || *all[0].HppPerUnit != 6_000 {
		t.Fatalf("mutasi = %+v, ingin Pembelian masuk 7 stok 7 hpp 6000", all[0])
	}
	if all[0].Sumber.IDTransaksi != int64(beliData.IDPembelian) ||
		all[0].Sumber.Jenis != "Pembelian" {
		t.Fatalf("sumber mutasi = %+v, ingin Pembelian/%d", all[0].Sumber, beliData.IDPembelian)
	}

	// Filter id_barang: barang B tanpa mutasi.
	if _, n := func() ([]models.RetailMutasiStok, int) {
		rows, tot, err := svc.ListMutasiStok(ctx, tenant.PengurusA, tenant.KoperasiA,
			tenant.UnitD, &brgB.IDBarang, nil, nil, nil, 1, 50)
		if err != nil {
			t.Fatalf("list mutasi per barang: %v", err)
		}
		return rows, tot
	}(); n != 0 {
		t.Fatalf("mutasi barang B = %d baris, ingin 0", n)
	}
	// Filter jenis yang tidak dikenal ditolak.
	if _, _, err := svc.ListMutasiStok(ctx, tenant.PengurusA, tenant.KoperasiA,
		tenant.UnitD, nil, retailTestStrPtr("Import"), nil, nil, 1, 50);
		!errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("jenis=Import: err = %v, ingin ErrRetailInvalidInput", err)
	}
	// Rentang tanggal valid menemukan mutasi hari ini.
	hariIni := today
	if _, n := func() ([]models.RetailMutasiStok, int) {
		rows, tot, err := svc.ListMutasiStok(ctx, tenant.PengurusA, tenant.KoperasiA,
			tenant.UnitD, nil, nil, &hariIni, &hariIni, 1, 50)
		if err != nil {
			t.Fatalf("list mutasi tanggal: %v", err)
		}
		return rows, tot
	}(); n != 1 {
		t.Fatalf("mutasi hari ini = %d baris, ingin 1", n)
	}

	// --- Read-only: tidak ada jalur tulis pada service untuk ledger stok -----
	v := reflect.TypeOf(svc)
	for i := 0; i < v.NumMethod(); i++ {
		nama := v.Method(i).Name
		if strings.Contains(nama, "Mutasi") || strings.Contains(nama, "Stok") {
			if strings.HasPrefix(nama, "Create") || strings.HasPrefix(nama, "Update") ||
				strings.HasPrefix(nama, "Delete") {
				t.Fatalf("service retail menyediakan jalur tulis %q pada mutasi/stok", nama)
			}
		}
	}
}

// TestRetailAC28PenjualanHppDanReversal — membuktikan AC28: penjualan Anggota
// memerlukan anggota aktif, penjualan Umum tanpa anggota, kombinasi kontradiktif
// ditolak; stok tidak cukup → 409 STOK_TIDAK_CUKUP; HPP rata-rata tertimbang
// bergerak ditangkap saat penjualan (pembelian berikutnya tidak mengubah HPP
// historis); laba = total − hpp; satu baris kas debit total; snapshot pelanggan
// dipertahankan pada list/detail; reversal mengembalikan stok, menulis baris
// kas kompensasi, dan agregat SHU mengecualikan penjualan Dibalik.
func TestRetailAC28PenjualanHppDanReversal(t *testing.T) {
	pool := retailTestPool(t)
	tenant, _, cleanup := seedRetailTenant(t, pool)
	defer cleanup()

	svc := retailTestService(pool)
	shuSvc := retailTestShuService(pool)
	ctx := context.Background()
	today := retailTestToday()

	brg, err := svc.CreateBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		models.RetailBarangInput{KodeBarang: "RTL-E1", NamaBarang: "Minyak E1", Satuan: "ltr"})
	if err != nil {
		t.Fatalf("create barang E1: %v", err)
	}

	// Pembelian 20 unit @ 10.000 → nilai persediaan 200.000, HPP 10.000.
	beli1 := models.RetailPembelianInput{
		TanggalPembelian: today, NamaPemasok: retailTestStrPtr("Pemasok E"),
		Items: []models.RetailPembelianItemInput{{
			IDBarang: brg.IDBarang, Jumlah: 20, HargaBeliPerUnit: 10_000,
		}},
	}
	if _, err := svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		"ac28-beli-0001", retailTestHash(t, beli1), beli1); err != nil {
		t.Fatalf("create pembelian 20 unit: %v", err)
	}

	// --- Anggota & Umum: kombinasi kontradiktif ditolak, bukan dipaksa -------
	inAnggota := models.RetailPenjualanInput{
		TanggalPenjualan: today, Metode: "Tunai", JenisPelanggan: "Anggota",
		IDAnggota: &tenant.AnggotaA,
		Items: []models.RetailPenjualanItemInput{{
			IDBarang: brg.IDBarang, Jumlah: 5, HargaJualPerUnit: 15_000,
		}},
	}
	jual1, err := svc.CreatePenjualan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		"ac28-jual-0001", retailTestHash(t, inAnggota), inAnggota)
	if err != nil {
		t.Fatalf("create penjualan anggota: %v", err)
	}
	jual1Data := retailTestBody[models.RetailPenjualan](t, jual1, 201)

	// Anggota + id_anggota nil ditolak.
	inSalah1 := inAnggota
	inSalah1.IDAnggota = nil
	_, err = svc.CreatePenjualan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		"ac28-jual-salah1", retailTestHash(t, inSalah1), inSalah1)
	if !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("Anggota tanpa id: err = %v, ingin ErrRetailInvalidInput", err)
	}
	// Umum + id_anggota ditolak.
	inSalah2 := models.RetailPenjualanInput{
		TanggalPenjualan: today, Metode: "Tunai", JenisPelanggan: "Umum",
		IDAnggota: &tenant.AnggotaA,
		Items: []models.RetailPenjualanItemInput{{
			IDBarang: brg.IDBarang, Jumlah: 1, HargaJualPerUnit: 15_000,
		}},
	}
	_, err = svc.CreatePenjualan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		"ac28-jual-salah2", retailTestHash(t, inSalah2), inSalah2)
	if !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("Umum dengan id_anggota: err = %v, ingin ErrRetailInvalidInput", err)
	}
	// Anggota nonaktif → 409 ANGGOTA_TIDAK_AKTIF.
	inOff := inAnggota
	inOff.IDAnggota = &tenant.AnggotaOff
	inOff.Items = []models.RetailPenjualanItemInput{{
		IDBarang: brg.IDBarang, Jumlah: 1, HargaJualPerUnit: 15_000,
	}}
	_, err = svc.CreatePenjualan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		"ac28-jual-off", retailTestHash(t, inOff), inOff)
	retailTestOpError(t, err, 409, "ANGGOTA_TIDAK_AKTIF")
	// Anggota milik tenant lain diperlakukan tidak ditemukan.
	if _, err := pool.Exec(ctx, `
		INSERT INTO anggota (id_anggota, id_koperasi, id_individu, id_jenis_anggota,
			no_anggota, tanggal_masuk, status_keanggotaan)
		VALUES ($1::int, $2::int, $3::int, $4::int, 'RTL-ASING', '2024-01-01', 'Aktif')
	`, 1_000_065, tenant.KoperasiB, tenant.IndividuIDs[5], tenant.JenisB); err != nil {
		t.Fatalf("seed anggota tenant B: %v", err)
	}
	inAsing := inAnggota
	inAsing.IDAnggota = retailTestIntPtr(1_000_065)
	inAsing.Items = []models.RetailPenjualanItemInput{{
		IDBarang: brg.IDBarang, Jumlah: 1, HargaJualPerUnit: 15_000,
	}}
	_, err = svc.CreatePenjualan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		"ac28-jual-asing", retailTestHash(t, inAsing), inAsing)
	retailTestOpError(t, err, 404, "ANGGOTA_NOT_FOUND")

	// --- HPP rata-rata bergerak ditangkap saat penjualan --------------------
	// HPP saat ini = 10.000 (hanya pembelian 20 unit @10.000).
	if jual1Data.TotalPenjualan != 75_000 || jual1Data.TotalHpp != 50_000 ||
		jual1Data.Laba != 25_000 {
		t.Fatalf("penjualan 1 = total %d hpp %d laba %d, ingin 75000/50000/25000",
			jual1Data.TotalPenjualan, jual1Data.TotalHpp, jual1Data.Laba)
	}
	if jual1Data.Pelanggan.Jenis != "Anggota" || jual1Data.Pelanggan.IDAnggota == nil ||
		*jual1Data.Pelanggan.IDAnggota != tenant.AnggotaA ||
		jual1Data.Pelanggan.NoAnggota == nil || *jual1Data.Pelanggan.NoAnggota != "RTL-ANGGOTA" {
		t.Fatalf("snapshot pelanggan = %+v, ingin Anggota/RTL-ANGGOTA", jual1Data.Pelanggan)
	}
	// Stok 20 → 15.
	if stok := retailTestScalarInt64(t, pool,
		`SELECT stok_saat_ini FROM barang WHERE id_barang = $1`, brg.IDBarang); stok != 15 {
		t.Fatalf("stok setelah jual 1 = %d, ingin 15", stok)
	}

	// Pembelian kedua dengan harga beli berbeda → rata-rata bergerak naik.
	beli2 := models.RetailPembelianInput{
		TanggalPembelian: today, NamaPemasok: retailTestStrPtr("Pemasok E2"),
		Items: []models.RetailPembelianItemInput{{
			IDBarang: brg.IDBarang, Jumlah: 10, HargaBeliPerUnit: 16_000,
		}},
	}
	if _, err := svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		"ac28-beli-0002", retailTestHash(t, beli2), beli2); err != nil {
		t.Fatalf("create pembelian 10 unit: %v", err)
	}
	// HPP sekarang = (200k + 160k) / 30 = 12.000, tetapi penjualan 1 tetap 50.000.
	var hppTersimpan int64
	if err := pool.QueryRow(ctx, `
		SELECT total_hpp FROM penjualan WHERE id_penjualan = $1
	`, jual1Data.IDPenjualan).Scan(&hppTersimpan); err != nil {
		t.Fatalf("baca total_hpp penjualan 1: %v", err)
	}
	if hppTersimpan != 50_000 {
		t.Fatalf("total_hpp historis berubah menjadi %d, ingin tetap 50000", hppTersimpan)
	}

	// Penjualan kedua memakai HPP 12.000.
	in2 := models.RetailPenjualanInput{
		TanggalPenjualan: today, Metode: "Transfer", JenisPelanggan: "Umum",
		Items: []models.RetailPenjualanItemInput{{
			IDBarang: brg.IDBarang, Jumlah: 5, HargaJualPerUnit: 20_000,
		}},
	}
	jual2, err := svc.CreatePenjualan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		"ac28-jual-0002", retailTestHash(t, in2), in2)
	if err != nil {
		t.Fatalf("create penjualan 2: %v", err)
	}
	jual2Data := retailTestBody[models.RetailPenjualan](t, jual2, 201)
	// Nilai persediaan setelah jual 1 = 200k − 5×10k = 150k; +160k pembelian
	// → (150k + 160k) / 25 unit = 12.400/unit.
	// total_hpp = 5 × 12.400 = 62.000; laba = 100.000 − 62.000 = 38.000.
	if jual2Data.TotalHpp != 62_000 || jual2Data.Laba != 38_000 {
		t.Fatalf("penjualan 2 = hpp %d laba %d, ingin 62000/38000 (rata-rata bergerak)",
			jual2Data.TotalHpp, jual2Data.Laba)
	}
	// HPP per unit tertulis pada penjualan_item.
	var hppItem int64
	if err := pool.QueryRow(ctx, `
		SELECT hpp_per_unit FROM penjualan_item WHERE id_penjualan = $1 AND id_barang = $2
	`, jual2Data.IDPenjualan, brg.IDBarang).Scan(&hppItem); err != nil {
		t.Fatalf("baca hpp_per_unit: %v", err)
	}
	if hppItem != 12_400 {
		t.Fatalf("hpp_per_unit item = %d, ingin 12400", hppItem)
	}
	if jual2Data.Pelanggan.Jenis != "Umum" || jual2Data.Pelanggan.IDAnggota != nil {
		t.Fatalf("snapshot pelanggan umum = %+v", jual2Data.Pelanggan)
	}

	// --- Stok tidak cukup: 409 STOK_TIDAK_CUKUP, tidak ada yang tersimpan ---
	inStok := models.RetailPenjualanInput{
		TanggalPenjualan: today, Metode: "Tunai", JenisPelanggan: "Umum",
		Items: []models.RetailPenjualanItemInput{{
			IDBarang: brg.IDBarang, Jumlah: 999, HargaJualPerUnit: 20_000,
		}},
	}
	_, err = svc.CreatePenjualan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		"ac28-jual-stok", retailTestHash(t, inStok), inStok)
	opStok := retailTestOpError(t, err, 409, "STOK_TIDAK_CUKUP")
	if !errors.Is(err, ErrRetailStokTidakCukup) {
		t.Fatalf("errors.Is stok tidak cukup = false: %v", err)
	}
	detailStok, ok := opStok.Details.(RetailStockErrorDetail)
	if !ok || detailStok.Diminta != 999 || detailStok.Tersedia != 20 {
		t.Fatalf("detail stok = %+v, ingin diminta 999 tersedia 20", opStok.Details)
	}
	if n := retailTestCount(t, pool,
		`SELECT count(*) FROM penjualan WHERE id_koperasi = $1`, tenant.KoperasiA); n != 2 {
		t.Fatalf("penjualan setelah gagal = %d, ingin 2 (atomik)", n)
	}

	// --- List: filter jenis_pelanggan & id_anggota ---------------------------
	if _, n := func() ([]models.RetailPenjualanListItem, int) {
		rows, tot, err := svc.ListPenjualan(ctx, tenant.PengurusA, tenant.KoperasiA,
			tenant.UnitD, nil, nil, nil, nil, retailTestStrPtr("Anggota"),
			&tenant.AnggotaA, 1, 50)
		if err != nil {
			t.Fatalf("list penjualan anggota: %v", err)
		}
		return rows, tot
	}(); n != 1 {
		t.Fatalf("penjualan Anggota = %d baris, ingin 1", n)
	}

	// --- Reversal penjualan: stok kembali, kas kompensasi, snapshot utuh ----
	balik, err := svc.ReversePenjualan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		int(jual1Data.IDPenjualan), "ac28-balik-0001", retailTestHash(t,
			models.RetailPembalikanInput{Alasan: "salah catat"}), "salah catat")
	if err != nil {
		t.Fatalf("reversal penjualan 1: %v", err)
	}
	balikData := retailTestBody[models.RetailPenjualan](t, balik, 200)
	if balikData.Pembalikan == nil ||
		balikData.Pembalikan.IDTransaksiAsal != jual1Data.IDPenjualan ||
		balikData.Pembalikan.Alasan == nil || *balikData.Pembalikan.Alasan != "salah catat" {
		t.Fatalf("pembalikan = %+v, ingin menunjuk penjualan %d", balikData.Pembalikan,
			jual1Data.IDPenjualan)
	}
	// Snapshot pelanggan pembalik sama dengan asal.
	if balikData.Pelanggan.Jenis != "Anggota" || balikData.Pelanggan.NoAnggota == nil ||
		*balikData.Pelanggan.NoAnggota != "RTL-ANGGOTA" {
		t.Fatalf("snapshot pelanggan pembalik = %+v", balikData.Pelanggan)
	}
	if statusDB := retailTestScalarString(t, pool,
		`SELECT status FROM penjualan WHERE id_penjualan = $1`, jual1Data.IDPenjualan); statusDB != "Dibalik" {
		t.Fatalf("status penjualan asal = %q, ingin Dibalik", statusDB)
	}
	if stok := retailTestScalarInt64(t, pool,
		`SELECT stok_saat_ini FROM barang WHERE id_barang = $1`, brg.IDBarang); stok != 25 {
		t.Fatalf("stok setelah reversal = %d, ingin 25 (15 + 10 kembali)", stok)
	}
	// Baris kas kompensasi: kredit = total penjualan asal.
	var debitRev, kreditRev int64
	if err := pool.QueryRow(ctx, `
		SELECT debit, kredit FROM buku_kas
		WHERE sumber_jenis = 'Pembalikan' AND sumber_id = $1
	`, balikData.IDPenjualan).Scan(&debitRev, &kreditRev); err != nil {
		t.Fatalf("baca baris kas pembalik penjualan: %v", err)
	}
	if debitRev != 0 || kreditRev != 75_000 {
		t.Fatalf("kas pembalik = debit %d kredit %d, ingin 0/75000", debitRev, kreditRev)
	}
	// Penjualan sudah dibalik tidak dapat dibalik lagi.
	_, err = svc.ReversePenjualan(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitD,
		int(jual1Data.IDPenjualan), "ac28-balik-0002", retailTestHash(t,
			models.RetailPembalikanInput{Alasan: "ganda"}), "ganda")
	retailTestOpError(t, err, 409, "PENJUALAN_ALREADY_REVERSED")

	// --- SHU mengecualikan penjualan Dibalik --------------------------------
	units, err := shuSvc.UnitUsaha(ctx, tenant.PengurusA, tenant.KoperasiA, ShuPeriodeInput{
		TanggalMulai: today, TanggalSelesai: today,
	})
	if err != nil {
		t.Fatalf("shu unit usaha: %v", err)
	}
	var unitD *models.ShuPenghasilanUnit
	for i := range units {
		if units[i].IDUnitUsaha == tenant.UnitD {
			unitD = &units[i]
		}
	}
	if unitD == nil {
		t.Fatal("shu tidak memuat unit D")
	}
	// Hanya penjualan 2 (Tercatat) dihitung: pendapatan 100.000, hpp 62.000.
	if unitD.TotalPendapatan != 100_000 || unitD.TotalHpp != 62_000 ||
		unitD.JumlahTransaksi != 1 {
		t.Fatalf("shu unit D = pendapatan %d hpp %d transaksi %d, ingin 100000/60000/1",
			unitD.TotalPendapatan, unitD.TotalHpp, unitD.JumlahTransaksi)
	}
}

// TestRetailAC30PemasokMaster — membuktikan AC30: unit_usaha[] pada master
// pemasok hanya berasal dari pembelian yang memakai id_pemasok (pembelian
// free-text tidak pernah dianggap pemakaian master), create 201, patch
// memperbarui/menonaktifkan tanpa menghapus histori pembelian, pembelian tetap
// menerima nama bebas tanpa master, dan permission pemasok.manage ditegakkan.
func TestRetailAC30PemasokMaster(t *testing.T) {
	pool := retailTestPool(t)
	tenant, _, cleanup := seedRetailTenant(t, pool)
	defer cleanup()

	svc := retailTestService(pool)
	ctx := context.Background()
	today := retailTestToday()

	brg, err := svc.CreateBarang(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		models.RetailBarangInput{KodeBarang: "RTL-F1", NamaBarang: "Sabun F1", Satuan: "pcs"})
	if err != nil {
		t.Fatalf("create barang F1: %v", err)
	}

	// Create 201.
	pemasok, err := svc.CreatePemasok(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.RetailPemasokInput{
			Nama: "  CV Tani Makmur  ", Alamat: retailTestStrPtr("Jl. Uji 1"),
			NomorTelepon: retailTestStrPtr("0812"),
		})
	if err != nil {
		t.Fatalf("create pemasok: %v", err)
	}
	if pemasok.Nama != "CV Tani Makmur" || pemasok.Status != "Aktif" {
		t.Fatalf("create pemasok = %+v, ingin nama di-trim dan status Aktif", pemasok)
	}
	if pemasok.UnitUsaha == nil || len(pemasok.UnitUsaha) != 0 {
		t.Fatalf("unit_usaha pemasok baru = %+v, ingin kosong", pemasok.UnitUsaha)
	}

	// Pembelian dengan master (unit C) dan pembelian free-text (unit D).
	inMaster := models.RetailPembelianInput{
		TanggalPembelian: today, IDPemasok: &pemasok.IDPemasok,
		NomorFaktur: retailTestStrPtr("FAK-30-A"),
		Items: []models.RetailPembelianItemInput{{
			IDBarang: brg.IDBarang, Jumlah: 3, HargaBeliPerUnit: 4_000,
		}},
	}
	if _, err := svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		"ac30-beli-a", retailTestHash(t, inMaster), inMaster); err != nil {
		t.Fatalf("pembelian dengan pemasok master: %v", err)
	}
	inBebas := models.RetailPembelianInput{
		TanggalPembelian: today, NamaPemasok: retailTestStrPtr("CV Tani Makmur"),
		NomorFaktur: retailTestStrPtr("FAK-30-B"),
		Items: []models.RetailPembelianItemInput{{
			IDBarang: brg.IDBarang, Jumlah: 1, HargaBeliPerUnit: 4_000,
		}},
	}
	// Nama sama persis dengan master tetap diterima sebagai pembelian
	// free-text (id_pemasok NULL) — ini justru membuktikan unit_usaha[]
	// tidak menebak berdasarkan nama.
	if _, err := svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		"ac30-beli-b", retailTestHash(t, inBebas), inBebas); err != nil {
		t.Fatalf("pembelian free-text dengan nama sama: %v", err)
	}

	// unit_usaha[] hanya memuat unit C dari pembelian ber-id_pemasok.
	detail, err := svc.UpdatePemasok(ctx, tenant.PengurusA, tenant.KoperasiA,
		pemasok.IDPemasok, models.RetailPemasokPatch{Status: retailTestStrPtr("Aktif")})
	if err != nil {
		t.Fatalf("baca pemasok via patch no-op: %v", err)
	}
	if len(detail.UnitUsaha) != 1 || detail.UnitUsaha[0].IDUnitUsaha != tenant.UnitC {
		t.Fatalf("unit_usaha pemasok = %+v, ingin hanya unit C (%d)",
			detail.UnitUsaha, tenant.UnitC)
	}

	// Patch parsial: ubah telepon, lalu alamat; histori pembelian tetap utuh.
	diPatch, err := svc.UpdatePemasok(ctx, tenant.PengurusA, tenant.KoperasiA,
		pemasok.IDPemasok, models.RetailPemasokPatch{NomorTelepon: retailTestStrPtr("0813")})
	if err != nil {
		t.Fatalf("patch pemasok: %v", err)
	}
	if diPatch.NomorTelepon == nil || *diPatch.NomorTelepon != "0813" ||
		diPatch.Alamat == nil || *diPatch.Alamat != "Jl. Uji 1" {
		t.Fatalf("patch telepon merusak field lain = %+v", diPatch)
	}
	diPatch, err = svc.UpdatePemasok(ctx, tenant.PengurusA, tenant.KoperasiA,
		pemasok.IDPemasok, models.RetailPemasokPatch{Alamat: nil, Status: retailTestStrPtr("Nonaktif")})
	if err != nil {
		t.Fatalf("nonaktifkan pemasok: %v", err)
	}
	if diPatch.Status != "Nonaktif" {
		t.Fatalf("status pemasok = %q, ingin Nonaktif", diPatch.Status)
	}
	// Histori pembelian tidak dihapus.
	if n := retailTestCount(t, pool,
		`SELECT count(*) FROM pembelian WHERE id_pemasok = $1`, pemasok.IDPemasok); n != 1 {
		t.Fatalf("pembelian pemasok nonaktif = %d baris, ingin 1 (histori utuh)", n)
	}
	// Pemasok nonaktif ditolak untuk pembelian baru dengan master.
	inNonaktif := inMaster
	inNonaktif.NomorFaktur = retailTestStrPtr("FAK-30-C")
	_, err = svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		"ac30-beli-c", retailTestHash(t, inNonaktif), inNonaktif)
	retailTestOpError(t, err, 409, "PEMASOK_NONAKTIF")
	// …sedangkan free-text tetap diterima (unit C, barang milik unit C).
	inBebas2 := inBebas
	inBebas2.NomorFaktur = retailTestStrPtr("FAK-30-D")
	if _, err := svc.CreatePembelian(ctx, tenant.PengurusA, tenant.KoperasiA, tenant.UnitC,
		"ac30-beli-d", retailTestHash(t, inBebas2), inBebas2); err != nil {
		t.Fatalf("pembelian free-text saat master nonaktif: %v", err)
	}

	// Nama duplikat pada koperasi yang sama → 409 PEMASOK_EXISTS.
	_, err = svc.CreatePemasok(ctx, tenant.PengurusA, tenant.KoperasiA,
		models.RetailPemasokInput{Nama: "cv tani makmur"})
	retailTestOpError(t, err, 409, "PEMASOK_EXISTS")

	// List: q + status + unit_usaha[] konsisten.
	list, total, err := svc.ListPemasok(ctx, tenant.PengurusA, tenant.KoperasiA,
		retailTestStrPtr("Tani"), retailTestStrPtr("Nonaktif"), 1, 20)
	if err != nil {
		t.Fatalf("list pemasok: %v", err)
	}
	if total != 1 || len(list) != 1 || list[0].IDPemasok != pemasok.IDPemasok {
		t.Fatalf("list pemasok = %+v (total %d), ingin 1 baris id %d",
			list, total, pemasok.IDPemasok)
	}
	if len(list[0].UnitUsaha) != 1 || list[0].UnitUsaha[0].IDUnitUsaha != tenant.UnitC {
		t.Fatalf("unit_usaha pada list = %+v, ingin unit C", list[0].UnitUsaha)
	}
	// Status tidak valid ditolak.
	if _, _, err := svc.ListPemasok(ctx, tenant.PengurusA, tenant.KoperasiA,
		nil, retailTestStrPtr("Arsip"), 1, 20); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("status=Arsip: err = %v, ingin ErrRetailInvalidInput", err)
	}

	// Pemasok milik koperasi lain → 404 PEMASOK_NOT_FOUND saat patch.
	if _, err := pool.Exec(ctx, `
		INSERT INTO pemasok (id_pemasok, id_koperasi, nama, status)
		VALUES ($1::int, $2::int, 'Pemasok Tenant B', 'Aktif')
	`, 1_000_091, tenant.KoperasiB); err != nil {
		t.Fatalf("seed pemasok tenant B: %v", err)
	}
	_, err = svc.UpdatePemasok(ctx, tenant.PengurusA, tenant.KoperasiA, 1_000_091,
		models.RetailPemasokPatch{Status: retailTestStrPtr("Nonaktif")})
	retailTestOpError(t, err, 404, "PEMASOK_NOT_FOUND")

	// Permission pemasok.manage ditegakkan: pengelola barang tidak boleh
	// membuat pemasok, anggota biasa tidak boleh membaca daftar.
	_, err = svc.CreatePemasok(ctx, tenant.PengelolaA, tenant.KoperasiA,
		models.RetailPemasokInput{Nama: "Pemasok Tanpa Izin"})
	if err == nil {
		t.Fatal("pengelola tanpa pemasok.manage berhasil membuat pemasok")
	}
	if _, _, err := svc.ListPemasok(ctx, tenant.AnggotaA, tenant.KoperasiA,
		nil, nil, 1, 20); err == nil {
		t.Fatal("anggota tanpa permission berhasil membaca daftar pemasok")
	}
}

// bytesEqualJSON membandingkan dua body JSON secara semantik (unmarshal ke
// any lalu deep-equal) karena replay disimpan jsonb di Postgres: urutan key
// dan spasi tidak dijaga, tetapi nilai harus identik persis.
func bytesEqualJSON(t *testing.T, a, b []byte) bool {
	t.Helper()
	var va, vb any
	if err := json.Unmarshal(a, &va); err != nil {
		t.Fatalf("unmarshal body a: %v", err)
	}
	if err := json.Unmarshal(b, &vb); err != nil {
		t.Fatalf("unmarshal body b: %v", err)
	}
	return reflect.DeepEqual(va, vb)
}
