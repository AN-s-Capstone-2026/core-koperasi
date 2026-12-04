package services

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// Error modul akses pengelola (docs/api/11-pengelola-access-endpoints.md).
var (
	// ErrAccessTemplateNotFound — template tidak ada atau milik koperasi lain.
	ErrAccessTemplateNotFound = errors.New("access template not found")
	// ErrAccessTemplateImmutable — template SYSTEM tidak boleh diubah/dihapus.
	ErrAccessTemplateImmutable = errors.New("system template is immutable")
	// ErrAccessTemplateInUse — template masih dipakai pengelola (409).
	ErrAccessTemplateInUse = errors.New("access template is still assigned")
	// ErrAccessInvalidInput — payload/parameter tidak valid (400).
	ErrAccessInvalidInput = errors.New("invalid pengelola access input")
	// ErrAccessPengelolaNotFound — pengelola tidak ada pada koperasi ini (404).
	ErrAccessPengelolaNotFound = errors.New("pengelola not found")
	// ErrAccessPengelolaInactive — pengelola tidak berstatus Aktif (409).
	ErrAccessPengelolaInactive = errors.New("pengelola is not active")
	// ErrAccessForbidden — pemanggil tidak berwenang (403).
	ErrAccessForbidden = errors.New("forbidden for pengelola access module")
)

// ErrAccessTemplateDuplicate — kode template custom sudah dipakai koperasi ini.
// Kontrak tidak mendefinisikan kode khusus; handler memetakannya sebagai
// 400 VALIDATION_ERROR dengan details.code.
var ErrAccessTemplateDuplicate = errors.New("access template code already exists")

// AccessOperationError — error terstruktur yang sudah membawa status HTTP dan
// kode kontrak, supaya handler tidak perlu menebak.
type AccessOperationError struct {
	HTTPStatus int
	Code       string
	Message    string
	Details    any
}

func (e *AccessOperationError) Error() string {
	return fmt.Sprintf("%s: %s", e.Code, e.Message)
}

func accessOpError(status int, code, message string, details any) *AccessOperationError {
	return &AccessOperationError{HTTPStatus: status, Code: code, Message: message, Details: details}
}

// AccessMutationResult — hasil mutasi yang bisa diputar ulang secara idempoten.
type AccessMutationResult struct {
	StatusCode int
	Body       []byte
	Replayed   bool
}

// AccessTemplateCreateInput — body A3.
type AccessTemplateCreateInput struct {
	Name          string   `json:"name"`
	Description   *string  `json:"description"`
	Permissions   []string `json:"permissions"`
	DuplicateFrom *string  `json:"duplicate_from"`
}

// AccessTemplatePatchInput — body A5 (partial update).
type AccessTemplatePatchInput struct {
	Name           *string   `json:"name"`
	Description    *string   `json:"description"`
	SetDescription bool      `json:"-"`
	Permissions    *[]string `json:"permissions"`
}

// AccessPengelolaFilter — filter daftar pengelola + akses.
type AccessPengelolaFilter struct {
	Status      *string
	IDUnitKerja *int
	IDTemplate  *string
	Query       *string
	Page        int
	Limit       int
}

// PengelolaAccessService — logika modul template hak akses pengelola.
type PengelolaAccessService struct {
	pool  *pgxpool.Pool
	repo  *repositories.PengelolaAccessRepository
	scope *ScopeService
	idem  *IdempotencyService
	// permSvc dipakai untuk membatalkan cache permission pengelola yang
	// terdampak mutasi (A3–A7). Bila nil, cache tidak dibatalkan.
	permSvc *PermissionService
}

func NewPengelolaAccessService(
	pool *pgxpool.Pool,
	repo *repositories.PengelolaAccessRepository,
	scope *ScopeService,
	idem *IdempotencyService,
) *PengelolaAccessService {
	return &PengelolaAccessService{pool: pool, repo: repo, scope: scope, idem: idem}
}

// SetPermissionService menyuntikkan cache permission agar mutasi template,
// penugasan, dan grant langsung membatalkan entri `perm:user:*` pengelola yang
// terdampak. Kontrak AC31: "Permission cache entries for affected pengelola are
// invalidated on any mutation".
func (s *PengelolaAccessService) SetPermissionService(permSvc *PermissionService) {
	s.permSvc = permSvc
}

// accessInvalidatePengelolaCache membuang cache permission untuk daftar user.
// Kegagalan dikembalikan agar operasi tidak tampak sukses padahal cache masih
// menyajikan permission lama; pola ini sama dengan PengelolaService.
func (s *PengelolaAccessService) accessInvalidatePengelolaCache(
	ctx context.Context, userIDs []int,
) error {
	if s.permSvc == nil {
		return nil
	}
	for _, userID := range userIDs {
		if userID <= 0 {
			continue
		}
		if err := s.permSvc.InvalidateCache(ctx, userID); err != nil {
			return fmt.Errorf("invalidate permission cache: %w", err)
		}
	}
	return nil
}

// ----------------------------------------------------------------------------
// Otorisasi
// ----------------------------------------------------------------------------

// accessResolveActor menurunkan Actor untuk koperasi pemanggil. Bila
// koperasiID tidak diberikan (endpoint `/me` dan katalog global), koperasi
// diturunkan dari keanggotaan pengurus aktif user.
func (s *PengelolaAccessService) accessResolveActor(
	ctx context.Context, userID int, koperasiID *int,
) (Actor, error) {
	if userID <= 0 {
		return Actor{}, ErrScopeForbidden
	}
	if koperasiID != nil && *koperasiID > 0 {
		return s.scope.Resolve(ctx, userID, *koperasiID)
	}
	id, err := s.accessPrimaryPengurusKoperasi(ctx, userID)
	if err != nil {
		return Actor{}, err
	}
	return s.scope.Resolve(ctx, userID, id)
}

