package repositories

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

type PendaftaranRepository struct {
	db Querier
}

func NewPendaftaranRepository(db *pgxpool.Pool) *PendaftaranRepository {
	return &PendaftaranRepository{db: db}
}

func (r *PendaftaranRepository) WithTx(tx pgx.Tx) *PendaftaranRepository {
	return &PendaftaranRepository{db: tx}
}

type ApplicantProfile struct {
	IDIndividu    int
	NamaDepan     string
	NamaBelakang  *string
	NIK           string
	TempatLahir   *string
	TanggalLahir  *time.Time
	JenisKelamin  *string
	Kota          *string
	Kecamatan     *string
	Desa          *string
	RTRW          *string
	JumlahTelepon int
	Email         *string
}

func (r *PendaftaranRepository) ApplicantProfile(ctx context.Context, userID int) (*ApplicantProfile, error) {
	var profile ApplicantProfile
	err := r.db.QueryRow(ctx,
		`SELECT i.id_individu, i.nama_depan, i.nama_belakang, i.nik,
		        i.tempat_lahir, i.tanggal_lahir, i.jenis_kelamin, i.kota,
		        i.kecamatan, i.desa, i.rt_rw,
		        (SELECT COUNT(*) FROM individu_telepon t WHERE t.id_individu = i.id_individu),
		        u.email
		 FROM users u
		 JOIN individu i ON i.id_individu = u.id_individu
		 WHERE u.id_user = $1`,
		userID,
	).Scan(
		&profile.IDIndividu, &profile.NamaDepan, &profile.NamaBelakang, &profile.NIK,
		&profile.TempatLahir, &profile.TanggalLahir, &profile.JenisKelamin, &profile.Kota,
		&profile.Kecamatan, &profile.Desa, &profile.RTRW, &profile.JumlahTelepon, &profile.Email,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &profile, nil
}

func (r *PendaftaranRepository) LockIndividu(ctx context.Context, idIndividu int) error {
	var id int
	err := r.db.QueryRow(ctx,
		`SELECT id_individu FROM individu WHERE id_individu = $1 FOR UPDATE`,
		idIndividu,
	).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	return err
}

func (r *PendaftaranRepository) ActiveJenisExists(ctx context.Context, idJenis int) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS (
			SELECT 1 FROM jenis_anggota
			WHERE id_jenis_anggota = $1 AND status = 'Aktif'
		)`,
		idJenis,
	).Scan(&exists)
	return exists, err
}

func (r *PendaftaranRepository) LockActiveJenis(ctx context.Context, idJenis int) (string, bool, error) {
	var name string
	err := r.db.QueryRow(ctx,
		`SELECT nama_jenis
		 FROM jenis_anggota
		 WHERE id_jenis_anggota = $1 AND status = 'Aktif'
		 FOR SHARE`,
		idJenis,
	).Scan(&name)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return name, true, nil
}

func (r *PendaftaranRepository) HasActiveApplication(ctx context.Context, idIndividu int) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS (
			SELECT 1 FROM pendaftaran_anggota
			WHERE id_individu = $1
			  AND status IN ('Draft', 'Submitted', 'In_Review', 'Revision')
		)`,
		idIndividu,
	).Scan(&exists)
	return exists, err
}

