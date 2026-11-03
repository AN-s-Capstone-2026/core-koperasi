package repositories

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

type PengelolaRepository struct {
	db Querier
}

func NewPengelolaRepository(db *pgxpool.Pool) *PengelolaRepository {
	return &PengelolaRepository{db: db}
}

func (r *PengelolaRepository) WithTx(tx pgx.Tx) *PengelolaRepository {
	return &PengelolaRepository{db: tx}
}

type PengelolaListFilter struct {
	Status      *string
	IDUnitKerja *int
	Limit       int
	Offset      int
}

func (r *PengelolaRepository) FindActiveKoperasiID(ctx context.Context) (int, error) {
	var id int
	err := r.db.QueryRow(ctx,
		`SELECT id_koperasi FROM koperasi WHERE status = 'Aktif' ORDER BY id_koperasi LIMIT 1`,
	).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	return id, err
}

func (r *PengelolaRepository) List(
	ctx context.Context,
	idKoperasi int,
	filter PengelolaListFilter,
) ([]models.PengelolaListItem, int, error) {
	const where = ` FROM pengelola p
		LEFT JOIN individu i ON i.id_individu = p.id_individu
		LEFT JOIN unit_kerja u ON u.id_unit_kerja = p.id_unit_kerja
		WHERE p.id_koperasi = $1
		  AND ($2::varchar IS NULL OR p.status = $2)
		  AND ($3::int IS NULL OR p.id_unit_kerja = $3)`

	var total int
	if err := r.db.QueryRow(ctx, `SELECT COUNT(*)`+where,
		idKoperasi, filter.Status, filter.IDUnitKerja,
	).Scan(&total); err != nil {
		return nil, 0, err
	}

	q := `SELECT p.id_karyawan, p.nip,
	             TRIM(CONCAT_WS(' ', i.nama_depan, i.nama_belakang)),
	             p.posisi_fungsional, p.id_unit_kerja, u.nama_unit, p.status,
	             TO_CHAR(p.tanggal_masuk_kerja, 'YYYY-MM-DD')` +
		where + `
		ORDER BY p.id_karyawan DESC
		LIMIT $4 OFFSET $5`
	rows, err := r.db.Query(ctx, q, idKoperasi, filter.Status, filter.IDUnitKerja, filter.Limit, filter.Offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	items := make([]models.PengelolaListItem, 0)
	for rows.Next() {
		var item models.PengelolaListItem
		if err := rows.Scan(
			&item.ID, &item.NIP, &item.Nama, &item.PosisiFungsional,
			&item.IDUnitKerja, &item.NamaUnit, &item.Status, &item.TanggalMasukKerja,
		); err != nil {
			return nil, 0, err
		}
		items = append(items, item)
	}
	return items, total, rows.Err()
}

func (r *PengelolaRepository) FindByID(
	ctx context.Context,
	idKoperasi, id int,
) (*models.PengelolaDetail, error) {
	q := `SELECT p.id_karyawan, p.id_koperasi, p.id_individu, p.nip,
	             i.nama_depan, i.nama_belakang,
	             TRIM(CONCAT_WS(' ', i.nama_depan, i.nama_belakang)), i.nik,
	             i.tempat_lahir, TO_CHAR(i.tanggal_lahir, 'YYYY-MM-DD'), i.jenis_kelamin,
	             i.kota, i.kecamatan, i.desa, i.rt_rw,
	             ARRAY(SELECT t.no_telepon FROM individu_telepon t
	                   WHERE t.id_individu=i.id_individu ORDER BY t.created_at),
	             p.id_unit_kerja, u.nama_unit, p.posisi_fungsional,
	             TO_CHAR(p.tanggal_masuk_kerja, 'YYYY-MM-DD'),
	             TO_CHAR(p.tanggal_keluar_kerja, 'YYYY-MM-DD'), p.status
	      FROM pengelola p
	      JOIN individu i ON i.id_individu = p.id_individu
	      LEFT JOIN unit_kerja u ON u.id_unit_kerja = p.id_unit_kerja
	      WHERE p.id_koperasi = $1 AND p.id_karyawan = $2`
	var result models.PengelolaDetail
	err := r.db.QueryRow(ctx, q, idKoperasi, id).Scan(
		&result.ID, &result.IDKoperasi, &result.IDIndividu, &result.NIP,
		&result.NamaDepan, &result.NamaBelakang, &result.Nama, &result.NIK,
		&result.TempatLahir, &result.TanggalLahir, &result.JenisKelamin,
		&result.Kota, &result.Kecamatan, &result.Desa, &result.RTRW, &result.NoTelepon,
		&result.IDUnitKerja, &result.NamaUnit, &result.PosisiFungsional,
		&result.TanggalMasukKerja, &result.TanggalKeluarKerja, &result.Status,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &result, nil
}

func (r *PengelolaRepository) IndividuExists(ctx context.Context, id int) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM individu WHERE id_individu = $1)`, id).Scan(&exists)
	return exists, err
}

func (r *PengelolaRepository) PengelolaExistsForIndividu(
	ctx context.Context,
	idKoperasi, idIndividu int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM pengelola WHERE id_koperasi = $1 AND id_individu = $2)`,
		idKoperasi, idIndividu,
	).Scan(&exists)
	return exists, err
}