func (s *PengelolaAccessService) accessPrimaryPengurusKoperasi(
	ctx context.Context, userID int,
) (int, error) {
	var id int
	err := s.pool.QueryRow(ctx, `
		SELECT koperasi_id FROM (
			SELECT a.id_koperasi AS koperasi_id, 1 AS prioritas
			FROM jabatan_anggota ja
			JOIN anggota a ON a.id_anggota = ja.id_anggota
			JOIN users u ON u.id_individu = a.id_individu
			JOIN struktural st
			  ON st.id_koperasi = a.id_koperasi
			 AND st.id_jabatan = ja.id_jabatan
			 AND st.status = 'Aktif'
			WHERE u.id_user = $1
			  AND ja.status = 'Aktif'
			  AND ja.periode_mulai <= $2::date
			  AND (ja.periode_selesai IS NULL OR ja.periode_selesai >= $2::date)
			UNION ALL
			SELECT p.id_koperasi, 2
			FROM pengelola p
			JOIN users u ON u.id_individu = p.id_individu
			WHERE u.id_user = $1 AND p.status = 'Aktif'
			UNION ALL
			SELECT a.id_koperasi, 3
			FROM anggota a
			JOIN users u ON u.id_individu = a.id_individu
			WHERE u.id_user = $1 AND a.status_keanggotaan = 'Aktif'
		) AS kandidat
		ORDER BY prioritas, koperasi_id
		LIMIT 1`, userID, jakartaTodayString()).Scan(&id)
	if err != nil {
		return 0, ErrScopeForbidden
	}
	return id, nil
}

// accessRequireAny memaksa pemanggil memegang minimal satu permission.
func (s *PengelolaAccessService) accessRequireAny(
	ctx context.Context, actor Actor, codes ...string,
) error {
	var lastErr error
	for _, code := range codes {
		err := s.scope.RequirePermission(ctx, actor, code)
		if err == nil {
			return nil
		}
		if !errors.Is(err, ErrScopeForbidden) {
			return err
		}
		lastErr = err
	}
	if lastErr == nil {
		lastErr = ErrScopeForbidden
	}
	return lastErr
}

// accessActorForTemplate memvalidasi otorisasi template read (A2/A4).
func (s *PengelolaAccessService) accessActorForTemplate(
	ctx context.Context, userID, koperasiID int,
) (Actor, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if err != nil {
		return Actor{}, err
	}
	if err := s.accessRequireAny(ctx, actor,
		"access_template.view", "unit.manager.assign",
	); err != nil {
		return Actor{}, err
	}
	return actor, nil
}

// ----------------------------------------------------------------------------
// A1 — katalog permission
// ----------------------------------------------------------------------------

// PermissionCatalog — A1. Hanya Pengurus yang boleh membaca katalog
// assignable (kontrak kolom Auth: Pengurus).
func (s *PengelolaAccessService) PermissionCatalog(
	ctx context.Context, userID int, koperasiID *int,
) ([]models.AccessPermissionModule, error) {
	actor, err := s.accessResolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if !actor.Pengurus {
		return nil, ErrAccessForbidden
	}
	items, err := s.repo.PermissionCatalog(ctx)
	if err != nil {
		return nil, err
	}
	return accessGroupCatalog(items), nil
}

// ----------------------------------------------------------------------------
// A2/A4 — baca template
// ----------------------------------------------------------------------------

// ListTemplates — A2.
func (s *PengelolaAccessService) ListTemplates(
	ctx context.Context, userID, koperasiID int,
) ([]models.AccessTemplate, error) {
	if _, err := s.accessActorForTemplate(ctx, userID, koperasiID); err != nil {
		return nil, err
	}
	return s.repo.ListTemplates(ctx, koperasiID)
}

// TemplateDetail — A4.
func (s *PengelolaAccessService) TemplateDetail(
	ctx context.Context, userID, koperasiID int, idTemplate string,
) (*models.AccessTemplateDetail, error) {
	if _, err := s.accessActorForTemplate(ctx, userID, koperasiID); err != nil {
		return nil, err
	}
	idTemplate = strings.TrimSpace(idTemplate)
	if idTemplate == "" {
		return nil, ErrAccessInvalidInput
	}
	template, err := s.repo.FindTemplate(ctx, koperasiID, idTemplate)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrAccessTemplateNotFound
	}
	if err != nil {
		return nil, err
	}
	rows, err := s.repo.TemplatePermissionRows(ctx, idTemplate)
	if err != nil {
		return nil, err
	}
	return &models.AccessTemplateDetail{
		AccessTemplate:    *template,
		PermissionModules: accessGroupTemplateRows(rows),
	}, nil
}

// ----------------------------------------------------------------------------
// A3 — buat/duplikasi template custom (idempoten)
// ----------------------------------------------------------------------------

// CreateTemplate — A3. Idempotency-Key wajib (kontrak A3–A7).
func (s *PengelolaAccessService) CreateTemplate(
	ctx context.Context, userID, koperasiID int,
	key, requestHash string,
	in AccessTemplateCreateInput,
) (*AccessMutationResult, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.scope.RequirePermission(ctx, actor, "access_template.create"); err != nil {
		return nil, err
	}
	return s.accessRunMutation(ctx, koperasiID, key, requestHash, func() (any, int, error) {
		template, err := s.accessCreateTemplate(ctx, koperasiID, in)
		if err != nil {
			return nil, 0, err
		}
		return template, 201, nil
	})
}

