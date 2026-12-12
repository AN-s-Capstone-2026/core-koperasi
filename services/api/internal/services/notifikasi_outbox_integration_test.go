package services

import (
	"context"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/repositories"
)

// Harness integrasi consumer outbox notifikasi.
//
// Pengujian menyentuh Postgres sungguhan (docker koperasi-migtest, port 55432)
// karena idempotensi (unique index event_id+id_user), klaim SKIP LOCKED, dan
// backoff hanya bisa dibuktikan di database. Bila NOTIFIKASI_TEST_DATABASE_URL
// tidak tersedia, pengujian dilewati — bukan gagal — dan itu dicatat sebagai
// keterbatasan lingkungan di evidence.
const notifikasiTestDBEnv = "NOTIFIKASI_TEST_DATABASE_URL"

func notifikasiTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv(notifikasiTestDBEnv)
	if dsn == "" {
		t.Skipf("%s tidak diset; uji integrasi outbox dilewati", notifikasiTestDBEnv)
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

// notifikasiTestTenant — dua koperasi + dua akun user untuk menguji isolasi.
type notifikasiTestTenant struct {
	KoperasiA int
	KoperasiB int
	UserA     int
	UserB     int
}

// notifikasiTestIDs — id bantu untuk pembersihan.
type notifikasiTestIDs struct {
	individuA, individuB int
	jenisAnggota         int
}

// seedNotifikasiTenant menyiapkan dua koperasi dengan anggota berakun, lalu
// mengembalikan pembersih. Semua ID memakai rangkaian tinggi agar tidak
// menabrak data seed.
func seedNotifikasiTenant(t *testing.T, pool *pgxpool.Pool) (notifikasiTestTenant, func()) {
	t.Helper()
	ctx := context.Background()

	base := time.Now().UnixNano() % 900_000
	tenant := notifikasiTestTenant{
		KoperasiA: int(910_000 + base*2),
		KoperasiB: int(910_000 + base*2 + 1),
		UserA:     int(920_000 + base*2),
		UserB:     int(920_000 + base*2 + 1),
	}
	ids := notifikasiTestIDs{
		individuA:    int(930_000 + base*2),
		individuB:    int(930_000 + base*2 + 1),
		jenisAnggota: int(940_000 + base),
	}
	cleanup := func() { cleanupNotifikasiTenant(pool, tenant, ids) }

	// Bersihkan sisa run sebelumnya dulu; pembersihan idempoten.
	cleanup()

	for _, id := range []int{tenant.KoperasiA, tenant.KoperasiB} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO koperasi (id_koperasi, nama_koperasi, bentuk, jenis,
				nomor_induk_koperasi, no_badan_hukum, npwp, tanggal_pendirian,
				kota, kecamatan, desa, rt_rw, nomor_telpon, email, status)
			VALUES ($1::int, 'Koperasi Uji ' || $1::text, 'Primer', 'Serba Usaha',
				'NIK-UJI-' || $1::text, 'AHU-UJI-' || $1::text, 'NPWP-UJI-' || $1::text,
				'2020-01-01', 'Kota Uji', 'Kec Uji', 'Desa Uji', '000/000',
				'0000000000', 'uji-' || $1::text || '@example.test', 'Aktif')
			ON CONFLICT (id_koperasi) DO NOTHING
		`, id); err != nil {
			t.Fatalf("seed koperasi %d: %v", id, err)
		}
	}

	for _, row := range []struct {
		idUser, idIndividu int
		email              string
	}{
		{tenant.UserA, ids.individuA, fmt.Sprintf("uji-a-%d@example.test", base)},
		{tenant.UserB, ids.individuB, fmt.Sprintf("uji-b-%d@example.test", base)},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO individu (id_individu, nama_depan, nik, tempat_lahir,
				tanggal_lahir, jenis_kelamin, kota)
			VALUES ($1::int, 'Uji', lpad($1::text, 16, '9'),
				'Kota Uji', '1995-05-05', 'L', 'Kota Uji')
			ON CONFLICT (id_individu) DO NOTHING
		`, row.idIndividu); err != nil {
			t.Fatalf("seed individu %d: %v", row.idIndividu, err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO users (id_user, id_individu, email, password,
				email_terverifikasi, status)
			VALUES ($1::int, $2::int, $3, 'x', TRUE, 'Aktif')
			ON CONFLICT (id_user) DO NOTHING
		`, row.idUser, row.idIndividu, row.email); err != nil {
			t.Fatalf("seed user %d: %v", row.idUser, err)
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO jenis_anggota (id_jenis_anggota, id_koperasi, nama_jenis, urutan, status)
		VALUES ($1::int, $2::int, 'Anggota Uji', 1, 'Aktif')
		ON CONFLICT (id_jenis_anggota) DO NOTHING
	`, ids.jenisAnggota, tenant.KoperasiA); err != nil {
		t.Fatalf("seed jenis anggota: %v", err)
	}

	// Hanya koperasi A yang punya anggota berakun; koperasi B sengaja kosong
	// supaya pengiriman lintas tenant bisa dipastikan tidak terjadi.
	if _, err := pool.Exec(ctx, `
		INSERT INTO anggota (id_koperasi, id_individu, id_jenis_anggota,
			no_anggota, tanggal_masuk, status_keanggotaan)
		VALUES ($1::int, $2::int, $3::int, $4, CURRENT_DATE, 'Aktif')
	`, tenant.KoperasiA, ids.individuA, ids.jenisAnggota,
		fmt.Sprintf("UJI-%d", ids.individuA)); err != nil {
		t.Fatalf("seed anggota A: %v", err)
	}

	return tenant, cleanup
}

// cleanupNotifikasiTenant menghapus seluruh data uji dengan urutan yang aman
// terhadap foreign key. Dua tabel ketentuan dibuat otomatis oleh trigger
// `koperasi` (scripts/06), jadi harus ikut dibersihkan sebelum koperasi.
func cleanupNotifikasiTenant(
	pool *pgxpool.Pool, tenant notifikasiTestTenant, ids notifikasiTestIDs,
) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	for _, q := range []string{
		fmt.Sprintf(`DELETE FROM notifikasi WHERE id_koperasi IN (%d, %d) OR id_user IN (%d, %d)`,
			tenant.KoperasiA, tenant.KoperasiB, tenant.UserA, tenant.UserB),
		fmt.Sprintf(`DELETE FROM notification_outbox WHERE id_koperasi IN (%d, %d)`,
			tenant.KoperasiA, tenant.KoperasiB),
		fmt.Sprintf(`DELETE FROM jabatan_anggota WHERE id_anggota IN (SELECT id_anggota FROM anggota WHERE id_koperasi IN (%d, %d))`,
			tenant.KoperasiA, tenant.KoperasiB),
		fmt.Sprintf(`DELETE FROM anggota WHERE id_koperasi IN (%d, %d)`,
			tenant.KoperasiA, tenant.KoperasiB),
		fmt.Sprintf(`DELETE FROM users WHERE id_user IN (%d, %d)`, tenant.UserA, tenant.UserB),
		fmt.Sprintf(`DELETE FROM individu WHERE id_individu IN (%d, %d)`, ids.individuA, ids.individuB),
		fmt.Sprintf(`DELETE FROM jenis_anggota WHERE id_jenis_anggota = %d`, ids.jenisAnggota),
		fmt.Sprintf(`DELETE FROM ketentuan_pengunduran_diri WHERE id_koperasi IN (%d, %d)`,
			tenant.KoperasiA, tenant.KoperasiB),
		fmt.Sprintf(`DELETE FROM konfigurasi_simpanan WHERE id_koperasi IN (%d, %d)`,
			tenant.KoperasiA, tenant.KoperasiB),
		fmt.Sprintf(`DELETE FROM koperasi WHERE id_koperasi IN (%d, %d)`,
			tenant.KoperasiA, tenant.KoperasiB),
	} {
		_, _ = pool.Exec(ctx, q)
	}
}