func (r *PendaftaranRepository) HasAcceptedDocument(ctx context.Context, idIndividu int, jenis string) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS (
			SELECT 1 FROM dokumen
			WHERE id_individu = $1 AND jenis = $2
			  AND status = 'Diterima' AND status_aktif = TRUE
		)`,
		idIndividu, jenis,
	).Scan(&exists)
	return exists, err
}

func (r *PendaftaranRepository) CreateDraft(ctx context.Context, idIndividu, idJenis int, nomor string) (int, error) {
	var id int
	err := r.db.QueryRow(ctx,
		`INSERT INTO pendaftaran_anggota
			(id_individu, id_jenis_anggota, no_pendaftaran, status)
		 VALUES ($1, $2, $3, 'Draft')
		 RETURNING id_pendaftaran`,
		idIndividu, idJenis, nomor,
	).Scan(&id)
	return id, err
}

func (r *PendaftaranRepository) List(
	ctx context.Context,
	userID int,
	reviewAll bool,
	status *string,
	limit, offset int,
) ([]models.PendaftaranListItem, int, error) {
	var total int
	err := r.db.QueryRow(ctx,
		`SELECT COUNT(*)
		 FROM pendaftaran_anggota p
		 JOIN users u ON u.id_individu = p.id_individu
		 WHERE ($1::boolean OR u.id_user = $2)
		   AND ($3::varchar IS NULL OR p.status = $3)`,
		reviewAll, userID, status,
	).Scan(&total)
	if err != nil {
		return nil, 0, err
	}

	rows, err := r.db.Query(ctx,
		`SELECT p.id_pendaftaran, p.no_pendaftaran,
		        concat_ws(' ', i.nama_depan, i.nama_belakang),
		        u.email, p.id_jenis_anggota, j.nama_jenis,
		        a_final.id_jenis_anggota, jf.nama_jenis,
		        p.tanggal_submit, p.status
		 FROM pendaftaran_anggota p
		 JOIN individu i ON i.id_individu = p.id_individu
		 JOIN users u ON u.id_individu = p.id_individu
		 JOIN jenis_anggota j ON j.id_jenis_anggota = p.id_jenis_anggota
		 LEFT JOIN anggota a_final ON a_final.id_anggota = p.id_anggota
		 LEFT JOIN jenis_anggota jf ON jf.id_jenis_anggota = a_final.id_jenis_anggota
		 WHERE ($1::boolean OR u.id_user = $2)
		   AND ($3::varchar IS NULL OR p.status = $3)
		 ORDER BY p.created_at DESC, p.id_pendaftaran DESC
		 LIMIT $4 OFFSET $5`,
		reviewAll, userID, status, limit, offset,
	)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	items := make([]models.PendaftaranListItem, 0)
	for rows.Next() {
		var item models.PendaftaranListItem
		if err := rows.Scan(
			&item.ID, &item.Nomor, &item.NamaPendaftar, &item.Email,
			&item.IDJenisAnggota, &item.NamaJenis, &item.IDJenisFinal, &item.NamaJenisFinal,
			&item.TanggalSubmit, &item.Status,
		); err != nil {
			return nil, 0, err
		}
		items = append(items, item)
	}
	return items, total, rows.Err()
}

type LockedApplication struct {
	ID             int
	IDIndividu     int
	IDJenisAnggota int
	Nomor          string
	Status         string
	Catatan        *string
}

func (r *PendaftaranRepository) FindByID(ctx context.Context, id int) (*models.PendaftaranDetail, error) {
	detail := &models.PendaftaranDetail{}
	var namaDepan string
	var namaBelakang *string
	var tanggalLahir *time.Time
	err := r.db.QueryRow(ctx,
		`SELECT p.id_pendaftaran, p.no_pendaftaran, p.status,
		        p.id_jenis_anggota, j.nama_jenis,
		        a_final.id_jenis_anggota, jf.nama_jenis,
		        i.nama_depan, i.nama_belakang, u.email, i.nik,
		        i.tempat_lahir, i.tanggal_lahir, i.jenis_kelamin,
		        i.kota, i.kecamatan, i.desa, i.rt_rw,
		        p.tanggal_submit, p.tanggal_verifikasi,
		        p.catatan_pengurus, p.diverifikasi_oleh
		 FROM pendaftaran_anggota p
		 JOIN individu i ON i.id_individu = p.id_individu
		 JOIN users u ON u.id_individu = p.id_individu
		 JOIN jenis_anggota j ON j.id_jenis_anggota = p.id_jenis_anggota
		 LEFT JOIN anggota a_final ON a_final.id_anggota = p.id_anggota
		 LEFT JOIN jenis_anggota jf ON jf.id_jenis_anggota = a_final.id_jenis_anggota
		 WHERE p.id_pendaftaran = $1`,
		id,
	).Scan(
		&detail.ID, &detail.Nomor, &detail.Status,
		&detail.IDJenisAnggota, &detail.NamaJenis, &detail.IDJenisFinal, &detail.NamaJenisFinal,
		&namaDepan, &namaBelakang, &detail.Email, &detail.NIK,
		&detail.TempatLahir, &tanggalLahir, &detail.JenisKelamin,
		&detail.Kota, &detail.Kecamatan, &detail.Desa, &detail.RTRW,
		&detail.TanggalSubmit, &detail.TanggalVerifikasi,
		&detail.CatatanPengurus, &detail.DiverifikasiOleh,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	detail.NamaPendaftar = namaDepan
	if namaBelakang != nil && *namaBelakang != "" {
		detail.NamaPendaftar += " " + *namaBelakang
	}
	if tanggalLahir != nil {
		formatted := tanggalLahir.Format("2006-01-02")
		detail.TanggalLahir = &formatted
	}
	phones, err := r.ListPhones(ctx, id)
	if err != nil {
		return nil, err
	}
	if len(phones) > 0 {
		detail.NoTelepon = phones[0]
	}
	return detail, nil
}

func (r *PendaftaranRepository) ListPhones(ctx context.Context, applicationID int) ([]string, error) {
	rows, err := r.db.Query(ctx,
		`SELECT t.no_telepon
		 FROM individu_telepon t
		 JOIN pendaftaran_anggota p ON p.id_individu = t.id_individu
		 WHERE p.id_pendaftaran = $1
		 ORDER BY t.no_telepon`,
		applicationID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	phones := make([]string, 0)
	for rows.Next() {
		var phone string
		if err := rows.Scan(&phone); err != nil {
			return nil, err
		}
		phones = append(phones, phone)
	}
	return phones, rows.Err()
}

func (r *PendaftaranRepository) Documents(ctx context.Context, applicationID int) ([]models.PendaftaranDokumen, error) {
	rows, err := r.db.Query(ctx,
		`SELECT id_dokumen, jenis, nama_file, ukuran_byte, mime_type, status, path_minio
		 FROM dokumen d
		 WHERE d.id_pendaftaran = $1
		    OR (d.id_individu = (
				SELECT id_individu FROM pendaftaran_anggota WHERE id_pendaftaran = $1
			) AND d.status_aktif = TRUE)
		 ORDER BY d.created_at DESC, d.id_dokumen DESC`,
		applicationID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	documents := make([]models.PendaftaranDokumen, 0)
	for rows.Next() {
		var document models.PendaftaranDokumen
		if err := rows.Scan(
			&document.IDDokumen, &document.Jenis, &document.NamaFile,
			&document.UkuranByte, &document.MIMEType, &document.Status, &document.PathMinIO,
		); err != nil {
			return nil, err
		}
		documents = append(documents, document)
	}
	return documents, rows.Err()
}

func (r *PendaftaranRepository) DocumentsForApplicationDeletion(ctx context.Context, applicationID int) ([]models.PendaftaranDokumen, error) {
	rows, err := r.db.Query(ctx,
		`SELECT id_dokumen, jenis, nama_file, ukuran_byte, mime_type, status, path_minio
		 FROM dokumen
		 WHERE id_pendaftaran = $1
		 ORDER BY created_at DESC, id_dokumen DESC`,
		applicationID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	documents := make([]models.PendaftaranDokumen, 0)
	for rows.Next() {
		var document models.PendaftaranDokumen
		if err := rows.Scan(
			&document.IDDokumen, &document.Jenis, &document.NamaFile,
			&document.UkuranByte, &document.MIMEType, &document.Status, &document.PathMinIO,
		); err != nil {
			return nil, err
		}
		documents = append(documents, document)
	}
	return documents, rows.Err()
}

func (r *PendaftaranRepository) IsOwner(ctx context.Context, applicationID, userID int) (bool, error) {
	var isOwner bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS (
			SELECT 1
			FROM pendaftaran_anggota p
			JOIN users u ON u.id_individu = p.id_individu
			WHERE p.id_pendaftaran = $1 AND u.id_user = $2
		)`,
		applicationID, userID,
	).Scan(&isOwner)
	return isOwner, err
}

