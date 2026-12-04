package services

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// Harness integrasi modul simpanan & tagihan (docs/api/06-simpanan-endpoints.md
// S1–S13). Yang dibuktikan di sini hanya bisa dibuktikan terhadap Postgres
// sungguhan: generator tagihan, upsert effective-dated, hitung ulang tagihan,
// isolasi tenant, dan kontrak idempotensi S9 beserta integritas alokasi.
const simpananTestDBEnv = "SIMPANAN_TEST_DATABASE_URL"

func simpananTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv(simpananTestDBEnv)
	if dsn == "" {
		dsn = os.Getenv(pengurusTestDBEnv)
	}
	if dsn == "" {
		dsn = os.Getenv(scopeTestDBEnv)
	}
	if dsn == "" {
		dsn = os.Getenv(notifikasiTestDBEnv)
	}
	if dsn == "" {
		t.Skipf("%s tidak diset; uji integrasi simpanan dilewati", simpananTestDBEnv)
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

// simpananTestJabatan memakai baris `jabatan` global yang sudah di-seed
// scripts/02; `jabatan.nama_jabatan` UNIQUE sehingga tidak boleh menambah baris.
const (
	simpananTestJabatanKetua = 1
)

// simpananTestTenant — tiga koperasi dengan peran berbeda:
//   - A: konfigurasi + aktor ber-permission (uji S1/S2/S4/S9/S12/S13, AC13/AC14/AC17/AC19)
//   - B: tenant asing untuk isolasi lintas koperasi (AC14)
//   - C: fixture tagihan/transaksi tanpa riwayat konfigurasi, sehingga generator
//     lazy tidak menambah baris dan ekspektasi list bisa dihitung pasti
//     (uji S5–S8, S10, S11 → AC15/AC16/AC18)
type simpananTestTenant struct {
	KoperasiA, KoperasiB, KoperasiC int
	Actor                           int // user pengurus A (Ketua, permission simpanan.*)
	ActorBiasa                      int // user anggota C tanpa jabatan (uji 403)
	AnggotaActor, AnggotaA2         int // anggota aktif koperasi A
	AnggotaB                        int // anggota aktif koperasi B
	AnggotaC1, AnggotaC2            int // anggota aktif koperasi C
	JenisA, JenisB, JenisC          int
	UnitA, UnitB, UnitC             int
	IndividuIDs                     []int
}

func simpananTestService(pool *pgxpool.Pool) *SimpananService {
	return NewSimpananService(pool, repositories.NewSimpananRepository(pool))
}

func seedSimpananKoperasi(t *testing.T, pool *pgxpool.Pool, id int) {
	t.Helper()
	if _, err := pool.Exec(context.Background(), `
		INSERT INTO koperasi (id_koperasi, nama_koperasi, bentuk, jenis,
			nomor_induk_koperasi, no_badan_hukum, npwp, tanggal_pendirian,
			kota, kecamatan, desa, rt_rw, nomor_telpon, email, status)
		VALUES ($1::int, 'Koperasi Simpanan ' || $1::text, 'Primer', 'Serba Usaha',
			'NIK-SMP-' || $1::text, 'AHU-SMP-' || $1::text, 'NPWP-SMP-' || $1::text,
			'2020-01-01', 'Kota Uji', 'Kec Uji', 'Desa Uji', '000/000',
			'0000000000', 'smp-' || $1::text || '@example.test', 'Aktif')
	`, id); err != nil {
		t.Fatalf("seed koperasi %d: %v", id, err)
	}
}

func seedSimpananTenant(t *testing.T, pool *pgxpool.Pool) (simpananTestTenant, func()) {
	t.Helper()
	ctx := context.Background()

	base := time.Now().UnixNano() % 400_000
	tenant := simpananTestTenant{
		KoperasiA:   int(800_000 + base*2),
		KoperasiB:   int(800_000 + base*2 + 1),
		KoperasiC:   int(810_000 + base*2),
		Actor:       int(820_000 + base*4),
		ActorBiasa:  int(820_000 + base*4 + 1),
		JenisA:      int(840_000 + base*2),
		JenisB:      int(840_000 + base*2 + 1),
		JenisC:      int(850_000 + base),
		UnitA:       int(860_000 + base*2),
		UnitB:       int(860_000 + base*2 + 1),
		UnitC:       int(870_000 + base),
		IndividuIDs: []int{
			int(830_000 + base*6), int(830_000 + base*6 + 1), int(830_000 + base*6 + 2),
			int(830_000 + base*6 + 3), int(830_000 + base*6 + 4), int(830_000 + base*6 + 5),
		},
	}
	cleanup := func() { cleanupSimpananTenant(pool, tenant) }
	cleanup()

	for _, id := range []int{tenant.KoperasiA, tenant.KoperasiB, tenant.KoperasiC} {
		seedSimpananKoperasi(t, pool, id)
	}

	for i, label := range []string{"pengurus", "anggota", "a2", "b", "c2", "sisa"} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO individu (id_individu, nama_depan, nama_belakang, nik,
				tempat_lahir, tanggal_lahir, jenis_kelamin, kota, kecamatan, desa, rt_rw)
			VALUES ($1::int, 'Uji', $2, lpad($1::text, 16, '8'),
				'Kota Uji', '1990-01-01', 'L', 'Kota Uji', 'Kec Uji', 'Desa Uji', '001/002')
		`, tenant.IndividuIDs[i], label); err != nil {
			t.Fatalf("seed individu %d: %v", tenant.IndividuIDs[i], err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO individu_telepon (id_individu, no_telepon)
			VALUES ($1::int, '0812345678' || $2::text)
		`, tenant.IndividuIDs[i], fmt.Sprintf("%d", i)); err != nil {
			t.Fatalf("seed telepon %d: %v", tenant.IndividuIDs[i], err)
		}
	}

	for i, row := range []struct {
		idUser int
		label  string
	}{
		{tenant.Actor, "pengurus"},
		{tenant.ActorBiasa, "anggota"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO users (id_user, id_individu, email, password,
				email_terverifikasi, status)
			VALUES ($1::int, $2::int, $3, 'x', TRUE, 'Aktif')
		`, row.idUser, tenant.IndividuIDs[i],
			fmt.Sprintf("smp-%s-%d@example.test", row.label, base)); err != nil {
			t.Fatalf("seed user %d: %v", row.idUser, err)
		}
	}

	for _, row := range []struct {
		id, koperasi int
		nama         string
	}{
		{tenant.JenisA, tenant.KoperasiA, "Anggota Simpanan A"},
		{tenant.JenisB, tenant.KoperasiB, "Anggota Simpanan B"},
		{tenant.JenisC, tenant.KoperasiC, "Anggota Simpanan C"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO jenis_anggota (id_jenis_anggota, id_koperasi, nama_jenis, urutan, status)
			VALUES ($1::int, $2::int, $3, 1, 'Aktif')
		`, row.id, row.koperasi, row.nama); err != nil {
			t.Fatalf("seed jenis anggota %d: %v", row.id, err)
		}
	}

	for _, row := range []struct {
		id, koperasi int
		nama         string
	}{
		{tenant.UnitA, tenant.KoperasiA, "Unit Simpanan A"},
		{tenant.UnitB, tenant.KoperasiB, "Unit Simpanan B"},
		{tenant.UnitC, tenant.KoperasiC, "Unit Simpanan C"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO unit_kerja (id_unit_kerja, id_koperasi, nama_unit, jenis, status)
			VALUES ($1::int, $2::int, $3, 'Toko', 'Aktif')
		`, row.id, row.koperasi, row.nama); err != nil {
			t.Fatalf("seed unit %d: %v", row.id, err)
		}
	}

	for _, koperasi := range []int{tenant.KoperasiA, tenant.KoperasiB, tenant.KoperasiC} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO struktural (id_koperasi, id_jabatan, urutan, status)
			VALUES ($1::int, $2::int, 1, 'Aktif')
		`, koperasi, simpananTestJabatanKetua); err != nil {
			t.Fatalf("seed struktural %d: %v", koperasi, err)
		}
	}

	// Anggota: aktor adalah Ketua koperasi A; anggota lain hanya anggota biasa.
	for _, row := range []struct {
		koperasi, individu, jenis, unit *int
		no, masuk, status               string
		target                          *int
	}{
		{&tenant.KoperasiA, &tenant.IndividuIDs[0], &tenant.JenisA, &tenant.UnitA, "SMP-A-KETUA", "2025-01-01", "Aktif", &tenant.AnggotaActor},
		{&tenant.KoperasiA, &tenant.IndividuIDs[2], &tenant.JenisA, &tenant.UnitA, "SMP-A-2", "2025-01-01", "Aktif", &tenant.AnggotaA2},
		{&tenant.KoperasiB, &tenant.IndividuIDs[3], &tenant.JenisB, &tenant.UnitB, "SMP-B-1", "2025-01-01", "Aktif", &tenant.AnggotaB},
		{&tenant.KoperasiC, &tenant.IndividuIDs[1], &tenant.JenisC, &tenant.UnitC, "SMP-C-1", "2025-01-01", "Aktif", &tenant.AnggotaC1},
		{&tenant.KoperasiC, &tenant.IndividuIDs[4], &tenant.JenisC, &tenant.UnitC, "SMP-C-2", "2025-01-01", "Aktif", &tenant.AnggotaC2},
	} {
		if err := pool.QueryRow(ctx, `
			INSERT INTO anggota (id_koperasi, id_individu, id_jenis_anggota, id_unit_kerja,
				no_anggota, tanggal_masuk, status_keanggotaan)
			VALUES ($1::int, $2::int, $3::int, $4::int, $5, $6::date, $7)
			RETURNING id_anggota
		`, *row.koperasi, *row.individu, *row.jenis, *row.unit, row.no, row.masuk, row.status,
		).Scan(row.target); err != nil {
			t.Fatalf("seed anggota %s: %v", row.no, err)
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO jabatan_anggota (id_anggota, id_jabatan, periode_mulai,
			periode_selesai, no_sk, tanggal_sk, status)
		VALUES ($1::int, $2::int, '2024-01-01', NULL, $3, '2024-01-01', 'Aktif')
	`, tenant.AnggotaActor, simpananTestJabatanKetua,
		fmt.Sprintf("SK-SMP-%d", tenant.KoperasiA)); err != nil {
		t.Fatalf("seed jabatan pengurus: %v", err)
	}

	for _, code := range []string{"simpanan.view", "simpanan.record", "simpanan.config"} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO hak_akses_jabatan (id_koperasi, id_jabatan, kode_permission,
				ditetapkan_oleh, tanggal_ditetapkan)
			VALUES ($1::int, $2::int, $3, $4::int, CURRENT_DATE)
		`, tenant.KoperasiA, simpananTestJabatanKetua, code, tenant.Actor); err != nil {
			t.Fatalf("seed hak akses %s: %v", code, err)
		}
	}

	return tenant, cleanup
}

func cleanupSimpananTenant(pool *pgxpool.Pool, tenant simpananTestTenant) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	koperasi := fmt.Sprintf("%d, %d, %d", tenant.KoperasiA, tenant.KoperasiB, tenant.KoperasiC)
	anggotaScope := fmt.Sprintf(`(SELECT id_anggota FROM anggota WHERE id_koperasi IN (%s))`, koperasi)
	userScope := fmt.Sprintf("%d, %d", tenant.Actor, tenant.ActorBiasa)

	// Urutan mengikuti ketergantungan FK: anak dulu, koperasi terakhir.
	queries := []string{
		fmt.Sprintf(`DELETE FROM notifikasi WHERE id_koperasi IN (%s) OR id_user IN (%s)`, koperasi, userScope),
		fmt.Sprintf(`DELETE FROM notification_outbox WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM dokumen WHERE id_pendaftaran IN (SELECT id_pendaftaran FROM pendaftaran_anggota WHERE id_individu IN (SELECT id_individu FROM individu WHERE id_individu IN (%d, %d, %d, %d, %d, %d)))`,
			tenant.IndividuIDs[0], tenant.IndividuIDs[1], tenant.IndividuIDs[2],
			tenant.IndividuIDs[3], tenant.IndividuIDs[4], tenant.IndividuIDs[5]),
		fmt.Sprintf(`DELETE FROM pendaftaran_anggota WHERE id_individu IN (%d, %d, %d, %d, %d, %d)`,
			tenant.IndividuIDs[0], tenant.IndividuIDs[1], tenant.IndividuIDs[2],
			tenant.IndividuIDs[3], tenant.IndividuIDs[4], tenant.IndividuIDs[5]),
		fmt.Sprintf(`DELETE FROM konfigurasi_pendaftaran WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM syarat_berkas_pendaftaran WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM riwayat_peran_anggota WHERE id_anggota IN %s`, anggotaScope),
		fmt.Sprintf(`DELETE FROM hak_akses_pengelola WHERE ditetapkan_oleh IN (%s)`, userScope),
		fmt.Sprintf(`DELETE FROM pengelola WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM hak_akses_jabatan WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM jabatan_anggota WHERE id_anggota IN %s`, anggotaScope),
		// Simpanan lebih dulu sebelum anggota (FK RESTRICT).
		fmt.Sprintf(`DELETE FROM alokasi_pembayaran WHERE id_tagihan IN (SELECT id_tagihan FROM tagihan_simpanan WHERE id_anggota IN %s)`, anggotaScope),
		fmt.Sprintf(`DELETE FROM alokasi_pembayaran WHERE id_transaksi IN (SELECT id_transaksi FROM transaksi_simpanan WHERE id_anggota IN %s)`, anggotaScope),
		fmt.Sprintf(`DELETE FROM transaksi_simpanan WHERE id_anggota IN %s`, anggotaScope),
		fmt.Sprintf(`DELETE FROM tagihan_simpanan WHERE id_anggota IN %s`, anggotaScope),
		fmt.Sprintf(`DELETE FROM anggota WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM struktural WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM unit_kerja WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM jenis_anggota WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM peran WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM ketentuan_pengunduran_diri WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM konfigurasi_simpanan WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM nominal_simpanan_periode WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM riwayat_konfigurasi_simpanan WHERE id_koperasi IN (%s)`, koperasi),
		fmt.Sprintf(`DELETE FROM idempotency_key WHERE id_koperasi IN (%s)`, koperasi),
	}
	for _, q := range queries {
		_, _ = pool.Exec(ctx, q)
	}

	for _, id := range []int{tenant.Actor, tenant.ActorBiasa} {
		_, _ = pool.Exec(ctx, fmt.Sprintf(`DELETE FROM users WHERE id_user = %d`, id))
	}
	for _, id := range tenant.IndividuIDs {
		_, _ = pool.Exec(ctx, fmt.Sprintf(`DELETE FROM individu_telepon WHERE id_individu = %d`, id))
		_, _ = pool.Exec(ctx, fmt.Sprintf(`DELETE FROM individu WHERE id_individu = %d`, id))
	}
	_, _ = pool.Exec(ctx, fmt.Sprintf(`DELETE FROM koperasi WHERE id_koperasi IN (%s)`, koperasi))
}

// simpananTestCount menjalankan COUNT(*) nyata terhadap database uji.
func simpananTestCount(t *testing.T, pool *pgxpool.Pool, query string, args ...any) int {
	t.Helper()
	var total int
	if err := pool.QueryRow(context.Background(), query, args...).Scan(&total); err != nil {
		t.Fatalf("hitung baris: %v", err)
	}
	return total
}

// simpananTestInvoiceSnapshot merangkum seluruh tagihan satu koperasi sehingga
// dua keadaan bisa dibandingkan tanpa toleransi.
func simpananTestInvoiceSnapshot(t *testing.T, pool *pgxpool.Pool, koperasiID int) string {
	t.Helper()
	var snapshot string
	if err := pool.QueryRow(context.Background(), `
		SELECT COALESCE(string_agg(
			t.id_tagihan::text || ':' || t.jenis_simpanan || ':' || t.periode || ':' ||
			t.nominal::text || ':' || t.terbayar::text || ':' || t.jatuh_tempo::text,
			',' ORDER BY t.id_tagihan), '-')
		FROM tagihan_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		WHERE a.id_koperasi = $1::int`, koperasiID).Scan(&snapshot); err != nil {
		t.Fatalf("snapshot tagihan: %v", err)
	}
	return snapshot
}

func simpananTestOverrideSnapshot(t *testing.T, pool *pgxpool.Pool, koperasiID int) string {
	t.Helper()
	var snapshot string
	if err := pool.QueryRow(context.Background(), `
		SELECT COALESCE(string_agg(periode || ':' || nominal_wajib::text, ',' ORDER BY periode), '-')
		FROM nominal_simpanan_periode WHERE id_koperasi = $1::int`, koperasiID).Scan(&snapshot); err != nil {
		t.Fatalf("snapshot override: %v", err)
	}
	return snapshot
}

// simpananTestAssertAllocationsMatchPaid membuktikan cache
// TAGIHAN_SIMPANAN.terbayar selalu sama dengan SUM(ALOKASI_PEMBAYARAN.nominal).
func simpananTestAssertAllocationsMatchPaid(t *testing.T, pool *pgxpool.Pool, koperasiID int) {
	t.Helper()
	rows, err := pool.Query(context.Background(), `
		SELECT t.id_tagihan, t.terbayar, COALESCE(SUM(ap.nominal), 0)
		FROM tagihan_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		LEFT JOIN alokasi_pembayaran ap ON ap.id_tagihan = t.id_tagihan
		WHERE a.id_koperasi = $1::int
		GROUP BY t.id_tagihan, t.terbayar
		HAVING t.terbayar <> COALESCE(SUM(ap.nominal), 0)`, koperasiID)
	if err != nil {
		t.Fatalf("verifikasi alokasi: %v", err)
	}
	defer rows.Close()
	for rows.Next() {
		var id int64
		var paid, allocated int64
		if err := rows.Scan(&id, &paid, &allocated); err != nil {
			t.Fatalf("verifikasi alokasi: %v", err)
		}
		t.Fatalf("tagihan %d: terbayar=%d tetapi SUM(alokasi)=%d", id, paid, allocated)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("verifikasi alokasi: %v", err)
	}
}

