package repositories

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
)

type JabatanRepository struct {
	db Querier
}

func NewJabatanRepository(db *pgxpool.Pool) *JabatanRepository {
	return &JabatanRepository{db: db}
}

// JabatanAktifDTO — jabatan aktif user (untuk response /me).
type JabatanAktifDTO struct {
	IDJabatan      int     `json:"id_jabatan"`
	NamaJabatan    string  `json:"nama_jabatan"`
	PeriodeMulai   string  `json:"periode_mulai"`
	PeriodeSelesai *string `json:"periode_selesai"`
	Status         string  `json:"status"`
}

// ListActiveByIndividu — ambil semua jabatan aktif milik individu.
func (r *JabatanRepository) ListActiveByIndividu(ctx context.Context, idIndividu int) ([]JabatanAktifDTO, error) {
	q := `SELECT j.id_jabatan, j.nama_jabatan,
	             TO_CHAR(ja.periode_mulai, 'YYYY-MM-DD') AS periode_mulai,
	             TO_CHAR(ja.periode_selesai, 'YYYY-MM-DD') AS periode_selesai,
	             ja.status
	      FROM jabatan_anggota ja
	      JOIN anggota a ON a.id_anggota = ja.id_anggota
	      JOIN jabatan j ON j.id_jabatan = ja.id_jabatan
	      WHERE a.id_individu = $1
	        AND ja.status = 'Aktif'
	        AND CURRENT_DATE BETWEEN ja.periode_mulai
	            AND COALESCE(ja.periode_selesai, '9999-12-31')
	      ORDER BY j.tingkat ASC`

	rows, err := r.db.Query(ctx, q, idIndividu)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []JabatanAktifDTO{}
	for rows.Next() {
		var j JabatanAktifDTO
		if err := rows.Scan(&j.IDJabatan, &j.NamaJabatan, &j.PeriodeMulai, &j.PeriodeSelesai, &j.Status); err != nil {
			return nil, err
		}
		result = append(result, j)
	}
	return result, rows.Err()
}