func (r *PengelolaRepository) NIPExists(
	ctx context.Context,
	idKoperasi int,
	nip string,
	excludeID int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM pengelola WHERE id_koperasi = $1 AND nip = $2 AND id_karyawan <> $3)`,
		idKoperasi, nip, excludeID,
	).Scan(&exists)
	return exists, err
}

func (r *PengelolaRepository) ActiveUnitExists(
	ctx context.Context,
	idKoperasi, idUnitKerja int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM unit_kerja
		 WHERE id_koperasi = $1 AND id_unit_kerja = $2 AND status = 'Aktif')`,
		idKoperasi, idUnitKerja,
	).Scan(&exists)
	return exists, err
}

func (r *PengelolaRepository) Create(
	ctx context.Context,
	idKoperasi, idIndividu int,
	idUnitKerja *int,
	nip, posisi string,
	tanggalMasuk string,
) (int, error) {
	var id int
	err := r.db.QueryRow(ctx,
		`INSERT INTO pengelola (
			id_koperasi, id_individu, id_unit_kerja, nip, posisi_fungsional,
			tanggal_masuk_kerja, status
		) VALUES ($1, $2, $3, $4, $5, $6::date, 'Aktif')
		RETURNING id_karyawan`,
		idKoperasi, idIndividu, idUnitKerja, nip, posisi, tanggalMasuk,
	).Scan(&id)
	return id, err
}

func (r *PengelolaRepository) Update(
	ctx context.Context,
	idKoperasi, id int,
	idUnitKerja *int,
	posisi, status string,
) error {
	tag, err := r.db.Exec(ctx,
		`UPDATE pengelola
		 SET id_unit_kerja = $1, posisi_fungsional = $2, status = $3, updated_at = NOW()
		 WHERE id_koperasi = $4 AND id_karyawan = $5`,
		idUnitKerja, posisi, status, idKoperasi, id,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *PengelolaRepository) UserIDForPengelola(
	ctx context.Context,
	idKoperasi, id int,
) (int, error) {
	var userID int
	err := r.db.QueryRow(ctx,
		`SELECT u.id_user
		 FROM pengelola p JOIN users u ON u.id_individu = p.id_individu
		 WHERE p.id_koperasi = $1 AND p.id_karyawan = $2
		 LIMIT 1`,
		idKoperasi, id,
	).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	return userID, err
}

func (r *PengelolaRepository) UserIDForPengelolaByIndividu(ctx context.Context, idIndividu int) (int, error) {
	var userID int
	err := r.db.QueryRow(ctx,
		`SELECT id_user FROM users WHERE id_individu = $1 LIMIT 1`,
		idIndividu,
	).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	return userID, err
}

func (r *PengelolaRepository) HasActiveMembership(
	ctx context.Context,
	idKoperasi, id int,
) (bool, error) {
	var active bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS(
			SELECT 1 FROM pengelola p
			JOIN anggota a ON a.id_individu = p.id_individu AND a.id_koperasi = p.id_koperasi
			WHERE p.id_koperasi = $1 AND p.id_karyawan = $2
			  AND a.status_keanggotaan = 'Aktif'
		)`,
		idKoperasi, id,
	).Scan(&active)
	return active, err
}

func (r *PengelolaRepository) Resign(ctx context.Context, idKoperasi, id int) error {
	tag, err := r.db.Exec(ctx,
		`UPDATE pengelola
		 SET status = 'Resign', tanggal_keluar_kerja = CURRENT_DATE, updated_at = NOW()
		 WHERE id_koperasi = $1 AND id_karyawan = $2 AND status <> 'Resign'`,
		idKoperasi, id,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	_, err = r.db.Exec(ctx, `DELETE FROM hak_akses_pengelola WHERE id_karyawan = $1`, id)
	if err != nil {
		return fmt.Errorf("delete pengelola permissions: %w", err)
	}
	return nil
}