// drainOutbox memproses antrean sampai kosong. Dipakai agar klaim SKIP LOCKED
// (yang bersifat global, bukan per tenant) tidak pernah menyerobot event milik
// uji lain, dan supaya setiap uji mulai dari antrean bersih.
func drainOutbox(t *testing.T, svc *NotifikasiService) int {
	t.Helper()
	ctx := context.Background()
	processed := 0
	for processed < 500 {
		ok, err := svc.ProcessOnce(ctx)
		if err != nil {
			t.Fatalf("drain outbox: %v", err)
		}
		if !ok {
			return processed
		}
		processed++
	}
	t.Fatalf("antrean tidak kosong setelah %d event", processed)
	return processed
}

// outboxCounts membaca jumlah event per status untuk satu koperasi saja.
// Statistik global (repo.Stats) tidak dipakai karena pengujian harus kebal
// terhadap event milik tenant lain yang mungkin ada di database bersama.
func outboxCounts(t *testing.T, pool *pgxpool.Pool, koperasiID int) map[string]int {
	t.Helper()
	rows, err := pool.Query(context.Background(), `
		SELECT status, COUNT(*) FROM notification_outbox
		WHERE id_koperasi = $1 GROUP BY status
	`, koperasiID)
	if err != nil {
		t.Fatalf("hitung outbox: %v", err)
	}
	defer rows.Close()

	counts := map[string]int{}
	for rows.Next() {
		var status string
		var jumlah int
		if err := rows.Scan(&status, &jumlah); err != nil {
			t.Fatalf("scan outbox: %v", err)
		}
		counts[status] = jumlah
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("iterasi outbox: %v", err)
	}
	return counts
}

