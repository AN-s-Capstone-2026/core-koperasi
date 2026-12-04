package repositories

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

// NotifikasiRepository — notifikasi in-app dan antrean outbox.
//
// Outbox adalah sumber kebenaran pengiriman: event ditulis di dalam transaksi
// mutasi bisnis, lalu consumer memindahkannya menjadi baris `notifikasi`.
type NotifikasiRepository struct{ db Querier }

func NewNotifikasiRepository(db *pgxpool.Pool) *NotifikasiRepository {
	return &NotifikasiRepository{db: db}
}

func (r *NotifikasiRepository) WithTx(tx pgx.Tx) *NotifikasiRepository {
	return &NotifikasiRepository{db: tx}
}

// ----------------------------------------------------------------------------
// Baca notifikasi (A3)
// ----------------------------------------------------------------------------

// ListNotifikasi membaca notifikasi milik user, terbaru lebih dulu.
// Filter koperasi bersifat opsional; bila diberikan, notifikasi lintas koperasi
// tidak pernah ikut terkirim.
func (r *NotifikasiRepository) ListNotifikasi(
	ctx context.Context, userID int, koperasiID *int, hanyaBelumDibaca bool,
	limit, offset int,
) ([]models.Notifikasi, int, error) {
	var total int
	if err := r.db.QueryRow(ctx, `
		SELECT COUNT(*) FROM notifikasi
		WHERE id_user = $1
		  AND ($2::int IS NULL OR id_koperasi = $2::int)
		  AND (NOT $3::boolean OR dibaca_pada IS NULL)
	`, userID, koperasiID, hanyaBelumDibaca).Scan(&total); err != nil {
		return nil, 0, err
	}

	rows, err := r.db.Query(ctx, `
		SELECT
			id_notifikasi, id_koperasi, jenis, judul, pesan, entitas, id_entitas, tautan,
			TO_CHAR(dibaca_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00',
			TO_CHAR(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00'
		FROM notifikasi
		WHERE id_user = $1
		  AND ($2::int IS NULL OR id_koperasi = $2::int)
		  AND (NOT $3::boolean OR dibaca_pada IS NULL)
		ORDER BY created_at DESC, id_notifikasi DESC
		LIMIT $4 OFFSET $5
	`, userID, koperasiID, hanyaBelumDibaca, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	items := make([]models.Notifikasi, 0, limit)
	for rows.Next() {
		var item models.Notifikasi
		var dibacaPada *string
		if err := rows.Scan(
			&item.IDNotifikasi, &item.IDKoperasi, &item.Jenis, &item.Judul, &item.Pesan,
			&item.Entitas, &item.IDEntitas, &item.Tautan, &dibacaPada, &item.DibuatPada,
		); err != nil {
			return nil, 0, err
		}
		item.DibacaPada = dibacaPada
		items = append(items, item)
	}
	return items, total, rows.Err()
}

// CountBelumDibaca menghitung notifikasi belum dibaca milik user.
func (r *NotifikasiRepository) CountBelumDibaca(
	ctx context.Context, userID int, koperasiID *int,
) (int, error) {
	var total int
	err := r.db.QueryRow(ctx, `
		SELECT COUNT(*) FROM notifikasi
		WHERE id_user = $1 AND dibaca_pada IS NULL
		  AND ($2::int IS NULL OR id_koperasi = $2::int)
	`, userID, koperasiID).Scan(&total)
	return total, err
}

// MarkDibaca menandai satu notifikasi sebagai dibaca. Hanya baris milik user
// yang tersentuh; id milik user lain menghasilkan false tanpa error.
func (r *NotifikasiRepository) MarkDibaca(ctx context.Context, userID, idNotifikasi int) (bool, error) {
	tag, err := r.db.Exec(ctx, `
		UPDATE notifikasi SET dibaca_pada = COALESCE(dibaca_pada, CURRENT_TIMESTAMP)
		WHERE id_notifikasi = $1 AND id_user = $2
	`, idNotifikasi, userID)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// MarkSemuaDibaca menandai semua notifikasi user sebagai dibaca dan
// mengembalikan jumlah baris yang berubah.
func (r *NotifikasiRepository) MarkSemuaDibaca(
	ctx context.Context, userID int, koperasiID *int,
) (int64, error) {
	tag, err := r.db.Exec(ctx, `
		UPDATE notifikasi SET dibaca_pada = CURRENT_TIMESTAMP
		WHERE id_user = $1 AND dibaca_pada IS NULL
		  AND ($2::int IS NULL OR id_koperasi = $2::int)
	`, userID, koperasiID)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// ----------------------------------------------------------------------------
// Consumer outbox
// ----------------------------------------------------------------------------

// OutboxEvent — satu event yang siap dikirim.
type OutboxEvent struct {
	IDEvent    int64
	EventID    string
	IDKoperasi int
	Jenis      string
	Entitas    string
	IDEntitas  string
	Judul      string
	Pesan      string
	Tautan     *string
	Percobaan  int
}

// ClaimOutboxEvent mengambil satu event pending/gagal yang sudah waktunya
// diproses dan menandainya `diproses` agar tidak diambil consumer lain.
// Dipanggil dengan FOR UPDATE SKIP LOCKED sehingga aman untuk >1 consumer.
func (r *NotifikasiRepository) ClaimOutboxEvent(
	ctx context.Context, terkunciSebelum time.Time,
) (*OutboxEvent, error) {
	var event OutboxEvent
	err := r.db.QueryRow(ctx, `
		UPDATE notification_outbox
		SET status = 'diproses', tersedia_pada = $1
		WHERE id_event = (
			SELECT id_event FROM notification_outbox
			WHERE status IN ('pending', 'gagal')
			  AND tersedia_pada <= CURRENT_TIMESTAMP
			ORDER BY tersedia_pada, id_event
			LIMIT 1
			FOR UPDATE SKIP LOCKED
		)
		RETURNING id_event, event_id::text, id_koperasi, jenis, entitas, id_entitas,
		          judul, pesan, tautan, percobaan
	`, terkunciSebelum).Scan(
		&event.IDEvent, &event.EventID, &event.IDKoperasi, &event.Jenis,
		&event.Entitas, &event.IDEntitas, &event.Judul, &event.Pesan, &event.Tautan,
		&event.Percobaan,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &event, nil
}

// OutboxRecipients mengembalikan akun user penerima notifikasi satu koperasi:
// anggota berstatus Aktif yang memiliki akun user. Anggota tanpa akun tidak
// dapat menerima notifikasi in-app dan dilewati (Assumption A3).
func (r *NotifikasiRepository) OutboxRecipients(
	ctx context.Context, koperasiID int,
) ([]int, error) {
	rows, err := r.db.Query(ctx, `
		SELECT DISTINCT u.id_user
		FROM anggota a
		JOIN users u ON u.id_individu = a.id_individu
		WHERE a.id_koperasi = $1
		  AND a.status_keanggotaan = 'Aktif'
		  AND u.status = 'Aktif'
		ORDER BY u.id_user
	`, koperasiID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	ids := make([]int, 0, 16)
	for rows.Next() {
		var id int
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

// InsertNotifikasiDariEvent menyimpan notifikasi untuk satu penerima.
//
// Idempoten lewat unique index (event_id, id_user): pemutaran ulang event yang
// sama tidak pernah membuat baris ganda. Dikembalikan true bila baris baru
// benar-benar dibuat.
func (r *NotifikasiRepository) InsertNotifikasiDariEvent(
	ctx context.Context, event OutboxEvent, userID int,
) (bool, error) {
	tag, err := r.db.Exec(ctx, `
		INSERT INTO notifikasi (
			id_user, id_koperasi, event_id, jenis, judul, pesan, entitas, id_entitas, tautan
		) VALUES ($1, $2, $3::uuid, $4, $5, $6, $7, $8, $9)
		ON CONFLICT (event_id, id_user) WHERE event_id IS NOT NULL DO NOTHING
	`, userID, event.IDKoperasi, event.EventID, event.Jenis, event.Judul, event.Pesan,
		event.Entitas, event.IDEntitas, event.Tautan)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// CompleteOutboxEvent menandai event selesai diproses.
func (r *NotifikasiRepository) CompleteOutboxEvent(ctx context.Context, idEvent int64) error {
	_, err := r.db.Exec(ctx, `
		UPDATE notification_outbox
		SET status = 'selesai', diproses_pada = CURRENT_TIMESTAMP, terakhir_error = NULL
		WHERE id_event = $1
	`, idEvent)
	return err
}

// FailOutboxEvent mencatat kegagalan dan menjadwalkan percobaan berikutnya.
// Event tidak dihapus sehingga tetap dapat dikirim ulang.
func (r *NotifikasiRepository) FailOutboxEvent(
	ctx context.Context, idEvent int64, percobaan int, pesanError string, tersediaPada time.Time,
) error {
	_, err := r.db.Exec(ctx, `
		UPDATE notification_outbox
		SET status = 'gagal', percobaan = $2, terakhir_error = $3, tersedia_pada = $4
		WHERE id_event = $1
	`, idEvent, percobaan, pesanError, tersediaPada)
	return err
}

// ResetOutboxProses mengembalikan event yang tertahan di status `diproses`
// (mis. proses mati di tengah jalan) agar dapat diklaim ulang.
func (r *NotifikasiRepository) ResetOutboxProses(ctx context.Context, sebelum time.Time) (int64, error) {
	tag, err := r.db.Exec(ctx, `
		UPDATE notification_outbox
		SET status = 'gagal', terakhir_error = COALESCE(terakhir_error, 'consumer berhenti saat memproses')
		WHERE status = 'diproses' AND tersedia_pada <= $1
	`, sebelum)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// OutboxStats — ringkasan antrean (dipakai health check & bukti pengujian).
type OutboxStats struct {
	Pending  int
	Gagal    int
	Diproses int
	Selesai  int
}

// Stats menghitung jumlah event per status.
func (r *NotifikasiRepository) Stats(ctx context.Context) (OutboxStats, error) {
	var stats OutboxStats
	rows, err := r.db.Query(ctx, `SELECT status, COUNT(*) FROM notification_outbox GROUP BY status`)
	if err != nil {
		return stats, err
	}
	defer rows.Close()
	for rows.Next() {
		var status string
		var count int
		if err := rows.Scan(&status, &count); err != nil {
			return stats, err
		}
		switch status {
		case "pending":
			stats.Pending = count
		case "gagal":
			stats.Gagal = count
		case "diproses":
			stats.Diproses = count
		case "selesai":
			stats.Selesai = count
		}
	}
	return stats, rows.Err()
}