func (s *PengelolaAccessService) accessCreateTemplate(
	ctx context.Context, koperasiID int, in AccessTemplateCreateInput,
) (*models.AccessTemplate, error) {
	name := strings.TrimSpace(in.Name)
	if err := accessValidateTemplateName(name); err != nil {
		return nil, err
	}
	description := accessTrimOptional(in.Description)

	codes, err := s.accessValidatePermissions(ctx, in.Permissions)
	if err != nil {
		return nil, err
	}

	// duplicate_from hanya menyalin permission, tidak menyalin assignment.
	if in.DuplicateFrom != nil {
		source := strings.TrimSpace(*in.DuplicateFrom)
		if source != "" {
			exists, err := s.repo.TemplateExistsForKoperasi(ctx, koperasiID, source)
			if err != nil {
				return nil, err
			}
			if !exists {
				return nil, ErrAccessTemplateNotFound
			}
			if codes == nil {
				copied, err := s.repo.TemplatePermissionRows(ctx, source)
				if err != nil {
					return nil, err
				}
				codes = make([]string, 0, len(copied))
				for _, row := range copied {
					codes = append(codes, row.Code)
				}
			}
		}
	}
	if codes == nil {
		codes = []string{}
	}

	code := accessTemplateCode(name)
	idTemplate := accessCustomTemplateID(koperasiID, code)

	codeTaken, err := s.repo.TemplateCodeExists(ctx, koperasiID, code)
	if err != nil {
		return nil, err
	}
	idTaken, err := s.repo.TemplateIDExists(ctx, idTemplate)
	if err != nil {
		return nil, err
	}
	if codeTaken || idTaken {
		return nil, accessOpError(400, "VALIDATION_ERROR",
			"kode template sudah dipakai pada koperasi ini",
			map[string]any{"code": code})
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	if err := repo.CreateTemplate(ctx, idTemplate, koperasiID, code, name, description); err != nil {
		if errors.Is(err, repositories.ErrDuplicate) {
			return nil, accessOpError(400, "VALIDATION_ERROR",
				"kode template sudah dipakai pada koperasi ini",
				map[string]any{"code": code})
		}
		return nil, err
	}
	if err := repo.ReplaceTemplatePermissions(ctx, idTemplate, codes); err != nil {
		return nil, err
	}
	created, err := repo.FindTemplate(ctx, koperasiID, idTemplate)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return created, nil
}

// ----------------------------------------------------------------------------
// A5 — ubah template custom (idempoten)
// ----------------------------------------------------------------------------

// UpdateTemplate — A5. Template SYSTEM → 403 SYSTEM_TEMPLATE_IMMUTABLE.
func (s *PengelolaAccessService) UpdateTemplate(
	ctx context.Context, userID, koperasiID int,
	idTemplate, key, requestHash string,
	in AccessTemplatePatchInput,
) (*AccessMutationResult, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.scope.RequirePermission(ctx, actor, "access_template.update"); err != nil {
		return nil, err
	}
	idTemplate = strings.TrimSpace(idTemplate)
	if idTemplate == "" {
		return nil, ErrAccessInvalidInput
	}
	return s.accessRunMutation(ctx, koperasiID, key, requestHash, func() (any, int, error) {
		template, err := s.accessUpdateTemplate(ctx, koperasiID, idTemplate, in)
		if err != nil {
			return nil, 0, err
		}
		// A5: permission template berubah → cache pengelola pemakainya basi.
		if in.Permissions != nil {
			affected, err := s.repo.UserIDsForTemplate(ctx, idTemplate)
			if err != nil {
				return nil, 0, err
			}
			if err := s.accessInvalidatePengelolaCache(ctx, affected); err != nil {
				return nil, 0, err
			}
		}
		return template, 200, nil
	})
}

func (s *PengelolaAccessService) accessUpdateTemplate(
	ctx context.Context, koperasiID int, idTemplate string, in AccessTemplatePatchInput,
) (*models.AccessTemplate, error) {
	current, err := s.repo.FindTemplate(ctx, koperasiID, idTemplate)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrAccessTemplateNotFound
	}
	if err != nil {
		return nil, err
	}
	if current.Source == "SYSTEM" {
		return nil, ErrAccessTemplateImmutable
	}
	if in.Name == nil && !in.SetDescription && in.Permissions == nil {
		return nil, ErrAccessInvalidInput
	}

	var name *string
	if in.Name != nil {
		trimmed := strings.TrimSpace(*in.Name)
		if err := accessValidateTemplateName(trimmed); err != nil {
			return nil, err
		}
		name = &trimmed
	}
	var description *string
	if in.SetDescription {
		description = accessTrimOptional(in.Description)
	}
	var codes []string
	if in.Permissions != nil {
		codes, err = s.accessValidatePermissions(ctx, *in.Permissions)
		if err != nil {
			return nil, err
		}
		if codes == nil {
			codes = []string{}
		}
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	if name != nil || in.SetDescription {
		if err := repo.UpdateTemplateIdentity(ctx, koperasiID, idTemplate,
			name, description, in.SetDescription,
		); err != nil {
			if errors.Is(err, repositories.ErrNotFound) {
				return nil, ErrAccessTemplateNotFound
			}
			return nil, err
		}
	}
	if in.Permissions != nil {
		if err := repo.ReplaceTemplatePermissions(ctx, idTemplate, codes); err != nil {
			return nil, err
		}
	}
	if err := repo.TouchTemplate(ctx, idTemplate); err != nil {
		return nil, err
	}
	updated, err := repo.FindTemplate(ctx, koperasiID, idTemplate)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return updated, nil
}

// ----------------------------------------------------------------------------
// A6 — hapus template custom (idempoten)
// ----------------------------------------------------------------------------

// DeleteTemplate — A6. Tidak ada force-delete; template terpakai → 409.
func (s *PengelolaAccessService) DeleteTemplate(
	ctx context.Context, userID, koperasiID int,
	idTemplate, key, requestHash string,
) (*AccessMutationResult, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.scope.RequirePermission(ctx, actor, "access_template.delete"); err != nil {
		return nil, err
	}
	idTemplate = strings.TrimSpace(idTemplate)
	if idTemplate == "" {
		return nil, ErrAccessInvalidInput
	}
	return s.accessRunMutation(ctx, koperasiID, key, requestHash, func() (any, int, error) {
		current, err := s.repo.FindTemplate(ctx, koperasiID, idTemplate)
		if errors.Is(err, repositories.ErrNotFound) {
			return nil, 0, ErrAccessTemplateNotFound
		}
		if err != nil {
			return nil, 0, err
		}
		if current.Source == "SYSTEM" {
			return nil, 0, ErrAccessTemplateImmutable
		}
		if current.AssignedManagerCount > 0 {
			return nil, 0, &AccessOperationError{
				HTTPStatus: 409, Code: "TEMPLATE_IN_USE",
				Message: "template masih dipakai pengelola",
				Details: map[string]any{
					"assigned_manager_count": current.AssignedManagerCount,
				},
			}
		}
		if err := s.repo.DeleteTemplate(ctx, koperasiID, idTemplate); err != nil {
			if errors.Is(err, repositories.ErrNotFound) {
				return nil, 0, ErrAccessTemplateNotFound
			}
			return nil, 0, err
		}
		// A6: template dihapus; cache permission pemakai lama dibersihkan
		// (tidak ada pemakai tersisa karena TEMPLATE_IN_USE dijaga di atas,
		// tetapi invalidasi tetap dijalankan bila ada user terdaftar).
		affected, err := s.repo.UserIDsForTemplate(ctx, idTemplate)
		if err != nil {
			return nil, 0, err
		}
		if err := s.accessInvalidatePengelolaCache(ctx, affected); err != nil {
			return nil, 0, err
		}
		return map[string]any{
			"id_template": idTemplate,
			"deleted":     true,
		}, 200, nil
	})
}

// ----------------------------------------------------------------------------
// A7 — ganti template pengelola (idempoten)
// ----------------------------------------------------------------------------

// AssignTemplate — A7. Unit pengelola tidak diubah; template tenant lain 404.
func (s *PengelolaAccessService) AssignTemplate(
	ctx context.Context, userID, koperasiID, idPengelola int,
	idTemplate, key, requestHash string,
) (*AccessMutationResult, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.scope.RequirePermission(ctx, actor, "unit.manager.assign"); err != nil {
		return nil, err
	}
	if idPengelola <= 0 {
		return nil, ErrAccessInvalidInput
	}
	idTemplate = strings.TrimSpace(idTemplate)
	if idTemplate == "" {
		return nil, ErrAccessInvalidInput
	}
	return s.accessRunMutation(ctx, koperasiID, key, requestHash, func() (any, int, error) {
		if _, err := s.accessRequireActivePengelola(ctx, koperasiID, idPengelola); err != nil {
			return nil, 0, err
		}
		exists, err := s.repo.TemplateExistsForKoperasi(ctx, koperasiID, idTemplate)
		if err != nil {
			return nil, 0, err
		}
		if !exists {
			return nil, 0, ErrAccessTemplateNotFound
		}
		if err := s.repo.SetPengelolaTemplate(ctx, koperasiID, idPengelola, &idTemplate); err != nil {
			if errors.Is(err, repositories.ErrNotFound) {
				return nil, 0, ErrAccessPengelolaNotFound
			}
			return nil, 0, err
		}
		assignment, err := s.accessAssignment(ctx, koperasiID, idPengelola)
		if err != nil {
			return nil, 0, err
		}
		// A7: template pengelola berganti → permission efektifnya berubah.
		affected, err := s.repo.UserIDsForPengelola(ctx, koperasiID, idPengelola)
		if err != nil {
			return nil, 0, err
		}
		if err := s.accessInvalidatePengelolaCache(ctx, affected); err != nil {
			return nil, 0, err
		}
		return assignment, 200, nil
	})
}

// ----------------------------------------------------------------------------
// Daftar & detail akses pengelola
// ----------------------------------------------------------------------------

// ListPengelolaAccess — daftar pengelola + template + permission efektif.
func (s *PengelolaAccessService) ListPengelolaAccess(
	ctx context.Context, userID, koperasiID int, filter AccessPengelolaFilter,
) ([]models.PengelolaAccessListItem, int, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if err != nil {
		return nil, 0, err
	}
	if err := s.accessRequireAny(ctx, actor,
		"access_template.view", "unit.manager.assign",
	); err != nil {
		return nil, 0, err
	}
	if filter.Page < 1 || filter.Limit < 1 || filter.Limit > 100 {
		return nil, 0, ErrAccessInvalidInput
	}
	maxInt := int(^uint(0) >> 1)
	if filter.Page-1 > maxInt/filter.Limit {
		return nil, 0, ErrAccessInvalidInput
	}

	items, total, err := s.repo.ListPengelolaAccess(ctx, koperasiID, repositories.PengelolaAccessListFilter{
		Status:      filter.Status,
		IDUnitKerja: filter.IDUnitKerja,
		IDTemplate:  filter.IDTemplate,
		Query:       filter.Query,
		Limit:       filter.Limit,
		Offset:      (filter.Page - 1) * filter.Limit,
	})
	if err != nil {
		return nil, 0, err
	}
	if len(items) == 0 {
		return items, total, nil
	}

	templatePerms, err := s.repo.TemplatePermissionMap(ctx, koperasiID)
	if err != nil {
		return nil, 0, err
	}
	grants, err := s.repo.ListDirectGrants(ctx, koperasiID, 0)
	if err != nil {
		return nil, 0, err
	}
	grantsByPengelola := accessGroupGrants(grants)

	for i := range items {
		var templateList []string
		if items[i].AccessTemplate != nil {
			templateList = templatePerms[items[i].AccessTemplate.IDTemplate]
		}
		tmpl, direct, effective := accessEffectivePermissions(
			templateList, grantsByPengelola[items[i].IDKaryawan], items[i].IDUnitKerja,
		)
		items[i].TemplatePermissions = tmpl
		items[i].DirectPermissions = direct
		items[i].Permissions = effective
	}
	return items, total, nil
}

// PengelolaAccessDetail — permission efektif satu pengelola.
func (s *PengelolaAccessService) PengelolaAccessDetail(
	ctx context.Context, userID, koperasiID, idPengelola int,
) (*models.PengelolaAccessDetail, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.accessRequireAny(ctx, actor,
		"access_template.view", "unit.manager.assign",
	); err != nil {
		return nil, err
	}
	if idPengelola <= 0 {
		return nil, ErrAccessInvalidInput
	}
	target, err := s.repo.FindPengelolaTarget(ctx, koperasiID, idPengelola)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrAccessPengelolaNotFound
	}
	if err != nil {
		return nil, err
	}
	return s.accessDetail(ctx, koperasiID, target)
}