func (r *PendaftaranRepository) Exists(ctx context.Context, applicationID int) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM pendaftaran_anggota WHERE id_pendaftaran = $1)`,
		applicationID,
	).Scan(&exists)
	return exists, err
}

func (r *PendaftaranRepository) FindForOwnerUpdate(ctx context.Context, id, userID int) (*LockedApplication, error) {
	return r.findForUpdate(ctx,
		`SELECT p.id_pendaftaran, p.id_individu, p.id_jenis_anggota,
		        p.no_pendaftaran, p.status, p.catatan_pengurus
		 FROM pendaftaran_anggota p
		 JOIN users u ON u.id_individu = p.id_individu
		 WHERE p.id_pendaftaran = $1 AND u.id_user = $2
		 FOR UPDATE OF p`,
		id, userID,
	)
}

func (r *PendaftaranRepository) FindByIDForUpdate(ctx context.Context, id int) (*LockedApplication, error) {
	return r.findForUpdate(ctx,
		`SELECT p.id_pendaftaran, p.id_individu, p.id_jenis_anggota,
		        p.no_pendaftaran, p.status, p.catatan_pengurus
		 FROM pendaftaran_anggota p
		 WHERE p.id_pendaftaran = $1
		 FOR UPDATE`,
		id,
	)
}

func (r *PendaftaranRepository) findForUpdate(ctx context.Context, query string, args ...any) (*LockedApplication, error) {
	var application LockedApplication
	err := r.db.QueryRow(ctx, query, args...).Scan(
		&application.ID, &application.IDIndividu, &application.IDJenisAnggota,
		&application.Nomor, &application.Status, &application.Catatan,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &application, nil
}

func (r *PendaftaranRepository) SetStatus(
	ctx context.Context,
	id int,
	expected, next string,
	reviewerID *int,
	note *string,
) error {
	tag, err := r.db.Exec(ctx,
		`UPDATE pendaftaran_anggota
		 SET status = $1,
		     tanggal_submit = CASE WHEN $1::varchar = 'Submitted' THEN NOW() ELSE tanggal_submit END,
		     tanggal_verifikasi = CASE WHEN $3::int IS NOT NULL THEN NOW() ELSE tanggal_verifikasi END,
		     diverifikasi_oleh = COALESCE($3, diverifikasi_oleh),
		     catatan_pengurus = COALESCE($4, catatan_pengurus),
		     updated_at = NOW()
		 WHERE id_pendaftaran = $5 AND status = $2`,
		next, expected, reviewerID, note, id,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *PendaftaranRepository) LockKoperasi(ctx context.Context, id int) error {
	var lockedID int
	err := r.db.QueryRow(ctx,
		`SELECT id_koperasi FROM koperasi WHERE id_koperasi = $1 FOR UPDATE`,
		id,
	).Scan(&lockedID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	return err
}

func (r *PendaftaranRepository) HasMember(ctx context.Context, idKoperasi, idIndividu int) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS (
			SELECT 1 FROM anggota WHERE id_koperasi = $1 AND id_individu = $2
		)`,
		idKoperasi, idIndividu,
	).Scan(&exists)
	return exists, err
}

