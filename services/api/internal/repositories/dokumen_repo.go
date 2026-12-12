package repositories

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

type DokumenRepository struct {
	db Querier
}

func NewDokumenRepository(db *pgxpool.Pool) *DokumenRepository {
	return &DokumenRepository{db: db}
}

func (r *DokumenRepository) WithTx(tx pgx.Tx) *DokumenRepository {
	return &DokumenRepository{db: tx}
}

func (r *DokumenRepository) FindIndividuIDByUser(ctx context.Context, userID int) (int, error) {
	var idIndividu *int
	err := r.db.QueryRow(ctx, `SELECT id_individu FROM users WHERE id_user = $1`, userID).Scan(&idIndividu)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return 0, ErrNotFound
		}
		return 0, err
	}
	if idIndividu == nil {
		return 0, ErrNotFound
	}
	return *idIndividu, nil
}

func (r *DokumenRepository) PendaftaranOwned(ctx context.Context, idPendaftaran, idIndividu int) (bool, error) {
	var owned bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS (
			SELECT 1 FROM pendaftaran_anggota
			WHERE id_pendaftaran = $1 AND id_individu = $2
		)`,
		idPendaftaran, idIndividu,
	).Scan(&owned)
	return owned, err
}

func (r *DokumenRepository) LockIndividu(ctx context.Context, idIndividu int) error {
	var lockedID int
	err := r.db.QueryRow(ctx,
		`SELECT id_individu FROM individu WHERE id_individu = $1 FOR UPDATE`,
		idIndividu,
	).Scan(&lockedID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	return err
}

func (r *DokumenRepository) CountActiveExceptJenis(ctx context.Context, idIndividu int, jenis string) (int, error) {
	var count int
	err := r.db.QueryRow(ctx,
		`SELECT COUNT(*) FROM dokumen
		 WHERE id_individu = $1 AND status_aktif = TRUE AND jenis <> $2`,
		idIndividu, jenis,
	).Scan(&count)
	return count, err
}

func (r *DokumenRepository) CreateReplacingSameJenis(ctx context.Context, document *models.Dokumen) error {
	if _, err := r.db.Exec(ctx,
		`UPDATE dokumen SET status_aktif = FALSE
		 WHERE id_individu = $1 AND jenis = $2 AND status_aktif = TRUE`,
		document.IDIndividu, document.Jenis,
	); err != nil {
		return err
	}

	return r.db.QueryRow(ctx,
		`INSERT INTO dokumen (
			id_individu, id_pendaftaran, jenis, tujuan, nama_file, path_minio,
			ukuran_byte, mime_type, hash_file, status, status_aktif
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Pending',TRUE)
		RETURNING id_dokumen, status, status_aktif, created_at`,
		document.IDIndividu, document.IDPendaftaran, document.Jenis, document.Tujuan,
		document.NamaFile, document.PathMinIO, document.UkuranByte, document.MIMEType,
		document.HashFile,
	).Scan(&document.ID, &document.Status, &document.StatusAktif, &document.CreatedAt)
}

func (r *DokumenRepository) FindByID(ctx context.Context, id int) (*models.Dokumen, error) {
	return scanDokumen(r.db.QueryRow(ctx,
		`SELECT id_dokumen, id_individu, id_pendaftaran, jenis, tujuan, nama_file,
			path_minio, ukuran_byte, mime_type, hash_file, status, status_aktif,
			catatan_verifikasi, diverifikasi_oleh, tanggal_verifikasi, created_at
		 FROM dokumen WHERE id_dokumen = $1`,
		id,
	))
}

func (r *DokumenRepository) FindOwned(ctx context.Context, id, idIndividu int) (*models.Dokumen, error) {
	return scanDokumen(r.db.QueryRow(ctx,
		`SELECT id_dokumen, id_individu, id_pendaftaran, jenis, tujuan, nama_file,
			path_minio, ukuran_byte, mime_type, hash_file, status, status_aktif,
			catatan_verifikasi, diverifikasi_oleh, tanggal_verifikasi, created_at
		 FROM dokumen WHERE id_dokumen = $1 AND id_individu = $2`,
		id, idIndividu,
	))
}

func (r *DokumenRepository) FindOwnedForUpdate(ctx context.Context, id, idIndividu int) (*models.Dokumen, error) {
	return scanDokumen(r.db.QueryRow(ctx,
		`SELECT id_dokumen, id_individu, id_pendaftaran, jenis, tujuan, nama_file,
			path_minio, ukuran_byte, mime_type, hash_file, status, status_aktif,
			catatan_verifikasi, diverifikasi_oleh, tanggal_verifikasi, created_at
		 FROM dokumen WHERE id_dokumen = $1 AND id_individu = $2 FOR UPDATE`,
		id, idIndividu,
	))
}

func (r *DokumenRepository) DeleteByID(ctx context.Context, id int) error {
	tag, err := r.db.Exec(ctx, `DELETE FROM dokumen WHERE id_dokumen = $1`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *DokumenRepository) ListOwned(ctx context.Context, idIndividu int, jenis *string, statusAktif *bool) ([]*models.Dokumen, error) {
	rows, err := r.db.Query(ctx,
		`SELECT id_dokumen, id_individu, id_pendaftaran, jenis, tujuan, nama_file,
			path_minio, ukuran_byte, mime_type, hash_file, status, status_aktif,
			catatan_verifikasi, diverifikasi_oleh, tanggal_verifikasi, created_at
		 FROM dokumen
		 WHERE id_individu = $1
		   AND ($2::varchar IS NULL OR jenis = $2)
		   AND ($3::boolean IS NULL OR status_aktif = $3)
		 ORDER BY created_at DESC, id_dokumen DESC`,
		idIndividu, jenis, statusAktif,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var documents []*models.Dokumen
	for rows.Next() {
		document, err := scanDokumen(rows)
		if err != nil {
			return nil, err
		}
		documents = append(documents, document)
	}
	return documents, rows.Err()
}

func (r *DokumenRepository) Verify(ctx context.Context, id, reviewerID int, status string, note *string) error {
	tag, err := r.db.Exec(ctx,
		`UPDATE dokumen
		 SET status = $1, catatan_verifikasi = $2, diverifikasi_oleh = $3,
		     tanggal_verifikasi = NOW()
		 WHERE id_dokumen = $4 AND status = 'Pending'`,
		status, note, reviewerID, id,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

type dokumenScanner interface {
	Scan(dest ...any) error
}

func scanDokumen(row dokumenScanner) (*models.Dokumen, error) {
	var document models.Dokumen
	err := row.Scan(
		&document.ID, &document.IDIndividu, &document.IDPendaftaran, &document.Jenis,
		&document.Tujuan, &document.NamaFile, &document.PathMinIO, &document.UkuranByte,
		&document.MIMEType, &document.HashFile, &document.Status, &document.StatusAktif,
		&document.CatatanVerifikasi, &document.DiverifikasiOleh, &document.TanggalVerifikasi,
		&document.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &document, nil
}