func (s *PengelolaAccessService) accessDetail(
	ctx context.Context, koperasiID int, target *models.PengelolaAccessTarget,
) (*models.PengelolaAccessDetail, error) {
	detail := &models.PengelolaAccessDetail{
		IDKaryawan:  target.ID,
		IDKoperasi:  target.IDKoperasi,
		NIP:         target.NIP,
		Nama:        target.Nama,
		Status:      target.Status,
		IDUnitKerja: target.IDUnitKerja,
	}
	if target.IDUnitKerja != nil {
		unit, err := s.repo.UnitUsahaForPengelola(ctx, *target.IDUnitKerja)
		if err != nil && !errors.Is(err, repositories.ErrNotFound) {
			return nil, err
		}
		if unit != nil {
			detail.NamaUnit = &unit.NamaUnit
		}
	}

	var templateList []string
	if target.IDTemplate != nil {
		template, err := s.repo.FindTemplate(ctx, koperasiID, *target.IDTemplate)
		if err != nil && !errors.Is(err, repositories.ErrNotFound) {
			return nil, err
		}
		if template != nil {
			detail.AccessTemplate = &models.AccessTemplateRef{
				IDTemplate: template.IDTemplate,
				Code:       template.Code,
				Name:       template.Name,
				Source:     template.Source,
			}
			templateList = template.Permissions
		}
	}

	grants, err := s.repo.ListDirectGrants(ctx, koperasiID, target.ID)
	if err != nil {
		return nil, err
	}
	tmpl, _, effective := accessEffectivePermissions(templateList, grants, target.IDUnitKerja)
	detail.TemplatePermissions = tmpl
	detail.Permissions = effective
	detail.DirectGrants = make([]models.AccessDirectGrant, 0, len(grants))
	for _, grant := range grants {
		detail.DirectGrants = append(detail.DirectGrants, models.AccessDirectGrant{
			Code:              grant.Code,
			IDUnitKerja:       grant.IDUnitKerja,
			TanggalDitetapkan: grant.TanggalDitetapkan,
		})
	}
	return detail, nil
}