func (r *PendaftaranRepository) NextMemberNumber(ctx context.Context, idKoperasi int) (string, error) {
	var next int64
	err := r.db.QueryRow(ctx,
		`SELECT COALESCE(MAX(substring(no_anggota FROM 3)::bigint), 0) + 1
		 FROM anggota
		 WHERE id_koperasi = $1 AND no_anggota ~ '^A-[0-9]+$'`,
		idKoperasi,
	).Scan(&next)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("A-%04d", next), nil
}

func (r *PendaftaranRepository) CreateMember(ctx context.Context, idKoperasi int, application *LockedApplication, memberTypeID int, number string) (int, error) {
	var id int
	err := r.db.QueryRow(ctx,
		`INSERT INTO anggota (
			id_koperasi, id_individu, id_jenis_anggota, no_anggota,
			tanggal_masuk, status_keanggotaan
		) VALUES ($1,$2,$3,$4,CURRENT_DATE,'Aktif')
		RETURNING id_anggota`,
		idKoperasi, application.IDIndividu, memberTypeID, number,
	).Scan(&id)
	return id, err
}

func (r *PendaftaranRepository) SetApproved(ctx context.Context, applicationID, memberID, reviewerID int) error {
	tag, err := r.db.Exec(ctx,
		`UPDATE pendaftaran_anggota
		 SET status = 'Approved', id_anggota = $1, diverifikasi_oleh = $2,
		     tanggal_verifikasi = NOW(), updated_at = NOW()
		 WHERE id_pendaftaran = $3 AND status = 'In_Review'`,
		memberID, reviewerID, applicationID,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *PendaftaranRepository) ApplicantContact(ctx context.Context, idIndividu int) (*string, string, error) {
	var email *string
	var name string
	err := r.db.QueryRow(ctx,
		`SELECT u.email, concat_ws(' ', i.nama_depan, i.nama_belakang)
		 FROM users u JOIN individu i ON i.id_individu = u.id_individu
		 WHERE i.id_individu = $1`,
		idIndividu,
	).Scan(&email, &name)
	return email, name, err
}

func (r *PendaftaranRepository) Delete(ctx context.Context, applicationID int) error {
	tag, err := r.db.Exec(ctx,
		`DELETE FROM pendaftaran_anggota WHERE id_pendaftaran = $1`,
		applicationID,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *PendaftaranRepository) History(ctx context.Context, applicationID int) ([]models.PendaftaranAuditItem, error) {
	rows, err := r.db.Query(ctx,
		`SELECT id_log, id_user, aksi, data_lama, data_baru, status, keterangan, timestamp
		 FROM audit_log
		 WHERE entitas = 'pendaftaran_anggota' AND id_entitas = $1
		 ORDER BY timestamp DESC, id_log DESC`,
		fmt.Sprint(applicationID),
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]models.PendaftaranAuditItem, 0)
	for rows.Next() {
		var item models.PendaftaranAuditItem
		if err := rows.Scan(
			&item.IDLog, &item.UserID, &item.Aksi, &item.DataLama,
			&item.DataBaru, &item.Status, &item.Keterangan, &item.Timestamp,
		); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func IsUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}
