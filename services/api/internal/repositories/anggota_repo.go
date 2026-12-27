package repositories

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

type AnggotaRepository struct{ db Querier }

func NewAnggotaRepository(db *pgxpool.Pool) *AnggotaRepository {
	return &AnggotaRepository{db: db}
}

func (r *AnggotaRepository) WithTx(tx pgx.Tx) *AnggotaRepository {
	return &AnggotaRepository{db: tx}
}

type AnggotaFilters struct {
	Query, Status *string
	JenisID       *int
	Limit, Offset int
}

type AnggotaPatch struct {
	Nomor, Status    *string
	JenisID          *int
	TanggalMasuk     *time.Time
	TanggalKeluar    *time.Time
	UnitID           *int
	SetTanggalKeluar bool
	SetUnit          bool
}

func (r *AnggotaRepository) KoperasiID(ctx context.Context) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `SELECT id_koperasi FROM koperasi ORDER BY id_koperasi LIMIT 1`).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	return id, err
}

func (r *AnggotaRepository) ForUser(ctx context.Context, userID int) (*models.AnggotaDetail, error) {
	var item models.AnggotaDetail
	err := r.db.QueryRow(ctx, `
		SELECT a.id_anggota, a.id_individu, a.no_anggota, a.tanggal_masuk,
		       a.tanggal_keluar, a.status_keanggotaan, a.id_jenis_anggota,
		       ja.nama_jenis, a.id_unit_kerja, uk.nama_unit,
		       (SELECT k.status FROM keputusan k
		        WHERE k.entitas='anggota' AND k.id_entitas=a.id_anggota
		        ORDER BY k.created_at DESC LIMIT 1),
		       i.nama_depan, i.nama_belakang, i.nik, i.tempat_lahir,
		       i.tanggal_lahir, i.jenis_kelamin, i.status_hidup,
		       i.kota, i.kecamatan, i.desa, i.rt_rw
		FROM users u
		JOIN anggota a ON a.id_individu=u.id_individu
		JOIN jenis_anggota ja ON ja.id_jenis_anggota=a.id_jenis_anggota
		JOIN individu i ON i.id_individu=a.id_individu
		LEFT JOIN unit_kerja uk ON uk.id_unit_kerja=a.id_unit_kerja
		WHERE u.id_user=$1
		ORDER BY a.created_at DESC LIMIT 1`, userID,
	).Scan(
		&item.ID, &item.IDIndividu, &item.Nomor, &item.TanggalMasuk, &item.TanggalKeluar,
		&item.Status, &item.IDJenisAnggota, &item.NamaJenis, &item.IDUnitKerja, &item.NamaUnit,
		&item.StatusRatifikasi,
		&item.Individu.NamaDepan, &item.Individu.NamaBelakang, &item.Individu.NIK,
		&item.Individu.TempatLahir, &item.Individu.TanggalLahir, &item.Individu.JenisKelamin,
		&item.Individu.StatusHidup, &item.Individu.Kota, &item.Individu.Kecamatan,
		&item.Individu.Desa, &item.Individu.RTRW,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *AnggotaRepository) List(ctx context.Context, koperasiID int, filters AnggotaFilters) ([]models.AnggotaListItem, int, error) {
	where := ` WHERE a.id_koperasi=$1`
	args := []any{koperasiID}
	add := func(value any) string {
		args = append(args, value)
		return fmt.Sprintf("$%d", len(args))
	}
	if filters.Query != nil {
		p := add("%" + strings.TrimSpace(*filters.Query) + "%")
		where += ` AND (i.nama_depan || ' ' || COALESCE(i.nama_belakang,'') ILIKE ` + p +
			` OR a.no_anggota ILIKE ` + p + ` OR i.nik ILIKE ` + p + `)`
	}
	if filters.Status != nil {
		where += ` AND a.status_keanggotaan=` + add(*filters.Status)
	}
	if filters.JenisID != nil {
		where += ` AND a.id_jenis_anggota=` + add(*filters.JenisID)
	}
	var total int
	err := r.db.QueryRow(ctx, `
		SELECT COUNT(*) FROM anggota a JOIN individu i ON i.id_individu=a.id_individu`+where, args...).Scan(&total)
	if err != nil {
		return nil, 0, err
	}
	queryArgs := append(append([]any(nil), args...), filters.Limit, filters.Offset)
	rows, err := r.db.Query(ctx, `
		SELECT a.id_anggota, a.no_anggota,
		       i.nama_depan || ' ' || COALESCE(i.nama_belakang,''),
		       i.nik, ja.nama_jenis, uk.nama_unit, a.status_keanggotaan, a.tanggal_masuk
		FROM anggota a
		JOIN individu i ON i.id_individu=a.id_individu
		JOIN jenis_anggota ja ON ja.id_jenis_anggota=a.id_jenis_anggota
		LEFT JOIN unit_kerja uk ON uk.id_unit_kerja=a.id_unit_kerja`+where+
		` ORDER BY a.created_at DESC, a.id_anggota DESC LIMIT $`+fmt.Sprint(len(args)+1)+
		` OFFSET $`+fmt.Sprint(len(args)+2), queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	items := make([]models.AnggotaListItem, 0)
	for rows.Next() {
		var item models.AnggotaListItem
		if err := rows.Scan(&item.ID, &item.Nomor, &item.Nama, &item.NIK, &item.NamaJenis,
			&item.NamaUnit, &item.Status, &item.TanggalMasuk); err != nil {
			return nil, 0, err
		}
		items = append(items, item)
	}
	return items, total, rows.Err()
}

func (r *AnggotaRepository) Detail(ctx context.Context, id int) (*models.AnggotaDetail, error) {
	var item models.AnggotaDetail
	err := r.db.QueryRow(ctx, `
		SELECT a.id_anggota, a.id_individu, a.no_anggota, a.tanggal_masuk,
		       a.tanggal_keluar, a.status_keanggotaan, a.id_jenis_anggota,
		       ja.nama_jenis, a.id_unit_kerja, uk.nama_unit,
		       (SELECT k.status FROM keputusan k WHERE k.entitas='anggota'
		        AND k.id_entitas=a.id_anggota ORDER BY k.created_at DESC LIMIT 1),
		       i.nama_depan, i.nama_belakang, i.nik, i.tempat_lahir,
		       i.tanggal_lahir, i.jenis_kelamin, i.status_hidup,
		       i.kota, i.kecamatan, i.desa, i.rt_rw
		FROM anggota a
		JOIN jenis_anggota ja ON ja.id_jenis_anggota=a.id_jenis_anggota
		JOIN individu i ON i.id_individu=a.id_individu
		LEFT JOIN unit_kerja uk ON uk.id_unit_kerja=a.id_unit_kerja
		WHERE a.id_anggota=$1`, id,
	).Scan(
		&item.ID, &item.IDIndividu, &item.Nomor, &item.TanggalMasuk, &item.TanggalKeluar,
		&item.Status, &item.IDJenisAnggota, &item.NamaJenis, &item.IDUnitKerja, &item.NamaUnit,
		&item.StatusRatifikasi,
		&item.Individu.NamaDepan, &item.Individu.NamaBelakang, &item.Individu.NIK,
		&item.Individu.TempatLahir, &item.Individu.TanggalLahir, &item.Individu.JenisKelamin,
		&item.Individu.StatusHidup, &item.Individu.Kota, &item.Individu.Kecamatan,
		&item.Individu.Desa, &item.Individu.RTRW,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	item.Jabatan, err = r.Positions(ctx, id)
	if err != nil {
		return nil, err
	}
	item.Dokumen, err = r.Documents(ctx, id)
	if err != nil {
		return nil, err
	}
	phones, err := r.Phones(ctx, item.IDIndividu)
	item.Individu.NoTelepon = phones
	return &item, err
}

func (r *AnggotaRepository) Phones(ctx context.Context, idIndividu int) ([]string, error) {
	rows, err := r.db.Query(ctx, `SELECT no_telepon FROM individu_telepon WHERE id_individu=$1 ORDER BY created_at LIMIT 10`, idIndividu)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0)
	for rows.Next() {
		var phone string
		if err := rows.Scan(&phone); err != nil {
			return nil, err
		}
		out = append(out, phone)
	}
	return out, rows.Err()
}

func (r *AnggotaRepository) Positions(ctx context.Context, id int) ([]models.AnggotaJabatan, error) {
	rows, err := r.db.Query(ctx, `
		SELECT ja.id_jabatan, j.nama_jabatan, ja.periode_mulai, ja.periode_selesai,
		       ja.no_sk, ja.tanggal_sk, ja.status
		FROM jabatan_anggota ja JOIN jabatan j ON j.id_jabatan=ja.id_jabatan
		WHERE ja.id_anggota=$1 ORDER BY ja.periode_mulai DESC`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]models.AnggotaJabatan, 0)
	for rows.Next() {
		var item models.AnggotaJabatan
		if err := rows.Scan(&item.ID, &item.Nama, &item.PeriodeMulai, &item.PeriodeSelesai, &item.NoSK, &item.TanggalSK, &item.Status); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *AnggotaRepository) Documents(ctx context.Context, id int) ([]models.AnggotaDokumen, error) {
	rows, err := r.db.Query(ctx, `
		SELECT d.id_dokumen, d.jenis, d.nama_file, d.ukuran_byte, d.mime_type, d.status, d.path_minio
		FROM dokumen d
		JOIN pendaftaran_anggota p ON p.id_pendaftaran=d.id_pendaftaran
		WHERE p.id_anggota=$1 AND d.status_aktif=TRUE
		ORDER BY d.created_at DESC`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]models.AnggotaDokumen, 0)
	for rows.Next() {
		var item models.AnggotaDokumen
		if err := rows.Scan(&item.ID, &item.Jenis, &item.NamaFile, &item.UkuranByte, &item.MIMEType, &item.Status, &item.StorageKey); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *AnggotaRepository) UserID(ctx context.Context, idAnggota int) (int, error) {
	var userID int
	err := r.db.QueryRow(ctx, `SELECT u.id_user FROM anggota a JOIN users u ON u.id_individu=a.id_individu WHERE a.id_anggota=$1`, idAnggota).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	return userID, err
}

func (r *AnggotaRepository) ValidateJenis(ctx context.Context, koperasiID, jenisID int) (bool, error) {
	var ok bool
	err := r.db.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM jenis_anggota WHERE id_jenis_anggota=$1 AND id_koperasi=$2 AND status='Aktif')`, jenisID, koperasiID).Scan(&ok)
	return ok, err
}

func (r *AnggotaRepository) ValidateUnit(ctx context.Context, koperasiID, unitID int) (bool, error) {
	var ok bool
	err := r.db.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM unit_kerja WHERE id_unit_kerja=$1 AND id_koperasi=$2 AND status='Aktif')`, unitID, koperasiID).Scan(&ok)
	return ok, err
}

