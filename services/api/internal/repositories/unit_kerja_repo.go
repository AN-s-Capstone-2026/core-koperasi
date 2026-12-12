package repositories

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
)

type UnitKerjaRepository struct {
	db Querier
}

func NewUnitKerjaRepository(db *pgxpool.Pool) *UnitKerjaRepository {
	return &UnitKerjaRepository{db: db}
}

type UnitKerjaDTO struct {
	IDUnitKerja int    `json:"id_unit_kerja"`
	NamaUnit    string `json:"nama_unit"`
	Jenis       string `json:"jenis"`
}

// ListActive — list unit aktif untuk dropdown.
func (r *UnitKerjaRepository) ListActive(ctx context.Context) ([]UnitKerjaDTO, error) {
	q := `SELECT id_unit_kerja, nama_unit, jenis
	      FROM unit_kerja
	      WHERE status = 'Aktif'
	      ORDER BY id_unit_kerja ASC`

	rows, err := r.db.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []UnitKerjaDTO{}
	for rows.Next() {
		var u UnitKerjaDTO
		if err := rows.Scan(&u.IDUnitKerja, &u.NamaUnit, &u.Jenis); err != nil {
			return nil, err
		}
		result = append(result, u)
	}
	return result, rows.Err()
}
