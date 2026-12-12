package repositories

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type HakAksesRepository struct {
	db Querier
}

func NewHakAksesRepository(db *pgxpool.Pool) *HakAksesRepository {
	return &HakAksesRepository{db: db}
}

type PermissionFullDTO struct {
	KodePermission string `json:"kode_permission"`
	Modul          string `json:"modul"`
	Aksi           string `json:"aksi"`
	Deskripsi      string `json:"deskripsi"`
}

type HakAksesJabatanDTO struct {
	IDKoperasi        int    `json:"id_koperasi"`
	IDJabatan         int    `json:"id_jabatan"`
	NamaJabatan       string `json:"nama_jabatan"`
	KodePermission    string `json:"kode_permission"`
	Modul             string `json:"modul"`
	Aksi              string `json:"aksi"`
	Deskripsi         string `json:"deskripsi"`
	TanggalDitetapkan string `json:"tanggal_ditetapkan"`
}

type HakAksesPengelolaDTO struct {
	IDKaryawan        int    `json:"id_karyawan"`
	NIP               string `json:"nip"`
	Nama              string `json:"nama"`
	KodePermission    string `json:"kode_permission"`
	Modul             string `json:"modul"`
	Aksi              string `json:"aksi"`
	Deskripsi         string `json:"deskripsi"`
	TanggalDitetapkan string `json:"tanggal_ditetapkan"`
}

func (r *HakAksesRepository) ListPengelolaPermission(ctx context.Context, idKaryawan int) ([]HakAksesPengelolaDTO, error) {
	rows, err := r.db.Query(ctx, `
		SELECT p.id_karyawan, p.nip, TRIM(CONCAT_WS(' ', i.nama_depan, i.nama_belakang)),
		       h.kode_permission, pm.modul, pm.aksi, pm.deskripsi,
		       TO_CHAR(h.tanggal_ditetapkan, 'YYYY-MM-DD')
		FROM hak_akses_pengelola h
		JOIN pengelola p ON p.id_karyawan=h.id_karyawan
		JOIN individu i ON i.id_individu=p.id_individu
		JOIN permission pm ON pm.kode_permission=h.kode_permission
		WHERE ($1=0 OR h.id_karyawan=$1)
		ORDER BY p.id_karyawan, pm.modul, pm.aksi`, idKaryawan)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]HakAksesPengelolaDTO, 0)
	for rows.Next() {
		var item HakAksesPengelolaDTO
		if err := rows.Scan(&item.IDKaryawan, &item.NIP, &item.Nama, &item.KodePermission,
			&item.Modul, &item.Aksi, &item.Deskripsi, &item.TanggalDitetapkan); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (r *HakAksesRepository) ActivePengelolaExists(ctx context.Context, idKaryawan int) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM pengelola WHERE id_karyawan=$1 AND status='Aktif')`, idKaryawan).Scan(&exists)
	return exists, err
}

func (r *HakAksesRepository) UserIDByPengelola(ctx context.Context, idKaryawan int) (int, error) {
	var userID int
	err := r.db.QueryRow(ctx, `
		SELECT u.id_user FROM pengelola p
		JOIN users u ON u.id_individu=p.id_individu
		WHERE p.id_karyawan=$1 LIMIT 1`, idKaryawan).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	return userID, err
}

func (r *HakAksesRepository) HasPengelolaPermission(ctx context.Context, idKaryawan int, code string) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM hak_akses_pengelola WHERE id_karyawan=$1 AND kode_permission=$2)`, idKaryawan, code).Scan(&exists)
	return exists, err
}

