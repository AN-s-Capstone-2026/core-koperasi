package repositories

import (
	"context"
	"fmt"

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
	IDJabatan   int     `json:"id_jabatan"`
	NamaJabatan string  `json:"nama_jabatan"`
	Tingkat     int     `json:"tingkat"`
	Deskripsi   *string `json:"deskripsi"`
	Kategori    string  `json:"kategori"`
}

type StrukturalDTO struct {
	IDJabatan   int    `json:"id_jabatan"`
	NamaJabatan string `json:"nama_jabatan"`
	Urutan      *int   `json:"urutan"`
	Status      string `json:"status"`
	Kategori    string `json:"kategori"`
}

func (r *JabatanRepository) WithTx(tx pgx.Tx) *JabatanRepository {
	return &JabatanRepository{db: tx}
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
	q := `SELECT id_jabatan, nama_jabatan, tingkat, deskripsi,
	             CASE WHEN lower(nama_jabatan) LIKE '%pengawas%' THEN 'Pengawas' ELSE 'Pengurus' END
	      FROM jabatan ORDER BY tingkat ASC, id_jabatan ASC`

	rows, err := r.db.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []JabatanDTO{}
	for rows.Next() {
		var j JabatanDTO
		if err := rows.Scan(&j.IDJabatan, &j.NamaJabatan, &j.Tingkat, &j.Deskripsi, &j.Kategori); err != nil {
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
	q := `SELECT j.id_jabatan, j.nama_jabatan, s.urutan, s.status,
	             CASE WHEN lower(j.nama_jabatan) LIKE '%pengawas%' THEN 'Pengawas' ELSE 'Pengurus' END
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
		if err := rows.Scan(&s.IDJabatan, &s.NamaJabatan, &s.Urutan, &s.Status, &s.Kategori); err != nil {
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

// ============================================================
// T-906, T-907 — Jabatan Anggota Read
// ============================================================

type JabatanAnggotaDTO struct {
	IDAnggota        int     `json:"id_anggota"`
	IDJabatan        int     `json:"id_jabatan"`
	NamaJabatan      string  `json:"nama_jabatan"`
	NamaLengkap      string  `json:"nama_lengkap"`
	PeriodeMulai     string  `json:"periode_mulai"`
	PeriodeSelesai   *string `json:"periode_selesai"`
	NoSK             string  `json:"no_sk"`
	Status           string  `json:"status"`
	StatusRatifikasi *string `json:"status_ratifikasi"`
}

type ListJabatanAnggotaFilter struct {
	Status    string // optional
	IDJabatan int    // optional (0 = no filter)
	Page      int
	Limit     int
}

// ListJabatanAnggota — list semua jabatan anggota dengan filter & pagination.
func (r *JabatanRepository) ListJabatanAnggota(ctx context.Context, f ListJabatanAnggotaFilter) ([]JabatanAnggotaDTO, int, error) {
	// Build WHERE clause secara dinamis
	where := " WHERE 1=1 "
	args := []any{}
	argIdx := 1

	if f.Status != "" {
		where += fmt.Sprintf(" AND ja.status = $%d ", argIdx)
		args = append(args, f.Status)
		argIdx++
	}
	if f.IDJabatan > 0 {
		where += fmt.Sprintf(" AND ja.id_jabatan = $%d ", argIdx)
		args = append(args, f.IDJabatan)
		argIdx++
	}

	// Count total
	countQ := `SELECT COUNT(*) FROM jabatan_anggota ja` + where
	var total int
	if err := r.db.QueryRow(ctx, countQ, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	// Query data
	dataQ := `
	SELECT ja.id_anggota, ja.id_jabatan, j.nama_jabatan,
	       TRIM(CONCAT(i.nama_depan, ' ', COALESCE(i.nama_belakang, ''))) AS nama_lengkap,
	       TO_CHAR(ja.periode_mulai, 'YYYY-MM-DD') AS periode_mulai,
	       TO_CHAR(ja.periode_selesai, 'YYYY-MM-DD') AS periode_selesai,
	       ja.no_sk, ja.status,
	       (SELECT k.status FROM keputusan k
	        WHERE k.entitas = 'jabatan_anggota' AND k.id_entitas = ja.id_anggota
	        ORDER BY k.created_at DESC LIMIT 1) AS status_ratifikasi
	FROM jabatan_anggota ja
	JOIN jabatan j ON j.id_jabatan = ja.id_jabatan
	JOIN anggota a ON a.id_anggota = ja.id_anggota
	JOIN individu i ON i.id_individu = a.id_individu
	` + where + `
	ORDER BY ja.periode_mulai DESC, ja.id_anggota ASC
	LIMIT $` + fmt.Sprintf("%d", argIdx) + ` OFFSET $` + fmt.Sprintf("%d", argIdx+1)

	args = append(args, f.Limit, (f.Page-1)*f.Limit)

	rows, err := r.db.Query(ctx, dataQ, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	result := []JabatanAnggotaDTO{}
	for rows.Next() {
		var j JabatanAnggotaDTO
		if err := rows.Scan(
			&j.IDAnggota, &j.IDJabatan, &j.NamaJabatan, &j.NamaLengkap,
			&j.PeriodeMulai, &j.PeriodeSelesai, &j.NoSK, &j.Status, &j.StatusRatifikasi,
		); err != nil {
			return nil, 0, err
		}
		result = append(result, j)
	}
	return result, total, rows.Err()
}

// FindJabatanAnggota — detail 1 baris jabatan anggota.
func (r *JabatanRepository) FindJabatanAnggota(ctx context.Context, idAnggota, idJabatan int) (*JabatanAnggotaDTO, error) {
	q := `
	SELECT ja.id_anggota, ja.id_jabatan, j.nama_jabatan,
	       TRIM(CONCAT(i.nama_depan, ' ', COALESCE(i.nama_belakang, ''))) AS nama_lengkap,
	       TO_CHAR(ja.periode_mulai, 'YYYY-MM-DD') AS periode_mulai,
	       TO_CHAR(ja.periode_selesai, 'YYYY-MM-DD') AS periode_selesai,
	       ja.no_sk, ja.status,
	       (SELECT k.status FROM keputusan k
	        WHERE k.entitas = 'jabatan_anggota' AND k.id_entitas = ja.id_anggota
	        ORDER BY k.created_at DESC LIMIT 1) AS status_ratifikasi
	FROM jabatan_anggota ja
	JOIN jabatan j ON j.id_jabatan = ja.id_jabatan
	JOIN anggota a ON a.id_anggota = ja.id_anggota
	JOIN individu i ON i.id_individu = a.id_individu
	WHERE ja.id_anggota = $1 AND ja.id_jabatan = $2`

	var j JabatanAnggotaDTO
	err := r.db.QueryRow(ctx, q, idAnggota, idJabatan).Scan(
		&j.IDAnggota, &j.IDJabatan, &j.NamaJabatan, &j.NamaLengkap,
		&j.PeriodeMulai, &j.PeriodeSelesai, &j.NoSK, &j.Status, &j.StatusRatifikasi,
	)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &j, nil
}

// ============================================================
// T-908, T-909, T-910 — Jabatan Anggota Mutation
// ============================================================

type AnggotaSimple struct {
	IDAnggota         int
	IDIndividu        int
	IDUser            *int // nullable (kalau user belum link ke individu)
	StatusKeanggotaan string
}

// FindAnggotaByID — ambil data minimal anggota + user ID.
func (r *JabatanRepository) FindAnggotaByID(ctx context.Context, idAnggota int) (*AnggotaSimple, error) {
	q := `SELECT a.id_anggota, a.id_individu, a.status_keanggotaan, u.id_user
	      FROM anggota a
	      LEFT JOIN users u ON u.id_individu = a.id_individu
	      WHERE a.id_anggota = $1`
	var a AnggotaSimple
	err := r.db.QueryRow(ctx, q, idAnggota).Scan(&a.IDAnggota, &a.IDIndividu, &a.StatusKeanggotaan, &a.IDUser)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &a, nil
}

// CheckActiveJabatan — cek apakah anggota sudah pegang jabatan aktif yang sama.
func (r *JabatanRepository) CheckActiveJabatan(ctx context.Context, idAnggota, idJabatan int) (bool, error) {
	q := `SELECT EXISTS(
		SELECT 1 FROM jabatan_anggota
		WHERE id_anggota = $1 AND id_jabatan = $2
	)`
	var exists bool
	err := r.db.QueryRow(ctx, q, idAnggota, idJabatan).Scan(&exists)
	return exists, err
}

// CreateJabatanAnggota — INSERT dalam transaksi.
func (r *JabatanRepository) CreateJabatanAnggota(ctx context.Context, q Querier, idAnggota, idJabatan int, periodeMulai string, periodeSelesai *string, noSK, tanggalSK, status string) error {
	q2 := `INSERT INTO jabatan_anggota
	       (id_anggota, id_jabatan, periode_mulai, periode_selesai, no_sk, tanggal_sk, status)
	       VALUES ($1,$2,$3,$4,$5,$6,$7)`
	_, err := q.Exec(ctx, q2, idAnggota, idJabatan, periodeMulai, periodeSelesai, noSK, tanggalSK, status)
	return err
}

// UpdateJabatanAnggota — UPDATE partial dalam transaksi.
func (r *JabatanRepository) UpdateJabatanAnggota(ctx context.Context, q Querier, idAnggota, idJabatan int, periodeMulai, periodeSelesai, noSK, tanggalSK, status *string) error {
	q2 := `UPDATE jabatan_anggota SET
	       periode_mulai = COALESCE($1, periode_mulai),
	       periode_selesai = COALESCE($2, periode_selesai),
	       no_sk = COALESCE($3, no_sk),
	       tanggal_sk = COALESCE($4, tanggal_sk),
	       status = COALESCE($5, status),
	       updated_at = NOW()
	       WHERE id_anggota = $6 AND id_jabatan = $7`
	_, err := q.Exec(ctx, q2, periodeMulai, periodeSelesai, noSK, tanggalSK, status, idAnggota, idJabatan)
	return err
}

// SoftDeleteJabatanAnggota — set status='Dibatalkan', periode_selesai=CURRENT_DATE.
func (r *JabatanRepository) SoftDeleteJabatanAnggota(ctx context.Context, q Querier, idAnggota, idJabatan int) error {
	q2 := `UPDATE jabatan_anggota
	       SET status = 'Dibatalkan', periode_selesai = CURRENT_DATE, updated_at = NOW()
	       WHERE id_anggota = $1 AND id_jabatan = $2`
	_, err := q.Exec(ctx, q2, idAnggota, idJabatan)
	return err
}