// simpananTestErrorCode membaca `error.code` dari envelope S9.
func simpananTestErrorCode(t *testing.T, result *TransactionHTTPResult) string {
	t.Helper()
	var envelope struct {
		Success bool `json:"success"`
		Error   *struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	if err := json.Unmarshal(result.Body, &envelope); err != nil {
		t.Fatalf("baca envelope error (%s): %v", string(result.Body), err)
	}
	if envelope.Error == nil {
		t.Fatalf("respons bukan envelope error: %s", string(result.Body))
	}
	return envelope.Error.Code
}

// simpananTestRecord memanggil S9 dengan request hash kanonik yang sama dengan
// handler (bukan hash buatan tangan).
func simpananTestRecord(
	t *testing.T,
	svc *SimpananService,
	koperasiID, userID int,
	key, body string,
) *TransactionHTTPResult {
	t.Helper()
	var input CatatTransaksiSimpananInput
	if err := json.Unmarshal([]byte(body), &input); err != nil {
		t.Fatalf("body transaksi bukan JSON valid: %v", err)
	}
	result, err := svc.RecordTransaction(
		context.Background(), koperasiID, userID, key, CanonicalRequestHash([]byte(body)), input,
	)
	if err != nil {
		t.Fatalf("RecordTransaction(%s): %v", key, err)
	}
	if result == nil {
		t.Fatalf("RecordTransaction(%s) mengembalikan hasil nil", key)
	}
	return result
}

// simpananTestPeriod mengembalikan periode `YYYY-MM` relatif terhadap bulan
// berjalan (Asia/Jakarta), sehingga uji tidak bergantung pada tanggal sistem.
func simpananTestPeriod(offset int) string {
	return addSimpananMonths(currentSimpananPeriod(), offset)
}

// simpananTestDate mengembalikan tanggal `YYYY-MM-DD` yang tidak pernah melewati
// hari ini (Asia/Jakarta), untuk `tanggal_bayar` pada fixture S9.
func simpananTestDate(offset int) string {
	today := jakartaToday()
	if offset == 0 {
		return today.Format("2006-01-02")
	}
	return time.Date(today.Year(), today.Month(), 1, 0, 0, 0, 0, jakartaLocation()).
		AddDate(0, offset, 0).Format("2006-01-02")
}

// simpananTestInvoiceID membaca id_tagihan nyata dari database.

func simpananTestInvoiceID(
	t *testing.T,
	pool *pgxpool.Pool,
	memberID int,
	kind, period string,
) int64 {
	t.Helper()
	var id int64
	if err := pool.QueryRow(context.Background(), `
		SELECT id_tagihan FROM tagihan_simpanan
		WHERE id_anggota = $1::int AND jenis_simpanan = $2 AND periode = $3`,
		memberID, kind, period).Scan(&id); err != nil {
		t.Fatalf("tagihan %s %s anggota %d tidak ditemukan: %v", kind, period, memberID, err)
	}
	return id
}

// simpananTestInvoice membaca nominal/terbayar/jatuh_tempo satu tagihan.
func simpananTestInvoice(
	t *testing.T,
	pool *pgxpool.Pool,
	invoiceID int64,
) (nominal, terbayar int64, jatuhTempo string) {
	t.Helper()
	if err := pool.QueryRow(context.Background(), `
		SELECT nominal, terbayar, jatuh_tempo::text FROM tagihan_simpanan
		WHERE id_tagihan = $1::int`, invoiceID).Scan(&nominal, &terbayar, &jatuhTempo); err != nil {
		t.Fatalf("baca tagihan %d: %v", invoiceID, err)
	}
	return nominal, terbayar, jatuhTempo
}

// simpananTestSeedInvoice menyisipkan tagihan langsung lewat SQL. Dipakai uji
// jalur baca S5–S8/S10/S11 pada koperasi C yang sengaja TIDAK punya riwayat
// konfigurasi, sehingga generator lazy tidak menambah baris dan ekspektasi list
// bisa dihitung pasti.
func simpananTestSeedInvoice(
	t *testing.T,
	pool *pgxpool.Pool,
	memberID int,
	noAnggota, kind, period string,
	nominal, terbayar int64,
	dueDay int,
) int64 {
	t.Helper()
	var id int64
	if err := pool.QueryRow(context.Background(), `
		INSERT INTO tagihan_simpanan
		  (no_tagihan, id_anggota, jenis_simpanan, periode, nominal, terbayar, jatuh_tempo)
		VALUES ($1, $2::int, $3, $4, $5, $6, $7::date)
		RETURNING id_tagihan`,
		invoiceNumber(kind, period, noAnggota), memberID, kind, period, nominal, terbayar,
		fmt.Sprintf("%s-%02d", period, dueDay),
	).Scan(&id); err != nil {
		t.Fatalf("seed tagihan %s %s %s: %v", kind, period, noAnggota, err)
	}
	return id
}

// simpananTestSeedTransaction menyisipkan transaksi + alokasi nyata lewat SQL.
func simpananTestSeedTransaction(
	t *testing.T,
	pool *pgxpool.Pool,
	memberID, recorder int,
	noAnggota, kind, period, tanggal string,
	nominal int64,
	allocations map[int64]int64,
) int64 {
	t.Helper()
	ctx := context.Background()
	var id int64
	if err := pool.QueryRow(ctx, `
		INSERT INTO transaksi_simpanan
		  (no_referensi, id_anggota, jenis_simpanan, nominal, tanggal_bayar,
		   metode, dicatat_oleh, idempotency_key)
		VALUES ($1, $2::int, $3, $4, $5::date, 'Tunai', $6::int, $7)
		RETURNING id_transaksi`,
		fmt.Sprintf("TRX/%s/%s/%s/%s", kind[:2], period, tanggal, noAnggota),
		memberID, kind, nominal, tanggal, recorder,
		fmt.Sprintf("seed-%s-%d-%s", noAnggota, memberID, period),
	).Scan(&id); err != nil {
		t.Fatalf("seed transaksi %s %s: %v", kind, period, err)
	}
	for invoiceID, amount := range allocations {
		if _, err := pool.Exec(ctx,
			`INSERT INTO alokasi_pembayaran (id_transaksi, id_tagihan, nominal) VALUES ($1, $2, $3)`,
			id, invoiceID, amount); err != nil {
			t.Fatalf("seed alokasi transaksi %d: %v", id, err)
		}
	}
	return id
}

// ==== Uji acceptance criteria (AC13–AC19) ====

// TestSimpananConfigurationFullReplace (AC13, S1/S2): S1 mengembalikan bentuk
// normal (bukan 404) untuk koperasi yang belum diatur; S2 adalah upsert satu
// baris per `berlaku_mulai`; periode yang dikirim ulang memperbarui baris yang
// sama (tidak menduplikasi); dan nominal periode P = baris riwayat terakhir
// dengan `berlaku_mulai <= P`.
func TestSimpananConfigurationFullReplace(t *testing.T) {
	pool := simpananTestPool(t)
	tenant, cleanup := seedSimpananTenant(t, pool)
	defer cleanup()

	svc := simpananTestService(pool)
	ctx := context.Background()

	awal, err := svc.Configuration(ctx, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("S1 konfigurasi awal: %v", err)
	}
	if awal.NominalPokok != 0 || awal.NominalWajib != 0 {
		t.Fatalf("koperasi belum diatur harus 0/0, dapat %d/%d: %+v",
			awal.NominalPokok, awal.NominalWajib, awal)
	}
	if awal.BerlakuMulai != nil || awal.DiperbaruiOleh != nil || awal.DiperbaruiPada != nil {
		t.Fatalf("koperasi belum diatur harus null berlaku_mulai/diperbarui_*: %+v", awal)
	}
	if len(awal.Riwayat) != 0 {
		t.Fatalf("riwayat koperasi belum diatur harus kosong, dapat %+v", awal.Riwayat)
	}

	period1 := simpananTestPeriod(-2)
	period2 := simpananTestPeriod(-1)

	pertama, err := svc.SaveConfiguration(ctx, tenant.KoperasiA, tenant.Actor, 500_000, 150_000, 10, period1)
	if err != nil {
		t.Fatalf("S2 simpan konfigurasi pertama: %v", err)
	}
	if pertama.Dampak == nil {
		t.Fatal("S2 harus mengembalikan dampak")
	}
	if pertama.NominalPokok != 500_000 || pertama.NominalWajib != 150_000 ||
		pertama.JatuhTempoHari != 10 || pertama.BerlakuMulai == nil || *pertama.BerlakuMulai != period1 {
		t.Fatalf("snapshot setelah S2 salah: %+v", pertama)
	}
	if len(pertama.Riwayat) != 1 || pertama.Riwayat[0].BerlakuMulai != period1 {
		t.Fatalf("riwayat setelah S2 pertama = %+v, want 1 baris %s", pertama.Riwayat, period1)
	}
	idKonfigurasi := pertama.Riwayat[0].IDKonfigurasi

	// Payload S2 untuk periode yang sama = update baris, bukan baris baru.
	kedua, err := svc.SaveConfiguration(ctx, tenant.KoperasiA, tenant.Actor, 500_000, 160_000, 15, period1)
	if err != nil {
		t.Fatalf("S2 kirim ulang periode yang sama: %v", err)
	}
	if len(kedua.Riwayat) != 1 {
		t.Fatalf("kirim ulang periode yang sama harus tetap 1 baris, dapat %d: %+v",
			len(kedua.Riwayat), kedua.Riwayat)
	}
	if kedua.Riwayat[0].IDKonfigurasi != idKonfigurasi {
		t.Fatalf("kirim ulang harus memperbarui baris %d, bukan membuat baris %d",
			idKonfigurasi, kedua.Riwayat[0].IDKonfigurasi)
	}
	if kedua.Riwayat[0].NominalWajib != 160_000 || kedua.Riwayat[0].JatuhTempoHari != 15 {
		t.Fatalf("baris riwayat tidak diperbarui: %+v", kedua.Riwayat[0])
	}
	if got := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM riwayat_konfigurasi_simpanan WHERE id_koperasi = $1::int AND berlaku_mulai = $2`,
		tenant.KoperasiA, period1); got != 1 {
		t.Fatalf("baris riwayat untuk %s = %d, want 1 (UNIQUE id_koperasi,berlaku_mulai)", period1, got)
	}

	ketiga, err := svc.SaveConfiguration(ctx, tenant.KoperasiA, tenant.Actor, 500_000, 200_000, 10, period2)
	if err != nil {
		t.Fatalf("S2 simpan konfigurasi kedua: %v", err)
	}
	if len(ketiga.Riwayat) != 2 {
		t.Fatalf("riwayat harus 2 baris, dapat %d: %+v", len(ketiga.Riwayat), ketiga.Riwayat)
	}
	if ketiga.Riwayat[0].BerlakuMulai != period1 || ketiga.Riwayat[1].BerlakuMulai != period2 {
		t.Fatalf("riwayat harus urut berlaku_mulai menaik: %+v", ketiga.Riwayat)
	}
	if ketiga.BerlakuMulai == nil || *ketiga.BerlakuMulai != period2 || ketiga.NominalWajib != 200_000 {
		t.Fatalf("snapshot harus mengikuti baris riwayat terakhir: %+v", ketiga)
	}

	// Effective-dated: nominal tagihan periode P = baris terakhir dengan berlaku_mulai <= P.
	for period, want := range map[string]int64{period1: 160_000, period2: 200_000, simpananTestPeriod(0): 200_000} {
		id := simpananTestInvoiceID(t, pool, tenant.AnggotaActor, "Wajib", period)
		nominal, _, _ := simpananTestInvoice(t, pool, id)
		if nominal != want {
			t.Fatalf("tagihan Wajib %s = %d, want %d (baris riwayat terakhir yang berlaku)",
				period, nominal, want)
		}
	}

	// Validasi kontrak (400 VALIDATION_ERROR).
	for _, kasus := range []struct {
		nama         string
		pokok, wajib int64
		hari         int
		periode      string
	}{
		{"jatuh_tempo_hari 0", 1000, 1000, 0, period2},
		{"jatuh_tempo_hari 29", 1000, 1000, 29, period2},
		{"nominal_pokok negatif", -1, 1000, 10, period2},
		{"nominal_wajib negatif", 1000, -1, 10, period2},
		{"periode tidak valid", 1000, 1000, 10, "2026-13"},
	} {
		if _, err := svc.SaveConfiguration(ctx, tenant.KoperasiA, tenant.Actor,
			kasus.pokok, kasus.wajib, kasus.hari, kasus.periode); !errors.Is(err, ErrSimpananInvalidInput) {
			t.Fatalf("%s harus ditolak ErrSimpananInvalidInput, dapat %v", kasus.nama, err)
		}
	}
}

// TestSimpananPreviewWritesNothing (AC13, S13): pratinjau menghitung dampak tanpa
// menulis apa pun — jumlah baris riwayat & tagihan identik sebelum/sesudah — dan
// `dapat_disimpan=false` ketika ada tagihan yang terbayar melebihi nominal baru.
func TestSimpananPreviewWritesNothing(t *testing.T) {
	pool := simpananTestPool(t)
	tenant, cleanup := seedSimpananTenant(t, pool)
	defer cleanup()

	svc := simpananTestService(pool)
	ctx := context.Background()
	period := simpananTestPeriod(-1)

	if _, err := svc.SaveConfiguration(ctx, tenant.KoperasiA, tenant.Actor, 500_000, 150_000, 10, period); err != nil {
		t.Fatalf("S2 konfigurasi dasar: %v", err)
	}
	idTagihan := simpananTestInvoiceID(t, pool, tenant.AnggotaActor, "Wajib", period)
	nominal, _, _ := simpananTestInvoice(t, pool, idTagihan)
	hasil := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor,
		fmt.Sprintf("preview-pay-%d", tenant.KoperasiA),
		fmt.Sprintf(`{"jenis_simpanan":"Wajib","id_anggota":%d,"alokasi":[{"periode":%q,"nominal":%d}],"tanggal_bayar":%q,"metode":"Tunai"}`,
			tenant.AnggotaActor, period, nominal, simpananTestDate(-1)))
	if hasil.StatusCode != 201 {
		t.Fatalf("pelunasan tagihan = %d, want 201: %s", hasil.StatusCode, string(hasil.Body))
	}

	riwayatSebelum := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM riwayat_konfigurasi_simpanan WHERE id_koperasi = $1::int`, tenant.KoperasiA)
	tagihanSebelum := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM tagihan_simpanan WHERE id_anggota IN (
			SELECT id_anggota FROM anggota WHERE id_koperasi = $1::int)`, tenant.KoperasiA)
	snapshotSebelum := simpananTestInvoiceSnapshot(t, pool, tenant.KoperasiA)
	overrideSebelum := simpananTestOverrideSnapshot(t, pool, tenant.KoperasiA)

	pratinjau, err := svc.PreviewConfiguration(ctx, tenant.KoperasiA, 500_000, 100_000, 10, period)
	if err != nil {
		t.Fatalf("S13 pratinjau: %v", err)
	}
	if pratinjau.KonflikTerbayar == 0 {
		t.Fatalf("pratinjau harus menemukan konflik terbayar: %+v", pratinjau)
	}
	if pratinjau.DapatDisimpan {
		t.Fatalf("dapat_disimpan harus false saat konflik_terbayar > 0: %+v", pratinjau)
	}
	if len(pratinjau.Konflik) != pratinjau.KonflikTerbayar {
		t.Fatalf("konflik = %d item, konflik_terbayar = %d (harus sama)",
			len(pratinjau.Konflik), pratinjau.KonflikTerbayar)
	}
	var konflikDitemukan bool
	for _, konflik := range pratinjau.Konflik {
		if konflik.IDAnggota == tenant.AnggotaActor && konflik.Periode == period &&
			konflik.JenisSimpanan == "Wajib" {
			konflikDitemukan = true
			if konflik.Terbayar != nominal || konflik.NominalBaru != 100_000 {
				t.Fatalf("item konflik salah: %+v (terbayar harus %d, nominal_baru 100000)", konflik, nominal)
			}
			if konflik.NoAnggota == "" {
				t.Fatalf("item konflik harus memuat no_anggota: %+v", konflik)
			}
		}
	}
	if !konflikDitemukan {
		t.Fatalf("konflik untuk anggota %d periode %s tidak ada: %+v",
			tenant.AnggotaActor, period, pratinjau.Konflik)
	}

	// Bukti tidak menulis.
	if got := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM riwayat_konfigurasi_simpanan WHERE id_koperasi = $1::int`, tenant.KoperasiA); got != riwayatSebelum {
		t.Fatalf("S13 menulis riwayat: %d → %d", riwayatSebelum, got)
	}
	if got := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM tagihan_simpanan WHERE id_anggota IN (
			SELECT id_anggota FROM anggota WHERE id_koperasi = $1::int)`, tenant.KoperasiA); got != tagihanSebelum {
		t.Fatalf("S13 menulis tagihan: %d → %d", tagihanSebelum, got)
	}
	if got := simpananTestInvoiceSnapshot(t, pool, tenant.KoperasiA); got != snapshotSebelum {
		t.Fatalf("S13 mengubah isi tagihan:\nsebelum %s\nsesudah %s", snapshotSebelum, got)
	}
	if got := simpananTestOverrideSnapshot(t, pool, tenant.KoperasiA); got != overrideSebelum {
		t.Fatalf("S13 mengubah override: %s → %s", overrideSebelum, got)
	}
	konfigurasi, err := svc.Configuration(ctx, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("S1 setelah pratinjau: %v", err)
	}
	if konfigurasi.NominalWajib != 150_000 {
		t.Fatalf("snapshot konfigurasi berubah karena pratinjau: %+v", konfigurasi)
	}

	// Angka pratinjau harus sama dengan `dampak` S2 untuk body yang sama.
	pratinjau2, err := svc.PreviewConfiguration(ctx, tenant.KoperasiA, 500_000, 250_000, 10, period)
	if err != nil {
		t.Fatalf("S13 pratinjau tanpa konflik: %v", err)
	}
	if !pratinjau2.DapatDisimpan || pratinjau2.KonflikTerbayar != 0 || len(pratinjau2.Konflik) != 0 {
		t.Fatalf("pratinjau tanpa konflik harus dapat_disimpan=true & konflik kosong: %+v", pratinjau2)
	}
	disimpan, err := svc.SaveConfiguration(ctx, tenant.KoperasiA, tenant.Actor, 500_000, 250_000, 10, period)
	if err != nil {
		t.Fatalf("S2 body yang sama dengan pratinjau: %v", err)
	}
	if disimpan.Dampak == nil {
		t.Fatal("S2 harus mengembalikan dampak")
	}
	if pratinjau2.PeriodeBerlaku != disimpan.Dampak.PeriodeBerlaku ||
		pratinjau2.TagihanDibuat != disimpan.Dampak.TagihanDibuat ||
		pratinjau2.TagihanDihitungUlang != disimpan.Dampak.TagihanDihitungUlang ||
		pratinjau2.TagihanTetap != disimpan.Dampak.TagihanTetap ||
		pratinjau2.AnggotaTerdampak != disimpan.Dampak.AnggotaTerdampak {
		t.Fatalf("angka pratinjau harus sama dengan dampak S2:\npratinjau %+v\ndampak   %+v",
			pratinjau2, *disimpan.Dampak)
	}
	if (pratinjau2.PeriodeSelesai == nil) != (disimpan.Dampak.PeriodeSelesai == nil) {
		t.Fatalf("periode_selesai pratinjau %v vs dampak %v",
			pratinjau2.PeriodeSelesai, disimpan.Dampak.PeriodeSelesai)
	}
}

// TestSimpananOverridesCrossTenant (AC14, S3/S4): override berlaku per koperasi —
// periode sama pada dua koperasi tidak saling memengaruhi; hitung ulang mencakup
// tagihan yang sebelumnya `Lunas`; 409 NOMINAL_DI_BAWAH_TERBAYAR tidak menulis
// apa pun; `nominal_wajib: 0` menghapus override dan kembali ke nilai riwayat.
func TestSimpananOverridesCrossTenant(t *testing.T) {
	pool := simpananTestPool(t)
	tenant, cleanup := seedSimpananTenant(t, pool)
	defer cleanup()

	svc := simpananTestService(pool)
	ctx := context.Background()
	periode := simpananTestPeriod(-1)
	dasar := simpananTestPeriod(-2)

	// Koperasi A: konfigurasi wajib 150000 sejak `dasar`; satu tagihan Lunas
	// (terbayar 150000) dan satu tagihan belum dibayar pada `periode`.
	if _, err := svc.SaveConfiguration(ctx, tenant.KoperasiA, tenant.Actor, 0, 150_000, 10, dasar); err != nil {
		t.Fatalf("S2 koperasi A: %v", err)
	}
	idLunas := simpananTestInvoiceID(t, pool, tenant.AnggotaActor, "Wajib", periode)
	// Lunasi lewat S9 (bukan UPDATE) agar cache `terbayar` punya baris alokasi nyata.
	pelunasan := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor,
		fmt.Sprintf("overrides-lunas-%d", tenant.KoperasiA),
		fmt.Sprintf(`{"jenis_simpanan":"Wajib","id_anggota":%d,"alokasi":[{"periode":%q,"nominal":150000}],"tanggal_bayar":%q,"metode":"Tunai"}`,
			tenant.AnggotaActor, periode, simpananTestDate(-1)))
	if pelunasan.StatusCode != 201 {
		t.Fatalf("pelunasan via S9 = %d, want 201: %s", pelunasan.StatusCode, string(pelunasan.Body))
	}
	simpananTestAssertAllocationsMatchPaid(t, pool, tenant.KoperasiA)

	// Koperasi B: konfigurasi wajib 100000 pada periode yang SAMA dengan A.
	if _, err := svc.SaveConfiguration(ctx, tenant.KoperasiB, tenant.Actor, 0, 100_000, 10, periode); err != nil {
		t.Fatalf("S2 koperasi B: %v", err)
	}
	idB := simpananTestInvoiceID(t, pool, tenant.AnggotaB, "Wajib", periode)

	// S4 hanya menyentuh koperasi A; koperasi B dengan periode sama tetap.
	if _, err := svc.SavePeriodOverride(ctx, tenant.KoperasiA, tenant.Actor, periode, 200_000); err != nil {
		t.Fatalf("S4 koperasi A: %v", err)
	}
	// ... (isolasi diverifikasi lebih lanjut di bawah, setelah pembuatan tagihan B)
	nominalB, terbayarB, _ := simpananTestInvoice(t, pool, idB)
	if nominalB != 100_000 || terbayarB != 0 {
		t.Fatalf("override koperasi A bocor ke B: nominal=%d terbayar=%d", nominalB, terbayarB)
	}

	// Hitung ulang mencakup tagihan yang sebelumnya Lunas: nominal naik ke 200000,
	// terbayar tetap 150000 → kembali outstanding (sisa 50000).
	nominalLunas, terbayarLunas, _ := simpananTestInvoice(t, pool, idLunas)
	if nominalLunas != 200_000 || terbayarLunas != 150_000 {
		t.Fatalf("tagihan Lunas tidak dihitung ulang: nominal=%d terbayar=%d (want 200000/150000)",
			nominalLunas, terbayarLunas)
	}

	// Override tersimpan sebagai satu baris eksplisit koperasi A.
	overrideA, totalA, err := svc.ListOverrides(ctx, tenant.KoperasiA, nil, nil, 1, 20)
	if err != nil {
		t.Fatalf("S3 koperasi A: %v", err)
	}
	if totalA != 1 || len(overrideA) != 1 ||
		overrideA[0].Periode != periode || overrideA[0].NominalWajib != 200_000 {
		t.Fatalf("S3 koperasi A = %+v/%d, want 1 baris %s=200000", overrideA, totalA, periode)
	}
	if overrideA[0].DiubahOleh == "" || overrideA[0].DiubahPada == "" {
		t.Fatalf("S3 harus memuat diubah_oleh/diubah_pada: %+v", overrideA[0])
	}
	// S3 koperasi B tidak melihat override milik A (isolasi tenant).
	_, totalB, err := svc.ListOverrides(ctx, tenant.KoperasiB, nil, nil, 1, 20)
	if err != nil {
		t.Fatalf("S3 koperasi B: %v", err)
	}
	if totalB != 0 {
		t.Fatalf("S3 koperasi B harus kosong, dapat %d baris", totalB)
	}

	// Simpan ulang periode yang sama = upsert, bukan duplikat.
	if _, err := svc.SavePeriodOverride(ctx, tenant.KoperasiA, tenant.Actor, periode, 180_000); err != nil {
		t.Fatalf("S4 simpan ulang: %v", err)
	}
	if got := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM nominal_simpanan_periode WHERE id_koperasi = $1::int AND periode = $2`,
		tenant.KoperasiA, periode); got != 1 {
		t.Fatalf("override %s = %d baris, want 1 (UNIQUE id_koperasi,periode)", periode, got)
	}
	nominalLunas, _, _ = simpananTestInvoice(t, pool, idLunas)
	if nominalLunas != 180_000 {
		t.Fatalf("hitung ulang kedua = %d, want 180000", nominalLunas)
	}

	// 409 NOMINAL_DI_BAWAH_TERBAYAR: nominal baru 100000 < terbayar 150000,
	// tanpa perubahan parsial pada tagihan maupun override.
	snapshotSebelum := simpananTestInvoiceSnapshot(t, pool, tenant.KoperasiA)
	overrideSebelum := simpananTestOverrideSnapshot(t, pool, tenant.KoperasiA)
	_, err = svc.SavePeriodOverride(ctx, tenant.KoperasiA, tenant.Actor, periode, 100_000)
	var konflik *SimpananConflictError
	if !errors.As(err, &konflik) {
		t.Fatalf("override di bawah terbayar harus SimpananConflictError, dapat %v", err)
	}
	if len(konflik.Conflicts) == 0 {
		t.Fatal("konflik harus memuat details per tagihan")
	}
	if konflik.Conflicts[0].IDAnggota != tenant.AnggotaActor ||
		konflik.Conflicts[0].Periode != periode ||
		konflik.Conflicts[0].Terbayar != 150_000 ||
		konflik.Conflicts[0].NominalBaru != 100_000 ||
		konflik.Conflicts[0].JenisSimpanan != "Wajib" {
		t.Fatalf("details konflik salah: %+v", konflik.Conflicts[0])
	}
	if got := simpananTestInvoiceSnapshot(t, pool, tenant.KoperasiA); got != snapshotSebelum {
		t.Fatalf("409 menulis tagihan:\nsebelum %s\nsesudah %s", snapshotSebelum, got)
	}
	if got := simpananTestOverrideSnapshot(t, pool, tenant.KoperasiA); got != overrideSebelum {
		t.Fatalf("409 menulis override: %s → %s", overrideSebelum, got)
	}

	// `nominal_wajib: 0` menghapus override; periode kembali memakai nilai
	// riwayat konfigurasi (150000) — bukan 0.
	if _, err := svc.SavePeriodOverride(ctx, tenant.KoperasiA, tenant.Actor, periode, 0); err != nil {
		t.Fatalf("S4 hapus override: %v", err)
	}
	if got := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM nominal_simpanan_periode WHERE id_koperasi = $1::int AND periode = $2`,
		tenant.KoperasiA, periode); got != 0 {
		t.Fatalf("override harus dihapus untuk nominal 0, tersisa %d baris", got)
	}
	nominalLunas, _, _ = simpananTestInvoice(t, pool, idLunas)
	if nominalLunas != 150_000 {
		t.Fatalf("setelah override dihapus nominal = %d, want 150000 dari riwayat konfigurasi", nominalLunas)
	}
	if _, totalKosong, err := svc.ListOverrides(ctx, tenant.KoperasiA, nil, nil, 1, 20); err != nil || totalKosong != 0 {
		t.Fatalf("S3 setelah hapus = %d/%v, want 0", totalKosong, err)
	}

	// 409 PERIODE_TIDAK_BERLAKU: sebelum baris konfigurasi pertama.
	if _, err := svc.SavePeriodOverride(ctx, tenant.KoperasiA, tenant.Actor,
		previousSimpananPeriod(dasar), 50_000); !errors.Is(err, ErrPeriodeNotApplicable) {
		t.Fatalf("override sebelum konfigurasi pertama harus ErrPeriodeNotApplicable, dapat %v", err)
	}
	// Koperasi tanpa konfigurasi sama sekali → 409 PERIODE_TIDAK_BERLAKU.
	if _, err := svc.SavePeriodOverride(ctx, tenant.KoperasiC, tenant.Actor,
		periode, 50_000); !errors.Is(err, ErrPeriodeNotApplicable) {
		t.Fatalf("override tanpa konfigurasi harus ErrPeriodeNotApplicable, dapat %v", err)
	}

	// Filter `dari`/`sampai` inklusif pada S3.
	periodeDua := simpananTestPeriod(0)
	if _, err := svc.SavePeriodOverride(ctx, tenant.KoperasiA, tenant.Actor, periode, 160_000); err != nil {
		t.Fatalf("S4 override periode pertama: %v", err)
	}
	if _, err := svc.SavePeriodOverride(ctx, tenant.KoperasiA, tenant.Actor, periodeDua, 90_000); err != nil {
		t.Fatalf("S4 override periode kedua: %v", err)
	}
	dari := periode
	sampai := periode
	terfilter, totalFilter, err := svc.ListOverrides(ctx, tenant.KoperasiA, &dari, &sampai, 1, 20)
	if err != nil {
		t.Fatalf("S3 dengan filter: %v", err)
	}
	if totalFilter != 1 || len(terfilter) != 1 || terfilter[0].Periode != periode {
		t.Fatalf("filter dari=sampai=%s = %+v/%d, want tepat periode itu", periode, terfilter, totalFilter)
	}
	if _, err := svc.SavePeriodOverride(ctx, tenant.KoperasiA, tenant.Actor, periodeDua, 0); err != nil {
		t.Fatalf("S4 hapus override periode kedua: %v", err)
	}
}

// simpananTestReadFixture menyiapkan tagihan koperasi C tanpa riwayat konfigurasi
// sehingga generator lazy tidak menambah baris. Setiap status A6 diwakili:
// Lunas, Jatuh Tempo (termasuk sebagian-terbayar-lewat-jatuh-tempo), Dibayar
// Sebagian, dan Belum Dibayar.
type simpananTestReadFixture struct {
	Lunas, JatuhTempo, Sebagian, BelumDibayar int64
	PeriodeLunas, PeriodeJatuhTempo           string
	PeriodeSebagian, PeriodeBelum             string
	Total                                     int
}

func simpananTestSeedReadFixture(
	t *testing.T,
	pool *pgxpool.Pool,
	tenant simpananTestTenant,
) simpananTestReadFixture {
	t.Helper()
	today := jakartaToday()
	// Periode lampau dijamin lewat jatuh tempo; periode berjalan hanya bisa
	// "belum jatuh tempo" bila hari ini belum melewati tanggal jatuh tempo.
	periodeLunas := simpananTestPeriod(-1)
	periodeJatuhTempo := simpananTestPeriod(-2)
	periodeBelum := simpananTestPeriod(0)
	dueBelum := 28
	if today.Day() > 28 {
		periodeBelum = simpananTestPeriod(1)
	}

	fixture := simpananTestReadFixture{
		PeriodeLunas: periodeLunas, PeriodeJatuhTempo: periodeJatuhTempo,
		PeriodeBelum: periodeBelum, PeriodeSebagian: periodeBelum,
	}
	fixture.Lunas = simpananTestSeedInvoice(t, pool, tenant.AnggotaC1, "SMP-C-1",
		"Wajib", periodeLunas, 150_000, 150_000, 10)
	fixture.JatuhTempo = simpananTestSeedInvoice(t, pool, tenant.AnggotaC1, "SMP-C-1",
		"Wajib", periodeJatuhTempo, 150_000, 60_000, 10)
	fixture.Sebagian = simpananTestSeedInvoice(t, pool, tenant.AnggotaC1, "SMP-C-1",
		"Wajib", periodeBelum, 150_000, 50_000, dueBelum)
	fixture.BelumDibayar = simpananTestSeedInvoice(t, pool, tenant.AnggotaC2, "SMP-C-2",
		"Wajib", periodeBelum, 120_000, 0, dueBelum)
	// Pokok C2 yang sudah lewat jatuh tempo.
	simpananTestSeedInvoice(t, pool, tenant.AnggotaC2, "SMP-C-2",
		"Pokok", periodeJatuhTempo, 500_000, 0, 10)
	fixture.Total = 5

	// Setiap `terbayar > 0` harus punya baris alokasi pendukung: cache
	// TAGIHAN_SIMPANAN.terbayar = SUM(ALOKASI_PEMBAYARAN.nominal) (docs 06 §E).
	for _, row := range []struct {
		id        int64
		member    int
		noAnggota string
		kind      string
		period    string
		terbayar  int64
	}{
		{fixture.Lunas, tenant.AnggotaC1, "SMP-C-1", "Wajib", periodeLunas, 150_000},
		{fixture.JatuhTempo, tenant.AnggotaC1, "SMP-C-1", "Wajib", periodeJatuhTempo, 60_000},
		{fixture.Sebagian, tenant.AnggotaC1, "SMP-C-1", "Wajib", periodeBelum, 50_000},
	} {
		simpananTestSeedTransaction(t, pool, row.member, tenant.Actor,
			row.noAnggota, row.kind, row.period, periodeLunas+"-01", row.terbayar,
			map[int64]int64{row.id: row.terbayar})
	}
	simpananTestAssertAllocationsMatchPaid(t, pool, tenant.KoperasiC)
	return fixture
}

// TestSimpananMemberSavingsGeneratesInvoices (AC16/AC5): dashboard anggota
// memakai S8, jadi S8 sendiri harus memicu generator tagihan lazy. Sebelum
// perbaikan, tagihan periode berjalan hanya muncul setelah seorang pengurus
// membuka halaman tagihan, sehingga dashboard anggota bisa kosong.
func TestSimpananMemberSavingsGeneratesInvoices(t *testing.T) {
	pool := simpananTestPool(t)
	tenant, cleanup := seedSimpananTenant(t, pool)
	defer cleanup()

	svc := simpananTestService(pool)
	ctx := context.Background()

	// Konfigurasi periode berjalan pada koperasi C, lalu kosongkan tagihan
	// anggota. S2 sendiri ikut membuat tagihan, jadi penghapusan ini yang
	// membuat setiap baris berikutnya pasti berasal dari generator di S8.
	periode := currentSimpananPeriod()
	if _, err := svc.SaveConfiguration(ctx, tenant.KoperasiC, tenant.Actor,
		500_000, 150_000, 28, periode); err != nil {
		t.Fatalf("S2 simpan konfigurasi: %v", err)
	}
	if _, err := pool.Exec(ctx,
		`DELETE FROM alokasi_pembayaran WHERE id_tagihan IN
		   (SELECT id_tagihan FROM tagihan_simpanan WHERE id_anggota = $1::int)`,
		tenant.AnggotaC1); err != nil {
		t.Fatalf("bersihkan alokasi: %v", err)
	}
	if _, err := pool.Exec(ctx,
		`DELETE FROM tagihan_simpanan WHERE id_anggota = $1::int`,
		tenant.AnggotaC1); err != nil {
		t.Fatalf("bersihkan tagihan: %v", err)
	}

	var sebelum int
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM tagihan_simpanan WHERE id_anggota = $1::int`,
		tenant.AnggotaC1).Scan(&sebelum); err != nil {
		t.Fatalf("hitung tagihan awal: %v", err)
	}
	if sebelum != 0 {
		t.Fatalf("fixture harus mulai tanpa tagihan, got %d", sebelum)
	}

	kartu, err := svc.MemberSavings(ctx, tenant.KoperasiC, tenant.AnggotaC1)
	if err != nil {
		t.Fatalf("S8 kartu anggota: %v", err)
	}

	if len(kartu.TagihanOutstanding) == 0 {
		t.Fatal("S8 tidak menghasilkan tagihan periode berjalan; dashboard anggota akan kosong")
	}
	var sesudah int
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM tagihan_simpanan WHERE id_anggota = $1::int`,
		tenant.AnggotaC1).Scan(&sesudah); err != nil {
		t.Fatalf("hitung tagihan sesudah: %v", err)
	}
	if sesudah == 0 {
		t.Fatal("S8 tidak menulis tagihan apa pun ke database")
	}
	if !kartu.KonfigurasiTerisi {
		t.Fatal("konfigurasi_terisi harus true setelah S2 menyimpan nominal > 0")
	}

	// Idempoten: panggilan kedua tidak menggandakan tagihan.
	jumlahSebelum, err := countTagihanAnggota(ctx, pool, tenant.AnggotaC1)
	if err != nil {
		t.Fatalf("hitung tagihan: %v", err)
	}
	if _, err := svc.MemberSavings(ctx, tenant.KoperasiC, tenant.AnggotaC1); err != nil {
		t.Fatalf("S8 panggilan kedua: %v", err)
	}
	jumlahSesudah, err := countTagihanAnggota(ctx, pool, tenant.AnggotaC1)
	if err != nil {
		t.Fatalf("hitung tagihan: %v", err)
	}
	if jumlahSesudah != jumlahSebelum {
		t.Fatalf("S8 menggandakan tagihan: %d -> %d", jumlahSebelum, jumlahSesudah)
	}

	// Semantik lama tetap: anggota di luar tenant tetap 404.
	if _, err := svc.MemberSavings(ctx, tenant.KoperasiA, tenant.AnggotaC1); !errors.Is(err, repositories.ErrNotFound) {
		t.Fatalf("S8 lintas tenant = %v, want ErrNotFound", err)
	}
	if _, err := svc.MemberSavings(ctx, tenant.KoperasiC, 0); !errors.Is(err, ErrSimpananInvalidInput) {
		t.Fatalf("S8 id tidak valid = %v, want ErrSimpananInvalidInput", err)
	}
}

func countTagihanAnggota(ctx context.Context, pool *pgxpool.Pool, memberID int) (int, error) {
	var jumlah int
	err := pool.QueryRow(ctx,
		`SELECT COUNT(*) FROM tagihan_simpanan WHERE id_anggota = $1::int`,
		memberID).Scan(&jumlah)
	return jumlah, err
}

// TestSimpananInvoiceListFilters (AC15, S5): filter jenis/periode/status/q serta
// urut/order benar-benar diterapkan, `meta` selalu ada, dan `status`/`sisa`
// diturunkan dengan urutan evaluasi A6 (sebagian-terbayar-lewat-jatuh-tempo =
// "Jatuh Tempo", bukan "Dibayar Sebagian").
func TestSimpananInvoiceListFilters(t *testing.T) {
	pool := simpananTestPool(t)
	tenant, cleanup := seedSimpananTenant(t, pool)
	defer cleanup()

	svc := simpananTestService(pool)
	ctx := context.Background()
	fixture := simpananTestSeedReadFixture(t, pool, tenant)

	all, total, err := svc.ListInvoices(ctx, tenant.KoperasiC, "", "", "", "", "periode", "desc", 1, 100)
	if err != nil {
		t.Fatalf("S5 tanpa filter: %v", err)
	}
	if total != fixture.Total || len(all) != fixture.Total {
		t.Fatalf("S5 tanpa filter = %d/%d, want %d", len(all), total, fixture.Total)
	}
	// `sisa` selalu dari server dan = nominal - terbayar; status ikut urutan A6.
	today := jakartaToday()
	for _, item := range all {
		if item.Sisa != item.Nominal-item.Terbayar {
			t.Fatalf("sisa tagihan %d = %d, want %d", item.IDTagihan, item.Sisa, item.Nominal-item.Terbayar)
		}
		due, err := time.Parse("2006-01-02", item.JatuhTempo)
		if err != nil {
			t.Fatalf("jatuh_tempo %q bukan tanggal: %v", item.JatuhTempo, err)
		}
		want := invoiceStatus(item.Nominal, item.Terbayar, due, today)
		if item.Status != want {
			t.Fatalf("status tagihan %d (%d/%d due %s) = %q, want %q",
				item.IDTagihan, item.Terbayar, item.Nominal, item.JatuhTempo, item.Status, want)
		}
		if item.NoTagihan != invoiceNumber(item.JenisSimpanan, item.Periode, item.NoAnggota) {
			t.Fatalf("no_tagihan %q tidak sesuai format INV/{SP|SW}/YYYY/MM/no_anggota", item.NoTagihan)
		}
		if item.Nama == "" || item.NoAnggota == "" {
			t.Fatalf("item list harus memuat nama & no_anggota: %+v", item)
		}
	}

	// Status turunan: sebagian dibayar tetapi sudah lewat jatuh tempo = Jatuh Tempo.
	var statusJatuhTempo bool
	for _, item := range all {
		if item.IDTagihan != fixture.JatuhTempo {
			continue
		}
		statusJatuhTempo = true
		if item.Status != "Jatuh Tempo" {
			t.Fatalf("tagihan sebagian-lewat-jatuh-tempo = %q, want Jatuh Tempo", item.Status)
		}
		if !(item.Terbayar > 0 && item.Terbayar < item.Nominal) {
			t.Fatalf("fixture harus sebagian terbayar: %+v", item)
		}
	}
	if !statusJatuhTempo {
		t.Fatal("fixture tagihan jatuh tempo tidak ditemukan di list")
	}

	for _, kasus := range []struct {
		nama                            string
		jenis, periode, status, search  string
		want                            int
	}{
		{"jenis Wajib", "Wajib", "", "", "", 4},
		{"jenis Pokok", "Pokok", "", "", "", 1},
		{"periode Lunas", "", fixture.PeriodeLunas, "", "", 1},
		{"status Lunas", "", "", "Lunas", "", 1},
		{"status Jatuh Tempo", "", "", "Jatuh Tempo", "", 2},
		{"status Dibayar Sebagian", "", "", "Dibayar Sebagian", "", 1},
		{"status Belum Dibayar", "", "", "Belum Dibayar", "", 1},
		{"q nama c2", "", "", "", "c2", 2},
		{"q no_anggota", "", "", "", "SMP-C-1", 3},
		{"q no_tagihan pokok", "", "", "", "INV/SP/" + strings.ReplaceAll(fixture.PeriodeJatuhTempo, "-", "/"), 1},
		{"kombinasi jenis+status", "Wajib", "", "Jatuh Tempo", "", 1},
	} {
		items, totalFilter, err := svc.ListInvoices(ctx, tenant.KoperasiC,
			kasus.jenis, kasus.periode, kasus.status, kasus.search, "periode", "desc", 1, 100)
		if err != nil {
			t.Fatalf("S5 filter %s: %v", kasus.nama, err)
		}
		if totalFilter != kasus.want || len(items) != kasus.want {
			t.Fatalf("S5 filter %s = %d/%d, want %d", kasus.nama, len(items), totalFilter, kasus.want)
		}
	}

	// urut/order diterapkan sungguhan.
	type sortCase struct {
		nama    string
		urut    string
		order   string
		compare func(prev, next models.TagihanSimpanan) bool // true = urutan benar
	}
	for _, kasus := range []sortCase{
		{"periode asc", "periode", "asc", func(p, n models.TagihanSimpanan) bool { return p.Periode <= n.Periode }},
		{"periode desc", "periode", "desc", func(p, n models.TagihanSimpanan) bool { return p.Periode >= n.Periode }},
		{"sisa asc", "sisa", "asc", func(p, n models.TagihanSimpanan) bool { return p.Sisa <= n.Sisa }},
		{"sisa desc", "sisa", "desc", func(p, n models.TagihanSimpanan) bool { return p.Sisa >= n.Sisa }},
		{"jatuh_tempo asc", "jatuh_tempo", "asc", func(p, n models.TagihanSimpanan) bool { return p.JatuhTempo <= n.JatuhTempo }},
		{"nama asc", "nama", "asc", func(p, n models.TagihanSimpanan) bool {
			return strings.ToLower(p.Nama) <= strings.ToLower(n.Nama)
		}},
	} {
		items, _, err := svc.ListInvoices(ctx, tenant.KoperasiC, "", "", "", "", kasus.urut, kasus.order, 1, 100)
		if err != nil {
			t.Fatalf("S5 urut %s: %v", kasus.nama, err)
		}
		if len(items) != fixture.Total {
			t.Fatalf("S5 urut %s mengembalikan %d item, want %d", kasus.nama, len(items), fixture.Total)
		}
		for i := 1; i < len(items); i++ {
			if !kasus.compare(items[i-1], items[i]) {
				t.Fatalf("S5 urut %s tidak terurut pada indeks %d: %+v lalu %+v",
					kasus.nama, i, items[i-1], items[i])
			}
		}
	}

	// Paginasi: limit dipatuhi, total tetap total semesta filter.
	halaman1, totalHalaman, err := svc.ListInvoices(ctx, tenant.KoperasiC, "", "", "", "", "periode", "asc", 1, 2)
	if err != nil {
		t.Fatalf("S5 halaman 1: %v", err)
	}
	if len(halaman1) != 2 || totalHalaman != fixture.Total {
		t.Fatalf("S5 halaman 1 = %d item/%d total, want 2/%d", len(halaman1), totalHalaman, fixture.Total)
	}
	halaman3, _, err := svc.ListInvoices(ctx, tenant.KoperasiC, "", "", "", "", "periode", "asc", 3, 2)
	if err != nil {
		t.Fatalf("S5 halaman 3: %v", err)
	}
	if len(halaman3) != 1 {
		t.Fatalf("S5 halaman 3 = %d item, want 1", len(halaman3))
	}
	ids := map[int64]bool{}
	for _, item := range append(append([]models.TagihanSimpanan{}, halaman1...), halaman3...) {
		if ids[item.IDTagihan] {
			t.Fatalf("paginasi mengulang tagihan %d", item.IDTagihan)
		}
		ids[item.IDTagihan] = true
	}

	// Filter di luar kontrak ditolak.
	for _, kasus := range []struct {
		nama                            string
		jenis, periode, status, urut    string
		order                           string
	}{
		{"jenis Sukarela", "Sukarela", "", "", "periode", "desc"},
		{"periode tidak valid", "", "2026-13", "", "periode", "desc"},
		{"status tak dikenal", "", "", "Menunggu", "periode", "desc"},
		{"urut tak dikenal", "", "", "", "tanggal", "desc"},
		{"order tak dikenal", "", "", "", "periode", "DESC"},
	} {
		if _, _, err := svc.ListInvoices(ctx, tenant.KoperasiC,
			kasus.jenis, kasus.periode, kasus.status, "", kasus.urut, kasus.order, 1, 20); !errors.Is(err, ErrSimpananInvalidInput) {
			t.Fatalf("filter %s harus ditolak ErrSimpananInvalidInput, dapat %v", kasus.nama, err)
		}
	}

	// Isolasi tenant: koperasi A tidak melihat tagihan koperasi C.
	_, totalA, err := svc.ListInvoices(ctx, tenant.KoperasiB, "", "", "", "", "periode", "desc", 1, 100)
	if err != nil {
		t.Fatalf("S5 koperasi B: %v", err)
	}
	if totalA != 0 {
		t.Fatalf("koperasi B tidak boleh melihat tagihan tenant lain, dapat %d", totalA)
	}
}

// TestSimpananInvoiceSummaryAndMatrix (AC15, S6/S7): ringkasan memakai definisi
// status A6 dan total_terbayar_bulan_ini dari alokasi; matriks selalu 12 kolom
// dengan total integer per anggota dan `null` untuk periode tanpa tagihan.
func TestSimpananInvoiceSummaryAndMatrix(t *testing.T) {
	pool := simpananTestPool(t)
	tenant, cleanup := seedSimpananTenant(t, pool)
	defer cleanup()

	svc := simpananTestService(pool)
	ctx := context.Background()
	fixture := simpananTestSeedReadFixture(t, pool, tenant)

	// Alokasi tambahan bertanggal hari ini untuk membuktikan
	// total_terbayar_bulan_ini bersumber dari alokasi_pembayaran, bukan cache.
	tanggalBayar := jakartaToday().Format("2006-01-02")
	sisaSebagian := int64(10_000)
	simpananTestSeedTransaction(t, pool, tenant.AnggotaC2, tenant.Actor,
		"SMP-C-2", "Wajib", fixture.PeriodeBelum, tanggalBayar, sisaSebagian,
		map[int64]int64{fixture.BelumDibayar: sisaSebagian})
	if _, err := pool.Exec(ctx,
		`UPDATE tagihan_simpanan SET terbayar = terbayar + $1 WHERE id_tagihan = $2`,
		sisaSebagian, fixture.BelumDibayar); err != nil {
		t.Fatalf("tandai terbayar alokasi hari ini: %v", err)
	}
	simpananTestAssertAllocationsMatchPaid(t, pool, tenant.KoperasiC)

	today := jakartaToday()
	ringkasan, err := svc.InvoiceSummary(ctx, tenant.KoperasiC, "")
	if err != nil {
		t.Fatalf("S6 ringkasan: %v", err)
	}
	if ringkasan.PeriodeBerjalan != currentSimpananPeriod() {
		t.Fatalf("periode_berjalan = %q, want %q", ringkasan.PeriodeBerjalan, currentSimpananPeriod())
	}

	// Harapan dihitung langsung dari SQL (bukan dari implementasi service).
	var wantTunggakan int64
	var wantMenunggak, wantJatuhTempo int
	if err := pool.QueryRow(ctx, `
		SELECT COALESCE(SUM(t.nominal - t.terbayar), 0),
		       COUNT(DISTINCT t.id_anggota),
		       COUNT(*)
		FROM tagihan_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		WHERE a.id_koperasi = $1::int
		  AND t.nominal > t.terbayar AND t.jatuh_tempo < $2::date`,
		tenant.KoperasiC, today.Format("2006-01-02"),
	).Scan(&wantTunggakan, &wantMenunggak, &wantJatuhTempo); err != nil {
		t.Fatalf("hitung harapan ringkasan: %v", err)
	}
	var wantTerbayarBulanIni int64
	if err := pool.QueryRow(ctx, `
		SELECT COALESCE(SUM(ap.nominal), 0)
		FROM alokasi_pembayaran ap
		JOIN transaksi_simpanan tx ON tx.id_transaksi = ap.id_transaksi
		JOIN anggota a ON a.id_anggota = tx.id_anggota
		WHERE a.id_koperasi = $1::int AND tx.tanggal_bayar = $2::date`,
		tenant.KoperasiC, tanggalBayar,
	).Scan(&wantTerbayarBulanIni); err != nil {
		t.Fatalf("hitung harapan terbayar bulan ini: %v", err)
	}
	if wantTunggakan == 0 || wantJatuhTempo == 0 || wantTerbayarBulanIni == 0 {
		t.Fatalf("fixture ringkasan tidak bermakna: tunggakan=%d jatuh_tempo=%d terbayar=%d",
			wantTunggakan, wantJatuhTempo, wantTerbayarBulanIni)
	}

	if ringkasan.TotalTunggakan != wantTunggakan {
		t.Fatalf("total_tunggakan = %d, want %d (SUM sisa outstanding lewat jatuh tempo, semua periode)",
			ringkasan.TotalTunggakan, wantTunggakan)
	}
	if ringkasan.JumlahAnggotaMenunggak != wantMenunggak {
		t.Fatalf("jumlah_anggota_menunggak = %d, want %d", ringkasan.JumlahAnggotaMenunggak, wantMenunggak)
	}
	if ringkasan.JumlahTagihanJatuhTempo != wantJatuhTempo {
		t.Fatalf("jumlah_tagihan_jatuh_tempo = %d, want %d", ringkasan.JumlahTagihanJatuhTempo, wantJatuhTempo)
	}
	if ringkasan.TotalTerbayarBulanIni != wantTerbayarBulanIni {
		t.Fatalf("total_terbayar_bulan_ini = %d, want %d (SUM alokasi bulan berjalan)",
			ringkasan.TotalTerbayarBulanIni, wantTerbayarBulanIni)
	}

	// S6 menolak periode di luar format kontrak, dan isolasi tenant berlaku.
	if _, err := svc.InvoiceSummary(ctx, tenant.KoperasiC, "2026-13"); !errors.Is(err, ErrSimpananInvalidInput) {
		t.Fatalf("periode ringkasan tidak valid harus ErrSimpananInvalidInput, dapat %v", err)
	}
	ringkasanB, err := svc.InvoiceSummary(ctx, tenant.KoperasiB, "")
	if err != nil {
		t.Fatalf("S6 koperasi B: %v", err)
	}
	if ringkasanB.TotalTunggakan != 0 || ringkasanB.JumlahAnggotaMenunggak != 0 ||
		ringkasanB.TotalTerbayarBulanIni != 0 || ringkasanB.JumlahTagihanJatuhTempo != 0 {
		t.Fatalf("ringkasan koperasi B harus nol, dapat %+v", ringkasanB)
	}

	// S7 matriks.
	year, err := strconv.Atoi(fixture.PeriodeJatuhTempo[:4])
	if err != nil {
		t.Fatalf("tahun fixture %q: %v", fixture.PeriodeJatuhTempo, err)
	}
	matriks, totalMatriks, err := svc.Matrix(ctx, tenant.KoperasiC, year, "Wajib", 1, 25)
	if err != nil {
		t.Fatalf("S7 matriks: %v", err)
	}
	if matriks.Tahun != year || matriks.JenisSimpanan != "Wajib" {
		t.Fatalf("header matriks salah: %+v", matriks)
	}
	if len(matriks.Kolom) != 12 {
		t.Fatalf("kolom matriks = %d, want 12", len(matriks.Kolom))
	}
	for i, kolom := range matriks.Kolom {
		if want := fmt.Sprintf("%04d-%02d", year, i+1); kolom != want {
			t.Fatalf("kolom[%d] = %q, want %q", i, kolom, want)
		}
	}
	if totalMatriks != 2 || len(matriks.Baris) != 2 {
		t.Fatalf("matriks = %d baris/%d total, want 2/2", len(matriks.Baris), totalMatriks)
	}
	for _, baris := range matriks.Baris {
		if len(baris.Sel) != 12 {
			t.Fatalf("baris anggota %d punya %d sel, want 12", baris.IDAnggota, len(baris.Sel))
		}
		var totalSisa int64
		for i, sel := range baris.Sel {
			if sel.Periode != matriks.Kolom[i] {
				t.Fatalf("sel[%d].periode = %q, want %q", i, sel.Periode, matriks.Kolom[i])
			}
			if baris.IDAnggota == tenant.AnggotaC2 {
				// C2 hanya punya Wajib pada periode `PeriodeBelum`.
				if sel.IDTagihan != nil && sel.Periode != fixture.PeriodeBelum {
					t.Fatalf("C2 tidak boleh punya tagihan Wajib %s: %+v", sel.Periode, sel)
				}
				if sel.IDTagihan == nil && (sel.Nominal != nil || sel.Terbayar != nil || sel.Sisa != nil || sel.Status != nil) {
					t.Fatalf("sel tanpa tagihan harus null pada semua field angka: %+v", sel)
				}
			}
			if sel.Sisa != nil {
				totalSisa += *sel.Sisa
			}
			if sel.IDTagihan != nil {
				if sel.Nominal == nil || sel.Terbayar == nil || sel.Status == nil || sel.JatuhTempo == nil {
					t.Fatalf("sel bertagihan harus lengkap: %+v", sel)
				}
				if *sel.Sisa != *sel.Nominal-*sel.Terbayar {
					t.Fatalf("sisa sel = %d, want %d", *sel.Sisa, *sel.Nominal-*sel.Terbayar)
				}
			}
		}
		if baris.TotalSisa != totalSisa {
			t.Fatalf("total_sisa anggota %d = %d, want %d (jumlah sisa setahun)",
				baris.IDAnggota, baris.TotalSisa, totalSisa)
		}
		if baris.NoAnggota == "" || baris.Nama == "" {
			t.Fatalf("baris matriks harus memuat no_anggota & nama: %+v", baris)
		}
	}

	// Pokok punya matriks sendiri (tagihan Pokok C2).
	pokok, totalPokok, err := svc.Matrix(ctx, tenant.KoperasiC, year, "Pokok", 1, 25)
	if err != nil {
		t.Fatalf("S7 matriks Pokok: %v", err)
	}
	if totalPokok != 1 || len(pokok.Baris) != 1 || pokok.Baris[0].IDAnggota != tenant.AnggotaC2 {
		t.Fatalf("matriks Pokok = %+v/%d, want hanya anggota %d", pokok.Baris, totalPokok, tenant.AnggotaC2)
	}
	var pokokDitemukan bool
	for _, sel := range pokok.Baris[0].Sel {
		if sel.Periode == fixture.PeriodeJatuhTempo && sel.IDTagihan != nil {
			pokokDitemukan = true
			if *sel.Nominal != 500_000 {
				t.Fatalf("nominal Pokok di matriks = %d, want 500000", *sel.Nominal)
			}
		}
	}
	if !pokokDitemukan {
		t.Fatalf("sel Pokok %s tidak ditemukan: %+v", fixture.PeriodeJatuhTempo, pokok.Baris[0].Sel)
	}

	// Validasi kontrak S7.
	for _, kasus := range []struct {
		nama   string
		tahun  int
		jenis  string
		page   int
		limit  int
	}{
		{"jenis Sukarela", year, "Sukarela", 1, 25},
		{"jenis kosong", year, "", 1, 25},
		{"tahun nol", 0, "Wajib", 1, 25},
		{"limit di atas 100", year, "Wajib", 1, 101},
	} {
		if _, _, err := svc.Matrix(ctx, tenant.KoperasiC, kasus.tahun, kasus.jenis, kasus.page, kasus.limit); !errors.Is(err, ErrSimpananInvalidInput) {
			t.Fatalf("S7 %s harus ditolak ErrSimpananInvalidInput, dapat %v", kasus.nama, err)
		}
	}
}

// TestSimpananMemberSavings (AC16, S8): kartu simpanan anggota memuat tagihan
// outstanding, tunggakan, riwayat transaksi, dan `saldo` yang merupakan
// akumulasi setoran Sukarela (tanpa `total_penarikan`, sesuai Q4); anggota di
// luar tenant menghasilkan 404 ANGGOTA_NOT_FOUND.
func TestSimpananMemberSavings(t *testing.T) {
	pool := simpananTestPool(t)
	tenant, cleanup := seedSimpananTenant(t, pool)
	defer cleanup()

	svc := simpananTestService(pool)
	ctx := context.Background()
	simpananTestSeedReadFixture(t, pool, tenant)

	// Dua setoran Sukarela nyata: saldo harus akumulasi keduanya.
	for i, nominal := range []int64{200_000, 75_000} {
		hasil := simpananTestRecord(t, svc, tenant.KoperasiC, tenant.Actor,
			fmt.Sprintf("sukarela-c1-%d", i),
			fmt.Sprintf(`{"jenis_simpanan":"Sukarela","id_anggota":%d,"nominal":%d,"tanggal_bayar":%q,"metode":"Tunai"}`,
				tenant.AnggotaC1, nominal, simpananTestDate(0)))
		if hasil.StatusCode != 201 {
			t.Fatalf("setoran sukarela %d = %d, want 201: %s", i, hasil.StatusCode, string(hasil.Body))
		}
	}

	kartu, err := svc.MemberSavings(ctx, tenant.KoperasiC, tenant.AnggotaC1)
	if err != nil {
		t.Fatalf("S8 kartu anggota: %v", err)
	}

	// Identitas anggota bersumber dari database.
	var noAnggota, nama, status, tanggalMasuk string
	if err := pool.QueryRow(ctx, `
		SELECT a.no_anggota, concat_ws(' ', i.nama_depan, i.nama_belakang),
		       a.status_keanggotaan, a.tanggal_masuk::text
		FROM anggota a JOIN individu i ON i.id_individu = a.id_individu
		WHERE a.id_anggota = $1::int`, tenant.AnggotaC1,
	).Scan(&noAnggota, &nama, &status, &tanggalMasuk); err != nil {
		t.Fatalf("baca identitas anggota: %v", err)
	}
	if kartu.Anggota.IDAnggota != tenant.AnggotaC1 || kartu.Anggota.NoAnggota != noAnggota ||
		kartu.Anggota.Nama != nama || kartu.Anggota.StatusKeanggotaan != status ||
		kartu.Anggota.TanggalMasuk != tanggalMasuk {
		t.Fatalf("identitas kartu salah: %+v, want %d/%s/%s/%s/%s",
			kartu.Anggota, tenant.AnggotaC1, noAnggota, nama, status, tanggalMasuk)
	}

	// `tagihan_outstanding` = semua tagihan C1 dengan nominal > terbayar;
	// `tagihan` = seluruh tagihan C1 (termasuk yang lunas).
	var wantOutstanding, wantTotal int
	var wantTunggakan int64
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FILTER (WHERE nominal > terbayar), COUNT(*),
		       COALESCE(SUM(nominal - terbayar) FILTER (
		         WHERE nominal > terbayar AND jatuh_tempo < $2::date), 0)
		FROM tagihan_simpanan WHERE id_anggota = $1::int`,
		tenant.AnggotaC1, jakartaToday().Format("2006-01-02"),
	).Scan(&wantOutstanding, &wantTotal, &wantTunggakan); err != nil {
		t.Fatalf("hitung harapan kartu: %v", err)
	}
	if wantOutstanding == 0 || wantTotal <= wantOutstanding || wantTunggakan == 0 {
		t.Fatalf("fixture kartu tidak bermakna: outstanding=%d total=%d tunggakan=%d",
			wantOutstanding, wantTotal, wantTunggakan)
	}
	if len(kartu.TagihanOutstanding) != wantOutstanding {
		t.Fatalf("tagihan_outstanding = %d, want %d", len(kartu.TagihanOutstanding), wantOutstanding)
	}
	if len(kartu.Tagihan) != wantTotal {
		t.Fatalf("tagihan = %d, want %d", len(kartu.Tagihan), wantTotal)
	}
	for _, item := range kartu.TagihanOutstanding {
		if item.Nominal <= item.Terbayar {
			t.Fatalf("tagihan_outstanding memuat tagihan lunas: %+v", item)
		}
		if item.Sisa != item.Nominal-item.Terbayar {
			t.Fatalf("sisa tagihan %d = %d, want %d", item.IDTagihan, item.Sisa, item.Nominal-item.Terbayar)
		}
	}
	if kartu.TotalTunggakan != wantTunggakan {
		t.Fatalf("total_tunggakan = %d, want %d", kartu.TotalTunggakan, wantTunggakan)
	}
	// `konfigurasi_terisi` = ada baris riwayat berlaku_mulai <= periode berjalan
	// dengan nominal > 0. Koperasi C sengaja tidak punya riwayat, jadi false.
	var wantTerisi bool
	if err := pool.QueryRow(ctx, `
		SELECT COALESCE((
		  SELECT nominal_pokok > 0 OR nominal_wajib > 0
		  FROM riwayat_konfigurasi_simpanan
		  WHERE id_koperasi = $1::int AND berlaku_mulai <= $2
		  ORDER BY berlaku_mulai DESC LIMIT 1
		), FALSE)`, tenant.KoperasiC, currentSimpananPeriod()).Scan(&wantTerisi); err != nil {
		t.Fatalf("hitung harapan konfigurasi_terisi: %v", err)
	}
	if kartu.KonfigurasiTerisi != wantTerisi {
		t.Fatalf("konfigurasi_terisi = %v, want %v", kartu.KonfigurasiTerisi, wantTerisi)
	}
	if wantTerisi {
		t.Fatal("fixture koperasi C tidak boleh punya riwayat konfigurasi")
	}

	// `saldo` = SUM(setoran Sukarela) anggota — akumulasi, bukan kolom tersimpan.
	var wantSaldo int64
	if err := pool.QueryRow(ctx,
		`SELECT COALESCE(SUM(nominal), 0) FROM transaksi_simpanan
		 WHERE id_anggota = $1::int AND jenis_simpanan = 'Sukarela'`,
		tenant.AnggotaC1).Scan(&wantSaldo); err != nil {
		t.Fatalf("hitung saldo sukarela: %v", err)
	}
	if wantSaldo != 275_000 {
		t.Fatalf("fixture saldo = %d, want 275000 (200000+75000)", wantSaldo)
	}
	if kartu.SaldoSukarela == nil {
		t.Fatal("saldo_sukarela harus ada setelah setoran Sukarela")
	}
	if kartu.SaldoSukarela.Saldo != wantSaldo || kartu.SaldoSukarela.TotalSetoran != wantSaldo {
		t.Fatalf("saldo_sukarela = %+v, want saldo=total_setoran=%d", kartu.SaldoSukarela, wantSaldo)
	}
	if kartu.SaldoSukarela.IDAnggota != tenant.AnggotaC1 || kartu.SaldoSukarela.NoAnggota != noAnggota {
		t.Fatalf("saldo_sukarela identitas salah: %+v", kartu.SaldoSukarela)
	}
	// Q4: tidak ada jalur penarikan, jadi `total_penarikan` tidak boleh muncul.
	raw, err := json.Marshal(kartu)
	if err != nil {
		t.Fatalf("marshal kartu: %v", err)
	}
	if strings.Contains(string(raw), "total_penarikan") {
		t.Fatalf("respons S8 tidak boleh memuat total_penarikan: %s", string(raw))
	}

	// Riwayat transaksi berisi transaksi anggota ini saja, terbaru dulu.
	wantRiwayat := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM transaksi_simpanan WHERE id_anggota = $1::int`, tenant.AnggotaC1)
	if wantRiwayat < 3 {
		t.Fatalf("fixture riwayat hanya %d transaksi, want >= 3", wantRiwayat)
	}
	if len(kartu.RiwayatTransaksi) != wantRiwayat {
		t.Fatalf("riwayat_transaksi = %d, want %d", len(kartu.RiwayatTransaksi), wantRiwayat)
	}
	for i, trx := range kartu.RiwayatTransaksi {
		if trx.IDAnggota != tenant.AnggotaC1 {
			t.Fatalf("riwayat memuat transaksi anggota lain: %+v", trx)
		}
		if i > 0 && trx.TanggalBayar > kartu.RiwayatTransaksi[i-1].TanggalBayar {
			t.Fatalf("riwayat harus terbaru dulu: %s lalu %s",
				kartu.RiwayatTransaksi[i-1].TanggalBayar, trx.TanggalBayar)
		}
	}

	// Anggota tanpa Sukarela: saldo_sukarela null, bukan objek nol.
	kartuC2, err := svc.MemberSavings(ctx, tenant.KoperasiC, tenant.AnggotaC2)
	if err != nil {
		t.Fatalf("S8 kartu anggota C2: %v", err)
	}
	if kartuC2.SaldoSukarela != nil {
		t.Fatalf("anggota tanpa setoran Sukarela harus saldo_sukarela null: %+v", kartuC2.SaldoSukarela)
	}
	if len(kartuC2.RiwayatTransaksi) != 0 {
		t.Fatalf("C2 belum punya transaksi, dapat %+v", kartuC2.RiwayatTransaksi)
	}
	if len(kartuC2.TagihanOutstanding) != 2 {
		t.Fatalf("C2 punya 2 tagihan outstanding (Wajib + Pokok), dapat %d", len(kartuC2.TagihanOutstanding))
	}

	// 404 ANGGOTA_NOT_FOUND: anggota tenant C dibaca lewat koperasi lain.
	if _, err := svc.MemberSavings(ctx, tenant.KoperasiA, tenant.AnggotaC1); !errors.Is(err, repositories.ErrNotFound) {
		t.Fatalf("anggota lintas tenant harus repositories.ErrNotFound, dapat %v", err)
	}
	// Id tidak valid ditolak sebelum menyentuh database.
	if _, err := svc.MemberSavings(ctx, tenant.KoperasiC, 0); !errors.Is(err, ErrSimpananInvalidInput) {
		t.Fatalf("id anggota 0 harus ErrSimpananInvalidInput, dapat %v", err)
	}
}

// simpananTestWajibBody membentuk body S9 untuk pembayaran `Wajib` satu periode.
func simpananTestWajibBody(memberID int, period string, amount int64, date string) string {
	return fmt.Sprintf(
		`{"jenis_simpanan":"Wajib","id_anggota":%d,"alokasi":[{"periode":%q,"nominal":%d}],"tanggal_bayar":%q,"metode":"Tunai"}`,
		memberID, period, amount, date)
}

// TestSimpananRecordTransactionIdempotency (AC17, S9): kunci wajib valid,
// diklaim atomik lewat UNIQUE(id_koperasi, kunci), replay dengan body sama
// mengembalikan respons tersimpan + Idempotent-Replayed, body berbeda 422
// IDEMPOTENCY_KEY_REUSED, kunci in-flight 409 REQUEST_IN_PROGRESS + Retry-After,
// retensi >= 30 hari, dan tidak ada baris ganda pada setiap kasus.
func TestSimpananRecordTransactionIdempotency(t *testing.T) {
	pool := simpananTestPool(t)
	tenant, cleanup := seedSimpananTenant(t, pool)
	defer cleanup()

	svc := simpananTestService(pool)
	ctx := context.Background()
	periode := simpananTestPeriod(-1)
	date := simpananTestDate(-1)

	if _, err := svc.SaveConfiguration(ctx, tenant.KoperasiA, tenant.Actor, 0, 150_000, 10, simpananTestPeriod(-2)); err != nil {
		t.Fatalf("S2 konfigurasi: %v", err)
	}
	idTagihan := simpananTestInvoiceID(t, pool, tenant.AnggotaActor, "Wajib", periode)
	body := simpananTestWajibBody(tenant.AnggotaActor, periode, 50_000, date)
	key := fmt.Sprintf("idem-basic-%d", tenant.KoperasiA)

	pertama := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor, key, body)
	if pertama.StatusCode != 201 {
		t.Fatalf("S9 pertama = %d, want 201: %s", pertama.StatusCode, string(pertama.Body))
	}
	if pertama.Replayed {
		t.Fatal("panggilan pertama tidak boleh Replayed")
	}
	if got := simpananTestCount(t, pool, `SELECT COUNT(*) FROM transaksi_simpanan WHERE id_anggota = $1::int`, tenant.AnggotaActor); got != 1 {
		t.Fatalf("transaksi setelah panggilan pertama = %d, want 1", got)
	}
	if got := simpananTestCount(t, pool, `SELECT terbayar FROM tagihan_simpanan WHERE id_tagihan = $1::int`, idTagihan); got != 50_000 {
		t.Fatalf("terbayar setelah panggilan pertama = %d, want 50000", got)
	}
	simpananTestAssertAllocationsMatchPaid(t, pool, tenant.KoperasiA)

	// Body yang sama persis (beda spasi/urutan key) harus replay byte-per-byte.
	replayBody := fmt.Sprintf(
		`{ "metode":"Tunai", "tanggal_bayar":%q, "alokasi":[{"nominal":50000,"periode":%q}], "id_anggota":%d, "jenis_simpanan":"Wajib" }`,
		date, periode, tenant.AnggotaActor)
	kedua := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor, key, replayBody)
	if kedua.StatusCode != 201 {
		t.Fatalf("replay = %d, want 201: %s", kedua.StatusCode, string(kedua.Body))
	}
	if !kedua.Replayed {
		t.Fatal("replay harus Replayed=true")
	}
	if string(kedua.Body) != string(pertama.Body) {
		t.Fatalf("replay harus mengembalikan respons tersimpan:\npertama %s\nreplay  %s",
			string(pertama.Body), string(kedua.Body))
	}
	if got := simpananTestCount(t, pool, `SELECT COUNT(*) FROM transaksi_simpanan WHERE id_anggota = $1::int`, tenant.AnggotaActor); got != 1 {
		t.Fatalf("replay membuat transaksi baru: %d, want 1", got)
	}
	if got := simpananTestCount(t, pool,
		`SELECT terbayar FROM tagihan_simpanan WHERE id_tagihan = $1::int`, idTagihan); got != 50_000 {
		t.Fatalf("replay mengubah terbayar menjadi %d, want tetap 50000", got)
	}

	// Body berbeda dengan kunci yang sama = 422.
	bodyBeda := simpananTestWajibBody(tenant.AnggotaActor, periode, 60_000, date)
	ketiga := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor, key, bodyBeda)
	if ketiga.StatusCode != 422 {
		t.Fatalf("kunci sama body beda = %d, want 422: %s", ketiga.StatusCode, string(ketiga.Body))
	}
	if code := simpananTestErrorCode(t, ketiga); code != "IDEMPOTENCY_KEY_REUSED" {
		t.Fatalf("kode = %q, want IDEMPOTENCY_KEY_REUSED", code)
	}
	if ketiga.Replayed {
		t.Fatal("422 bukan replay")
	}

	// Kunci dengan charset/panjang tidak valid ditolak 400 sebelum klaim.
	for _, invalid := range []string{"pendek", "spasi di tengah", strings.Repeat("a", 256), "kunci/tidak/valid"} {
		hasil := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor, invalid, body)
		if hasil.StatusCode != 400 {
			t.Fatalf("kunci %q = %d, want 400: %s", invalid, hasil.StatusCode, string(hasil.Body))
		}
		if code := simpananTestErrorCode(t, hasil); code != "IDEMPOTENCY_KEY_INVALID" {
			t.Fatalf("kunci %q kode = %q, want IDEMPOTENCY_KEY_INVALID", invalid, code)
		}
	}
	// Kunci tidak valid tidak boleh meninggalkan baris idempotensi.
	if got := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM idempotency_key WHERE id_koperasi = $1::int`, tenant.KoperasiA); got != 1 {
		t.Fatalf("idempotency_key koperasi A = %d, want 1 (hanya kunci valid)", got)
	}

	// Retensi: kedaluwarsa - dibuat_pada >= 30 hari untuk setiap baris.
	if got := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM idempotency_key WHERE id_koperasi = $1::int
		 AND kedaluwarsa < dibuat_pada + INTERVAL '30 days'`, tenant.KoperasiA); got != 0 {
		t.Fatalf("%d baris idempotensi beretensi < 30 hari", got)
	}

	// In-flight: baris in_progress yang belum selesai → 409 + Retry-After.
	inFlight := fmt.Sprintf("idem-inflight-%d", tenant.KoperasiA)
	if _, err := pool.Exec(ctx, `
		INSERT INTO idempotency_key (id_koperasi, kunci, request_hash, status, dibuat_pada, kedaluwarsa)
		VALUES ($1::int, $2, $3, 'in_progress', NOW(), NOW() + INTERVAL '30 days')`,
		tenant.KoperasiA, inFlight, CanonicalRequestHash([]byte(body))); err != nil {
		t.Fatalf("seed kunci in-flight: %v", err)
	}
	macet := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor, inFlight, body)
	if macet.StatusCode != 409 {
		t.Fatalf("kunci in-flight = %d, want 409: %s", macet.StatusCode, string(macet.Body))
	}
	if code := simpananTestErrorCode(t, macet); code != "REQUEST_IN_PROGRESS" {
		t.Fatalf("kode = %q, want REQUEST_IN_PROGRESS", code)
	}
	if !macet.RetryAfter {
		t.Fatal("409 REQUEST_IN_PROGRESS harus menyetel Retry-After")
	}
	if got := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM transaksi_simpanan WHERE id_anggota = $1::int`, tenant.AnggotaActor); got != 1 {
		t.Fatalf("kunci in-flight membuat transaksi: %d, want tetap 1", got)
	}

	// Status akhir tersimpan harus mencerminkan hasil nyata, bukan in_progress.
	var statusKunci string
	var httpStatus int
	if err := pool.QueryRow(ctx,
		`SELECT status, http_status FROM idempotency_key WHERE id_koperasi = $1::int AND kunci = $2`,
		tenant.KoperasiA, key).Scan(&statusKunci, &httpStatus); err != nil {
		t.Fatalf("baca status kunci: %v", err)
	}
	if statusKunci != "selesai" || httpStatus != 201 {
		t.Fatalf("kunci tersimpan = %s/%d, want selesai/201", statusKunci, httpStatus)
	}
}