// TestOutboxDeliversInAppNotificationOnce: event RAT_SCHEDULED yang dikirim
// consumer menghasilkan tepat satu notifikasi per anggota berakun, dan
// pemrosesan ulang event yang sama tidak pernah menduplikasi baris.
func TestOutboxDeliversInAppNotificationOnce(t *testing.T) {
	pool := notifikasiTestPool(t)
	tenant, cleanup := seedNotifikasiTenant(t, pool)
	defer cleanup()

	repo := repositories.NewNotifikasiRepository(pool)
	ratRepo := repositories.NewRatRepository(pool)
	svc := NewNotifikasiService(repo)
	ctx := context.Background()

	// Klaim outbox bersifat global (SKIP LOCKED), jadi antrean harus bersih
	// sebelum uji ini menulis event-nya sendiri.
	drainOutbox(t, svc)

	if err := ratRepo.InsertOutbox(ctx, tenant.KoperasiA, "RAT_SCHEDULED", "rat", "1",
		"Jadwal RAT Diterbitkan", "Uji pengiriman in-app", nil,
		map[string]any{"id_rat": 1}); err != nil {
		t.Fatalf("tulis outbox: %v", err)
	}

	processed, err := svc.ProcessOnce(ctx)
	if err != nil {
		t.Fatalf("ProcessOnce: %v", err)
	}
	if !processed {
		t.Fatal("event pending tidak diproses")
	}

	if counts := outboxCounts(t, pool, tenant.KoperasiA); counts["selesai"] != 1 {
		t.Fatalf("outbox koperasi A tidak selesai: %+v", counts)
	}

	// Ambil event_id dari outbox yang baru selesai.
	var eventID string
	if err := pool.QueryRow(ctx, `
		SELECT event_id::text FROM notification_outbox
		WHERE id_koperasi = $1 AND status = 'selesai'
		ORDER BY id_event DESC LIMIT 1
	`, tenant.KoperasiA).Scan(&eventID); err != nil {
		t.Fatalf("baca event_id: %v", err)
	}

	var terkirim int
	if err := pool.QueryRow(ctx,
		`SELECT COUNT(*) FROM notifikasi WHERE event_id = $1::uuid`, eventID,
	).Scan(&terkirim); err != nil {
		t.Fatalf("hitung notifikasi: %v", err)
	}
	if terkirim != 1 {
		t.Fatalf("notifikasi terkirim = %d, want 1 (anggota berakun koperasi A hanya satu)", terkirim)
	}

	var milikUserA int
	if err := pool.QueryRow(ctx,
		`SELECT COUNT(*) FROM notifikasi WHERE event_id = $1::uuid AND id_user = $2`,
		eventID, tenant.UserA,
	).Scan(&milikUserA); err != nil {
		t.Fatalf("hitung notifikasi user A: %v", err)
	}
	if milikUserA != 1 {
		t.Fatalf("notifikasi milik user A = %d, want 1", milikUserA)
	}

	// Idempotensi: menulis ulang event+user yang sama tidak menambah baris.
	baru, err := repo.InsertNotifikasiDariEvent(ctx, repositories.OutboxEvent{
		EventID: eventID, IDKoperasi: tenant.KoperasiA, Jenis: "RAT_SCHEDULED",
		Entitas: "rat", IDEntitas: "1", Judul: "Jadwal RAT Diterbitkan",
		Pesan: "Uji pengiriman in-app",
	}, tenant.UserA)
	if err != nil {
		t.Fatalf("insert ulang: %v", err)
	}
	if baru {
		t.Fatal("insert ulang event+user yang sama justru membuat baris baru")
	}

	var totalAfter int
	if err := pool.QueryRow(ctx,
		`SELECT COUNT(*) FROM notifikasi WHERE event_id = $1::uuid`, eventID,
	).Scan(&totalAfter); err != nil {
		t.Fatalf("hitung ulang: %v", err)
	}
	if totalAfter != 1 {
		t.Fatalf("idempotensi dilanggar: total notifikasi = %d, want 1", totalAfter)
	}
}

