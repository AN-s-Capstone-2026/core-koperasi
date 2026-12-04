package repositories

import (
	"context"
	"errors"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

// PengelolaUnitRepository — penugasan Pengelola ke unit usaha
// (docs/api/07-unit-usaha-endpoints.md #6–#8, docs/api/07-usulan-pengelola.md
// #1–#3).
//
// Setiap query menerima koperasiID agar isolasi tenant ditegakkan di level
// data. Penugasan Pengelola bersifat satu unit aktif per Pengelola, banyak
// Pengelola per unit.
type PengelolaUnitRepository struct {
	db Querier
}

func NewPengelolaUnitRepository(db *pgxpool.Pool) *PengelolaUnitRepository {
	return &PengelolaUnitRepository{db: db}
}

func (r *PengelolaUnitRepository) WithTx(tx pgx.Tx) *PengelolaUnitRepository {
	return &PengelolaUnitRepository{db: tx}
}

// ----------------------------------------------------------------------------
// #6 daftar pengelola ber-scope koperasi
// ----------------------------------------------------------------------------

// PengelolaUnitFilter — filter daftar pengelola (#1 dan #6).
type PengelolaUnitFilter struct {
	Query       *string
	Status      *string
	IDUnitUsaha *int
	TanpaUnit   bool
	IDIndividu  *int
	Limit       int
	Offset      int
}

// pengelolaUnitSelect — proyeksi satu baris pengelola + template + unit.
//
// `role_unit` diturunkan dari access_template.code (bukan input otoritatif);
// `permissions_efektif` = izin template ∪ izin langsung pengelola.
const pengelolaUnitSelect = `
	SELECT p.id_karyawan, p.id_koperasi, p.id_individu, p.nip,
	       TRIM(CONCAT_WS(' ', i.nama_depan, i.nama_belakang)),
	       u.email, p.posisi_fungsional, p.status,
	       p.id_unit_kerja, uk.nama_unit,
	       p.id_template, at.code,
	       COALESCE((
	           SELECT json_agg(x.kode_permission ORDER BY x.kode_permission)
	           FROM (
	               SELECT atp.kode_permission
	               FROM access_template_permission atp
	               WHERE atp.id_template = p.id_template
	               UNION
	               SELECT hap.kode_permission
	               FROM hak_akses_pengelola hap
	               WHERE hap.id_karyawan = p.id_karyawan
	           ) x
	       ), '[]'::json),
	       TO_CHAR(p.tanggal_masuk_kerja, 'YYYY-MM-DD'),
	       COALESCE((
	           SELECT a.id_anggota FROM anggota a
	           WHERE a.id_koperasi = p.id_koperasi AND a.id_individu = p.id_individu
	             AND a.status_keanggotaan = 'Aktif'
	           ORDER BY a.id_anggota LIMIT 1
	       ), 0)
	FROM pengelola p
	JOIN individu i ON i.id_individu = p.id_individu
	LEFT JOIN users u ON u.id_individu = p.id_individu
	LEFT JOIN unit_kerja uk ON uk.id_unit_kerja = p.id_unit_kerja
	LEFT JOIN access_template at ON at.id_template = p.id_template`

// scanPengelolaUnitRow memindai satu baris proyeksi pengelolaUnitSelect.
func scanPengelolaUnitRow(row interface{ Scan(...any) error }) (models.PengelolaUnitItem, error) {
	var item models.PengelolaUnitItem
	var perms []byte
	var tanggalMasuk string
	var idAnggota int
	err := row.Scan(
		&item.IDPengelola, &item.IDKoperasi, &item.IDIndividu, &item.NIP,
		&item.Nama, &item.Email, &item.PosisiFungsional, &item.Status,
		&item.IDUnitUsaha, &item.NamaUnit,
		&item.IDTemplate, &item.RoleUnit, &perms, &tanggalMasuk, &idAnggota,
	)
	if err != nil {
		return item, err
	}
	item.TanggalMasukKerja = tanggalMasuk
	item.PermissionsEfektif = decodeStringArray(perms)
	if item.PermissionsEfektif == nil {
		item.PermissionsEfektif = []string{}
	}
	if idAnggota > 0 {
		item.IDAnggota = &idAnggota
	}
	item.NormalizeAliases()
	return item, nil
}

// List mengembalikan daftar pengelola koperasi beserta total baris.
func (r *PengelolaUnitRepository) List(
	ctx context.Context, koperasiID int, f PengelolaUnitFilter,
) ([]models.PengelolaUnitItem, int, error) {
	where := ` WHERE p.id_koperasi = $1`
	args := []any{koperasiID}
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	if f.Query != nil {
		p := add("%" + strings.TrimSpace(*f.Query) + "%")
		where += ` AND (p.nip ILIKE ` + p +
			` OR TRIM(CONCAT_WS(' ', i.nama_depan, i.nama_belakang)) ILIKE ` + p +
			` OR COALESCE(u.email, '') ILIKE ` + p + `)`
	}
	if f.Status != nil {
		where += ` AND p.status = ` + add(*f.Status)
	}
	if f.IDUnitUsaha != nil {
		where += ` AND p.id_unit_kerja = ` + add(*f.IDUnitUsaha)
	}
	if f.TanpaUnit {
		where += ` AND p.id_unit_kerja IS NULL`
	}
	if f.IDIndividu != nil {
		where += ` AND p.id_individu = ` + add(*f.IDIndividu)
	}

	var total int
	if err := r.db.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM pengelola p
		JOIN individu i ON i.id_individu = p.id_individu
		LEFT JOIN users u ON u.id_individu = p.id_individu
	`+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	queryArgs := append(append([]any(nil), args...), f.Limit, f.Offset)
	rows, err := r.db.Query(ctx, pengelolaUnitSelect+where+`
		ORDER BY TRIM(CONCAT_WS(' ', i.nama_depan, i.nama_belakang)), p.id_karyawan
		LIMIT $`+strconv.Itoa(len(args)+1)+` OFFSET $`+strconv.Itoa(len(args)+2),
		queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]models.PengelolaUnitItem, 0)
	for rows.Next() {
		item, serr := scanPengelolaUnitRow(rows)
		if serr != nil {
			return nil, 0, serr
		}
		out = append(out, item)
	}
	return out, total, rows.Err()
}

// Detail memuat satu pengelola milik koperasi.
func (r *PengelolaUnitRepository) Detail(
	ctx context.Context, koperasiID, idPengelola int,
) (*models.PengelolaUnitItem, error) {
	row := r.db.QueryRow(ctx, pengelolaUnitSelect+`
		WHERE p.id_koperasi = $1 AND p.id_karyawan = $2`, koperasiID, idPengelola)
	item, err := scanPengelolaUnitRow(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// ----------------------------------------------------------------------------
// #7 ubah penugasan unit + template
// ----------------------------------------------------------------------------

// LockPengelola mengunci baris pengelola milik koperasi.
func (r *PengelolaUnitRepository) LockPengelola(
	ctx context.Context, koperasiID, idPengelola int,
) (*models.PengelolaUnitItem, error) {
	row := r.db.QueryRow(ctx, pengelolaUnitSelect+`
		WHERE p.id_koperasi = $1 AND p.id_karyawan = $2
		FOR UPDATE OF p`, koperasiID, idPengelola)
	item, err := scanPengelolaUnitRow(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// SetPenugasan menulis unit dan/atau template sekaligus (atomik dalam satu
// UPDATE). Nilai nil untuk idUnit berarti melepas penugasan unit; template
// hanya diubah bila parameter gantiTemplate true.
func (r *PengelolaUnitRepository) SetPenugasan(
	ctx context.Context, koperasiID, idPengelola int,
	idUnit *int, gantiTemplate bool, idTemplate *string,
) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE pengelola
		SET id_unit_kerja = $3,
		    id_template = CASE WHEN $4 THEN $5 ELSE id_template END,
		    updated_at = NOW()
		WHERE id_koperasi = $1 AND id_karyawan = $2`,
		koperasiID, idPengelola, idUnit, gantiTemplate, idTemplate)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// UnitAktif memvalidasi unit usaha aktif pada koperasi yang sama.
func (r *PengelolaUnitRepository) UnitAktif(
	ctx context.Context, koperasiID, idUnit int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM unit_kerja
			WHERE id_koperasi = $1 AND id_unit_kerja = $2 AND status = 'Aktif'
		)`, koperasiID, idUnit).Scan(&exists)
	return exists, err
}

// TemplateUsable memastikan template adalah template SISTEM atau milik
// koperasi yang sama (kontrak #7).
func (r *PengelolaUnitRepository) TemplateUsable(
	ctx context.Context, koperasiID int, idTemplate string,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM access_template
			WHERE id_template = $1
			  AND (source = 'SYSTEM' OR id_koperasi = $2)
		)`, idTemplate, koperasiID).Scan(&exists)
	return exists, err
}