func (s *PengelolaAccessService) accessAssignment(
	ctx context.Context, koperasiID int, idPengelola int,
) (*models.PengelolaAccessAssignment, error) {
	target, err := s.repo.FindPengelolaTarget(ctx, koperasiID, idPengelola)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrAccessPengelolaNotFound
	}
	if err != nil {
		return nil, err
	}
	detail, err := s.accessDetail(ctx, koperasiID, target)
	if err != nil {
		return nil, err
	}
	return &models.PengelolaAccessAssignment{
		IDKaryawan:     detail.IDKaryawan,
		IDKoperasi:     detail.IDKoperasi,
		IDUnitKerja:    detail.IDUnitKerja,
		AccessTemplate: detail.AccessTemplate,
		Permissions:    detail.Permissions,
	}, nil
}

// ----------------------------------------------------------------------------
// Override langsung (hak_akses_pengelola)
// ----------------------------------------------------------------------------

// SetDirectPermissions — replace-all override langsung satu pengelola.
// Endpoint ini di luar A1–A8 sehingga Idempotency-Key tidak diwajibkan.
func (s *PengelolaAccessService) SetDirectPermissions(
	ctx context.Context, userID, koperasiID, idPengelola int,
	codes []string, idUnitKerja *int,
) (*models.PengelolaAccessDetail, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.scope.RequirePermission(ctx, actor, "unit.manager.assign"); err != nil {
		return nil, err
	}
	if idPengelola <= 0 {
		return nil, ErrAccessInvalidInput
	}
	target, err := s.accessRequireActivePengelola(ctx, koperasiID, idPengelola)
	if err != nil {
		return nil, err
	}
	if idUnitKerja != nil {
		if *idUnitKerja <= 0 {
			return nil, ErrAccessInvalidInput
		}
		if err := s.scope.RequireUnit(ctx, actor, *idUnitKerja); err != nil {
			return nil, err
		}
	}
	validated, err := s.accessValidatePermissions(ctx, codes)
	if err != nil {
		return nil, err
	}
	if validated == nil {
		validated = []string{}
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	if err := s.repo.WithTx(tx).ReplaceDirectGrants(
		ctx, idPengelola, actor.UserID, idUnitKerja, validated,
	); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	// Grant langsung berubah → permission efektif pengelola berubah.
	affected, err := s.repo.UserIDsForPengelola(ctx, koperasiID, idPengelola)
	if err != nil {
		return nil, err
	}
	if err := s.accessInvalidatePengelolaCache(ctx, affected); err != nil {
		return nil, err
	}
	return s.accessDetail(ctx, koperasiID, target)
}

// ----------------------------------------------------------------------------
// Pemeriksaan permission
// ----------------------------------------------------------------------------

// CheckPermission — cek satu kode permission efektif untuk pengelola.
func (s *PengelolaAccessService) CheckPermission(
	ctx context.Context, userID, koperasiID, idPengelola int, permission string,
) (*models.PengelolaAccessPermissionCheck, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	self := actor.PengelolaID != nil && *actor.PengelolaID == idPengelola
	if !self {
		if err := s.accessRequireAny(ctx, actor,
			"access_template.view", "unit.manager.assign",
		); err != nil {
			return nil, err
		}
	}
	permission = strings.TrimSpace(permission)
	if idPengelola <= 0 || permission == "" {
		return nil, ErrAccessInvalidInput
	}
	unknown, err := s.repo.UnknownPermissionCodes(ctx, []string{permission})
	if err != nil {
		return nil, err
	}
	if len(unknown) > 0 {
		return nil, accessOpError(400, "VALIDATION_ERROR",
			"kode permission tidak dikenal", map[string]any{"unknown": unknown})
	}

	// Pengelola tenant lain diperlakukan sebagai tidak ada.
	target, err := s.repo.FindPengelolaTarget(ctx, koperasiID, idPengelola)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrAccessPengelolaNotFound
	}
	if err != nil {
		return nil, err
	}

	var templateList []string
	if target.IDTemplate != nil {
		template, err := s.repo.FindTemplate(ctx, koperasiID, *target.IDTemplate)
		if err != nil && !errors.Is(err, repositories.ErrNotFound) {
			return nil, err
		}
		if template != nil {
			templateList = template.Permissions
		}
	}
	grants, err := s.repo.ListDirectGrants(ctx, koperasiID, target.ID)
	if err != nil {
		return nil, err
	}
	_, direct, effective := accessEffectivePermissions(templateList, grants, target.IDUnitKerja)

	result := &models.PengelolaAccessPermissionCheck{IDKaryawan: target.ID,
		Permission: permission,
		Source:     "NONE",
	}
	for _, code := range effective {
		if code != permission {
			continue
		}
		result.Allowed = true
		result.Source = "TEMPLATE"
		for _, granted := range direct {
			if granted == permission {
				result.Source = "DIRECT"
				break
			}
		}
		break
	}
	return result, nil
}