func (r *HakAksesRepository) AssignPengelolaPermission(ctx context.Context, idKaryawan, userID int, code string) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO hak_akses_pengelola (id_karyawan, kode_permission, ditetapkan_oleh, tanggal_ditetapkan)
		VALUES ($1,$2,$3,CURRENT_DATE)`, idKaryawan, code, userID)
	return err
}

func (r *HakAksesRepository) RevokePengelolaPermission(ctx context.Context, idKaryawan int, code string) (bool, error) {
	tag, err := r.db.Exec(ctx, `DELETE FROM hak_akses_pengelola WHERE id_karyawan=$1 AND kode_permission=$2`, idKaryawan, code)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// ============================================================
// T-919: GET /permissions (katalog)
// ============================================================

func (r *HakAksesRepository) ListAllPermissions(ctx context.Context) ([]PermissionFullDTO, error) {
	q := `SELECT kode_permission, modul, aksi, deskripsi
	      FROM permission ORDER BY modul, aksi`

	rows, err := r.db.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []PermissionFullDTO{}
	for rows.Next() {
		var p PermissionFullDTO
		if err := rows.Scan(&p.KodePermission, &p.Modul, &p.Aksi, &p.Deskripsi); err != nil {
			return nil, err
		}
		result = append(result, p)
	}
	return result, rows.Err()
}

// ============================================================
// T-920: GET /hak-akses/jabatan
// ============================================================

// ListJabatanPermission — list permission per jabatan. idJabatan=0 → semua.
func (r *HakAksesRepository) ListJabatanPermission(ctx context.Context, idJabatan int) ([]HakAksesJabatanDTO, error) {
	q := `SELECT h.id_koperasi, h.id_jabatan, j.nama_jabatan,
	             h.kode_permission, p.modul, p.aksi, p.deskripsi,
	             TO_CHAR(h.tanggal_ditetapkan, 'YYYY-MM-DD')
	      FROM hak_akses_jabatan h
	      JOIN jabatan j ON j.id_jabatan = h.id_jabatan
	      JOIN permission p ON p.kode_permission = h.kode_permission
	      WHERE ($1 = 0 OR h.id_jabatan = $1)
	      ORDER BY h.id_jabatan, p.modul, p.aksi`

	rows, err := r.db.Query(ctx, q, idJabatan)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []HakAksesJabatanDTO{}
	for rows.Next() {
		var h HakAksesJabatanDTO
		if err := rows.Scan(&h.IDKoperasi, &h.IDJabatan, &h.NamaJabatan,
			&h.KodePermission, &h.Modul, &h.Aksi, &h.Deskripsi, &h.TanggalDitetapkan); err != nil {
			return nil, err
		}
		result = append(result, h)
	}
	return result, rows.Err()
}

// ============================================================
// T-921, T-922: Mutation
// ============================================================

// ExistsJabatanPermission — cek permission sudah di-assign ke jabatan.
func (r *HakAksesRepository) ExistsJabatanPermission(ctx context.Context, idKoperasi, idJabatan int, kode string) (bool, error) {
	q := `SELECT EXISTS(
		SELECT 1 FROM hak_akses_jabatan
		WHERE id_koperasi = $1 AND id_jabatan = $2 AND kode_permission = $3
		  AND id_unit_kerja IS NULL
	)`
	var exists bool
	err := r.db.QueryRow(ctx, q, idKoperasi, idJabatan, kode).Scan(&exists)
	return exists, err
}

// AssignJabatanPermission — INSERT hak akses jabatan (id_unit_kerja NULL = koperasi-wide).
func (r *HakAksesRepository) AssignJabatanPermission(ctx context.Context, idKoperasi, idJabatan int, kode string, ditetapkanOleh int) error {
	q := `INSERT INTO hak_akses_jabatan
	      (id_koperasi, id_jabatan, kode_permission, id_unit_kerja, ditetapkan_oleh, tanggal_ditetapkan)
	      VALUES ($1, $2, $3, NULL, $4, CURRENT_DATE)`
	_, err := r.db.Exec(ctx, q, idKoperasi, idJabatan, kode, ditetapkanOleh)
	return err
}

// RevokeJabatanPermission — DELETE hak akses jabatan.
func (r *HakAksesRepository) RevokeJabatanPermission(ctx context.Context, idKoperasi, idJabatan int, kode string) error {
	q := `DELETE FROM hak_akses_jabatan
	      WHERE id_koperasi = $1 AND id_jabatan = $2 AND kode_permission = $3
	        AND id_unit_kerja IS NULL`
	_, err := r.db.Exec(ctx, q, idKoperasi, idJabatan, kode)
	return err
}

// InvalidateCacheForJabatan — user IDs yang pegang jabatan ini (aktif).
func (r *HakAksesRepository) InvalidateCacheForJabatan(ctx context.Context, idJabatan int) ([]int, error) {
	q := `SELECT DISTINCT u.id_user
	      FROM jabatan_anggota ja
	      JOIN anggota a ON a.id_anggota = ja.id_anggota
	      JOIN users u ON u.id_individu = a.id_individu
	      WHERE ja.id_jabatan = $1
	        AND ja.status = 'Aktif'
	        AND CURRENT_DATE BETWEEN ja.periode_mulai
	            AND COALESCE(ja.periode_selesai, '9999-12-31')
	        AND u.id_user IS NOT NULL`

	rows, err := r.db.Query(ctx, q, idJabatan)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var ids []int
	for rows.Next() {
		var id int
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

// ExistsPermission — cek permission ada di katalog.
func (r *HakAksesRepository) ExistsPermission(ctx context.Context, kode string) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM permission WHERE kode_permission = $1)`, kode,
	).Scan(&exists)
	return exists, err
}