// ----------------------------------------------------------------------------
// #2/#3 pembuatan dari INDIVIDU yang sudah ada
// ----------------------------------------------------------------------------

// IndividuNama mengembalikan nama individu (404 bila tidak ada).
func (r *PengelolaUnitRepository) IndividuNama(
	ctx context.Context, idIndividu int,
) (string, error) {
	var nama string
	err := r.db.QueryRow(ctx, `
		SELECT TRIM(CONCAT_WS(' ', nama_depan, nama_belakang))
		FROM individu WHERE id_individu = $1`, idIndividu).Scan(&nama)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	return nama, err
}

// InsertPengelola menyisipkan pengelola baru dan mengembalikan id_karyawan.
func (r *PengelolaUnitRepository) InsertPengelola(
	ctx context.Context, koperasiID, idIndividu int, idUnit *int,
	nip, posisi, tanggalMasuk string, idTemplate *string,
) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		INSERT INTO pengelola (
			id_koperasi, id_individu, id_unit_kerja, nip, posisi_fungsional,
			tanggal_masuk_kerja, status, id_template
		) VALUES ($1, $2, $3, $4, $5, $6::date, 'Aktif', $7)
		RETURNING id_karyawan`,
		koperasiID, idIndividu, idUnit, nip, posisi, tanggalMasuk, idTemplate).Scan(&id)
	return id, err
}

// PengelolaForIndividu menandakan individu sudah terdaftar sebagai pengelola.
func (r *PengelolaUnitRepository) PengelolaForIndividu(
	ctx context.Context, koperasiID, idIndividu int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM pengelola
			WHERE id_koperasi = $1 AND id_individu = $2
		)`, koperasiID, idIndividu).Scan(&exists)
	return exists, err
}

// NIPTerpakai menandakan NIP sudah dipakai pengelola lain pada koperasi.
func (r *PengelolaUnitRepository) NIPTerpakai(
	ctx context.Context, koperasiID int, nip string,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM pengelola
			WHERE id_koperasi = $1 AND LOWER(nip) = LOWER($2)
		)`, koperasiID, nip).Scan(&exists)
	return exists, err
}

// JenisAnggotaAktif memvalidasi jenis anggota aktif pada koperasi.
func (r *PengelolaUnitRepository) JenisAnggotaAktif(
	ctx context.Context, koperasiID, idJenis int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM jenis_anggota
			WHERE id_koperasi = $1 AND id_jenis_anggota = $2 AND status = 'Aktif'
		)`, koperasiID, idJenis).Scan(&exists)
	return exists, err
}
