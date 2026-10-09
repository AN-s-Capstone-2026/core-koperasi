package repositories

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

type IndividuRepository struct {
	db *pgxpool.Pool
}

func NewIndividuRepository(db *pgxpool.Pool) *IndividuRepository {
	return &IndividuRepository{db: db}
}

const individuCols = `id_individu, nama_depan, nama_belakang, kota, kecamatan, desa, rt_rw,
	nik, tempat_lahir, tanggal_lahir, jenis_kelamin, status_hidup, created_at, updated_at`

func scanIndividu(row pgx.Row) (*models.Individu, error) {
	var i models.Individu
	err := row.Scan(
		&i.ID, &i.NamaDepan, &i.NamaBelakang, &i.Kota, &i.Kecamatan, &i.Desa,
		&i.RTRW, &i.NIK, &i.TempatLahir, &i.TanggalLahir, &i.JenisKelamin,
		&i.StatusHidup, &i.CreatedAt, &i.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &i, nil
}

func (r *IndividuRepository) Create(ctx context.Context, i *models.Individu) error {
	q := `INSERT INTO individu
	      (nama_depan, nama_belakang, kota, kecamatan, desa, rt_rw, nik,
	       tempat_lahir, tanggal_lahir, jenis_kelamin, status_hidup)
	      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
	      RETURNING id_individu, created_at, updated_at`

	return r.db.QueryRow(ctx, q,
		i.NamaDepan, i.NamaBelakang, i.Kota, i.Kecamatan, i.Desa, i.RTRW,
		i.NIK, i.TempatLahir, i.TanggalLahir, i.JenisKelamin, i.StatusHidup,
	).Scan(&i.ID, &i.CreatedAt, &i.UpdatedAt)
}

func (r *IndividuRepository) FindByID(ctx context.Context, id int) (*models.Individu, error) {
	q := `SELECT ` + individuCols + ` FROM individu WHERE id_individu = $1`
	return scanIndividu(r.db.QueryRow(ctx, q, id))
}

func (r *IndividuRepository) ExistsByNIK(ctx context.Context, nik string) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM individu WHERE nik = $1)`, nik,
	).Scan(&exists)
	return exists, err
}

func (r *IndividuRepository) Update(ctx context.Context, i *models.Individu) error {
	_, err := r.db.Exec(ctx,
		`UPDATE individu SET
			nama_depan = $1, nama_belakang = $2, kota = $3, kecamatan = $4,
			desa = $5, rt_rw = $6, tempat_lahir = $7, tanggal_lahir = $8,
			jenis_kelamin = $9, status_hidup = $10, updated_at = NOW()
		 WHERE id_individu = $11`,
		i.NamaDepan, i.NamaBelakang, i.Kota, i.Kecamatan, i.Desa, i.RTRW,
		i.TempatLahir, i.TanggalLahir, i.JenisKelamin, i.StatusHidup, i.ID)
	return err
}
