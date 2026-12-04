package repositories

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

// PengelolaAccessRepository — data access untuk modul template hak akses
// pengelola (docs/api/11-pengelola-access-endpoints.md).
//
// `hak_akses_pengelola` pada scripts/01-init-db.sql belum memiliki kolom
// `id_unit_kerja`. Kolom itu dibaca secara defensif lewat `to_jsonb(row)` dan
// hanya ditulis bila benar-benar ada, sehingga repository tetap benar pada
// database lama maupun setelah migrasi scope unit ditambahkan.
type PengelolaAccessRepository struct {
	db Querier
}

func NewPengelolaAccessRepository(db *pgxpool.Pool) *PengelolaAccessRepository {
	return &PengelolaAccessRepository{db: db}
}

func (r *PengelolaAccessRepository) WithTx(tx pgx.Tx) *PengelolaAccessRepository {
	return &PengelolaAccessRepository{db: tx}
}

const accessTemplateTimestamp = `to_char(%s AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`

func accessTemplateColumns(prefix string) string {
	created := fmt.Sprintf(accessTemplateTimestamp, prefix+".created_at")
	updated := fmt.Sprintf(accessTemplateTimestamp, prefix+".updated_at")
	return fmt.Sprintf(`%[1]s.id_template, %[1]s.id_koperasi, %[1]s.code, %[1]s.name,
		%[1]s.description, %[1]s.source,
		%[2]s,
		%[3]s,
		COALESCE(ARRAY(
			SELECT atp.kode_permission
			FROM access_template_permission atp
			WHERE atp.id_template = %[1]s.id_template
			ORDER BY atp.kode_permission
		), ARRAY[]::varchar[]),
		(SELECT COUNT(*) FROM pengelola pg WHERE pg.id_template = %[1]s.id_template)`,
		prefix, created, updated)
}

func scanAccessTemplate(row pgx.Row) (*models.AccessTemplate, error) {
	var item models.AccessTemplate
	err := row.Scan(
		&item.IDTemplate, &item.IDKoperasi, &item.Code, &item.Name, &item.Description,
		&item.Source, &item.CreatedAt, &item.UpdatedAt, &item.Permissions,
		&item.AssignedManagerCount,
	)
	if err != nil {
		return nil, err
	}
	applyAccessTemplateFlags(&item)
	return &item, nil
}

// applyAccessTemplateFlags menurunkan is_editable/is_deletable: template
// SYSTEM bersifat immutable menurut kontrak, template CUSTOM boleh diubah.
func applyAccessTemplateFlags(item *models.AccessTemplate) {
	system := item.Source == "SYSTEM"
	item.IsEditable = !system
	item.IsDeletable = !system && item.AssignedManagerCount == 0
	if item.Permissions == nil {
		item.Permissions = []string{}
	}
}

// ListTemplates — seluruh template yang terlihat oleh satu koperasi:
// template SYSTEM (global) + template CUSTOM milik koperasi tersebut.
func (r *PengelolaAccessRepository) ListTemplates(
	ctx context.Context, koperasiID int,
) ([]models.AccessTemplate, error) {
	q := `SELECT ` + accessTemplateColumns("t") + `
		FROM access_template t
		WHERE t.source = 'SYSTEM' OR t.id_koperasi = $1
		ORDER BY (t.source <> 'SYSTEM'), t.name, t.id_template`
	rows, err := r.db.Query(ctx, q, koperasiID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]models.AccessTemplate, 0)
	for rows.Next() {
		item, err := scanAccessTemplate(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, *item)
	}
	return items, rows.Err()
}

// FindTemplate — detail template yang boleh dilihat koperasi pemanggil.
// Template milik koperasi lain diperlakukan sebagai tidak ada (404).
func (r *PengelolaAccessRepository) FindTemplate(
	ctx context.Context, koperasiID int, idTemplate string,
) (*models.AccessTemplate, error) {
	q := `SELECT ` + accessTemplateColumns("t") + `
		FROM access_template t
		WHERE t.id_template = $1
		  AND (t.source = 'SYSTEM' OR t.id_koperasi = $2)`
	item, err := scanAccessTemplate(r.db.QueryRow(ctx, q, idTemplate, koperasiID))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return item, nil
}

