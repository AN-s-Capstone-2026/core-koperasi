package services

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// Modul penugasan Pengelola ke unit usaha.
//
// Sumber kontrak:
//   - docs/api/07-unit-usaha-endpoints.md #6 (daftar ter-scope),
//     #7 (ubah unit + template secara atomik), #8 (konteks /me/pengelola);
//   - docs/api/07-usulan-pengelola.md #1/#2/#3 (daftar + tambah pengelola,
//     tambah anggota dari INDIVIDU yang sudah ada).
//
// Aturan: satu Pengelola hanya memiliki satu unit aktif, satu unit dapat
// memiliki banyak Pengelola; penambahan pengelola dan anggota bersifat
// aditif (satu orang boleh menjadi keduanya).
var (
	ErrPengelolaUnitForbidden       = errors.New("forbidden for pengelola unit")
	ErrPengelolaUnitNotFound        = errors.New("pengelola not found")
	ErrPengelolaUnitInactive        = errors.New("pengelola is not active")
	ErrPengelolaUnitUnitNotFound    = errors.New("unit usaha not found")
	ErrPengelolaUnitUnitInactive    = errors.New("unit usaha is not active")
	ErrPengelolaUnitInvalidInput    = errors.New("invalid pengelola unit input")
	ErrPengelolaUnitIndividuMissing = errors.New("individu not found")
	ErrPengelolaUnitExists          = errors.New("pengelola already exists")
	ErrPengelolaUnitNIPDuplicate    = errors.New("nip already used")
	ErrPengelolaUnitAnggotaExists   = errors.New("anggota already exists")
	ErrPengelolaUnitJenisMissing    = errors.New("jenis anggota not found")
	ErrPengelolaUnitTemplateInvalid = errors.New("access template not usable")
)

// PengelolaUnitService — logika penugasan pengelola + pembuatan anggota.
type PengelolaUnitService struct {
	pool    *pgxpool.Pool
	repo    *repositories.PengelolaUnitRepository
	member  *repositories.PengurusRepository
	audit   *AuditService
	scopeSvc *ScopeService
}

// NewPengelolaUnitService membuat service penugasan pengelola.
func NewPengelolaUnitService(
	pool *pgxpool.Pool,
	repo *repositories.PengelolaUnitRepository,
	member *repositories.PengurusRepository,
	audit *AuditService,
) *PengelolaUnitService {
	return &PengelolaUnitService{
		pool: pool, repo: repo, member: member, audit: audit,
		scopeSvc: NewScopeService(pool),
	}
}

// ----------------------------------------------------------------------------
// Otorisasi
// ----------------------------------------------------------------------------

// authorize memuat Actor dan menegakkan salah satu permission.
func (s *PengelolaUnitService) authorize(
	ctx context.Context, userID, koperasiID int, permissions ...string,
) (Actor, error) {
	actor, err := s.scope().Resolve(ctx, userID, koperasiID)
	if errors.Is(err, ErrScopeNotFound) {
		return Actor{}, ErrPengelolaUnitNotFound
	}
	if err != nil {
		return Actor{}, err
	}
	for _, permission := range permissions {
		if err := s.scope().RequirePermission(ctx, actor, permission); err == nil {
			return actor, nil
		} else if !errors.Is(err, ErrScopeForbidden) {
			return Actor{}, err
		}
	}
	return Actor{}, ErrPengelolaUnitForbidden
}

// scope mengembalikan ScopeService bersama.
func (s *PengelolaUnitService) scope() *ScopeService {
	if s.scopeSvc == nil {
		s.scopeSvc = NewScopeService(s.pool)
	}
	return s.scopeSvc
}

// ----------------------------------------------------------------------------
// #6 / #1 GET /koperasi/:idKoperasi/pengelola
// ----------------------------------------------------------------------------

// List mengembalikan daftar pengelola ter-paginasi.
func (s *PengelolaUnitService) List(
	ctx context.Context, userID, koperasiID int,
	query, status *string, idUnitUsaha *int, tanpaUnit bool, idIndividu *int,
	page, limit int,
) ([]models.PengelolaUnitItem, int, error) {
	if _, err := s.authorize(ctx, userID, koperasiID,
		"pengelola.view.all", "unit_usaha.manage"); err != nil {
		return nil, 0, err
	}
	if page < 1 || limit < 1 || limit > 100 {
		return nil, 0, ErrPengelolaUnitInvalidInput
	}
	items, total, err := s.repo.List(ctx, koperasiID, repositories.PengelolaUnitFilter{
		Query: query, Status: status, IDUnitUsaha: idUnitUsaha,
		TanpaUnit: tanpaUnit, IDIndividu: idIndividu,
		Limit: limit, Offset: (page - 1) * limit,
	})
	return items, total, err
}