func (r *AnggotaRepository) Lock(ctx context.Context, id int) (*models.AnggotaDetail, error) {
	var lockedID int
	err := r.db.QueryRow(ctx, `SELECT id_anggota FROM anggota WHERE id_anggota=$1 FOR UPDATE`, id).Scan(&lockedID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return r.Detail(ctx, id)
}

func (r *AnggotaRepository) Update(ctx context.Context, id int, patch AnggotaPatch) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE anggota SET
		  no_anggota=COALESCE($2,no_anggota),
		  id_jenis_anggota=COALESCE($3,id_jenis_anggota),
		  status_keanggotaan=COALESCE($4,status_keanggotaan),
		  tanggal_masuk=COALESCE($5,tanggal_masuk),
		  tanggal_keluar=CASE WHEN $6 THEN $7 ELSE tanggal_keluar END,
		  id_unit_kerja=CASE WHEN $8 THEN $9 ELSE id_unit_kerja END,
		  updated_at=NOW()
		WHERE id_anggota=$1`,
		id, patch.Nomor, patch.JenisID, patch.Status, patch.TanggalMasuk,
		patch.SetTanggalKeluar, patch.TanggalKeluar, patch.SetUnit, patch.UnitID,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *AnggotaRepository) HasActivePosition(ctx context.Context, id int) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM jabatan_anggota WHERE id_anggota=$1 AND status='Aktif')`, id).Scan(&exists)
	return exists, err
}