// TemplatePermissionRows — baris permission satu template yang sudah di-join
// dengan katalog (dipakai A4 untuk mengelompokkan per modul).
func (r *PengelolaAccessRepository) TemplatePermissionRows(
	ctx context.Context, idTemplate string,
) ([]models.AccessTemplatePermissionRow, error) {
	rows, err := r.db.Query(ctx, `
		SELECT atp.kode_permission, p.modul, p.aksi, p.deskripsi
		FROM access_template_permission atp
		JOIN permission p ON p.kode_permission = atp.kode_permission
		WHERE atp.id_template = $1
		ORDER BY p.modul, p.aksi, p.kode_permission`, idTemplate)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]models.AccessTemplatePermissionRow, 0)
	for rows.Next() {
		var item models.AccessTemplatePermissionRow
		if err := rows.Scan(&item.Code, &item.Modul, &item.Aksi, &item.Description); err != nil {
			return nil, err
		}
		item.Label = permissionLabel(item.Aksi)
		item.Group = item.Modul
		items = append(items, item)
	}
	return items, rows.Err()
}

// TemplateExistsForKoperasi — validasi bahwa template boleh dipakai koperasi
// ini (SYSTEM atau CUSTOM miliknya sendiri).
func (r *PengelolaAccessRepository) TemplateExistsForKoperasi(
	ctx context.Context, koperasiID int, idTemplate string,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM access_template t
			WHERE t.id_template = $1
			  AND (t.source = 'SYSTEM' OR t.id_koperasi = $2)
		)`, idTemplate, koperasiID).Scan(&exists)
	return exists, err
}

func (r *PengelolaAccessRepository) TemplateCodeExists(
	ctx context.Context, koperasiID int, code string,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM access_template
			WHERE id_koperasi = $1 AND LOWER(code) = LOWER($2)
		)`, koperasiID, code).Scan(&exists)
	return exists, err
}

func (r *PengelolaAccessRepository) TemplateIDExists(
	ctx context.Context, idTemplate string,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM access_template WHERE id_template = $1)`,
		idTemplate).Scan(&exists)
	return exists, err
}

// CreateTemplate — membuat template CUSTOM baru.
func (r *PengelolaAccessRepository) CreateTemplate(
	ctx context.Context, idTemplate string, koperasiID int,
	code, name string, description *string,
) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO access_template (id_template, id_koperasi, code, name, description, source)
		VALUES ($1, $2, $3, $4, $5, 'CUSTOM')`,
		idTemplate, koperasiID, code, name, description)
	if IsUniqueViolation(err) {
		return ErrDuplicate
	}
	return err
}

