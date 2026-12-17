package repositories

import (
	"context"
	"database/sql"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

type IndividuRepository struct {
	db Querier
}

func NewIndividuRepository(db *pgxpool.Pool) *IndividuRepository {
	return &IndividuRepository{db: db}
}

func (r *IndividuRepository) WithTx(tx pgx.Tx) *IndividuRepository {
	return &IndividuRepository{db: tx}
}

const individuCols = `id_individu, nama_depan, nama_belakang, kota, kecamatan, desa, rt_rw,
	nik, tempat_lahir, tanggal_lahir, jenis_kelamin, status_hidup, created_at, updated_at`


func scanIndividu(row pgx.Row) (*models.Individu, error) {
	var i models.Individu
	var kota, kecamatan, desa, rtrw, tempatLahir, jenisKelamin sql.NullString
	var tanggalLahir sql.NullTime
	err := row.Scan(
		&i.ID, &i.NamaDepan, &i.NamaBelakang, &kota, &kecamatan, &desa,
		&rtrw, &i.NIK, &tempatLahir, &tanggalLahir, &jenisKelamin,
		&i.StatusHidup, &i.CreatedAt, &i.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	i.Kota = kota.String
	i.Kecamatan = kecamatan.String
	i.Desa = desa.String
	i.RTRW = rtrw.String
	i.TempatLahir = tempatLahir.String
	if tanggalLahir.Valid {
		i.TanggalLahir = tanggalLahir.Time
	}
	i.JenisKelamin = jenisKelamin.String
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

// FindTelepon — ambil semua nomor telepon individu.
func (r *IndividuRepository) FindTelepon(ctx context.Context, idIndividu int) ([]string, error) {
	rows, err := r.db.Query(ctx,
		`SELECT no_telepon FROM individu_telepon
		 WHERE id_individu = $1
		 ORDER BY no_telepon`, idIndividu)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []string
	for rows.Next() {
		var no string
		if err := rows.Scan(&no); err != nil {
			return nil, err
		}
		result = append(result, no)
	}
	return result, rows.Err()
}

// ReplaceTelepon — hapus semua no telepon lama, ganti dengan yang baru.
func (r *IndividuRepository) ReplaceTelepon(ctx context.Context, idIndividu int, telepons []string) error {
	// 1. Hapus semua no telepon lama
	if _, err := r.db.Exec(ctx,
		`DELETE FROM individu_telepon WHERE id_individu = $1`, idIndividu); err != nil {
		return err
	}

	// 2. Insert no telepon baru
	for _, no := range telepons {
		if _, err := r.db.Exec(ctx,
			`INSERT INTO individu_telepon (id_individu, no_telepon) VALUES ($1, $2)`,
			idIndividu, no); err != nil {
			return err
		}
	}
	return nil
}