// ============================================================
// T-923, T-924, T-925 — Hak User Istimewa
// ============================================================

type HakUserIstimewaDTO struct {
	IDHak          int     `json:"id_hak"`
	IDUser         int     `json:"id_user"`
	Email          *string `json:"email"`
	NamaLengkap    string  `json:"nama_lengkap"`
	KodePermission string  `json:"kode_permission"`
	Modul          string  `json:"modul"`
	Aksi           string  `json:"aksi"`
	Deskripsi      string  `json:"deskripsi"`
	TanggalMulai   string  `json:"tanggal_mulai"`
	TanggalSelesai *string `json:"tanggal_selesai"`
	Jenis          string  `json:"jenis"`
	Alasan         string  `json:"alasan"`
	Status         string  `json:"status"`
	IDPemberi      int     `json:"id_pemberi"`
	EmailPemberi   *string `json:"email_pemberi"`
	CreatedAt      string  `json:"created_at"`
}

// ListHakUserIstimewa — list exception grants. idUser=0 → semua.
func (r *HakAksesRepository) ListHakUserIstimewa(ctx context.Context, idUser int) ([]HakUserIstimewaDTO, error) {
	q := `
	SELECT h.id_hak, h.id_user,
	       u.email, TRIM(CONCAT(i.nama_depan, ' ', COALESCE(i.nama_belakang, ''))) AS nama_lengkap,
	       h.kode_permission, p.modul, p.aksi, p.deskripsi,
	       TO_CHAR(h.tanggal_mulai, 'YYYY-MM-DD'),
	       TO_CHAR(h.tanggal_selesai, 'YYYY-MM-DD'),
	       h.jenis, h.alasan, h.status,
	       h.id_pemberi, pu.email AS email_pemberi,
	       TO_CHAR(h.created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
	FROM hak_user_istimewa h
	JOIN users u ON u.id_user = h.id_user
	LEFT JOIN individu i ON i.id_individu = u.id_individu
	JOIN permission p ON p.kode_permission = h.kode_permission
	JOIN users pu ON pu.id_user = h.id_pemberi
	WHERE ($1 = 0 OR h.id_user = $1)
	ORDER BY h.created_at DESC`

	rows, err := r.db.Query(ctx, q, idUser)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []HakUserIstimewaDTO{}
	for rows.Next() {
		var h HakUserIstimewaDTO
		if err := rows.Scan(
			&h.IDHak, &h.IDUser, &h.Email, &h.NamaLengkap,
			&h.KodePermission, &h.Modul, &h.Aksi, &h.Deskripsi,
			&h.TanggalMulai, &h.TanggalSelesai, &h.Jenis, &h.Alasan, &h.Status,
			&h.IDPemberi, &h.EmailPemberi, &h.CreatedAt,
		); err != nil {
			return nil, err
		}
		result = append(result, h)
	}
	return result, rows.Err()
}

