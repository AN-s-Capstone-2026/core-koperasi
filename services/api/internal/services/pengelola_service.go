package services

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

var (
	ErrPengelolaInvalidInput  = errors.New("invalid pengelola input")
	ErrPengelolaInvalidStatus = errors.New("invalid pengelola status")
	ErrPengelolaIndividu      = errors.New("individu not found")
	ErrPengelolaUnit          = errors.New("active unit kerja not found")
	ErrPengelolaExists        = errors.New("individu is already a pengelola")
	ErrPengelolaNIPDuplicate  = errors.New("NIP already exists")
	ErrPengelolaNotFound      = errors.New("pengelola not found")
	ErrPengelolaKoperasi      = errors.New("active koperasi not found")
	ErrPengelolaResigned      = errors.New("pengelola has already resigned")
)

type PengelolaTokenRevoker interface {
	RevokeAllUserTokens(ctx context.Context, userID int) error
}

type PengelolaService struct {
	pool      *pgxpool.Pool
	repo      *repositories.PengelolaRepository
	keputusan *KeputusanService
	permSvc   *PermissionService
	revoker   PengelolaTokenRevoker
}

func NewPengelolaService(
	pool *pgxpool.Pool,
	repo *repositories.PengelolaRepository,
	keputusan *KeputusanService,
	permSvc *PermissionService,
) *PengelolaService {
	return &PengelolaService{pool: pool, repo: repo, keputusan: keputusan, permSvc: permSvc}
}

// SetTokenRevoker allows route integration to provide a revocation-capable auth service.
func (s *PengelolaService) SetTokenRevoker(revoker PengelolaTokenRevoker) {
	s.revoker = revoker
}

type PengelolaCreateInput struct {
	IDIndividu        int
	IDUnitKerja       *int
	NIP               string
	PosisiFungsional  string
	TanggalMasukKerja string
}

type PengelolaUpdateInput struct {
	IDUnitKerja      *int
	SetUnit          bool
	PosisiFungsional *string
	Status           *string
}

type PengelolaUpdateResult struct {
	Before *models.PengelolaDetail
	After  *models.PengelolaDetail
}

type PengelolaResignResult struct {
	Before *models.PengelolaDetail
	After  *models.PengelolaDetail
}

func (s *PengelolaService) koperasiID(ctx context.Context) (int, error) {
	id, err := s.repo.FindActiveKoperasiID(ctx)
	if errors.Is(err, repositories.ErrNotFound) {
		return 0, ErrPengelolaKoperasi
	}
	return id, err
}

func (s *PengelolaService) List(
	ctx context.Context,
	status *string,
	idUnitKerja *int,
	page, limit int,
) ([]models.PengelolaListItem, int, error) {
	if page < 1 || limit < 1 || limit > 100 || (page-1) > int(^uint(0)>>1)/limit {
		return nil, 0, ErrPengelolaInvalidInput
	}
	if status != nil && !validPengelolaStatus(*status) {
		return nil, 0, ErrPengelolaInvalidStatus
	}
	if idUnitKerja != nil && *idUnitKerja <= 0 {
		return nil, 0, ErrPengelolaInvalidInput
	}
	koperasiID, err := s.koperasiID(ctx)
	if err != nil {
		return nil, 0, err
	}
	return s.repo.List(ctx, koperasiID, repositories.PengelolaListFilter{
		Status: status, IDUnitKerja: idUnitKerja, Limit: limit, Offset: (page - 1) * limit,
	})
}

func (s *PengelolaService) Get(ctx context.Context, id int) (*models.PengelolaDetail, error) {
	if id <= 0 {
		return nil, ErrPengelolaInvalidInput
	}
	koperasiID, err := s.koperasiID(ctx)
	if err != nil {
		return nil, err
	}
	detail, err := s.repo.FindByID(ctx, koperasiID, id)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengelolaNotFound
	}
	if err == nil {
		maskPengelolaDetail(detail)
	}
	return detail, err
}

