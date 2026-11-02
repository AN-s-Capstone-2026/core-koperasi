package repositories

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type JenisAnggotaRepository struct {
	db Querier
}

func NewJenisAnggotaRepository(db *pgxpool.Pool) *JenisAnggotaRepository {
	return &JenisAnggotaRepository{db: db}
}

func (r *JenisAnggotaRepository) WithTx(tx pgx.Tx) *JenisAnggotaRepository {
	return &JenisAnggotaRepository{db: tx}
}

type JenisAnggotaDTO struct {
	IDJenisAnggota int     `json:"id_jenis_anggota"`
	NamaJenis      string  `json:"nama_jenis"`
	Deskripsi      *string `json:"deskripsi"`
	Urutan         int     `json:"urutan"`
	Status         string  `json:"status"`
}

// ListActive — list jenis anggota aktif, urut by urutan.
func (r *JenisAnggotaRepository) ListActive(ctx context.Context) ([]JenisAnggotaDTO, error) {
	q := `SELECT id_jenis_anggota, nama_jenis, deskripsi, urutan, status
	      FROM jenis_anggota
	      WHERE status = 'Aktif'
	      ORDER BY urutan ASC, id_jenis_anggota ASC`

	rows, err := r.db.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []JenisAnggotaDTO{}
	for rows.Next() {
		var j JenisAnggotaDTO
		if err := rows.Scan(&j.IDJenisAnggota, &j.NamaJenis, &j.Deskripsi, &j.Urutan, &j.Status); err != nil {
			return nil, err
		}
		result = append(result, j)
	}
	return result, rows.Err()
}

// FindByID — detail jenis anggota + jumlah anggota.
func (r *JenisAnggotaRepository) FindByID(ctx context.Context, id int) (*JenisAnggotaDTO, int, error) {
	q := `SELECT j.id_jenis_anggota, j.nama_jenis, j.deskripsi, j.urutan, j.status,
	             (SELECT COUNT(*) FROM anggota a WHERE a.id_jenis_anggota = j.id_jenis_anggota) AS jumlah_anggota
	      FROM jenis_anggota j
	      WHERE j.id_jenis_anggota = $1`

	var j JenisAnggotaDTO
	var jumlah int
	err := r.db.QueryRow(ctx, q, id).Scan(
		&j.IDJenisAnggota, &j.NamaJenis, &j.Deskripsi, &j.Urutan, &j.Status, &jumlah,
	)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, 0, ErrNotFound
		}
		return nil, 0, err
	}
	return &j, jumlah, nil
}

// ExistsByNama — cek nama_jenis sudah ada (per koperasi).
// excludeID > 0 = skip ID ini (untuk update).
func (r *JenisAnggotaRepository) ExistsByNama(ctx context.Context, nama string, excludeID int) (bool, error) {
	var q string
	var args []any
	if excludeID > 0 {
		q = `SELECT EXISTS(SELECT 1 FROM jenis_anggota WHERE id_koperasi = 1 AND LOWER(nama_jenis) = LOWER($1) AND id_jenis_anggota != $2)`
		args = []any{nama, excludeID}
	} else {
		q = `SELECT EXISTS(SELECT 1 FROM jenis_anggota WHERE id_koperasi = 1 AND LOWER(nama_jenis) = LOWER($1))`
		args = []any{nama}
	}
	var exists bool
	err := r.db.QueryRow(ctx, q, args...).Scan(&exists)
	return exists, err
}

// CountActiveAnggota — hitung anggota aktif dengan jenis ini.
func (r *JenisAnggotaRepository) CountActiveAnggota(ctx context.Context, idJenis int) (int, error) {
	q := `SELECT COUNT(*) FROM anggota WHERE id_jenis_anggota = $1 AND status_keanggotaan = 'Aktif'`
	var count int
	err := r.db.QueryRow(ctx, q, idJenis).Scan(&count)
	return count, err
}

// Create — INSERT jenis anggota baru.
func (r *JenisAnggotaRepository) Create(ctx context.Context, nama string, deskripsi *string, urutan int) (int, error) {
	q := `INSERT INTO jenis_anggota (id_koperasi, nama_jenis, deskripsi, urutan, status)
	      VALUES (1, $1, $2, $3, 'Aktif')
	      RETURNING id_jenis_anggota`
	var id int
	err := r.db.QueryRow(ctx, q, nama, deskripsi, urutan).Scan(&id)
	return id, err
}

// Update — UPDATE partial.
func (r *JenisAnggotaRepository) Update(ctx context.Context, id int, nama, deskripsi *string, urutan *int, status *string) error {
	q := `UPDATE jenis_anggota SET
	      nama_jenis = COALESCE($1, nama_jenis),
	      deskripsi = COALESCE($2, deskripsi),
	      urutan = COALESCE($3, urutan),
	      status = COALESCE($4, status),
	      updated_at = NOW()
	      WHERE id_jenis_anggota = $5`
	_, err := r.db.Exec(ctx, q, nama, deskripsi, urutan, status, id)
	return err
}

// SoftDelete — set status='Nonaktif'.
func (r *JenisAnggotaRepository) SoftDelete(ctx context.Context, id int) error {
	q := `UPDATE jenis_anggota SET status = 'Nonaktif', updated_at = NOW() WHERE id_jenis_anggota = $1`
	_, err := r.db.Exec(ctx, q, id)
	return err
}