// TestSimpananRecordTransactionBusinessRules (AC17, S9): alokasi atomik dan
// integer-only, `terbayar = SUM(alokasi)` setelah setiap tulis, serta seluruh
// galat bisnis terdokumentasi beserta kode dan tanpa jejak tulis.
func TestSimpananRecordTransactionBusinessRules(t *testing.T) {
	pool := simpananTestPool(t)
	tenant, cleanup := seedSimpananTenant(t, pool)
	defer cleanup()

	svc := simpananTestService(pool)
	ctx := context.Background()
	base := simpananTestPeriod(-2)
	periode := simpananTestPeriod(-1)
	date := simpananTestDate(-1)

	if _, err := svc.SaveConfiguration(ctx, tenant.KoperasiA, tenant.Actor, 500_000, 150_000, 10, base); err != nil {
		t.Fatalf("S2 konfigurasi: %v", err)
	}

	// Setoran sukses sebagian: alokasi, cache, dan sisa konsisten.
	hasil := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor,
		fmt.Sprintf("bisnis-ok-%d", tenant.KoperasiA),
		simpananTestWajibBody(tenant.AnggotaActor, periode, 40_000, date))
	if hasil.StatusCode != 201 {
		t.Fatalf("setoran sebagian = %d, want 201: %s", hasil.StatusCode, string(hasil.Body))
	}
	var envelope struct {
		Success bool `json:"success"`
		Data    *struct {
			Transaksi struct {
				IDTransaksi   int64  `json:"id_transaksi"`
				NoReferensi   string `json:"no_referensi"`
				Nominal       int64  `json:"nominal"`
				IDAnggota     int    `json:"id_anggota"`
				NoAnggota     string `json:"no_anggota"`
				JenisSimpanan string `json:"jenis_simpanan"`
				Metode        string `json:"metode"`
				Alokasi       []struct {
					IDTagihan int64  `json:"id_tagihan"`
					Periode   string `json:"periode"`
					Nominal   int64  `json:"nominal"`
				} `json:"alokasi"`
			} `json:"transaksi"`
			TagihanTerdampak []struct {
				IDTagihan int64  `json:"id_tagihan"`
				Periode   string `json:"periode"`
				Sisa      int64  `json:"sisa"`
				Status    string `json:"status"`
			} `json:"tagihan_terdampak"`
		} `json:"data"`
	}
	if err := json.Unmarshal(hasil.Body, &envelope); err != nil {
		t.Fatalf("baca envelope sukses: %v", err)
	}
	if !envelope.Success || envelope.Data == nil {
		t.Fatalf("envelope sukses salah: %s", string(hasil.Body))
	}
	trx := envelope.Data.Transaksi
	if trx.Nominal != 40_000 || trx.JenisSimpanan != "Wajib" || trx.Metode != "Tunai" ||
		trx.IDAnggota != tenant.AnggotaActor || trx.NoAnggota == "" {
		t.Fatalf("data transaksi salah: %+v", trx)
	}
	if len(trx.Alokasi) != 1 || trx.Alokasi[0].Periode != periode || trx.Alokasi[0].Nominal != 40_000 {
		t.Fatalf("alokasi respons salah: %+v", trx.Alokasi)
	}
	if len(envelope.Data.TagihanTerdampak) != 1 || envelope.Data.TagihanTerdampak[0].Sisa != 110_000 ||
		envelope.Data.TagihanTerdampak[0].Status != "Jatuh Tempo" {
		t.Fatalf("tagihan_terdampak salah: %+v", envelope.Data.TagihanTerdampak)
	}
	// `no_referensi` mengikuti format TRX/{SP|SW|SS}/YYYY/MM/{seq}.
	var nomorTersimpan string
	if err := pool.QueryRow(ctx,
		`SELECT no_referensi FROM transaksi_simpanan WHERE id_transaksi = $1::int`,
		trx.IDTransaksi).Scan(&nomorTersimpan); err != nil {
		t.Fatalf("baca no_referensi: %v", err)
	}
	wantPrefix := "TRX/SW/" + strings.ReplaceAll(date[:7], "-", "/") + "/"
	if nomorTersimpan != trx.NoReferensi || !strings.HasPrefix(nomorTersimpan, wantPrefix) ||
		len(nomorTersimpan) != len(wantPrefix)+4 {
		t.Fatalf("no_referensi %q tidak sesuai format %q + 4 digit", nomorTersimpan, wantPrefix)
	}
	if !regexp.MustCompile(`^TRX/(SP|SW|SS)/\d{4}/\d{2}/\d{4}$`).MatchString(nomorTersimpan) {
		t.Fatalf("no_referensi %q tidak cocok pola kontrak", nomorTersimpan)
	}
	simpananTestAssertAllocationsMatchPaid(t, pool, tenant.KoperasiA)

	// Tabel galat bisnis: setiap kode harus tercapai dengan tepat dan tidak
	// meninggalkan transaksi/alokasi tambahan.
	jumlahTransaksi := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM transaksi_simpanan WHERE id_anggota = $1::int`, tenant.AnggotaActor)
	jumlahAlokasi := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM alokasi_pembayaran WHERE id_transaksi IN (
			SELECT id_transaksi FROM transaksi_simpanan WHERE id_anggota = $1::int)`, tenant.AnggotaActor)

	// Periode Pokok nyata milik anggota ini (dibuat oleh hitung ulang S2).
	var periodePokok string
	if err := pool.QueryRow(ctx, `
		SELECT periode FROM tagihan_simpanan
		WHERE id_anggota = $1::int AND jenis_simpanan = 'Pokok'
		ORDER BY periode LIMIT 1`, tenant.AnggotaActor).Scan(&periodePokok); err != nil {
		t.Fatalf("cari tagihan Pokok: %v", err)
	}
	pokokNominal, _, _ := simpananTestInvoice(t, pool,
		simpananTestInvoiceID(t, pool, tenant.AnggotaActor, "Pokok", periodePokok))
	if pokokNominal != 500_000 {
		t.Fatalf("nominal Pokok %s = %d, want 500000", periodePokok, pokokNominal)
	}

	for _, kasus := range []struct {
		nama   string
		kunci  string
		body   string
		status int
		code   string
	}{
		{
			"arah Tarik ditolak (Q4)", "arah-tarik",
			fmt.Sprintf(`{"jenis_simpanan":"Sukarela","arah":"Tarik","id_anggota":%d,"nominal":10000,"tanggal_bayar":%q,"metode":"Tunai"}`,
				tenant.AnggotaActor, date),
			400, "VALIDATION_ERROR",
		},
		{
			"tanggal_bayar masa depan", "tanggal-masa-depan",
			simpananTestWajibBody(tenant.AnggotaActor, periode, 10_000, simpananTestDate(1)),
			400, "VALIDATION_ERROR",
		},
		{
			"metode tidak dikenal", "metode-tidak-dikenal",
			fmt.Sprintf(`{"jenis_simpanan":"Sukarela","id_anggota":%d,"nominal":10000,"tanggal_bayar":%q,"metode":"Giro"}`,
				tenant.AnggotaActor, date),
			400, "VALIDATION_ERROR",
		},
		{
			"jenis_simpanan tidak valid", "jenis-tidak-valid",
			fmt.Sprintf(`{"jenis_simpanan":"Deposito","id_anggota":%d,"nominal":10000,"tanggal_bayar":%q,"metode":"Tunai"}`,
				tenant.AnggotaActor, date),
			400, "VALIDATION_ERROR",
		},
		{
			"alokasi melebihi sisa", "alokasi-lebih-sisa",
			simpananTestWajibBody(tenant.AnggotaActor, periode, 500_000, date),
			400, "ALOKASI_TIDAK_VALID",
		},
		{
			"periode sebelum konfigurasi", "periode-sebelum-konfigurasi",
			simpananTestWajibBody(tenant.AnggotaActor, simpananTestPeriod(-6), 10_000, date),
			409, "PERIODE_TIDAK_BERLAKU",
		},
		{
			"prepayment lebih dari 11 bulan", "prepayment-lebih-batas",
			simpananTestWajibBody(tenant.AnggotaActor, addSimpananMonths(currentSimpananPeriod(), 12), 10_000, date),
			400, "MELEBIHI_BATAS_PREPAYMENT",
		},
		{
			"anggota tenant lain", "anggota-tenant-lain",
			simpananTestWajibBody(tenant.AnggotaB, periode, 10_000, date),
			404, "ANGGOTA_NOT_FOUND",
		},
		{
			"pokok kurang bayar", "pokok-kurang-bayar",
			fmt.Sprintf(`{"jenis_simpanan":"Pokok","id_anggota":%d,"alokasi":[{"periode":%q,"nominal":100000}],"tanggal_bayar":%q,"metode":"Tunai"}`,
				tenant.AnggotaActor, periodePokok, date),
			400, "NOMINAL_MISMATCH",
		},
		{
			"alokasi periode duplikat", "alokasi-periode-duplikat",
			fmt.Sprintf(`{"jenis_simpanan":"Wajib","id_anggota":%d,"alokasi":[{"periode":%q,"nominal":10000},{"periode":%q,"nominal":10000}],"tanggal_bayar":%q,"metode":"Tunai"}`,
				tenant.AnggotaActor, periode, periode, date),
			400, "ALOKASI_TIDAK_VALID",
		},
	} {
		kunci := fmt.Sprintf("bisnis-%s-%d", kasus.kunci, tenant.KoperasiA)
		got := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor, kunci, kasus.body)
		if got.StatusCode != kasus.status {
			t.Fatalf("%s = %d, want %d: %s", kasus.nama, got.StatusCode, kasus.status, string(got.Body))
		}
		if code := simpananTestErrorCode(t, got); code != kasus.code {
			t.Fatalf("%s kode = %q, want %q: %s", kasus.nama, code, kasus.code, string(got.Body))
		}
		if got.Replayed {
			t.Fatalf("%s tidak boleh Replayed", kasus.nama)
		}
		if now := simpananTestCount(t, pool,
			`SELECT COUNT(*) FROM transaksi_simpanan WHERE id_anggota = $1::int`, tenant.AnggotaActor); now != jumlahTransaksi {
			t.Fatalf("%s menulis transaksi: %d → %d", kasus.nama, jumlahTransaksi, now)
		}
		if now := simpananTestCount(t, pool,
			`SELECT COUNT(*) FROM alokasi_pembayaran WHERE id_transaksi IN (
				SELECT id_transaksi FROM transaksi_simpanan WHERE id_anggota = $1::int)`, tenant.AnggotaActor); now != jumlahAlokasi {
			t.Fatalf("%s menulis alokasi: %d → %d", kasus.nama, jumlahAlokasi, now)
		}
		simpananTestAssertAllocationsMatchPaid(t, pool, tenant.KoperasiA)
	}

	// KONFIGURASI_BELUM_DIATUR: koperasi B punya baris konfigurasi tetapi
	// nominal Wajib periode ini 0, sehingga tagihan tidak boleh dibuat.
	if _, err := svc.SaveConfiguration(ctx, tenant.KoperasiB, tenant.Actor, 0, 0, 10, base); err != nil {
		t.Fatalf("S2 konfigurasi B bernominal 0: %v", err)
	}
	got := simpananTestRecord(t, svc, tenant.KoperasiB, tenant.Actor,
		fmt.Sprintf("bisnis-tanpa-nominal-%d", tenant.KoperasiB),
		simpananTestWajibBody(tenant.AnggotaB, periode, 10_000, date))
	if got.StatusCode != 409 {
		t.Fatalf("nominal Wajib 0 = %d, want 409: %s", got.StatusCode, string(got.Body))
	}
	if code := simpananTestErrorCode(t, got); code != "KONFIGURASI_BELUM_DIATUR" {
		t.Fatalf("nominal Wajib 0 kode = %q, want KONFIGURASI_BELUM_DIATUR", code)
	}
	// Tanpa baris konfigurasi sama sekali, jendela periode yang ditolak lebih dulu.
	tanpaKonfigurasi := simpananTestRecord(t, svc, tenant.KoperasiC, tenant.Actor,
		fmt.Sprintf("bisnis-tanpa-konfigurasi-%d", tenant.KoperasiC),
		simpananTestWajibBody(tenant.AnggotaC1, periode, 10_000, date))
	if tanpaKonfigurasi.StatusCode != 409 {
		t.Fatalf("tanpa konfigurasi = %d, want 409: %s", tanpaKonfigurasi.StatusCode, string(tanpaKonfigurasi.Body))
	}
	if code := simpananTestErrorCode(t, tanpaKonfigurasi); code != "PERIODE_TIDAK_BERLAKU" {
		t.Fatalf("tanpa konfigurasi kode = %q, want PERIODE_TIDAK_BERLAKU", code)
	}

	// TAGIHAN_SUDAH_LUNAS: lunasi lalu coba bayar lagi.
	lunasKey := fmt.Sprintf("bisnis-lunas-%d", tenant.KoperasiA)
	sisa := int64(110_000)
	lunas := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor, lunasKey,
		simpananTestWajibBody(tenant.AnggotaActor, periode, sisa, date))
	if lunas.StatusCode != 201 {
		t.Fatalf("pelunasan = %d, want 201: %s", lunas.StatusCode, string(lunas.Body))
	}
	simpananTestAssertAllocationsMatchPaid(t, pool, tenant.KoperasiA)
	ulang := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor,
		fmt.Sprintf("bisnis-lunas-lagi-%d", tenant.KoperasiA),
		simpananTestWajibBody(tenant.AnggotaActor, periode, 10_000, date))
	if ulang.StatusCode != 409 {
		t.Fatalf("bayar tagihan lunas = %d, want 409: %s", ulang.StatusCode, string(ulang.Body))
	}
	if code := simpananTestErrorCode(t, ulang); code != "TAGIHAN_SUDAH_LUNAS" {
		t.Fatalf("bayar tagihan lunas kode = %q, want TAGIHAN_SUDAH_LUNAS", code)
	}
	simpananTestAssertAllocationsMatchPaid(t, pool, tenant.KoperasiA)

	// ALOKASI_TIDAK_VALID juga untuk periode yang bukan YYYY-MM valid.
	if got := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor,
		fmt.Sprintf("bisnis-periode-format-%d", tenant.KoperasiA),
		simpananTestWajibBody(tenant.AnggotaActor, "2026-13", 10_000, date)); got.StatusCode != 400 {
		t.Fatalf("periode alokasi tidak valid = %d, want 400: %s", got.StatusCode, string(got.Body))
	}
}

