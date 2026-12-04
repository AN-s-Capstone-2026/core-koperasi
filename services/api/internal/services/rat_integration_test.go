package services

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// Harness integrasi RAT untuk AC34/AC36.
//
// AC34 menuntut bukti bahwa dua permintaan R3 paralel tidak bisa sama-sama
// berhasil — itu hanya bisa dibuktikan terhadap Postgres sungguhan karena
// jaminannya adalah partial unique index `uq_rat_aktif_tahun`, bukan kode Go.
//
// AC36 menuntut bukti bahwa notifikasi RAT benar-benar terkirim sebagai baris
// in-app, bahwa kegagalan consumer dicatat lalu dicoba ulang, dan bahwa mutasi
// RAT yang sudah commit TIDAK ikut batal ketika pengiriman gagal. Pengujian di
// bawah memicu seluruh rantai lewat mutasi RAT sungguhan (CreateSchedule),
// bukan dengan menulis outbox langsung, sehingga bila penulisan outbox
// dilepas dari transaksi RAT, uji ini gagal.
const ratTestDBEnv = "NOTIFIKASI_TEST_DATABASE_URL"

func ratTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv(ratTestDBEnv)
	if dsn == "" {
		dsn = os.Getenv("SCOPE_TEST_DATABASE_URL")
	}
	if dsn == "" {
		t.Skipf("%s tidak diset; uji integrasi RAT dilewati", ratTestDBEnv)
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

// ratTestTenant — koperasi + Ketua (pemegang rat.manage) + anggota berakun.
type ratTestTenant struct {
	Koperasi  int
	Ketua     int
	Anggota   int
	Jabatan   int
	Jenis     int
	Individu  []int
	AnggotaID int
}

func ratTestSeed(t *testing.T, pool *pgxpool.Pool) (ratTestTenant, func()) {
	t.Helper()
	ctx := context.Background()

	base := time.Now().UnixNano() % 100_000
	tenant := ratTestTenant{
		Koperasi: int(860_000 + base),
		Ketua:    int(861_000 + base*3),
		Anggota:  int(861_000 + base*3 + 1),
		Jabatan:  1, // Ketua: global UNIQUE, sudah di-seed scripts/02
		Jenis:    int(862_000 + base),
		Individu: []int{int(863_000 + base*3), int(863_000 + base*3 + 1)},
	}
	cleanup := func() { ratTestCleanup(pool, tenant) }
	cleanup()

	if _, err := pool.Exec(ctx, `
		INSERT INTO koperasi (id_koperasi, nama_koperasi, bentuk, jenis,
			nomor_induk_koperasi, no_badan_hukum, npwp, tanggal_pendirian,
			kota, kecamatan, desa, rt_rw, nomor_telpon, email, status)
		VALUES ($1::int, 'Koperasi RAT ' || $1::text, 'Primer', 'Serba Usaha',
			'NIK-RAT-' || $1::text, 'AHU-RAT-' || $1::text, 'NPWP-RAT-' || $1::text,
			'2020-01-01', 'Kota Uji', 'Kec Uji', 'Desa Uji', '000/000',
			'0000000000', 'rat-' || $1::text || '@example.test', 'Aktif')
	`, tenant.Koperasi); err != nil {
		t.Fatalf("seed koperasi: %v", err)
	}

	for i, idIndividu := range tenant.Individu {
		label := "ketua"
		idUser := tenant.Ketua
		if i == 1 {
			label = "anggota"
			idUser = tenant.Anggota
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO individu (id_individu, nama_depan, nik, tempat_lahir,
				tanggal_lahir, jenis_kelamin, kota)
			VALUES ($1::int, $2, lpad($1::text, 16, '7'), 'Kota Uji', '1990-01-01', 'L', 'Kota Uji')
		`, idIndividu, label); err != nil {
			t.Fatalf("seed individu %s: %v", label, err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO users (id_user, id_individu, email, password, email_terverifikasi, status)
			VALUES ($1::int, $2::int, $3, 'x', TRUE, 'Aktif')
		`, idUser, idIndividu, fmt.Sprintf("rat-%s-%d@example.test", label, base)); err != nil {
			t.Fatalf("seed user %s: %v", label, err)
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO jenis_anggota (id_jenis_anggota, id_koperasi, nama_jenis, urutan, status)
		VALUES ($1::int, $2::int, 'Anggota RAT', 1, 'Aktif')
	`, tenant.Jenis, tenant.Koperasi); err != nil {
		t.Fatalf("seed jenis anggota: %v", err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO struktural (id_koperasi, id_jabatan, urutan, status)
		VALUES ($1::int, $2::int, 1, 'Aktif')
	`, tenant.Koperasi, tenant.Jabatan); err != nil {
		t.Fatalf("seed struktural: %v", err)
	}

	// Kedua users adalah anggota aktif koperasi ini; hanya Ketua berjabatan.
	anggotaIDs := make([]int, 0, 2)
	for i, idIndividu := range tenant.Individu {
		var idAnggota int
		if err := pool.QueryRow(ctx, `
			INSERT INTO anggota (id_koperasi, id_individu, id_jenis_anggota,
				no_anggota, tanggal_masuk, status_keanggotaan)
			VALUES ($1::int, $2::int, $3::int, $4, CURRENT_DATE, 'Aktif')
			RETURNING id_anggota
		`, tenant.Koperasi, idIndividu, tenant.Jenis,
			fmt.Sprintf("RAT-%d-%d", base, i)).Scan(&idAnggota); err != nil {
			t.Fatalf("seed anggota %d: %v", i, err)
		}
		anggotaIDs = append(anggotaIDs, idAnggota)
	}
	tenant.AnggotaID = anggotaIDs[0]
	if _, err := pool.Exec(ctx, `
		INSERT INTO jabatan_anggota (id_anggota, id_jabatan, periode_mulai,
			no_sk, tanggal_sk, status)
		VALUES ($1::int, $2::int, CURRENT_DATE - 30, 'SK-RAT-UJI', CURRENT_DATE - 30, 'Aktif')
	`, anggotaIDs[0], tenant.Jabatan); err != nil {
		t.Fatalf("seed jabatan anggota: %v", err)
	}

	for _, code := range []string{"rat.manage", "rat.view", "rat.document.manage"} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO hak_akses_jabatan (id_koperasi, id_jabatan, kode_permission,
				ditetapkan_oleh, tanggal_ditetapkan)
			VALUES ($1::int, $2::int, $3, $4::int, CURRENT_DATE)
			ON CONFLICT DO NOTHING
		`, tenant.Koperasi, tenant.Jabatan, code, tenant.Ketua); err != nil {
			t.Fatalf("seed hak akses %s: %v", code, err)
		}
	}

	return tenant, cleanup
}

func ratTestCleanup(pool *pgxpool.Pool, tenant ratTestTenant) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	steps := []struct {
		query string
		args  []any
	}{
		{`DELETE FROM notifikasi WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM notification_outbox WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM dokumen_rat WHERE id_rat IN (SELECT id_rat FROM rat WHERE id_koperasi = $1::int)`,
			[]any{tenant.Koperasi}},
		{`DELETE FROM riwayat_rat WHERE id_rat IN (SELECT id_rat FROM rat WHERE id_koperasi = $1::int)`,
			[]any{tenant.Koperasi}},
		{`DELETE FROM rat WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM idempotency_key WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM hak_akses_jabatan WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM jabatan_anggota WHERE id_anggota IN
			(SELECT id_anggota FROM anggota WHERE id_koperasi = $1::int)`, []any{tenant.Koperasi}},
		{`DELETE FROM anggota WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM struktural WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM unit_kerja WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM jenis_anggota WHERE id_jenis_anggota = $1::int`, []any{tenant.Jenis}},
		{`DELETE FROM ketentuan_pengunduran_diri WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM konfigurasi_simpanan WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM syarat_berkas_pendaftaran WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM konfigurasi_pendaftaran WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM nominal_simpanan_periode WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM riwayat_konfigurasi_simpanan WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
		{`DELETE FROM peran WHERE id_koperasi = $1::int`, []any{tenant.Koperasi}},
	}
	for _, step := range steps {
		_, _ = pool.Exec(ctx, step.query, step.args...)
	}
	_, _ = pool.Exec(ctx, `DELETE FROM users WHERE id_user = ANY($1::int[])`,
		[]int32{int32(tenant.Ketua), int32(tenant.Anggota)})
	ids := make([]int32, 0, len(tenant.Individu))
	for _, id := range tenant.Individu {
		ids = append(ids, int32(id))
	}
	_, _ = pool.Exec(ctx, `DELETE FROM individu WHERE id_individu = ANY($1::int[])`, ids)
	_, _ = pool.Exec(ctx, `DELETE FROM koperasi WHERE id_koperasi = $1::int`, tenant.Koperasi)
}

// ratTestService merakit RatService produksi di atas pool uji.
func ratTestService(pool *pgxpool.Pool) *RatService {
	return NewRatService(
		pool,
		repositories.NewRatRepository(pool),
		NewScopeService(pool),
		NewIdempotencyService(pool),
		nil, // storage tidak dibutuhkan untuk R3/R4
		NewAuditService(pool),
	)
}

// ratTestSchedule menyusun payload R3 yang sah untuk tahun buku tertentu.
func ratTestSchedule(tahun int) models.RatScheduleInput {
	lokasi := "Aula Koperasi"
	batas := time.Now().Add(30 * 24 * time.Hour).Format("2006-01-02") + "T23:59:00+07:00"
	return models.RatScheduleInput{
		TahunBuku:          tahun,
		Tanggal:            time.Now().Add(14 * 24 * time.Hour).Format("2006-01-02"),
		WaktuMulai:         "09:00",
		Mode:               "Luring",
		Lokasi:             &lokasi,
		Agenda:             []string{"Pembukaan", "Laporan Pengurus"},
		BatasUploadDokumen: batas,
	}
}

// TestAC34ParallelCreateOnlyOneSucceeds menjalankan dua R3 paralel untuk tahun
// buku yang sama pada dua koneksi berbeda. Partial unique index harus membuat
// tepat satu berhasil dan satu gagal dengan 409 RAT_TAHUN_SUDAH_ADA (yang
// membawa id_rat jadwal pemenang).
func TestAC34ParallelCreateOnlyOneSucceeds(t *testing.T) {
	pool := ratTestPool(t)
	tenant, cleanup := ratTestSeed(t, pool)
	defer cleanup()

	svc := ratTestService(pool)
	ctx := context.Background()
	tahun := time.Now().Year() + 5

	type outcome struct {
		res *RatCreateResult
		err error
		key string
	}
	const par = 2
	results := make([]outcome, par)
	var wg sync.WaitGroup
	start := make(chan struct{})
	for i := 0; i < par; i++ {
		i := i
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start // lepaskan serentak agar benar-benar bersamaan
			key := fmt.Sprintf("ac34-concurrent-%d-%d", tenant.Koperasi, i)
			res, err := svc.CreateSchedule(ctx, tenant.Ketua, tenant.Koperasi, key, ratTestSchedule(tahun))
			results[i] = outcome{res: res, err: err, key: key}
		}()
	}
	close(start)
	wg.Wait()

	sukses := 0
	konflik := 0
	for _, r := range results {
		switch {
		case r.err == nil:
			sukses++
		case errors.Is(r.err, ErrRatTahunSudahAda):
			konflik++
			var tahunConflict *RatTahunConflict
			if !errors.As(r.err, &tahunConflict) || tahunConflict.IDRat <= 0 {
				t.Fatalf("409 harus membawa id_rat jadwal yang sudah ada, dapat %#v", r.err)
			}
		default:
			t.Fatalf("kegagalan tak terduga pada R3 paralel: %v", r.err)
		}
	}
	if sukses != 1 || konflik != 1 {
		t.Fatalf("R3 paralel: sukses=%d konflik=%d, want 1/1", sukses, konflik)
	}

	// Hanya satu baris aktif yang boleh ada untuk (koperasi, tahun buku).
	var aktif int
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM rat
		WHERE id_koperasi = $1 AND tahun_buku = $2 AND status <> 'Dibatalkan'
	`, tenant.Koperasi, tahun).Scan(&aktif); err != nil {
		t.Fatalf("hitung rat: %v", err)
	}
	if aktif != 1 {
		t.Fatalf("jadwal aktif untuk tahun %d = %d, want 1", tahun, aktif)
	}

	// Key idempotensi milik permintaan yang kalah harus dilepas supaya klien
	// bisa mengulang; kalau tidak, klien terkunci selamanya pada key itu.
	for _, r := range results {
		if r.err == nil {
			continue
		}
		var jumlah int
		if err := pool.QueryRow(ctx,
			`SELECT COUNT(*) FROM idempotency_key WHERE id_koperasi = $1 AND kunci = $2`,
			tenant.Koperasi, r.key).Scan(&jumlah); err != nil {
			t.Fatalf("baca idempotency: %v", err)
		}
		if jumlah != 0 {
			t.Fatalf("klaim idempotensi permintaan yang gagal tidak dilepas (kunci=%s)", r.key)
		}
	}
}

// TestAC34LanjutMeskiAdaCancelsPreviousAtomically memastikan jalur
// `lanjut_meski_ada = true` membatalkan jadwal lama dan membuat yang baru
// dalam satu transaksi: dua event outbox (scheduled + cancelled) tertulis
// bersama mutasinya.
func TestAC34LanjutMeskiAdaCancelsPreviousAtomically(t *testing.T) {
	pool := ratTestPool(t)
	tenant, cleanup := ratTestSeed(t, pool)
	defer cleanup()

	svc := ratTestService(pool)
	ctx := context.Background()
	tahun := time.Now().Year() + 6

	lama, err := svc.CreateSchedule(ctx, tenant.Ketua, tenant.Koperasi,
		fmt.Sprintf("ac34-lama-%d", tenant.Koperasi), ratTestSchedule(tahun))
	if err != nil {
		t.Fatalf("R3 pertama: %v", err)
	}

	baru := ratTestSchedule(tahun)
	baru.LanjutMeskiAda = true
	baru.Agenda = []string{"Pembukaan", "Laporan Pengurus", "Pengesahan"}

	hasil, err := svc.CreateSchedule(ctx, tenant.Ketua, tenant.Koperasi,
		fmt.Sprintf("ac34-baru-%d", tenant.Koperasi), baru)
	if err != nil {
		t.Fatalf("R3 lanjut_meski_ada: %v", err)
	}
	if hasil.Rat == nil {
		t.Fatal("R3 lanjut_meski_ada tidak mengembalikan jadwal baru")
	}

	var statusLama string
	if err := pool.QueryRow(ctx, `SELECT status FROM rat WHERE id_rat = $1`,
		lama.Rat.IDRat).Scan(&statusLama); err != nil {
		t.Fatalf("baca jadwal lama: %v", err)
	}
	if statusLama != "Dibatalkan" {
		t.Fatalf("jadwal lama berstatus %q, want Dibatalkan", statusLama)
	}

	var jumlahAktif int
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM rat
		WHERE id_koperasi = $1 AND tahun_buku = $2 AND status <> 'Dibatalkan'
	`, tenant.Koperasi, tahun).Scan(&jumlahAktif); err != nil {
		t.Fatalf("hitung jadwal aktif: %v", err)
	}
	if jumlahAktif != 1 {
		t.Fatalf("jadwal aktif = %d, want 1", jumlahAktif)
	}

	// Kedua event outbox harus tertulis oleh transaksi yang sama.
	var jenis []string
	rows, err := pool.Query(ctx, `
		SELECT jenis FROM notification_outbox
		WHERE id_koperasi = $1 ORDER BY id_event
	`, tenant.Koperasi)
	if err != nil {
		t.Fatalf("baca outbox: %v", err)
	}
	defer rows.Close()
	for rows.Next() {
		var j string
		if err := rows.Scan(&j); err != nil {
			t.Fatalf("scan outbox: %v", err)
		}
		jenis = append(jenis, j)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("iterasi outbox: %v", err)
	}
	gabung := strings.Join(jenis, ",")
	if !strings.Contains(gabung, "RAT_SCHEDULED") || !strings.Contains(gabung, "RAT_CANCELLED") {
		t.Fatalf("outbox harus memuat RAT_SCHEDULED dan RAT_CANCELLED, dapat %v", jenis)
	}
}