// TestOutboxRetryWithBackoffOnFailure: event yang gagal dikirim tetap tersimpan
// berstatus `gagal` dengan jadwal ulang, dan tidak pernah hilang.
func TestOutboxRetryWithBackoffOnFailure(t *testing.T) {
	pool := notifikasiTestPool(t)
	tenant, cleanup := seedNotifikasiTenant(t, pool)
	defer cleanup()

	repo := repositories.NewNotifikasiRepository(pool)
	ratRepo := repositories.NewRatRepository(pool)
	svc := NewNotifikasiService(repo)
	ctx := context.Background()

	drainOutbox(t, svc)

	if err := ratRepo.InsertOutbox(ctx, tenant.KoperasiA, "RAT_DOCUMENT_AVAILABLE", "rat", "9",
		"Dokumen RAT Tersedia", "Uji retry", nil, nil); err != nil {
		t.Fatalf("tulis outbox: %v", err)
	}

	claimed, err := repo.ClaimOutboxEvent(ctx, time.Now())
	if err != nil {
		t.Fatalf("klaim: %v", err)
	}
	if claimed == nil {
		t.Fatal("event gagal diklaim")
	}
	if claimed.IDKoperasi != tenant.KoperasiA || claimed.Jenis != "RAT_DOCUMENT_AVAILABLE" {
		t.Fatalf("event yang diklaim bukan milik uji ini: %+v", claimed)
	}

	percobaan := claimed.Percobaan + 1
	jeda := outboxBackoff(percobaan)
	if err := repo.FailOutboxEvent(ctx, claimed.IDEvent, percobaan,
		"uji: simulasi kegagalan pengiriman", time.Now().Add(jeda)); err != nil {
		t.Fatalf("catat kegagalan: %v", err)
	}

	var status string
	var terakhirError *string
	if err := pool.QueryRow(ctx,
		`SELECT status, terakhir_error FROM notification_outbox WHERE id_event = $1`,
		claimed.IDEvent,
	).Scan(&status, &terakhirError); err != nil {
		t.Fatalf("baca outbox: %v", err)
	}
	if status != "gagal" {
		t.Fatalf("status = %q, want gagal", status)
	}
	if terakhirError == nil || *terakhirError == "" {
		t.Fatal("terakhir_error harus tercatat")
	}

	// Backoff monoton naik sampai cap 30 menit.
	if got := outboxBackoff(1); got != 5*time.Second {
		t.Fatalf("backoff(1) = %v, want 5s", got)
	}
	if got := outboxBackoff(2); got != 10*time.Second {
		t.Fatalf("backoff(2) = %v, want 10s", got)
	}
	if got := outboxBackoff(20); got != 30*time.Minute {
		t.Fatalf("backoff(20) = %v, want cap 30m", got)
	}

	// Event gagal yang belum waktunya tidak boleh diklaim ulang.
	ulang, err := repo.ClaimOutboxEvent(ctx, time.Now())
	if err != nil {
		t.Fatalf("klaim ulang: %v", err)
	}
	if ulang != nil {
		t.Fatalf("event gagal diklaim sebelum jadwal backoff lewat: %+v", ulang)
	}

	if counts := outboxCounts(t, pool, tenant.KoperasiA); counts["gagal"] != 1 {
		t.Fatalf("event gagal harus tetap tersimpan: %+v", counts)
	}
}