// TestSimpananRecordTransactionQ4AndSukarela (AC17, S9 + Q4): `arah: "Setor"`
// ditoleransi dan diabaikan, `arah: "Tarik"` ditolak, dan setoran Sukarela
// mengakumulasi saldo tanpa jalur penarikan apa pun.
func TestSimpananRecordTransactionQ4AndSukarela(t *testing.T) {
	pool := simpananTestPool(t)
	tenant, cleanup := seedSimpananTenant(t, pool)
	defer cleanup()

	svc := simpananTestService(pool)
	ctx := context.Background()
	date := simpananTestDate(0)

	// `arah: "Setor"` diterima dan tidak mengubah hasil.
	body := fmt.Sprintf(
		`{"jenis_simpanan":"Sukarela","arah":"Setor","id_anggota":%d,"nominal":120000,"tanggal_bayar":%q,"metode":"Transfer","catatan":"uji arah"}`,
		tenant.AnggotaC1, date)
	setor := simpananTestRecord(t, svc, tenant.KoperasiC, tenant.Actor,
		fmt.Sprintf("arah-setor-%d", tenant.KoperasiC), body)
	if setor.StatusCode != 201 {
		t.Fatalf("arah Setor = %d, want 201: %s", setor.StatusCode, string(setor.Body))
	}

	var tersimpan struct {
		Data struct {
			Transaksi struct {
				Nominal      int64   `json:"nominal"`
				Metode       string  `json:"metode"`
				Catatan      *string `json:"catatan"`
				SaldoSebelum *int64  `json:"saldo_sebelum"`
				SaldoSesudah *int64  `json:"saldo_sesudah"`
			} `json:"transaksi"`
			SaldoSukarela *struct {
				Saldo int64 `json:"saldo"`
			} `json:"saldo_sukarela"`
		} `json:"data"`
	}
	if err := json.Unmarshal(setor.Body, &tersimpan); err != nil {
		t.Fatalf("baca envelope sukarela: %v", err)
	}
	trx := tersimpan.Data.Transaksi
	if trx.Nominal != 120_000 || trx.Metode != "Transfer" || trx.Catatan == nil || *trx.Catatan != "uji arah" {
		t.Fatalf("transaksi Sukarela salah: %+v", trx)
	}
	if trx.SaldoSebelum == nil || *trx.SaldoSebelum != 0 || trx.SaldoSesudah == nil || *trx.SaldoSesudah != 120_000 {
		t.Fatalf("saldo_sebelum/sesudah salah: %v/%v", trx.SaldoSebelum, trx.SaldoSesudah)
	}
	if tersimpan.Data.SaldoSukarela == nil || tersimpan.Data.SaldoSukarela.Saldo != 120_000 {
		t.Fatalf("saldo_sukarela respons salah: %+v", tersimpan.Data.SaldoSukarela)
	}
	// CHECK constraint: Sukarela wajib punya saldo_sebelum/sesudah di database.
	var sebelum, sesudah *int64
	if err := pool.QueryRow(ctx, `
		SELECT saldo_sebelum, saldo_sesudah FROM transaksi_simpanan
		WHERE id_anggota = $1::int AND jenis_simpanan = 'Sukarela'`, tenant.AnggotaC1,
	).Scan(&sebelum, &sesudah); err != nil {
		t.Fatalf("baca saldo tersimpan: %v", err)
	}
	if sebelum == nil || sesudah == nil || *sebelum != 0 || *sesudah != 120_000 {
		t.Fatalf("saldo tersimpan = %v/%v, want 0/120000", sebelum, sesudah)
	}

	// Setoran kedua melanjutkan saldo berjalan.
	kedua := simpananTestRecord(t, svc, tenant.KoperasiC, tenant.Actor,
		fmt.Sprintf("arah-setor2-%d", tenant.KoperasiC),
		fmt.Sprintf(`{"jenis_simpanan":"Sukarela","id_anggota":%d,"nominal":30000,"tanggal_bayar":%q,"metode":"Tunai"}`,
			tenant.AnggotaC1, date))
	if kedua.StatusCode != 201 {
		t.Fatalf("setoran kedua = %d, want 201: %s", kedua.StatusCode, string(kedua.Body))
	}
	var saldoTotal int64
	if err := pool.QueryRow(ctx, `
		SELECT COALESCE(SUM(nominal), 0) FROM transaksi_simpanan
		WHERE id_anggota = $1::int AND jenis_simpanan = 'Sukarela'`, tenant.AnggotaC1,
	).Scan(&saldoTotal); err != nil {
		t.Fatalf("hitung saldo: %v", err)
	}
	if saldoTotal != 150_000 {
		t.Fatalf("saldo sukarela = %d, want 150000 (120000+30000)", saldoTotal)
	}
	// Setiap transaksi Sukarela punya saldo berjalan yang benar.
	rows, err := pool.Query(ctx, `
		SELECT nominal, saldo_sebelum, saldo_sesudah FROM transaksi_simpanan
		WHERE id_anggota = $1::int AND jenis_simpanan = 'Sukarela'
		ORDER BY tanggal_bayar, id_transaksi`, tenant.AnggotaC1)
	if err != nil {
		t.Fatalf("baca rantai saldo: %v", err)
	}
	defer rows.Close()
	var berjalan int64
	for rows.Next() {
		var nominal int64
		var before, after *int64
		if err := rows.Scan(&nominal, &before, &after); err != nil {
			t.Fatalf("baca rantai saldo: %v", err)
		}
		if before == nil || after == nil {
			t.Fatalf("saldo Sukarela tidak boleh null (CHECK constraint): %d", nominal)
		}
		if *before != berjalan || *after != berjalan+nominal {
			t.Fatalf("rantai saldo salah: sebelum=%d sesudah=%d, want %d/%d",
				*before, *after, berjalan, berjalan+nominal)
		}
		berjalan = *after
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("baca rantai saldo: %v", err)
	}
	if berjalan != saldoTotal {
		t.Fatalf("saldo akhir rantai = %d, want %d", berjalan, saldoTotal)
	}

	// Q4: arah Tarik ditolak dan tidak mengurangi saldo.
	tarik := simpananTestRecord(t, svc, tenant.KoperasiC, tenant.Actor,
		fmt.Sprintf("arah-tarik-%d", tenant.KoperasiC),
		fmt.Sprintf(`{"jenis_simpanan":"Sukarela","arah":"Tarik","id_anggota":%d,"nominal":50000,"tanggal_bayar":%q,"metode":"Tunai"}`,
			tenant.AnggotaC1, date))
	if tarik.StatusCode != 400 {
		t.Fatalf("arah Tarik = %d, want 400: %s", tarik.StatusCode, string(tarik.Body))
	}
	if code := simpananTestErrorCode(t, tarik); code != "VALIDATION_ERROR" {
		t.Fatalf("arah Tarik kode = %q, want VALIDATION_ERROR", code)
	}
	var saldoSetelah int64
	if err := pool.QueryRow(ctx, `
		SELECT COALESCE(SUM(nominal), 0) FROM transaksi_simpanan
		WHERE id_anggota = $1::int AND jenis_simpanan = 'Sukarela'`, tenant.AnggotaC1,
	).Scan(&saldoSetelah); err != nil {
		t.Fatalf("hitung saldo setelah Tarik: %v", err)
	}
	if saldoSetelah != saldoTotal {
		t.Fatalf("arah Tarik mengubah saldo: %d → %d", saldoTotal, saldoSetelah)
	}

	// Anggota nonaktif tidak boleh menerima setoran Sukarela baru.
	if _, err := pool.Exec(ctx,
		`UPDATE anggota SET status_keanggotaan = 'Tidak Aktif' WHERE id_anggota = $1::int`,
		tenant.AnggotaC2); err != nil {
		t.Fatalf("nonaktifkan anggota: %v", err)
	}
	nonaktif := simpananTestRecord(t, svc, tenant.KoperasiC, tenant.Actor,
		fmt.Sprintf("nonaktif-%d", tenant.KoperasiC),
		fmt.Sprintf(`{"jenis_simpanan":"Sukarela","id_anggota":%d,"nominal":10000,"tanggal_bayar":%q,"metode":"Tunai"}`,
			tenant.AnggotaC2, date))
	if nonaktif.StatusCode != 409 {
		t.Fatalf("anggota nonaktif = %d, want 409: %s", nonaktif.StatusCode, string(nonaktif.Body))
	}
	if code := simpananTestErrorCode(t, nonaktif); code != "ANGGOTA_TIDAK_AKTIF" {
		t.Fatalf("anggota nonaktif kode = %q, want ANGGOTA_TIDAK_AKTIF", code)
	}
	if _, err := pool.Exec(ctx,
		`UPDATE anggota SET status_keanggotaan = 'Aktif' WHERE id_anggota = $1::int`,
		tenant.AnggotaC2); err != nil {
		t.Fatalf("aktifkan kembali anggota: %v", err)
	}
}