func (r *AnggotaRepository) IndividuExists(ctx context.Context, idIndividu int) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM individu WHERE id_individu=$1)`, idIndividu).Scan(&exists)
	return exists, err
}

func (r *AnggotaRepository) HasActiveMembership(ctx context.Context, koperasiID, idIndividu int) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM anggota
			WHERE id_koperasi=$1 AND id_individu=$2 AND status_keanggotaan IN ('Aktif','Calon')
		)`, koperasiID, idIndividu,
	).Scan(&exists)
	return exists, err
}

func (r *AnggotaRepository) NextMemberNumber(ctx context.Context, koperasiID int) (string, error) {
	var next int64
	err := r.db.QueryRow(ctx, `
		SELECT COALESCE(MAX(substring(no_anggota FROM 3)::bigint), 0) + 1
		FROM anggota
		WHERE id_koperasi=$1 AND no_anggota ~ '^A-[0-9]+$'`, koperasiID,
	).Scan(&next)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("A-%04d", next), nil
}

func (r *AnggotaRepository) Create(
	ctx context.Context,
	koperasiID, idIndividu, idJenisAnggota int,
	unitID *int,
	nomor string,
	tanggalMasuk time.Time,
) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		INSERT INTO anggota (
			id_koperasi, id_individu, id_jenis_anggota, id_unit_kerja,
			no_anggota, tanggal_masuk, status_keanggotaan
		) VALUES ($1,$2,$3,$4,$5,$6,'Aktif')
		RETURNING id_anggota`,
		koperasiID, idIndividu, idJenisAnggota, unitID, nomor, tanggalMasuk,
	).Scan(&id)
	return id, err
}

func (r *AnggotaRepository) Remove(ctx context.Context, id int) (*models.AnggotaDetail, error) {
	before, err := r.Lock(ctx, id)
	if err != nil {
		return nil, err
	}
	_, err = r.db.Exec(ctx, `UPDATE anggota SET status_keanggotaan='Keluar', tanggal_keluar=CURRENT_DATE, updated_at=NOW() WHERE id_anggota=$1`, id)
	if err != nil {
		return nil, err
	}
	return before, nil
}

func (r *AnggotaRepository) History(ctx context.Context, id int) ([]models.AnggotaHistoryItem, error) {
	rows, err := r.db.Query(ctx, `
		SELECT 'audit'::text, aksi, timestamp, data_lama, data_baru, keterangan
		FROM audit_log WHERE entitas='anggota' AND id_entitas=$1
		UNION ALL
		SELECT 'keputusan'::text, jenis, created_at, NULL::jsonb,
		       jsonb_build_object('status', status, 'dasar', dasar, 'catatan', catatan), catatan
		FROM keputusan WHERE entitas='anggota' AND id_entitas=$2
		UNION ALL
		SELECT 'audit'::text, aksi, timestamp, data_lama, data_baru, keterangan
		FROM audit_log WHERE entitas='jabatan_anggota' AND id_entitas=$1
		UNION ALL
		SELECT 'keputusan'::text, jenis, created_at, NULL::jsonb,
		       jsonb_build_object('status', status, 'dasar', dasar, 'catatan', catatan), catatan
		FROM keputusan WHERE entitas='jabatan_anggota' AND id_entitas=$2
		ORDER BY 3 DESC`, fmt.Sprint(id), id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]models.AnggotaHistoryItem, 0)
	for rows.Next() {
		var item models.AnggotaHistoryItem
		var oldData, newData []byte
		if err := rows.Scan(&item.Tipe, &item.Aksi, &item.Timestamp, &oldData, &newData, &item.Keterangan); err != nil {
			return nil, err
		}
		item.DataLama = oldData
		item.DataBaru = newData
		out = append(out, item)
	}
	return out, rows.Err()
}
