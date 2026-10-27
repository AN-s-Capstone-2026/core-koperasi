package repositories

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type KoperasiRepository struct {
	db Querier
}

func NewKoperasiRepository(db *pgxpool.Pool) *KoperasiRepository {
	return &KoperasiRepository{db: db}
}

// KoperasiPublic — data koperasi yang aman ditampilkan publik.
type KoperasiPublic struct {
	ID                  int     `json:"id_koperasi"`
	NamaKoperasi        string  `json:"nama_koperasi"`
	Bentuk              string  `json:"bentuk"`
	Jenis               string  `json:"jenis"`
	NomorIndukKoperasi  string  `json:"nomor_induk_koperasi"`
	NoBadanHukum        string  `json:"no_badan_hukum"`
	TanggalPendirian    string  `json:"tanggal_pendirian"`
	Kota                string  `json:"kota"`
	Kecamatan           string  `json:"kecamatan"`
	Desa                string  `json:"desa"`
	RTRW                string  `json:"rt_rw"`
	NomorTelpon         string  `json:"nomor_telpon"`
	Email               string  `json:"email"`
	Status              string  `json:"status"`
}

func (r *KoperasiRepository) FindPublic(ctx context.Context) (*KoperasiPublic, error) {
	q := `SELECT id_koperasi, nama_koperasi, bentuk, jenis, nomor_induk_koperasi,
	             no_badan_hukum, TO_CHAR(tanggal_pendirian, 'YYYY-MM-DD'),
	             kota, kecamatan, desa, rt_rw, nomor_telpon, email, status
	      FROM koperasi LIMIT 1`

	var k KoperasiPublic
	err := r.db.QueryRow(ctx, q).Scan(
		&k.ID, &k.NamaKoperasi, &k.Bentuk, &k.Jenis, &k.NomorIndukKoperasi,
		&k.NoBadanHukum, &k.TanggalPendirian,
		&k.Kota, &k.Kecamatan, &k.Desa, &k.RTRW, &k.NomorTelpon, &k.Email, &k.Status,
	)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &k, nil
}