// TestSimpananListAndDetailsTransactions (AC18, S10/S11): S10 menerapkan filter
// `id_anggota`/`jenis_simpanan`/`dari`/`sampai`/`page`/`limit` beserta `meta`
// dan tidak mengenal filter `arah`; S11 mengembalikan transaksi plus alokasinya
// sebagai bukti pembayaran, 404 TRANSAKSI_NOT_FOUND, dan keduanya tenant-scoped.
func TestSimpananListAndDetailsTransactions(t *testing.T) {
	pool := simpananTestPool(t)
	tenant, cleanup := seedSimpananTenant(t, pool)
	defer cleanup()

	svc := simpananTestService(pool)
	ctx := context.Background()

	// Tiga transaksi nyata lewat S9: dua Wajib (periode & tanggal berbeda) dan
	// satu Sukarela, pada dua anggota berbeda.
	dasar := simpananTestPeriod(-3)
	if _, err := svc.SaveConfiguration(ctx, tenant.KoperasiA, tenant.Actor, 500_000, 150_000, 10, dasar); err != nil {
		t.Fatalf("S2 konfigurasi: %v", err)
	}
	type trxSeed struct {
		key    string
		member int
		body   string
	}
	seeds := []trxSeed{
		{
			fmt.Sprintf("s10-wajib1-%d", tenant.KoperasiA), tenant.AnggotaActor,
			simpananTestWajibBody(tenant.AnggotaActor, simpananTestPeriod(-2), 50_000, simpananTestDate(-2)),
		},
		{
			fmt.Sprintf("s10-wajib2-%d", tenant.KoperasiA), tenant.AnggotaActor,
			simpananTestWajibBody(tenant.AnggotaActor, simpananTestPeriod(-1), 70_000, simpananTestDate(-1)),
		},
		{
			fmt.Sprintf("s10-sukarela-%d", tenant.KoperasiA), tenant.AnggotaA2,
			fmt.Sprintf(`{"jenis_simpanan":"Sukarela","id_anggota":%d,"nominal":25000,"tanggal_bayar":%q,"metode":"Transfer"}`,
				tenant.AnggotaA2, simpananTestDate(0)),
		},
	}
	for _, seed := range seeds {
		hasil := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor, seed.key, seed.body)
		if hasil.StatusCode != 201 {
			t.Fatalf("seed transaksi %s = %d, want 201: %s", seed.key, hasil.StatusCode, string(hasil.Body))
		}
	}
	totalTersimpan := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM transaksi_simpanan WHERE id_anggota IN (
			SELECT id_anggota FROM anggota WHERE id_koperasi = $1::int)`, tenant.KoperasiA)
	if totalTersimpan != len(seeds) {
		t.Fatalf("transaksi tersimpan = %d, want %d", totalTersimpan, len(seeds))
	}

	// Tanpa filter: semua transaksi tenant, terbaru dulu.
	semua, total, err := svc.ListTransactions(ctx, tenant.KoperasiA, repositories.TransaksiFilter{Limit: 100})
	if err != nil {
		t.Fatalf("S10 tanpa filter: %v", err)
	}
	if total != totalTersimpan || len(semua) != totalTersimpan {
		t.Fatalf("S10 tanpa filter = %d/%d, want %d", len(semua), total, totalTersimpan)
	}
	for i := 1; i < len(semua); i++ {
		if semua[i].TanggalBayar > semua[i-1].TanggalBayar {
			t.Fatalf("S10 harus terbaru dulu: %s lalu %s", semua[i-1].TanggalBayar, semua[i].TanggalBayar)
		}
	}
	for _, item := range semua {
		if item.NoReferensi == "" || item.Nama == "" || item.NoAnggota == "" || item.DicatatOleh == "" {
			t.Fatalf("item S10 harus lengkap: %+v", item)
		}
		if item.Nominal <= 0 || item.TanggalBayar == "" || item.Metode == "" {
			t.Fatalf("item S10 nilai salah: %+v", item)
		}
		if item.IDAnggota != tenant.AnggotaActor && item.IDAnggota != tenant.AnggotaA2 {
			t.Fatalf("S10 memuat anggota tenant lain: %+v", item)
		}
	}

	// Filter dihitung dari SQL, bukan dari implementasi service.
	// Fixture bertanggal -2, -1, 0 sehingga setiap batas di bawah menyaring.
	from := simpananTestDate(-1)
	through := simpananTestDate(-1)
	for _, kasus := range []struct {
		nama   string
		filter repositories.TransaksiFilter
		query  string
		args   []any
	}{
		{"id_anggota", repositories.TransaksiFilter{MemberID: tenant.AnggotaActor, Limit: 100},
			`SELECT COUNT(*) FROM transaksi_simpanan WHERE id_anggota = $1::int`, []any{tenant.AnggotaActor}},
		{"jenis Wajib", repositories.TransaksiFilter{Kind: "Wajib", Limit: 100},
			`SELECT COUNT(*) FROM transaksi_simpanan t JOIN anggota a ON a.id_anggota = t.id_anggota
			 WHERE a.id_koperasi = $1::int AND t.jenis_simpanan = 'Wajib'`, []any{tenant.KoperasiA}},
		{"jenis Sukarela", repositories.TransaksiFilter{Kind: "Sukarela", Limit: 100},
			`SELECT COUNT(*) FROM transaksi_simpanan t JOIN anggota a ON a.id_anggota = t.id_anggota
			 WHERE a.id_koperasi = $1::int AND t.jenis_simpanan = 'Sukarela'`, []any{tenant.KoperasiA}},
		{"dari", repositories.TransaksiFilter{From: &from, Limit: 100},
			`SELECT COUNT(*) FROM transaksi_simpanan t JOIN anggota a ON a.id_anggota = t.id_anggota
			 WHERE a.id_koperasi = $1::int AND t.tanggal_bayar >= $2::date`, []any{tenant.KoperasiA, from}},
		{"sampai", repositories.TransaksiFilter{Through: &through, Limit: 100},
			`SELECT COUNT(*) FROM transaksi_simpanan t JOIN anggota a ON a.id_anggota = t.id_anggota
			 WHERE a.id_koperasi = $1::int AND t.tanggal_bayar <= $2::date`, []any{tenant.KoperasiA, through}},
		{"dari+sampai", repositories.TransaksiFilter{From: &from, Through: &through, Limit: 100},
			`SELECT COUNT(*) FROM transaksi_simpanan t JOIN anggota a ON a.id_anggota = t.id_anggota
			 WHERE a.id_koperasi = $1::int AND t.tanggal_bayar BETWEEN $2::date AND $3::date`,
			[]any{tenant.KoperasiA, from, through}},
	} {
		items, gotTotal, err := svc.ListTransactions(ctx, tenant.KoperasiA, kasus.filter)
		if err != nil {
			t.Fatalf("S10 filter %s: %v", kasus.nama, err)
		}
		want := simpananTestCount(t, pool, kasus.query, kasus.args...)
		if gotTotal != want || len(items) != want {
			t.Fatalf("S10 filter %s = %d/%d, want %d", kasus.nama, len(items), gotTotal, want)
		}
		if want == 0 || want == totalTersimpan {
			t.Fatalf("S10 filter %s tidak menyaring apa pun (%d dari %d)", kasus.nama, want, totalTersimpan)
		}
	}

	// `dari`/`sampai` inklusif: batas persis tanggal satu transaksi.
	satuTanggal := semua[len(semua)-1].TanggalBayar
	inklusif, totalInklusif, err := svc.ListTransactions(ctx, tenant.KoperasiA,
		repositories.TransaksiFilter{From: &satuTanggal, Through: &satuTanggal, Limit: 100})
	if err != nil {
		t.Fatalf("S10 filter inklusif: %v", err)
	}
	if totalInklusif != 1 || len(inklusif) != 1 || inklusif[0].TanggalBayar != satuTanggal {
		t.Fatalf("dari=sampai=%s harus inklusif tepat 1 baris, dapat %d/%d",
			satuTanggal, len(inklusif), totalInklusif)
	}

	// Paginasi: limit dipatuhi, total tetap total semesta filter.
	halaman1, totalHalaman, err := svc.ListTransactions(ctx, tenant.KoperasiA,
		repositories.TransaksiFilter{Limit: 2})
	if err != nil {
		t.Fatalf("S10 halaman 1: %v", err)
	}
	if len(halaman1) != 2 || totalHalaman != totalTersimpan {
		t.Fatalf("S10 halaman 1 = %d/%d, want 2/%d", len(halaman1), totalHalaman, totalTersimpan)
	}
	halaman2, _, err := svc.ListTransactions(ctx, tenant.KoperasiA,
		repositories.TransaksiFilter{Limit: 2, Offset: 2})
	if err != nil {
		t.Fatalf("S10 halaman 2: %v", err)
	}
	if len(halaman2) != totalTersimpan-2 {
		t.Fatalf("S10 halaman 2 = %d, want %d", len(halaman2), totalTersimpan-2)
	}
	ids := map[int64]bool{}
	for _, item := range append(append([]models.TransaksiSimpanan{}, halaman1...), halaman2...) {
		if ids[item.IDTransaksi] {
			t.Fatalf("paginasi mengulang transaksi %d", item.IDTransaksi)
		}
		ids[item.IDTransaksi] = true
	}

	// Isolasi tenant: koperasi B tidak melihat transaksi koperasi A.
	if _, totalB, err := svc.ListTransactions(ctx, tenant.KoperasiB,
		repositories.TransaksiFilter{Limit: 100}); err != nil || totalB != 0 {
		t.Fatalf("S10 koperasi B = %d/%v, want 0", totalB, err)
	}

	// Filter di luar kontrak ditolak.
	buruk := "2026-13"
	terbalik := simpananTestDate(0)
	for _, kasus := range []struct {
		nama   string
		filter repositories.TransaksiFilter
	}{
		{"jenis tidak dikenal", repositories.TransaksiFilter{Kind: "Deposito", Limit: 20}},
		{"dari tidak valid", repositories.TransaksiFilter{From: &buruk, Limit: 20}},
		{"sampai tidak valid", repositories.TransaksiFilter{Through: &buruk, Limit: 20}},
		{"dari setelah sampai", repositories.TransaksiFilter{
			From: &terbalik, Through: &from, Limit: 20}},
		{"limit 0", repositories.TransaksiFilter{Limit: 0}},
		{"limit di atas 100", repositories.TransaksiFilter{Limit: 101}},
		{"offset negatif", repositories.TransaksiFilter{Limit: 20, Offset: -1}},
	} {
		if _, _, err := svc.ListTransactions(ctx, tenant.KoperasiA, kasus.filter); !errors.Is(err, ErrSimpananInvalidInput) {
			t.Fatalf("S10 %s harus ErrSimpananInvalidInput, dapat %v", kasus.nama, err)
		}
	}

	// S11: detail memuat alokasi sebagai bukti pembayaran.
	var idWajib int64
	for _, item := range semua {
		if item.JenisSimpanan == "Wajib" {
			idWajib = item.IDTransaksi
			break
		}
	}
	if idWajib == 0 {
		t.Fatal("tidak ada transaksi Wajib pada fixture")
	}
	detail, err := svc.TransactionDetails(ctx, tenant.KoperasiA, idWajib)
	if err != nil {
		t.Fatalf("S11 detail: %v", err)
	}
	if detail.IDTransaksi != idWajib {
		t.Fatalf("S11 id = %d, want %d", detail.IDTransaksi, idWajib)
	}
	wantAlokasi := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM alokasi_pembayaran WHERE id_transaksi = $1::int`, idWajib)
	if wantAlokasi == 0 {
		t.Fatalf("fixture transaksi %d tidak punya alokasi", idWajib)
	}
	if len(detail.Alokasi) != wantAlokasi {
		t.Fatalf("S11 alokasi = %d, want %d", len(detail.Alokasi), wantAlokasi)
	}
	var totalAlokasi int64
	for _, alokasi := range detail.Alokasi {
		if alokasi.Nominal <= 0 || alokasi.Periode == "" || alokasi.IDTagihan == 0 {
			t.Fatalf("alokasi S11 tidak lengkap: %+v", alokasi)
		}
		// Setiap alokasi harus benar-benar ada di database.
		var nominalDB int64
		var periodeDB string
		if err := pool.QueryRow(ctx, `
			SELECT ap.nominal, ts.periode
			FROM alokasi_pembayaran ap
			JOIN tagihan_simpanan ts ON ts.id_tagihan = ap.id_tagihan
			WHERE ap.id_transaksi = $1::int AND ap.id_tagihan = $2::int`,
			idWajib, alokasi.IDTagihan).Scan(&nominalDB, &periodeDB); err != nil {
			t.Fatalf("alokasi %+v tidak ada di database: %v", alokasi, err)
		}
		if nominalDB != alokasi.Nominal || periodeDB != alokasi.Periode {
			t.Fatalf("alokasi %+v tidak cocok database %d/%s", alokasi, nominalDB, periodeDB)
		}
		totalAlokasi += alokasi.Nominal
	}
	if totalAlokasi != detail.Nominal {
		t.Fatalf("SUM(alokasi) = %d, want sama dengan nominal transaksi %d", totalAlokasi, detail.Nominal)
	}

	// Transaksi Sukarela: saldo berjalan ikut terkirim di detail.
	var idSukarela int64
	for _, item := range semua {
		if item.JenisSimpanan == "Sukarela" {
			idSukarela = item.IDTransaksi
			break
		}
	}
	if idSukarela == 0 {
		t.Fatal("tidak ada transaksi Sukarela pada fixture")
	}
	detailSukarela, err := svc.TransactionDetails(ctx, tenant.KoperasiA, idSukarela)
	if err != nil {
		t.Fatalf("S11 detail Sukarela: %v", err)
	}
	if detailSukarela.SaldoSebelum == nil || detailSukarela.SaldoSesudah == nil ||
		*detailSukarela.SaldoSesudah-*detailSukarela.SaldoSebelum != detailSukarela.Nominal {
		t.Fatalf("saldo Sukarela detail salah: %v/%v nominal %d",
			detailSukarela.SaldoSebelum, detailSukarela.SaldoSesudah, detailSukarela.Nominal)
	}
	if len(detailSukarela.Alokasi) != 0 {
		t.Fatalf("Sukarela tidak punya alokasi tagihan: %+v", detailSukarela.Alokasi)
	}

	// 404 TRANSAKSI_NOT_FOUND: id tidak ada dan id milik tenant lain.
	if _, err := svc.TransactionDetails(ctx, tenant.KoperasiB, idWajib); !errors.Is(err, repositories.ErrNotFound) {
		t.Fatalf("transaksi lintas tenant harus repositories.ErrNotFound, dapat %v", err)
	}
	if _, err := svc.TransactionDetails(ctx, tenant.KoperasiA, 2_000_000_000); !errors.Is(err, repositories.ErrNotFound) {
		t.Fatalf("transaksi tidak ada harus repositories.ErrNotFound, dapat %v", err)
	}
	if _, err := svc.TransactionDetails(ctx, tenant.KoperasiA, 0); !errors.Is(err, ErrSimpananInvalidInput) {
		t.Fatalf("id transaksi 0 harus ErrSimpananInvalidInput, dapat %v", err)
	}
}