// ListDetail mengembalikan satu pengelola beserta template & unit aktifnya.
func (s *PengelolaUnitService) ListDetail(
	ctx context.Context, userID, koperasiID, idPengelola int,
) (*models.PengelolaUnitItem, error) {
	if _, err := s.authorize(ctx, userID, koperasiID,
		"pengelola.view.all", "unit_usaha.manage"); err != nil {
		return nil, err
	}
	item, err := s.repo.Detail(ctx, koperasiID, idPengelola)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengelolaUnitNotFound
	}
	return item, err
}

// ----------------------------------------------------------------------------
// #7 PATCH /koperasi/:idKoperasi/pengelola/:idPengelola
// ----------------------------------------------------------------------------

// UpdatePenugasan mengubah unit dan/atau template dalam satu transaksi dan
// menulis audit. `role_unit` pada respons selalu turunan template.
func (s *PengelolaUnitService) UpdatePenugasan(
	ctx context.Context, userID, koperasiID, idPengelola int, patch models.PengelolaUnitPatch,
) (*models.PengelolaUnitItem, error) {
	actor, err := s.authorize(ctx, userID, koperasiID,
		"pengelola.manage", "unit_usaha.manage")
	if err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	before, err := repo.LockPengelola(ctx, koperasiID, idPengelola)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengelolaUnitNotFound
	}
	if err != nil {
		return nil, err
	}
	if before.Status != "Aktif" {
		return nil, ErrPengelolaUnitInactive
	}

	idUnit := before.IDUnitUsaha
	if patch.GantiUnit {
		idUnit = patch.IDUnitUsaha
		if idUnit != nil {
			aktif, err := repo.UnitAktif(ctx, koperasiID, *idUnit)
			if err != nil {
				return nil, err
			}
			if !aktif {
				return nil, ErrPengelolaUnitUnitInactive
			}
		}
	}

	idTemplate := before.IDTemplate
	gantiTemplate := false
	if patch.IDTemplate != nil {
		gantiTemplate = true
		trimmed := strings.TrimSpace(*patch.IDTemplate)
		if trimmed == "" {
			idTemplate = nil
		} else {
			usable, err := repo.TemplateUsable(ctx, koperasiID, trimmed)
			if err != nil {
				return nil, err
			}
			if !usable {
				return nil, ErrPengelolaUnitTemplateInvalid
			}
			idTemplate = &trimmed
		}
	}

	if err := repo.SetPenugasan(ctx, koperasiID, idPengelola, idUnit, gantiTemplate, idTemplate); err != nil {
		return nil, err
	}

	after, err := repo.Detail(ctx, koperasiID, idPengelola)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	s.logAudit(ctx, actor.UserID, "UPDATE", "pengelola", idPengelola,
		pengelolaUnitAudit(before), pengelolaUnitAudit(after))
	return after, nil
}

func pengelolaUnitAudit(item *models.PengelolaUnitItem) map[string]any {
	if item == nil {
		return nil
	}
	return map[string]any{
		"id_pengelola":  item.IDPengelola,
		"id_unit_usaha": item.IDUnitUsaha,
		"nama_unit":     item.NamaUnit,
		"id_template":   item.IDTemplate,
		"role_unit":     item.RoleUnit,
		"status":        item.Status,
	}
}

// ----------------------------------------------------------------------------
// #2 POST /koperasi/:idKoperasi/pengelola
// ----------------------------------------------------------------------------

// Create menambahkan pengelola baru dari INDIVIDU yang sudah ada. Operasi ini
// aditif: satu orang boleh sekaligus anggota dan pengelola.
func (s *PengelolaUnitService) Create(
	ctx context.Context, userID, koperasiID int, in models.PengelolaCreate,
) (*models.PengelolaUnitItem, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, "pengelola.manage")
	if err != nil {
		return nil, err
	}

	in.NIP = strings.TrimSpace(in.NIP)
	in.PosisiFungsional = strings.TrimSpace(in.PosisiFungsional)
	if in.IDIndividu <= 0 || in.NIP == "" || len([]rune(in.NIP)) > 30 ||
		in.PosisiFungsional == "" || len([]rune(in.PosisiFungsional)) > 50 {
		return nil, ErrPengelolaUnitInvalidInput
	}
	tanggalMasuk, err := time.Parse("2006-01-02", strings.TrimSpace(in.TanggalMasukKerja))
	if err != nil {
		return nil, ErrPengelolaUnitInvalidInput
	}

	// Body lama memakai id_unit_kerja, kontrak baru id_unit_usaha; keduanya
	// merujuk unit_kerja.id_unit_kerja (unit_usaha == unit_kerja, doc 07 §F).
	unitID := in.UnitID()
	if unitID != nil && *unitID <= 0 {
		return nil, ErrPengelolaUnitInvalidInput
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	if _, err := repo.IndividuNama(ctx, in.IDIndividu); errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengelolaUnitIndividuMissing
	} else if err != nil {
		return nil, err
	}
	exists, err := repo.PengelolaForIndividu(ctx, koperasiID, in.IDIndividu)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, ErrPengelolaUnitExists
	}
	exists, err = repo.NIPTerpakai(ctx, koperasiID, in.NIP)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, ErrPengelolaUnitNIPDuplicate
	}
	if unitID != nil {
		aktif, err := repo.UnitAktif(ctx, koperasiID, *unitID)
		if err != nil {
			return nil, err
		}
		if !aktif {
			return nil, ErrPengelolaUnitUnitInactive
		}
	}
	if in.IDTemplate != nil {
		usable, err := repo.TemplateUsable(ctx, koperasiID, strings.TrimSpace(*in.IDTemplate))
		if err != nil {
			return nil, err
		}
		if !usable {
			return nil, ErrPengelolaUnitTemplateInvalid
		}
		template := strings.TrimSpace(*in.IDTemplate)
		in.IDTemplate = &template
	}

	id, err := repo.InsertPengelola(ctx, koperasiID, in.IDIndividu, unitID,
		in.NIP, in.PosisiFungsional, tanggalMasuk.Format("2006-01-02"), in.IDTemplate)
	if err != nil {
		return nil, err
	}

	// Keputusan pengangkatan pengurus dicatat sebagai audit (best-effort).
	if s.audit != nil {
		s.audit.Log(ctx, AuditLogInput{
			UserID: &actor.UserID, Aksi: "CREATE", Entitas: "pengelola",
			IDEntitas: fmt.Sprintf("%d", id), DataBaru: map[string]any{
				"id_individu": in.IDIndividu, "nip": in.NIP,
				"posisi_fungsional": in.PosisiFungsional, "id_unit_usaha": unitID,
			}, Status: "Sukses",
		})
	}

	item, err := repo.Detail(ctx, koperasiID, id)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return item, nil
}