func (s *PengelolaService) Create(
	ctx context.Context,
	actorID int,
	in PengelolaCreateInput,
) (*models.PengelolaDetail, error) {
	in.NIP = strings.TrimSpace(in.NIP)
	in.PosisiFungsional = strings.TrimSpace(in.PosisiFungsional)
	if actorID <= 0 || in.IDIndividu <= 0 || in.NIP == "" || len([]rune(in.NIP)) > 30 ||
		in.PosisiFungsional == "" || len([]rune(in.PosisiFungsional)) > 50 {
		return nil, ErrPengelolaInvalidInput
	}
	if _, err := time.Parse("2006-01-02", in.TanggalMasukKerja); err != nil {
		return nil, ErrPengelolaInvalidInput
	}
	if in.IDUnitKerja != nil && *in.IDUnitKerja <= 0 {
		return nil, ErrPengelolaInvalidInput
	}
	koperasiID, err := s.koperasiID(ctx)
	if err != nil {
		return nil, err
	}
	exists, err := s.repo.IndividuExists(ctx, in.IDIndividu)
	if err != nil {
		return nil, err
	}
	if !exists {
		return nil, ErrPengelolaIndividu
	}
	exists, err = s.repo.PengelolaExistsForIndividu(ctx, koperasiID, in.IDIndividu)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, ErrPengelolaExists
	}
	exists, err = s.repo.NIPExists(ctx, koperasiID, in.NIP, 0)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, ErrPengelolaNIPDuplicate
	}
	if in.IDUnitKerja != nil {
		exists, err = s.repo.ActiveUnitExists(ctx, koperasiID, *in.IDUnitKerja)
		if err != nil {
			return nil, err
		}
		if !exists {
			return nil, ErrPengelolaUnit
		}
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	id, err := repo.Create(ctx, koperasiID, in.IDIndividu, in.IDUnitKerja, in.NIP, in.PosisiFungsional, in.TanggalMasukKerja)
	if err != nil {
		if repositories.IsUniqueViolation(err) {
			return nil, mapPengelolaUniqueViolation(err)
		}
		return nil, err
	}
	if s.keputusan == nil {
		return nil, errors.New("keputusan service is required")
	}
	if err := s.keputusan.RecordTx(ctx, tx, KeputusanInput{
		Entitas: "pengelola", IDEntitas: id, Jenis: "angkat", Dasar: "pengurus",
		IDPengurus: &actorID, Status: "sementara",
	}); err != nil {
		return nil, err
	}
	created, err := repo.FindByID(ctx, koperasiID, id)
	if err != nil {
		return nil, err
	}
	maskPengelolaDetail(created)
	if err := tx.Commit(ctx); err != nil {
		if repositories.IsUniqueViolation(err) {
			return nil, mapPengelolaUniqueViolation(err)
		}
		return nil, err
	}

	if err := s.invalidatePermissionCache(ctx, in.IDIndividu); err != nil {
		return created, fmt.Errorf("invalidate permission cache after creating pengelola: %w", err)
	}
	return created, nil
}

func (s *PengelolaService) Update(
	ctx context.Context,
	id int,
	in PengelolaUpdateInput,
) (*PengelolaUpdateResult, error) {
	if id <= 0 || (!in.SetUnit && in.PosisiFungsional == nil && in.Status == nil) {
		return nil, ErrPengelolaInvalidInput
	}
	if in.SetUnit && in.IDUnitKerja != nil && *in.IDUnitKerja <= 0 {
		return nil, ErrPengelolaInvalidInput
	}
	if in.PosisiFungsional != nil {
		value := strings.TrimSpace(*in.PosisiFungsional)
		if value == "" || len([]rune(value)) > 50 {
			return nil, ErrPengelolaInvalidInput
		}
		in.PosisiFungsional = &value
	}
	if in.Status != nil && (*in.Status == "Resign" || !validPengelolaStatus(*in.Status)) {
		return nil, ErrPengelolaInvalidStatus
	}
	koperasiID, err := s.koperasiID(ctx)
	if err != nil {
		return nil, err
	}
	before, err := s.repo.FindByID(ctx, koperasiID, id)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengelolaNotFound
	}
	if err != nil {
		return nil, err
	}
	if before.Status == "Resign" {
		return nil, ErrPengelolaResigned
	}
	unitID := before.IDUnitKerja
	if in.SetUnit {
		unitID = in.IDUnitKerja
		if in.IDUnitKerja != nil {
			exists, err := s.repo.ActiveUnitExists(ctx, koperasiID, *in.IDUnitKerja)
			if err != nil {
				return nil, err
			}
			if !exists {
				return nil, ErrPengelolaUnit
			}
		} else {
			unitID = nil
		}
	}
	position := before.PosisiFungsional
	if in.PosisiFungsional != nil {
		position = *in.PosisiFungsional
	}
	status := before.Status
	if in.Status != nil {
		status = *in.Status
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	if err := s.repo.WithTx(tx).Update(ctx, koperasiID, id, unitID, position, status); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return nil, ErrPengelolaNotFound
		}
		return nil, err
	}
	after, err := s.repo.WithTx(tx).FindByID(ctx, koperasiID, id)
	if err != nil {
		return nil, err
	}
	maskPengelolaDetail(before)
	maskPengelolaDetail(after)
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	result := &PengelolaUpdateResult{Before: before, After: after}
	if err := s.invalidatePermissionCache(ctx, before.IDIndividu); err != nil {
		return result, fmt.Errorf("invalidate permission cache after updating pengelola: %w", err)
	}
	return result, nil
}