// TestSimpananGenerateIdempotent (AC19, S12): generator membuat tagihan yang
// belum ada untuk jendela `max(tanggal_masuk, berlaku_mulai pertama)` sampai
// bulan berjalan, hanya periode bernominal > 0 dan hanya anggota `Aktif`;
// memanggilnya berulang menghasilkan jumlah baris identik dan tidak pernah
// mengubah `terbayar` tagihan yang sudah ada.
func TestSimpananGenerateIdempotent(t *testing.T) {
	pool := simpananTestPool(t)
	tenant, cleanup := seedSimpananTenant(t, pool)
	defer cleanup()

	svc := simpananTestService(pool)
	ctx := context.Background()
	now := currentSimpananPeriod()
	awal := simpananTestPeriod(-3)

	// Tanpa konfigurasi, generator tidak membuat apa pun.
	kosong, kosongSkip, err := svc.Generate(ctx, tenant.KoperasiA, now, "")
	if err != nil {
		t.Fatalf("S12 tanpa konfigurasi: %v", err)
	}
	if kosong != 0 {
		t.Fatalf("tanpa konfigurasi membuat %d tagihan, want 0 (skip %d)", kosong, kosongSkip)
	}
	if got := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM tagihan_simpanan WHERE id_anggota IN (
			SELECT id_anggota FROM anggota WHERE id_koperasi = $1::int)`, tenant.KoperasiA); got != 0 {
		t.Fatalf("tanpa konfigurasi menulis %d tagihan, want 0", got)
	}

	// Konfigurasi bernominal Pokok + Wajib sejak `awal`.
	if _, err := svc.SaveConfiguration(ctx, tenant.KoperasiA, tenant.Actor, 500_000, 150_000, 10, awal); err != nil {
		t.Fatalf("S2 konfigurasi: %v", err)
	}
	// S2 sudah menghitung ulang tagihan untuk koperasi ini; hapus agar S12
	// benar-benar menguji pembuatan, bukan keadaan yang sudah terisi.
	anggotaScope := `(SELECT id_anggota FROM anggota WHERE id_koperasi = $1::int)`
	for _, query := range []string{
		`DELETE FROM alokasi_pembayaran WHERE id_transaksi IN (
			SELECT id_transaksi FROM transaksi_simpanan WHERE id_anggota IN ` + anggotaScope + `)`,
		`DELETE FROM alokasi_pembayaran WHERE id_tagihan IN (
			SELECT id_tagihan FROM tagihan_simpanan WHERE id_anggota IN ` + anggotaScope + `)`,
		`DELETE FROM transaksi_simpanan WHERE id_anggota IN ` + anggotaScope,
		`DELETE FROM tagihan_simpanan WHERE id_anggota IN ` + anggotaScope,
	} {
		if _, err := pool.Exec(ctx, query, tenant.KoperasiA); err != nil {
			t.Fatalf("bersihkan tagihan/transaksi koperasi A: %v", err)
		}
	}

	// Harapan dihitung dari SQL: jumlah periode bernominal > 0 dalam jendela,
	// dikali anggota aktif dengan tanggal_masuk <= periode terakhir.
	type harapan struct {
		anggotaAktif int
		pokok        int
		wajib        int
	}
	var want harapan
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM anggota
		WHERE id_koperasi = $1::int AND status_keanggotaan = 'Aktif'`,
		tenant.KoperasiA).Scan(&want.anggotaAktif); err != nil {
		t.Fatalf("hitung anggota aktif: %v", err)
	}
	jumlahPeriode := 0
	for period := awal; period <= now; period = addSimpananMonths(period, 1) {
		jumlahPeriode++
	}
	want.pokok = want.anggotaAktif
	want.wajib = want.anggotaAktif * jumlahPeriode

	creat, skip, err := svc.Generate(ctx, tenant.KoperasiA, now, "")
	if err != nil {
		t.Fatalf("S12 pertama: %v", err)
	}
	if creat != want.pokok+want.wajib {
		t.Fatalf("S12 membuat %d tagihan, want %d (%d Pokok + %d Wajib, skip %d)",
			creat, want.pokok+want.wajib, want.pokok, want.wajib, skip)
	}

	// Periksa isi nyata di database, bukan hanya angka kembalian.
	for _, cek := range []struct {
		kind string
		want int
	}{
		{"Pokok", want.pokok},
		{"Wajib", want.wajib},
	} {
		got := simpananTestCount(t, pool, `
			SELECT COUNT(*) FROM tagihan_simpanan t
			JOIN anggota a ON a.id_anggota = t.id_anggota
			WHERE a.id_koperasi = $1::int AND t.jenis_simpanan = $2`,
			tenant.KoperasiA, cek.kind)
		if got != cek.want {
			t.Fatalf("tagihan %s = %d, want %d", cek.kind, got, cek.want)
		}
	}
	// Setiap anggota aktif punya tepat satu Pokok dan satu Wajib per periode.
	var salahJumlah int
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM (
		  SELECT a.id_anggota, COUNT(*) FILTER (WHERE t.jenis_simpanan = 'Pokok') AS pokok,
		         COUNT(*) FILTER (WHERE t.jenis_simpanan = 'Wajib') AS wajib
		  FROM anggota a
		  JOIN tagihan_simpanan t ON t.id_anggota = a.id_anggota
		  WHERE a.id_koperasi = $1::int
		  GROUP BY a.id_anggota
		) s WHERE s.pokok <> 1 OR s.wajib <> $2::int`,
		tenant.KoperasiA, jumlahPeriode).Scan(&salahJumlah); err != nil {
		t.Fatalf("verifikasi jumlah per anggota: %v", err)
	}
	if salahJumlah != 0 {
		t.Fatalf("%d anggota punya jumlah tagihan salah, want 1 Pokok + %d Wajib",
			salahJumlah, jumlahPeriode)
	}
	// Periode di luar jendela tidak boleh terbentuk.
	if got := simpananTestCount(t, pool, `
		SELECT COUNT(*) FROM tagihan_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		WHERE a.id_koperasi = $1::int AND (t.periode < $2 OR t.periode > $3)`,
		tenant.KoperasiA, awal, now); got != 0 {
		t.Fatalf("%d tagihan di luar jendela %s..%s", got, awal, now)
	}
	// Nominal & jatuh tempo mengikuti konfigurasi.
	if got := simpananTestCount(t, pool, `
		SELECT COUNT(*) FROM tagihan_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		WHERE a.id_koperasi = $1::int
		  AND ((t.jenis_simpanan = 'Pokok' AND t.nominal <> 500000)
		    OR (t.jenis_simpanan = 'Wajib' AND t.nominal <> 150000)
		    OR t.jatuh_tempo <> (t.periode || '-10')::date)`, tenant.KoperasiA); got != 0 {
		t.Fatalf("%d tagihan bernominal/jatuh_tempo salah", got)
	}
	// Semua tagihan baru mulai belum dibayar.
	if got := simpananTestCount(t, pool, `
		SELECT COUNT(*) FROM tagihan_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		WHERE a.id_koperasi = $1::int AND t.terbayar <> 0`, tenant.KoperasiA); got != 0 {
		t.Fatalf("%d tagihan baru sudah terbayar", got)
	}

	// Idempoten: panggilan kedua tidak membuat baris baru.
	snapshot := simpananTestInvoiceSnapshot(t, pool, tenant.KoperasiA)
	creat2, _, err := svc.Generate(ctx, tenant.KoperasiA, now, "")
	if err != nil {
		t.Fatalf("S12 kedua: %v", err)
	}
	if creat2 != 0 {
		t.Fatalf("S12 kedua membuat %d tagihan, want 0", creat2)
	}
	if got := simpananTestInvoiceSnapshot(t, pool, tenant.KoperasiA); got != snapshot {
		t.Fatalf("S12 kedua mengubah tagihan:\nsebelum %s\nsesudah %s", snapshot, got)
	}
	// Dan panggilan ketiga juga.
	if creat3, _, err := svc.Generate(ctx, tenant.KoperasiA, now, ""); err != nil || creat3 != 0 {
		t.Fatalf("S12 ketiga = %d/%v, want 0/nil", creat3, err)
	}

	// Tidak mengubah `terbayar` tagihan yang sudah dibayar.
	idLunas := simpananTestInvoiceID(t, pool, tenant.AnggotaActor, "Wajib", awal)
	nominalLunas, _, _ := simpananTestInvoice(t, pool, idLunas)
	hasilLunas := simpananTestRecord(t, svc, tenant.KoperasiA, tenant.Actor,
		fmt.Sprintf("s12-lunas-%d", tenant.KoperasiA),
		simpananTestWajibBody(tenant.AnggotaActor, awal, nominalLunas, simpananTestDate(0)))
	if hasilLunas.StatusCode != 201 {
		t.Fatalf("pelunasan S12 = %d, want 201: %s", hasilLunas.StatusCode, string(hasilLunas.Body))
	}
	if _, _, err := svc.Generate(ctx, tenant.KoperasiA, now, ""); err != nil {
		t.Fatalf("S12 setelah pelunasan: %v", err)
	}
	nominalSetelah, terbayarSetelah, _ := simpananTestInvoice(t, pool, idLunas)
	if nominalSetelah != nominalLunas || terbayarSetelah != nominalLunas {
		t.Fatalf("S12 mengubah tagihan lunas: nominal %d→%d terbayar %d",
			nominalLunas, nominalSetelah, terbayarSetelah)
	}
	simpananTestAssertAllocationsMatchPaid(t, pool, tenant.KoperasiA)

	// Anggota nonaktif tidak menerima tagihan baru. Semua periode dalam jendela
	// sudah punya tagihan untuk A2, jadi tidak ada baris baru yang boleh dibuat.
	if _, err := pool.Exec(ctx,
		`UPDATE anggota SET status_keanggotaan = 'Tidak Aktif' WHERE id_anggota = $1::int`,
		tenant.AnggotaA2); err != nil {
		t.Fatalf("nonaktifkan anggota: %v", err)
	}
	creatE, _, err := svc.Generate(ctx, tenant.KoperasiA, now, "")
	if err != nil {
		t.Fatalf("S12 dengan anggota nonaktif: %v", err)
	}
	if creatE != 0 {
		t.Fatalf("S12 dengan anggota nonaktif membuat %d tagihan, want 0", creatE)
	}
	if got := simpananTestCount(t, pool,
		`SELECT COUNT(*) FROM tagihan_simpanan WHERE id_anggota = $1::int`,
		tenant.AnggotaA2); got != 1+jumlahPeriode {
		t.Fatalf("anggota nonaktif punya %d tagihan, want tetap %d", got, 1+jumlahPeriode)
	}
	if _, _, err := svc.Generate(ctx, tenant.KoperasiA, addSimpananMonths(now, 1), ""); !errors.Is(err, ErrSimpananInvalidInput) {
		t.Fatalf("S12 through masa depan harus ErrSimpananInvalidInput, dapat %v", err)
	}
	if _, err := pool.Exec(ctx,
		`UPDATE anggota SET status_keanggotaan = 'Aktif' WHERE id_anggota = $1::int`,
		tenant.AnggotaA2); err != nil {
		t.Fatalf("aktifkan kembali anggota: %v", err)
	}

	// `kind` menyaring satu jenis saja; hitungannya tetap idempoten.
	if creatPokok, _, err := svc.Generate(ctx, tenant.KoperasiA, now, "Pokok"); err != nil || creatPokok != 0 {
		t.Fatalf("S12 kind Pokok pada keadaan lengkap = %d/%v, want 0/nil", creatPokok, err)
	}
	// Nilai `kind`/`through` di luar kontrak ditolak.
	for _, kasus := range []struct {
		nama    string
		through string
		kind    string
	}{
		{"through tidak valid", "2026-13", ""},
		{"through kosong", "", ""},
		{"kind Sukarela", now, "Sukarela"},
		{"kind tidak dikenal", now, "Deposito"},
		{"through masa depan", addSimpananMonths(now, 12), ""},
	} {
		if _, _, err := svc.Generate(ctx, tenant.KoperasiA, kasus.through, kasus.kind); !errors.Is(err, ErrSimpananInvalidInput) {
			t.Fatalf("S12 %s harus ErrSimpananInvalidInput, dapat %v", kasus.nama, err)
		}
	}
	// koperasiID tidak valid juga ditolak.
	if _, _, err := svc.Generate(ctx, 0, now, ""); !errors.Is(err, ErrSimpananInvalidInput) {
		t.Fatalf("S12 koperasiID 0 harus ErrSimpananInvalidInput, dapat %v", err)
	}

	// Isolasi tenant: generator koperasi B tidak menyentuh tagihan A.
	snapshotA := simpananTestInvoiceSnapshot(t, pool, tenant.KoperasiA)
	if _, _, err := svc.Generate(ctx, tenant.KoperasiB, now, ""); err != nil {
		t.Fatalf("S12 koperasi B: %v", err)
	}
	if got := simpananTestInvoiceSnapshot(t, pool, tenant.KoperasiA); got != snapshotA {
		t.Fatalf("S12 koperasi B mengubah tagihan koperasi A:\nsebelum %s\nsesudah %s", snapshotA, got)
	}
}