// UpdateTemplateIdentity — ubah name/description template CUSTOM.
func (r *PengelolaAccessRepository) UpdateTemplateIdentity(
	ctx context.Context, koperasiID int, idTemplate string,
	name *string, description *string, setDescription bool,
) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE access_template
		SET name = COALESCE($3, name),
		    description = CASE WHEN $4 THEN $5 ELSE description END,
		    updated_at = NOW()
		WHERE id_template = $1 AND id_koperasi = $2 AND source = 'CUSTOM'`,
		idTemplate, koperasiID, name, setDescription, description)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// DeleteTemplate — hapus template CUSTOM milik koperasi.
func (r *PengelolaAccessRepository) DeleteTemplate(
	ctx context.Context, koperasiID int, idTemplate string,
) error {
	tag, err := r.db.Exec(ctx, `
		DELETE FROM access_template
		WHERE id_template = $1 AND id_koperasi = $2 AND source = 'CUSTOM'`,
		idTemplate, koperasiID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// ReplaceTemplatePermissions — ganti seluruh permission template (replace-all).
func (r *PengelolaAccessRepository) ReplaceTemplatePermissions(
	ctx context.Context, idTemplate string, codes []string,
) error {
	if _, err := r.db.Exec(ctx,
		`DELETE FROM access_template_permission WHERE id_template = $1`, idTemplate,
	); err != nil {
		return err
	}
	if len(codes) == 0 {
		return nil
	}
	_, err := r.db.Exec(ctx, `
		INSERT INTO access_template_permission (id_template, kode_permission)
		SELECT $1, unnest($2::varchar[])
		ON CONFLICT DO NOTHING`, idTemplate, codes)
	return err
}

// TouchTemplate — perbarui updated_at setelah permission berubah.
func (r *PengelolaAccessRepository) TouchTemplate(
	ctx context.Context, idTemplate string,
) error {
	_, err := r.db.Exec(ctx,
		`UPDATE access_template SET updated_at = NOW() WHERE id_template = $1`, idTemplate)
	return err
}

// PermissionCatalog — katalog permission assignable (A1).
func (r *PengelolaAccessRepository) PermissionCatalog(
	ctx context.Context,
) ([]models.AccessPermissionItem, error) {
	rows, err := r.db.Query(ctx, `
		SELECT kode_permission, modul, aksi, deskripsi
		FROM permission
		ORDER BY modul, aksi, kode_permission`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]models.AccessPermissionItem, 0)
	for rows.Next() {
		var item models.AccessPermissionItem
		if err := rows.Scan(&item.Code, &item.Modul, &item.Aksi, &item.Description); err != nil {
			return nil, err
		}
		item.Label = permissionLabel(item.Aksi)
		item.Group = item.Modul
		item.Resource = item.Modul
		item.Action = item.Aksi
		items = append(items, item)
	}
	return items, rows.Err()
}

// UnknownPermissionCodes — kode yang tidak ada di katalog `permission`.
func (r *PengelolaAccessRepository) UnknownPermissionCodes(
	ctx context.Context, codes []string,
) ([]string, error) {
	if len(codes) == 0 {
		return []string{}, nil
	}
	rows, err := r.db.Query(ctx, `
		SELECT kode FROM unnest($1::varchar[]) AS kode
		WHERE NOT EXISTS (
			SELECT 1 FROM permission p WHERE p.kode_permission = kode
		)
		ORDER BY kode`, codes)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	unknown := make([]string, 0)
	for rows.Next() {
		var code string
		if err := rows.Scan(&code); err != nil {
			return nil, err
		}
		unknown = append(unknown, code)
	}
	return unknown, rows.Err()
}

// TemplatePermissionMap — seluruh permission template pada satu koperasi,
// dikunci dengan id_template (menghindari N+1 saat list pengelola).
func (r *PengelolaAccessRepository) TemplatePermissionMap(
	ctx context.Context, koperasiID int,
) (map[string][]string, error) {
	rows, err := r.db.Query(ctx, `
		SELECT t.id_template, atp.kode_permission
		FROM access_template t
		JOIN access_template_permission atp ON atp.id_template = t.id_template
		WHERE t.source = 'SYSTEM' OR t.id_koperasi = $1
		ORDER BY t.id_template, atp.kode_permission`, koperasiID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := make(map[string][]string)
	for rows.Next() {
		var idTemplate, code string
		if err := rows.Scan(&idTemplate, &code); err != nil {
			return nil, err
		}
		result[idTemplate] = append(result[idTemplate], code)
	}
	return result, rows.Err()
}

// ----------------------------------------------------------------------------
// Pengelola
// ----------------------------------------------------------------------------

// PengelolaAccessListFilter — filter daftar pengelola beserta aksesnya.
type PengelolaAccessListFilter struct {
	Status      *string
	IDUnitKerja *int
	Query       *string
	IDTemplate  *string
	Limit       int
	Offset      int
}

const pengelolaAccessWhere = ` WHERE p.id_koperasi = $1
	  AND ($2::varchar IS NULL OR p.status = $2)
	  AND ($3::int IS NULL OR p.id_unit_kerja = $3)
	  AND ($4::text IS NULL OR p.id_template = $4)
	  AND ($5::text IS NULL OR TRIM(CONCAT_WS(' ', i.nama_depan, i.nama_belakang)) ILIKE '%' || $5 || '%'
	       OR p.nip ILIKE '%' || $5 || '%')`

const pengelolaAccessJoins = ` LEFT JOIN individu i ON i.id_individu = p.id_individu
	LEFT JOIN unit_kerja u ON u.id_unit_kerja = p.id_unit_kerja
	LEFT JOIN access_template t ON t.id_template = p.id_template`

// ListPengelolaAccess — daftar pengelola + template + scope unit.
func (r *PengelolaAccessRepository) ListPengelolaAccess(
	ctx context.Context, koperasiID int, filter PengelolaAccessListFilter,
) ([]models.PengelolaAccessListItem, int, error) {
	var total int
	if err := r.db.QueryRow(ctx,
		`SELECT COUNT(*) FROM pengelola p`+pengelolaAccessJoins+pengelolaAccessWhere,
		koperasiID, filter.Status, filter.IDUnitKerja, filter.IDTemplate, filter.Query,
	).Scan(&total); err != nil {
		return nil, 0, err
	}

	q := `SELECT p.id_karyawan, p.nip,
	             TRIM(CONCAT_WS(' ', i.nama_depan, i.nama_belakang)),
	             p.status, p.id_unit_kerja, u.nama_unit, p.id_template,
	             t.code, t.name, t.source
		FROM pengelola p` + pengelolaAccessJoins + pengelolaAccessWhere + `
		ORDER BY p.id_karyawan DESC
		LIMIT $6 OFFSET $7`
	rows, err := r.db.Query(ctx, q,
		koperasiID, filter.Status, filter.IDUnitKerja, filter.IDTemplate, filter.Query,
		filter.Limit, filter.Offset,
	)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	items := make([]models.PengelolaAccessListItem, 0)
	for rows.Next() {
		var item models.PengelolaAccessListItem
		var idTemplate, code, name, source *string
		if err := rows.Scan(
			&item.IDKaryawan, &item.NIP, &item.Nama, &item.Status,
			&item.IDUnitKerja, &item.NamaUnit, &idTemplate, &code, &name, &source,
		); err != nil {
			return nil, 0, err
		}
		if idTemplate != nil && code != nil && name != nil && source != nil {
			item.AccessTemplate = &models.AccessTemplateRef{
				IDTemplate: *idTemplate, Code: *code, Name: *name, Source: *source,
			}
		}
		item.TemplatePermissions = []string{}
		item.DirectPermissions = []string{}
		item.Permissions = []string{}
		items = append(items, item)
	}
	return items, total, rows.Err()
}

// FindPengelolaTarget — baris pengelola pada koperasi tertentu (tenant gate).
func (r *PengelolaAccessRepository) FindPengelolaTarget(
	ctx context.Context, koperasiID, idPengelola int,
) (*models.PengelolaAccessTarget, error) {
	var item models.PengelolaAccessTarget
	err := r.db.QueryRow(ctx, `
		SELECT p.id_karyawan, p.id_koperasi, p.id_individu, p.id_unit_kerja, p.nip,
		       TRIM(CONCAT_WS(' ', i.nama_depan, i.nama_belakang)), p.status, p.id_template
		FROM pengelola p
		LEFT JOIN individu i ON i.id_individu = p.id_individu
		WHERE p.id_koperasi = $1 AND p.id_karyawan = $2`,
		koperasiID, idPengelola,
	).Scan(&item.ID, &item.IDKoperasi, &item.IDIndividu, &item.IDUnitKerja, &item.NIP,
		&item.Nama, &item.Status, &item.IDTemplate)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// PengelolaStatusForUser — status baris pengelola milik user pada koperasi.
//
// Dipakai A8 untuk membedakan `409 PENGELOLA_NONAKTIF` dari
// `404 PENGELOLA_NOT_FOUND`: ScopeService hanya membaca pengelola berstatus
// 'Aktif', sehingga status mentah perlu dibaca terpisah agar kode error kontrak
// tetap tepat. Prioritas baris mengikuti ScopeService.Resolve (id_karyawan ASC).
func (r *PengelolaAccessRepository) PengelolaStatusForUser(
	ctx context.Context, koperasiID, userID int,
) (string, error) {
	var status string
	err := r.db.QueryRow(ctx, `
		SELECT p.status
		FROM pengelola p
		JOIN users u ON u.id_individu = p.id_individu
		WHERE p.id_koperasi = $1 AND u.id_user = $2
		ORDER BY p.id_karyawan
		LIMIT 1`, koperasiID, userID).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", err
	}
	return status, nil
}

// PengelolaStatusForUserAnyKoperasi — status baris pengelola milik user,
// lintas koperasi. Dipakai `/me/pengelola` ketika koperasi belum diketahui.
func (r *PengelolaAccessRepository) PengelolaStatusForUserAnyKoperasi(
	ctx context.Context, userID int,
) (string, error) {
	var status string
	err := r.db.QueryRow(ctx, `
		SELECT p.status
		FROM pengelola p
		JOIN users u ON u.id_individu = p.id_individu
		WHERE u.id_user = $1
		ORDER BY p.id_karyawan
		LIMIT 1`, userID).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", err
	}
	return status, nil
}

// UserIDsForTemplate — user ID pengelola yang memakai satu template.
// Dipakai invalidasi cache permission setelah template berubah (AC31).
func (r *PengelolaAccessRepository) UserIDsForTemplate(
	ctx context.Context, idTemplate string,
) ([]int, error) {
	return r.userIDQuery(ctx, `
		SELECT DISTINCT u.id_user
		FROM pengelola p
		JOIN users u ON u.id_individu = p.id_individu
		WHERE p.id_template = $1
		ORDER BY u.id_user`, idTemplate)
}

// UserIDsForPengelola — user ID pemilik baris pengelola (AC31/A6/A7).
func (r *PengelolaAccessRepository) UserIDsForPengelola(
	ctx context.Context, koperasiID, idPengelola int,
) ([]int, error) {
	return r.userIDQuery(ctx, `
		SELECT DISTINCT u.id_user
		FROM pengelola p
		JOIN users u ON u.id_individu = p.id_individu
		WHERE p.id_koperasi = $1 AND p.id_karyawan = $2
		ORDER BY u.id_user`, koperasiID, idPengelola)
}

func (r *PengelolaAccessRepository) userIDQuery(
	ctx context.Context, query string, args ...any,
) ([]int, error) {
	rows, err := r.db.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	ids := make([]int, 0)
	for rows.Next() {
		var id int
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

// UnitUsahaForPengelola — ringkasan unit usaha aktif milik pengelola (A8).
func (r *PengelolaAccessRepository) UnitUsahaForPengelola(
	ctx context.Context, idUnitKerja int,
) (*models.AccessUnitUsaha, error) {
	var item models.AccessUnitUsaha
	err := r.db.QueryRow(ctx, `
		SELECT uk.id_unit_kerja, uk.nama_unit,
		       COALESCE(ju.nama, uk.jenis), uk.alamat, uk.status,
		       COALESCE(ARRAY(
		           SELECT jsonb_array_elements_text(uk.modul_aktif)
		       ), ARRAY[]::text[])
		FROM unit_kerja uk
		LEFT JOIN jenis_unit_usaha ju ON ju.kode = uk.jenis_utama
		WHERE uk.id_unit_kerja = $1`, idUnitKerja,
	).Scan(&item.IDUnitUsaha, &item.NamaUnit, &item.JenisLabel, &item.Alamat,
		&item.Status, &item.ModulAktif)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if item.ModulAktif == nil {
		item.ModulAktif = []string{}
	}
	return &item, nil
}

// SetPengelolaTemplate — ganti template aktif tanpa mengubah unit (A7).
func (r *PengelolaAccessRepository) SetPengelolaTemplate(
	ctx context.Context, koperasiID, idPengelola int, idTemplate *string,
) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE pengelola
		SET id_template = $3, updated_at = NOW()
		WHERE id_koperasi = $1 AND id_karyawan = $2`,
		koperasiID, idPengelola, idTemplate)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// ----------------------------------------------------------------------------