// TestAC36DeliveryFailureDoesNotRollBackRAT memaksa pengiriman gagal setelah
// mutasi RAT commit, lalu memastikan: (1) baris RAT tetap ada, (2) event
// tercatat gagal beserta jadwal ulang, dan (3) setelah kegagalan diatasi,
// notifikasi in-app benar-benar muncul untuk anggota.
//
// Kegagalan dipaksa dengan menghapus sementara tabel `notifikasi`, sehingga
// `InsertNotifikasiDariEvent` gagal di dalam consumer — bukan pada mutasi RAT.
func TestAC36DeliveryFailureDoesNotRollBackRAT(t *testing.T) {
	pool := ratTestPool(t)
	tenant, cleanup := ratTestSeed(t, pool)
	defer cleanup()

	svc := ratTestService(pool)
	notifRepo := repositories.NewNotifikasiRepository(pool)
	notifSvc := NewNotifikasiService(notifRepo)
	ctx := context.Background()

	// Antrean klaim bersifat global; kosongkan agar event uji ini yang diklaim.
	drainOutbox(t, notifSvc)

	tahun := time.Now().Year() + 7
	if _, err := svc.CreateSchedule(ctx, tenant.Ketua, tenant.Koperasi,
		fmt.Sprintf("ac36-%d", tenant.Koperasi), ratTestSchedule(tahun)); err != nil {
		t.Fatalf("R3: %v", err)
	}

	// Mutasi RAT sudah commit dan menulis outbox dalam transaksi yang sama.
	var idRat int
	if err := pool.QueryRow(ctx, `
		SELECT id_rat FROM rat WHERE id_koperasi = $1 AND tahun_buku = $2
	`, tenant.Koperasi, tahun).Scan(&idRat); err != nil {
		t.Fatalf("jadwal RAT harus sudah commit: %v", err)
	}

	var idEvent int64
	if err := pool.QueryRow(ctx, `
		SELECT id_event FROM notification_outbox
		WHERE id_koperasi = $1 AND jenis = 'RAT_SCHEDULED'
		ORDER BY id_event DESC LIMIT 1
	`, tenant.Koperasi).Scan(&idEvent); err != nil {
		t.Fatalf("outbox event harus tertulis bersama mutasi: %v", err)
	}

	// Paksa kegagalan pengiriman: ganti tabel notifikasi dengan view yang
	// selalu gagal menulis, di dalam transaksi yang di-rollback di akhir uji.
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatalf("mulai transaksi gangguan: %v", err)
	}
	if _, err := tx.Exec(ctx, `ALTER TABLE notifikasi RENAME TO notifikasi_asli_ac36`); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("gagalkan tabel notifikasi: %v", err)
	}

	processed, err := notifSvc.ProcessOnce(ctx)
	if err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("ProcessOnce saat gagal: %v", err)
	}
	if !processed {
		_ = tx.Rollback(ctx)
		t.Fatal("event RAT seharusnya diklaim untuk diproses")
	}

	// (1) Mutasi RAT tidak ikut batal.
	var masihAda int
	if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM rat WHERE id_rat = $1`, idRat).Scan(&masihAda); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("baca rat: %v", err)
	}
	if masihAda != 1 {
		_ = tx.Rollback(ctx)
		t.Fatalf("mutasi RAT ikut ter-rollback saat pengiriman gagal")
	}

	// (2) Kegagalan tercatat dan dijadwalkan ulang.
	var status string
	var percobaan int
	var terakhirError *string
	var tersediaPada time.Time
	if err := tx.QueryRow(ctx, `
		SELECT status, percobaan, terakhir_error, tersedia_pada
		FROM notification_outbox WHERE id_event = $1
	`, idEvent).Scan(&status, &percobaan, &terakhirError, &tersediaPada); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("baca outbox: %v", err)
	}
	if status != "gagal" {
		_ = tx.Rollback(ctx)
		t.Fatalf("status outbox = %q, want gagal", status)
	}
	if percobaan < 1 {
		_ = tx.Rollback(ctx)
		t.Fatalf("percobaan = %d, want >= 1", percobaan)
	}
	if terakhirError == nil || *terakhirError == "" {
		_ = tx.Rollback(ctx)
		t.Fatal("terakhir_error harus mencatat penyebab kegagalan")
	}
	if !tersediaPada.After(time.Now()) {
		_ = tx.Rollback(ctx)
		t.Fatalf("event gagal harus dijadwalkan ulang ke masa depan, dapat %v", tersediaPada)
	}

	// Pulihkan tabel sebelum menguji percobaan ulang.
	if _, err := tx.Exec(ctx, `ALTER TABLE notifikasi_asli_ac36 RENAME TO notifikasi`); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("pulihkan tabel notifikasi: %v", err)
	}
	// Jadwalkan ulang event agar bisa diklaim sekarang.
	if _, err := tx.Exec(ctx, `
		UPDATE notification_outbox SET tersedia_pada = NOW() - INTERVAL '1 second'
		WHERE id_event = $1
	`, idEvent); err != nil {
		_ = tx.Rollback(ctx)
		t.Fatalf("majukan jadwal ulang: %v", err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatalf("commit pemulihan: %v", err)
	}

	// (3) Percobaan ulang mengirim notifikasi yang benar-benar bisa dibaca
	// anggota koperasi ini.
	retried, err := notifSvc.ProcessOnce(ctx)
	if err != nil {
		t.Fatalf("ProcessOnce ulang: %v", err)
	}
	if !retried {
		t.Fatal("event gagal seharusnya diklaim ulang setelah backoff dilewati")
	}

	var terkirim int
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM notifikasi
		WHERE id_koperasi = $1 AND id_user = $2
	`, tenant.Koperasi, tenant.Anggota).Scan(&terkirim); err != nil {
		t.Fatalf("hitung notifikasi: %v", err)
	}
	if terkirim != 1 {
		t.Fatalf("anggota menerima %d notifikasi, want 1", terkirim)
	}

	// Notifikasi benar-benar terbaca melalui jalur baca sesi anggota.
	daftar, total, err := notifSvc.List(ctx, tenant.Anggota, &tenant.Koperasi, false, 1, 10)
	if err != nil {
		t.Fatalf("baca notifikasi sebagai anggota: %v", err)
	}
	if len(daftar) != 1 || total != 1 {
		t.Fatalf("jalur baca anggota mengembalikan %d baris (total %d), want 1", len(daftar), total)
	}
	if daftar[0].Judul == "" {
		t.Fatal("notifikasi terbaca tanpa judul")
	}

	var selesai int
	if err := pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM notification_outbox
		WHERE id_event = $1 AND status = 'selesai'
	`, idEvent).Scan(&selesai); err != nil {
		t.Fatalf("baca status akhir outbox: %v", err)
	}
	if selesai != 1 {
		t.Fatalf("event harus berstatus selesai setelah percobaan ulang berhasil")
	}
}