func (s *PengelolaService) Resign(ctx context.Context, actorID, id int) (*PengelolaResignResult, error) {
	if actorID <= 0 || id <= 0 {
		return nil, ErrPengelolaInvalidInput
	}
	koperasiID, err := s.koperasiID(ctx)
	if err != nil {
		return nil, err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	before, err := repo.FindByID(ctx, koperasiID, id)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengelolaNotFound
	}
	if err != nil {
		return nil, err
	}
	if before.Status == "Resign" {
		return nil, ErrPengelolaResigned
	}
	userID, userErr := repo.UserIDForPengelola(ctx, koperasiID, id)
	if userErr != nil && !errors.Is(userErr, repositories.ErrNotFound) {
		return nil, userErr
	}
	hasActiveMember, err := repo.HasActiveMembership(ctx, koperasiID, id)
	if err != nil {
		return nil, err
	}
	if err := repo.Resign(ctx, koperasiID, id); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return nil, ErrPengelolaNotFound
		}
		return nil, err
	}
	if s.keputusan == nil {
		return nil, errors.New("keputusan service is required")
	}
	if err := s.keputusan.RecordTx(ctx, tx, KeputusanInput{
		Entitas: "pengelola", IDEntitas: id, Jenis: "berhentikan", Dasar: "pengurus",
		IDPengurus: &actorID, Status: "sementara",
	}); err != nil {
		return nil, err
	}
	after, err := repo.FindByID(ctx, koperasiID, id)
	if err != nil {
		return nil, err
	}
	maskPengelolaDetail(before)
	maskPengelolaDetail(after)
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	result := &PengelolaResignResult{Before: before, After: after}
	if err := s.invalidatePermissionCache(ctx, before.IDIndividu); err != nil {
		return result, fmt.Errorf("invalidate permission cache after resigning pengelola: %w", err)
	}
	if userErr == nil && !hasActiveMember {
		if s.revoker == nil {
			return result, errors.New("auth token revocation is not configured")
		} else if err := s.revoker.RevokeAllUserTokens(ctx, userID); err != nil {
			return result, fmt.Errorf("revoke user tokens after resigning pengelola: %w", err)
		}
	}
	return result, nil
}

func (s *PengelolaService) invalidatePermissionCache(ctx context.Context, idIndividu int) error {
	if s.permSvc == nil {
		return errors.New("permission service is not configured")
	}
	userID, err := s.repo.UserIDForPengelolaByIndividu(ctx, idIndividu)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	if err := s.permSvc.InvalidateCache(ctx, userID); err != nil {
		return err
	}
	return nil
}

func validPengelolaStatus(status string) bool {
	switch status {
	case "Aktif", "Nonaktif", "Cuti", "Resign":
		return true
	default:
		return false
	}
}

func maskPengelolaDetail(detail *models.PengelolaDetail) {
	detail.NIK = maskNIK(detail.NIK)
	for i := range detail.NoTelepon {
		detail.NoTelepon[i] = maskPhone(detail.NoTelepon[i])
	}
}

func mapPengelolaUniqueViolation(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.ConstraintName {
		case "pengelola_id_koperasi_nip_key":
			return ErrPengelolaNIPDuplicate
		case "pengelola_id_individu_id_koperasi_key":
			return ErrPengelolaExists
		}
	}
	return fmt.Errorf("%w: %v", repositories.ErrDuplicate, err)
}