// ----------------------------------------------------------------------------
// #3 POST /koperasi/:idKoperasi/anggota
// ----------------------------------------------------------------------------

// CreateAnggota menambahkan anggota dari INDIVIDU yang sudah ada dengan nomor
// anggota dibuat backend dan status 'Aktif'.
func (s *PengelolaUnitService) CreateAnggota(
	ctx context.Context, userID, koperasiID int, in models.AnggotaCreate,
) (*models.BukuAnggotaDetail, error) {
	actor, err := s.authorize(ctx, userID, koperasiID,
		"anggota.update", "pengelola.manage")
	if err != nil {
		return nil, err
	}
	if in.IDIndividu <= 0 || in.IDJenisAnggota <= 0 {
		return nil, ErrPengelolaUnitInvalidInput
	}
	tanggalMasuk, err := time.Parse("2006-01-02", strings.TrimSpace(in.TanggalMasuk))
	if err != nil {
		return nil, ErrPengelolaUnitInvalidInput
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.member.WithTx(tx)

	exists, err := repo.IndividuExists(ctx, in.IDIndividu)
	if err != nil {
		return nil, err
	}
	if !exists {
		return nil, ErrPengelolaUnitIndividuMissing
	}
	exists, err = repo.HasMemberForIndividu(ctx, koperasiID, in.IDIndividu)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, ErrPengelolaUnitAnggotaExists
	}
	aktif, err := repo.ActiveJenisAnggota(ctx, koperasiID, in.IDJenisAnggota)
	if err != nil {
		return nil, err
	}
	if !aktif {
		return nil, ErrPengelolaUnitJenisMissing
	}
	if in.IDUnitKerja != nil {
		unitAktif, err := repo.ActiveUnitKerja(ctx, koperasiID, *in.IDUnitKerja)
		if err != nil {
			return nil, err
		}
		if !unitAktif {
			return nil, ErrPengelolaUnitUnitNotFound
		}
	}

	if err := repo.LockKoperasi(ctx, koperasiID); err != nil {
		return nil, err
	}
	nomor, err := repo.NextMemberNumber(ctx, koperasiID)
	if err != nil {
		return nil, err
	}
	idAnggota, err := repo.CreateMember(ctx, koperasiID, in.IDIndividu, in.IDJenisAnggota,
		in.IDUnitKerja, nomor, tanggalMasuk)
	if err != nil {
		return nil, err
	}

	detail, err := repo.MemberDetail(ctx, koperasiID, idAnggota)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	s.logAudit(ctx, actor.UserID, "CREATE", "anggota", idAnggota, nil,
		map[string]any{"id_individu": in.IDIndividu, "no_anggota": nomor})
	return detail, nil
}

// ----------------------------------------------------------------------------
// Audit
// ----------------------------------------------------------------------------

func (s *PengelolaUnitService) logAudit(
	ctx context.Context, userID int, aksi, entitas string, id int, before, after any,
) {
	if s.audit == nil {
		return
	}
	s.audit.Log(ctx, AuditLogInput{
		UserID:    &userID,
		Aksi:      aksi,
		Entitas:   entitas,
		IDEntitas: fmt.Sprintf("%d", id),
		DataLama:  before,
		DataBaru:  after,
		Status:    "Sukses",
	})
}
