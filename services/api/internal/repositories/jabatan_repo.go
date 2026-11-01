package repositories

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type JabatanRepository struct {
	db Querier
}

func NewJabatanRepository(db *pgxpool.Pool) *JabatanRepository {
	return &JabatanRepository{db: db}
}

// ============================================================
// DTOs
// ============================================================

type JabatanAktifDTO struct {
	IDJabatan      int     `json:"id_jabatan"`
	NamaJabatan    string  `json:"nama_jabatan"`
	PeriodeMulai   string  `json:"periode_mulai"`
	PeriodeSelesai *string `json:"periode_selesai"`
	Status         string  `json:"status"`
}

type JabatanDTO struct {
	IDJabatan     int     `json:"id_jabatan"`
	NamaJabatan   string  `json:"nama_jabatan"`
	Tingkat       int     `json:"tingkat"`
	Deskripsi     *string `json:"deskripsi"`
}

type StrukturalDTO struct {
	IDJabatan   int    `json:"id_jabatan"`
	NamaJabatan string `json:"nama_jabatan"`
	Urutan      *int   `json:"urutan"`
	Status      string `json:"status"`
}

// ============================================================
// Query Existing (T-806)
// ============================================================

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

// ============================================================
// T-901: GET /jabatan
// ============================================================

// ListAll — list semua jabatan (katalog global), urut by tingkat.
func (r *JabatanRepository) ListAll(ctx context.Context) ([]JabatanDTO, error) {
	q := `SELECT id_jabatan, nama_jabatan, tingkat, deskripsi
	      FROM jabatan ORDER BY tingkat ASC, id_jabatan ASC`

	rows, err := r.db.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []JabatanDTO{}
	for rows.Next() {
		var j JabatanDTO
		if err := rows.Scan(&j.IDJabatan, &j.NamaJabatan, &j.Tingkat, &j.Deskripsi); err != nil {
			return nil, err
		}
		result = append(result, j)
	}
	return result, rows.Err()
}

// ============================================================
// T-902: GET /struktural
// ============================================================

// ListStruktural — list jabatan yang diaktifkan di koperasi.
// idKoperasi di-hardcode 1 karena sistem single koperasi, tapi tetap parameter
// untuk future-proof.
func (r *JabatanRepository) ListStruktural(ctx context.Context, idKoperasi int) ([]StrukturalDTO, error) {
	q := `SELECT j.id_jabatan, j.nama_jabatan, s.urutan, s.status
	      FROM struktural s
	      JOIN jabatan j ON j.id_jabatan = s.id_jabatan
	      WHERE s.id_koperasi = $1
	      ORDER BY s.urutan ASC, j.tingkat ASC`

	rows, err := r.db.Query(ctx, q, idKoperasi)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []StrukturalDTO{}
	for rows.Next() {
		var s StrukturalDTO
		if err := rows.Scan(&s.IDJabatan, &s.NamaJabatan, &s.Urutan, &s.Status); err != nil {
			return nil, err
		}
		result = append(result, s)
	}
	return result, rows.Err()
}

// ============================================================
// T-903, T-904, T-905 — Struktural CRUD
// ============================================================

// FindJabatanByID — cek jabatan ada di katalog.
func (r *JabatanRepository) FindJabatanByID(ctx context.Context, idJabatan int) (*JabatanDTO, error) {
	q := `SELECT id_jabatan, nama_jabatan, tingkat, deskripsi FROM jabatan WHERE id_jabatan = $1`
	var j JabatanDTO
	err := r.db.QueryRow(ctx, q, idJabatan).Scan(&j.IDJabatan, &j.NamaJabatan, &j.Tingkat, &j.Deskripsi)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &j, nil
}

// FindStruktural — cek jabatan aktif di struktural.
func (r *JabatanRepository) FindStruktural(ctx context.Context, idKoperasi, idJabatan int) (*StrukturalDTO, error) {
	q := `SELECT j.id_jabatan, j.nama_jabatan, s.urutan, s.status
	      FROM struktural s
	      JOIN jabatan j ON j.id_jabatan = s.id_jabatan
	      WHERE s.id_koperasi = $1 AND s.id_jabatan = $2`
	var s StrukturalDTO
	err := r.db.QueryRow(ctx, q, idKoperasi, idJabatan).Scan(&s.IDJabatan, &s.NamaJabatan, &s.Urutan, &s.Status)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &s, nil
}

// CountActiveMembers — hitung pemegang jabatan aktif.
func (r *JabatanRepository) CountActiveMembers(ctx context.Context, idJabatan int) (int, error) {
	q := `SELECT COUNT(*) FROM jabatan_anggota
	      WHERE id_jabatan = $1 AND status = 'Aktif'
	        AND CURRENT_DATE BETWEEN periode_mulai
	            AND COALESCE(periode_selesai, '9999-12-31')`
	var count int
	err := r.db.QueryRow(ctx, q, idJabatan).Scan(&count)
	return count, err
}

// CreateStruktural — INSERT struktural baru.
func (r *JabatanRepository) CreateStruktural(ctx context.Context, idKoperasi, idJabatan int, urutan *int) error {
	q := `INSERT INTO struktural (id_koperasi, id_jabatan, urutan, status)
	      VALUES ($1, $2, $3, 'Aktif')`
	_, err := r.db.Exec(ctx, q, idKoperasi, idJabatan, urutan)
	return err
}

// UpdateStruktural — UPDATE urutan & status.
func (r *JabatanRepository) UpdateStruktural(ctx context.Context, idKoperasi, idJabatan int, urutan *int, status string) error {
	q := `UPDATE struktural SET urutan = COALESCE($1, urutan), status = $2
	      WHERE id_koperasi = $3 AND id_jabatan = $4`
	_, err := r.db.Exec(ctx, q, urutan, status, idKoperasi, idJabatan)
	return err
}

// DeleteStruktural — HAPUS dari struktural.
func (r *JabatanRepository) DeleteStruktural(ctx context.Context, idKoperasi, idJabatan int) error {
	q := `DELETE FROM struktural WHERE id_koperasi = $1 AND id_jabatan = $2`
	_, err := r.db.Exec(ctx, q, idKoperasi, idJabatan)
	return err
}