// ----------------------------------------------------------------------------
// A8 — konteks pengelola login
// ----------------------------------------------------------------------------

// MyPengelolaContext — A8. Tidak menerima ID unit dari klien.
func (s *PengelolaAccessService) MyPengelolaContext(
	ctx context.Context, userID int, koperasiID *int,
) (*models.PengelolaAccessContext, error) {
	actor, err := s.accessResolveActor(ctx, userID, koperasiID)
	if err != nil {
		// `/me/pengelola` tanpa id koperasi menurunkan koperasi dari peran
		// aktif; pengelola non-Aktif tanpa keanggotaan/jabatan tidak punya
		// peran aktif sama sekali. Kontrak A8 tetap membedakan
		// 409 PENGELOLA_NONAKTIF dari 404 PENGELOLA_NOT_FOUND, jadi status
		// baris mentah dibaca sebelum menyimpulkan 403.
		if koperasiID == nil &&
			(errors.Is(err, ErrScopeForbidden) || errors.Is(err, ErrScopeNotFound)) {
			status, statusErr := s.repo.PengelolaStatusForUserAnyKoperasi(ctx, userID)
			if statusErr == nil {
				if status != "Aktif" {
					return nil, ErrAccessPengelolaInactive
				}
				return nil, ErrAccessPengelolaNotFound
			}
			if !errors.Is(statusErr, repositories.ErrNotFound) {
				return nil, statusErr
			}
		}
		return nil, err
	}
	if !actor.IsPengelola() {
		// Pengelola non-Aktif tidak muncul sebagai pengelola pada Actor
		// (ScopeService hanya membaca baris 'Aktif'), padahal kontrak A8
		// membedakan 409 PENGELOLA_NONAKTIF dari 404 PENGELOLA_NOT_FOUND.
		status, statusErr := s.repo.PengelolaStatusForUser(ctx, actor.KoperasiID, userID)
		if statusErr != nil && !errors.Is(statusErr, repositories.ErrNotFound) {
			return nil, statusErr
		}
		if statusErr == nil && status != "Aktif" {
			return nil, ErrAccessPengelolaInactive
		}
		return nil, ErrAccessPengelolaNotFound
	}
	target, err := s.repo.FindPengelolaTarget(ctx, actor.KoperasiID, *actor.PengelolaID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrAccessPengelolaNotFound
	}
	if err != nil {
		return nil, err
	}

	result := &models.PengelolaAccessContext{
		IDPengelola: target.ID,
		IDKoperasi:  target.IDKoperasi,
		Status:      target.Status,
	}

	var namaKoperasi *string
	if err := s.pool.QueryRow(ctx,
		`SELECT nama_koperasi FROM koperasi WHERE id_koperasi = $1`, actor.KoperasiID,
	).Scan(&namaKoperasi); err != nil {
		return nil, err
	}
	result.NamaKoperasi = namaKoperasi

	if target.IDUnitKerja != nil {
		unit, err := s.repo.UnitUsahaForPengelola(ctx, *target.IDUnitKerja)
		if err != nil && !errors.Is(err, repositories.ErrNotFound) {
			return nil, err
		}
		result.UnitUsaha = unit
	}

	var templateList []string
	if target.IDTemplate != nil {
		template, err := s.repo.FindTemplate(ctx, actor.KoperasiID, *target.IDTemplate)
		if err != nil && !errors.Is(err, repositories.ErrNotFound) {
			return nil, err
		}
		if template != nil {
			result.AccessTemplate = &models.AccessTemplateRef{
				IDTemplate: template.IDTemplate,
				Code:       template.Code,
				Name:       template.Name,
				Source:     template.Source,
			}
			templateList = template.Permissions
		}
	}

	grants, err := s.repo.ListDirectGrants(ctx, actor.KoperasiID, target.ID)
	if err != nil {
		return nil, err
	}
	_, _, effective := accessEffectivePermissions(templateList, grants, target.IDUnitKerja)
	result.Permissions = effective
	return result, nil
}