// FindHakUserIstimewa — ambil 1 baris by id.
func (r *HakAksesRepository) FindHakUserIstimewa(ctx context.Context, idHak int) (*HakUserIstimewaDTO, error) {
	q := `
	SELECT h.id_hak, h.id_user,
	       u.email, TRIM(CONCAT(i.nama_depan, ' ', COALESCE(i.nama_belakang, ''))) AS nama_lengkap,
	       h.kode_permission, p.modul, p.aksi, p.deskripsi,
	       TO_CHAR(h.tanggal_mulai, 'YYYY-MM-DD'),
	       TO_CHAR(h.tanggal_selesai, 'YYYY-MM-DD'),
	       h.jenis, h.alasan, h.status,
	       h.id_pemberi, pu.email AS email_pemberi,
	       TO_CHAR(h.created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
	FROM hak_user_istimewa h
	JOIN users u ON u.id_user = h.id_user
	LEFT JOIN individu i ON i.id_individu = u.id_individu
	JOIN permission p ON p.kode_permission = h.kode_permission
	JOIN users pu ON pu.id_user = h.id_pemberi
	WHERE h.id_hak = $1`

	var h HakUserIstimewaDTO
	err := r.db.QueryRow(ctx, q, idHak).Scan(
		&h.IDHak, &h.IDUser, &h.Email, &h.NamaLengkap,
		&h.KodePermission, &h.Modul, &h.Aksi, &h.Deskripsi,
		&h.TanggalMulai, &h.TanggalSelesai, &h.Jenis, &h.Alasan, &h.Status,
		&h.IDPemberi, &h.EmailPemberi, &h.CreatedAt,
	)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &h, nil
}

// InsertHakUserIstimewa — INSERT baru.
func (r *HakAksesRepository) InsertHakUserIstimewa(
	ctx context.Context,
	idUser, idPenerima, idPemberi int,
	kode, tanggalMulai string,
	tanggalSelesai *string,
	jenis, alasan string,
) (int, error) {
	q := `INSERT INTO hak_user_istimewa
	      (id_user, kode_permission, id_unit_kerja, tanggal_mulai, tanggal_selesai,
	       jenis, alasan, id_penerima, id_pemberi, status)
	      VALUES ($1, $2, NULL, $3, $4, $5, $6, $7, $8, 'Aktif')
	      RETURNING id_hak`

	var tanggalSelesaiArg any
	if tanggalSelesai != nil && *tanggalSelesai != "" {
		tanggalSelesaiArg = *tanggalSelesai
	}

	var id int
	err := r.db.QueryRow(ctx, q,
		idUser, kode, tanggalMulai, tanggalSelesaiArg,
		jenis, alasan, idPenerima, idPemberi,
	).Scan(&id)
	return id, err
}

// UpdateStatusHakUserIstimewa — update status (untuk revoke).
func (r *HakAksesRepository) UpdateStatusHakUserIstimewa(ctx context.Context, idHak int, status string) error {
	q := `UPDATE hak_user_istimewa SET status = $1 WHERE id_hak = $2`
	_, err := r.db.Exec(ctx, q, status, idHak)
	return err
}

// FindUserForException — validasi user ada & aktif.
func (r *HakAksesRepository) FindUserForException(ctx context.Context, idUser int) (email string, status string, err error) {
	q := `SELECT COALESCE(email, ''), status FROM users WHERE id_user = $1`
	err = r.db.QueryRow(ctx, q, idUser).Scan(&email, &status)
	if err != nil {
		if err == pgx.ErrNoRows {
			return "", "", ErrNotFound
		}
		return "", "", err
	}
	return email, status, nil
}
