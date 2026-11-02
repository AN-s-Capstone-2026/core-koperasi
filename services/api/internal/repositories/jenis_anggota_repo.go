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