// MyPermissions — permission efektif pemanggil sebagai pengelola.
func (s *PengelolaAccessService) MyPermissions(
	ctx context.Context, userID int, koperasiID *int,
) ([]string, error) {
	contextItems, err := s.MyPengelolaContext(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	return contextItems.Permissions, nil
}

// ----------------------------------------------------------------------------
// Helper internal
// ----------------------------------------------------------------------------

func (s *PengelolaAccessService) accessRequireActivePengelola(
	ctx context.Context, koperasiID, idPengelola int,
) (*models.PengelolaAccessTarget, error) {
	target, err := s.repo.FindPengelolaTarget(ctx, koperasiID, idPengelola)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrAccessPengelolaNotFound
	}
	if err != nil {
		return nil, err
	}
	if target.Status != "Aktif" {
		return nil, ErrAccessPengelolaInactive
	}
	return target, nil
}

// accessValidatePermissions menormalkan daftar kode permission dan menolak
// kode yang tidak ada pada katalog `permission`.
func (s *PengelolaAccessService) accessValidatePermissions(
	ctx context.Context, codes []string,
) ([]string, error) {
	normalized, err := accessNormalizePermissionCodes(codes)
	if err != nil {
		return nil, err
	}
	if normalized == nil {
		return nil, nil
	}
	unknown, err := s.repo.UnknownPermissionCodes(ctx, normalized)
	if err != nil {
		return nil, err
	}
	if len(unknown) > 0 {
		return nil, accessOpError(400, "VALIDATION_ERROR",
			"terdapat kode permission yang tidak dikenal",
			map[string]any{"unknown": unknown})
	}
	return normalized, nil
}

// accessRunMutation membungkus mutasi dengan klaim idempotensi bersama.
func (s *PengelolaAccessService) accessRunMutation(
	ctx context.Context, koperasiID int, key, requestHash string,
	exec func() (any, int, error),
) (*AccessMutationResult, error) {
	if s.idem == nil {
		return nil, errors.New("idempotency service is not configured")
	}
	claim, err := s.idem.Claim(ctx, koperasiID, key, requestHash)
	if errors.Is(err, ErrIdempotencyMissing) || errors.Is(err, ErrIdempotencyInvalid) {
		return nil, accessOpError(400, "IDEMPOTENCY_KEY_INVALID",
			"header Idempotency-Key wajib diisi dengan format yang didukung", nil)
	}
	if errors.Is(err, ErrIdempotencyReused) {
		return nil, accessOpError(422, "IDEMPOTENCY_KEY_REUSED",
			"Idempotency-Key sudah digunakan untuk request berbeda", nil)
	}
	if errors.Is(err, ErrIdempotencyInProgress) {
		return nil, accessOpError(409, "REQUEST_IN_PROGRESS",
			"request dengan Idempotency-Key ini masih diproses", nil)
	}
	if err != nil {
		return nil, err
	}
	if claim.Replayed {
		return &AccessMutationResult{
			StatusCode: claim.HTTPStatus,
			Body:       claim.Body,
			Replayed:   true,
		}, nil
	}

	data, status, opErr := exec()
	if opErr != nil {
		s.idem.Release(ctx, koperasiID, key)
		return nil, opErr
	}
	body, err := json.Marshal(accessSuccessEnvelope{Success: true, Data: data})
	if err != nil {
		s.idem.Release(ctx, koperasiID, key)
		return nil, err
	}
	s.idem.Complete(ctx, koperasiID, key, status, body)
	return &AccessMutationResult{StatusCode: status, Body: body}, nil
}

type accessSuccessEnvelope struct {
	Success bool   `json:"success"`
	Message string `json:"message,omitempty"`
	Data    any    `json:"data,omitempty"`
}

// accessValidateTemplateName — nama template minimal 3 karakter (kontrak UI).
func accessValidateTemplateName(name string) error {
	length := len([]rune(name))
	if length < 3 || length > 80 {
		return accessOpError(400, "VALIDATION_ERROR",
			"name wajib diisi dengan panjang 3 sampai 80 karakter", nil)
	}
	return nil
}