// Direct grant (hak_akses_pengelola)
// ----------------------------------------------------------------------------

// DirectGrant — satu baris override langsung.
type DirectGrant struct {
	Code              string
	IDUnitKerja       *int
	IDKaryawan        int
	TanggalDitetapkan string
}

const directGrantSelect = `
	SELECT hap.id_karyawan, hap.kode_permission,
	       NULLIF(to_jsonb(hap) ->> 'id_unit_kerja', '')::int,
	       to_char(hap.tanggal_ditetapkan, 'YYYY-MM-DD')
	FROM hak_akses_pengelola hap
	JOIN pengelola p ON p.id_karyawan = hap.id_karyawan`

// ListDirectGrants — override langsung pengelola pada satu koperasi.
// idPengelola = 0 berarti seluruh pengelola koperasi.
func (r *PengelolaAccessRepository) ListDirectGrants(
	ctx context.Context, koperasiID, idPengelola int,
) ([]DirectGrant, error) {
	rows, err := r.db.Query(ctx, directGrantSelect+`
		WHERE p.id_koperasi = $1 AND ($2 = 0 OR hap.id_karyawan = $2)
		ORDER BY hap.id_karyawan, hap.kode_permission`, koperasiID, idPengelola)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]DirectGrant, 0)
	for rows.Next() {
		var item DirectGrant
		if err := rows.Scan(&item.IDKaryawan, &item.Code, &item.IDUnitKerja,
			&item.TanggalDitetapkan); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

// HasUnitScopeColumn — apakah `hak_akses_pengelola.id_unit_kerja` sudah ada.
// Kolom ini belum dibuat oleh scripts/01-init-db.sql sehingga penulisan scope
// unit bersifat kondisional. Pemeriksaan sengaja tidak dibatasi `current_schema`
// agar skema `public` pada search_path tetap terdeteksi.
func (r *PengelolaAccessRepository) HasUnitScopeColumn(ctx context.Context) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM information_schema.columns
			WHERE table_name = 'hak_akses_pengelola'
			  AND column_name = 'id_unit_kerja'
			  AND table_schema NOT IN ('pg_catalog', 'information_schema')
		)`).Scan(&exists)
	return exists, err
}

// ReplaceDirectGrants — replace-all override langsung satu pengelola.
// idUnitKerja membatasi grant pada satu unit; hanya disimpan bila kolom scope
// unit tersedia.
func (r *PengelolaAccessRepository) ReplaceDirectGrants(
	ctx context.Context, idPengelola, actorID int, idUnitKerja *int, codes []string,
) error {
	if _, err := r.db.Exec(ctx,
		`DELETE FROM hak_akses_pengelola WHERE id_karyawan = $1`, idPengelola,
	); err != nil {
		return err
	}
	if len(codes) == 0 {
		return nil
	}
	hasUnit, err := r.HasUnitScopeColumn(ctx)
	if err != nil {
		return err
	}
	columns := "(id_karyawan, kode_permission, ditetapkan_oleh, tanggal_ditetapkan)"
	values := "$1, unnest($2::varchar[]), $3, CURRENT_DATE"
	args := []any{idPengelola, codes, actorID}
	conflict := ""
	if hasUnit && idUnitKerja != nil {
		columns = "(id_karyawan, kode_permission, id_unit_kerja, ditetapkan_oleh, tanggal_ditetapkan)"
		values = "$1, unnest($2::varchar[]), $4, $3, CURRENT_DATE"
		args = append(args, *idUnitKerja)
		// Baris lama sudah dihapus di atas, jadi tidak ada konflik primary key.
		conflict = " ON CONFLICT DO NOTHING"
	}
	_, err = r.db.Exec(ctx,
		`INSERT INTO hak_akses_pengelola `+columns+` SELECT `+values+conflict, args...)
	return err
}

// permissionLabel — label tampilan dari aksi katalog (`transaksi.create` →
// `Transaksi Create`). Dipakai katalog & baris permission template.
func permissionLabel(aksi string) string {
	parts := strings.FieldsFunc(strings.TrimSpace(aksi), func(r rune) bool {
		return r == '.' || r == '_' || r == '-' || r == ' '
	})
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		if part == "" {
			continue
		}
		runes := []rune(part)
		runes[0] = []rune(strings.ToUpper(string(runes[0])))[0]
		out = append(out, string(runes))
	}
	return strings.Join(out, " ")
}