// TestOutboxRecipientScopedToKoperasi: penerima hanya anggota Aktif berakun di
// koperasi yang sama; user dari koperasi lain tidak pernah menerima notifikasi.
func TestOutboxRecipientScopedToKoperasi(t *testing.T) {
	pool := notifikasiTestPool(t)
	tenant, cleanup := seedNotifikasiTenant(t, pool)
	defer cleanup()

	repo := repositories.NewNotifikasiRepository(pool)
	ratRepo := repositories.NewRatRepository(pool)
	ctx := context.Background()

	penerimaA, err := repo.OutboxRecipients(ctx, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("penerima A: %v", err)
	}
	if len(penerimaA) != 1 || penerimaA[0] != tenant.UserA {
		t.Fatalf("penerima koperasi A = %v, want [%d]", penerimaA, tenant.UserA)
	}

	penerimaB, err := repo.OutboxRecipients(ctx, tenant.KoperasiB)
	if err != nil {
		t.Fatalf("penerima B: %v", err)
	}
	if len(penerimaB) != 0 {
		t.Fatalf("koperasi B tidak punya anggota berakun; penerima = %v", penerimaB)
	}

	if err := ratRepo.InsertOutbox(ctx, tenant.KoperasiB, "RAT_CANCELLED", "rat", "1",
		"Jadwal RAT Dibatalkan", "Uji isolasi tenant", nil, nil); err != nil {
		t.Fatalf("tulis outbox B: %v", err)
	}

	svc := NewNotifikasiService(repo)
	drainOutbox(t, svc)

	for _, user := range []int{tenant.UserA, tenant.UserB} {
		var jumlah int
		if err := pool.QueryRow(ctx,
			`SELECT COUNT(*) FROM notifikasi
			 WHERE id_koperasi = $1 AND id_user = $2`,
			tenant.KoperasiB, user,
		).Scan(&jumlah); err != nil {
			t.Fatalf("hitung notifikasi user %d: %v", user, err)
		}
		if jumlah != 0 {
			t.Fatalf("user %d menerima notifikasi koperasi lain (%d baris)", user, jumlah)
		}
	}
}

// TestOutboxConsumerRunDrainsQueue: consumer `Run` benar-benar mengosongkan
// antrean (inilah bukti notifikasi RAT terkirim, bukan hanya tersimpan).
func TestOutboxConsumerRunDrainsQueue(t *testing.T) {
	pool := notifikasiTestPool(t)
	tenant, cleanup := seedNotifikasiTenant(t, pool)
	defer cleanup()

	repo := repositories.NewNotifikasiRepository(pool)
	ratRepo := repositories.NewRatRepository(pool)
	svc := NewNotifikasiService(repo)

	ctx, stop := context.WithCancel(context.Background())
	defer stop()

	// Bersihkan antrean global dulu supaya hitungan notifikasi di bawah hanya
	// mencakup tiga event milik uji ini.
	drainOutbox(t, svc)

	runDone := make(chan struct{})
	go func() {
		defer close(runDone)
		svc.Run(ctx, 20*time.Millisecond)
	}()

	// Tiga event RAT berbeda.
	for i := 0; i < 3; i++ {
		if err := ratRepo.InsertOutbox(ctx, tenant.KoperasiA, "RAT_UPDATED", "rat",
			fmt.Sprintf("%d", i), "Jadwal RAT Diperbarui",
			fmt.Sprintf("Pembaruan ke-%d", i), nil, nil); err != nil {
			t.Fatalf("tulis outbox %d: %v", i, err)
		}
	}

	deadline := time.Now().Add(15 * time.Second)
	for {
		counts := outboxCounts(t, pool, tenant.KoperasiA)
		tertunda := counts["pending"] + counts["gagal"] + counts["diproses"]
		if tertunda == 0 && counts["selesai"] >= 3 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("antrean tidak habis dalam 15s: %+v", counts)
		}
		time.Sleep(50 * time.Millisecond)
	}
	stop()
	<-runDone

	var total int
	if err := pool.QueryRow(context.Background(), `
		SELECT COUNT(*) FROM notifikasi n
		JOIN notification_outbox o ON o.event_id = n.event_id
		WHERE o.jenis = 'RAT_UPDATED' AND o.id_koperasi = $1
	`, tenant.KoperasiA).Scan(&total); err != nil {
		t.Fatalf("hitung notifikasi: %v", err)
	}
	if total != 3 {
		t.Fatalf("notifikasi RAT_UPDATED = %d, want 3 (satu per event)", total)
	}
}