// accessNormalizePermissionCodes — trim, buang duplikat, urutkan.
// Mengembalikan nil bila masukan tidak diberikan (agar "tidak diubah" bisa
// dibedakan dari "kosongkan").
func accessNormalizePermissionCodes(codes []string) ([]string, error) {
	if codes == nil {
		return nil, nil
	}
	seen := make(map[string]struct{}, len(codes))
	result := make([]string, 0, len(codes))
	for _, code := range codes {
		trimmed := strings.TrimSpace(code)
		if trimmed == "" {
			return nil, accessOpError(400, "VALIDATION_ERROR",
				"kode permission tidak boleh kosong", nil)
		}
		if _, exists := seen[trimmed]; exists {
			continue
		}
		seen[trimmed] = struct{}{}
		result = append(result, trimmed)
	}
	sort.Strings(result)
	return result, nil
}

func accessTrimOptional(value *string) *string {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

// accessTemplateCode — "Admin Toko" → "ADMIN_TOKO".
func accessTemplateCode(name string) string {
	parts := strings.Fields(strings.TrimSpace(name))
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		cleaned := strings.Map(func(r rune) rune {
			switch {
			case r >= 'a' && r <= 'z':
				return r - ('a' - 'A')
			case r >= 'A' && r <= 'Z', r >= '0' && r <= '9':
				return r
			default:
				return -1
			}
		}, part)
		if cleaned != "" {
			out = append(out, cleaned)
		}
	}
	if len(out) == 0 {
		return "CUSTOM"
	}
	return strings.Join(out, "_")
}

// accessCustomTemplateID — format kontrak: `custom:<id_koperasi>:<slug>`.
func accessCustomTemplateID(koperasiID int, code string) string {
	slug := strings.ToLower(strings.ReplaceAll(code, "_", "-"))
	return fmt.Sprintf("custom:%d:%s", koperasiID, slug)
}

// accessEffectivePermissions menghitung permission efektif:
// template ∪ override langsung, dengan override ber-scope unit hanya berlaku
// pada unit yang sama.
func accessEffectivePermissions(
	templatePerms []string,
	grants []repositories.DirectGrant,
	unitID *int,
) ([]string, []string, []string) {
	templateList := accessSortedUnique(templatePerms)
	directList := make([]string, 0, len(grants))
	for _, grant := range grants {
		if grant.IDUnitKerja != nil {
			if unitID == nil || *grant.IDUnitKerja != *unitID {
				continue
			}
		}
		directList = append(directList, grant.Code)
	}
	directList = accessSortedUnique(directList)

	merged := make([]string, 0, len(templateList)+len(directList))
	merged = append(merged, templateList...)
	merged = append(merged, directList...)
	return templateList, directList, accessSortedUnique(merged)
}

func accessSortedUnique(codes []string) []string {
	seen := make(map[string]struct{}, len(codes))
	result := make([]string, 0, len(codes))
	for _, code := range codes {
		if code == "" {
			continue
		}
		if _, exists := seen[code]; exists {
			continue
		}
		seen[code] = struct{}{}
		result = append(result, code)
	}
	sort.Strings(result)
	return result
}

// accessGroupGrants mengelompokkan override langsung per pengelola.
func accessGroupGrants(grants []repositories.DirectGrant) map[int][]repositories.DirectGrant {
	result := make(map[int][]repositories.DirectGrant)
	for _, grant := range grants {
		result[grant.IDKaryawan] = append(result[grant.IDKaryawan], grant)
	}
	return result
}

// accessGroupCatalog mengelompokkan katalog permission per modul.
func accessGroupCatalog(items []models.AccessPermissionItem) []models.AccessPermissionModule {
	order := make([]string, 0)
	grouped := make(map[string][]models.AccessPermissionItem)
	for _, item := range items {
		if _, exists := grouped[item.Modul]; !exists {
			order = append(order, item.Modul)
		}
		grouped[item.Modul] = append(grouped[item.Modul], item)
	}
	result := make([]models.AccessPermissionModule, 0, len(order))
	for _, modul := range order {
		result = append(result, models.AccessPermissionModule{
			Modul:       modul,
			Label:       accessModuleLabel(modul),
			Permissions: grouped[modul],
		})
	}
	return result
}

// accessGroupTemplateRows mengelompokkan baris permission template per modul.
func accessGroupTemplateRows(
	rows []models.AccessTemplatePermissionRow,
) []models.AccessPermissionModule {
	order := make([]string, 0)
	grouped := make(map[string][]models.AccessPermissionItem)
	for _, row := range rows {
		if _, exists := grouped[row.Modul]; !exists {
			order = append(order, row.Modul)
		}
		grouped[row.Modul] = append(grouped[row.Modul], models.AccessPermissionItem{
			Code:        row.Code,
			Modul:       row.Modul,
			Aksi:        row.Aksi,
			Label:       row.Label,
			Group:       row.Group,
			Description: row.Description,
		})
	}
	if order == nil {
		order = []string{}
	}
	result := make([]models.AccessPermissionModule, 0, len(order))
	for _, modul := range order {
		result = append(result, models.AccessPermissionModule{
			Modul:       modul,
			Label:       accessModuleLabel(modul),
			Permissions: grouped[modul],
		})
	}
	return result
}

// accessModuleLabel — "access_template" → "Access Template".
func accessModuleLabel(modul string) string {
	parts := strings.FieldsFunc(modul, func(r rune) bool { return r == '_' || r == '-' || r == '.' })
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		runes := []rune(part)
		runes[0] = []rune(strings.ToUpper(string(runes[0])))[0]
		out = append(out, string(runes))
	}
	return strings.Join(out, " ")
}
