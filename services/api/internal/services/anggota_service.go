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
	"koperasi-api/internal/storage"
)

var (
	ErrAnggotaNotFound         = errors.New("anggota not found")
	ErrAnggotaIndividuNotFound = errors.New("individu not found")
	ErrAnggotaAlreadyExists    = errors.New("individu is already an active member")
	ErrAnggotaInvalid          = errors.New("invalid anggota input")
	ErrAnggotaDuplicate        = errors.New("duplicate member number")
	ErrAnggotaTypeInactive     = errors.New("member type is not active")
	ErrAnggotaUnitInactive     = errors.New("unit is not active")
	ErrAnggotaHasPosition      = errors.New("member still has an active position")
	ErrAnggotaCannotRemoveSelf = errors.New("cannot remove own membership")
	ErrAnggotaDateInvalid      = errors.New("membership date is invalid")
	ErrAnggotaAlreadyRemoved   = errors.New("membership is already closed")
)

type AnggotaCreateInput struct {
	IDIndividu     int
	IDJenisAnggota int
	UnitID         *int
	TanggalMasuk   time.Time
}

type AnggotaService struct {
	pool      *pgxpool.Pool
	repo      *repositories.AnggotaRepository
	storage   *storage.MinIOStorage
	keputusan *KeputusanService
	perm      *PermissionService
	auth      *AuthService
}

func NewAnggotaService(
	pool *pgxpool.Pool,
	repo *repositories.AnggotaRepository,
	objectStorage *storage.MinIOStorage,
	keputusan *KeputusanService,
	perm *PermissionService,
	auth *AuthService,
) *AnggotaService {
	return &AnggotaService{pool: pool, repo: repo, storage: objectStorage, keputusan: keputusan, perm: perm, auth: auth}
}

func (s *AnggotaService) Current(ctx context.Context, userID int) (*models.AnggotaDetail, error) {
	item, err := s.repo.ForUser(ctx, userID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, nil
	}
	return item, err
}

func (s *AnggotaService) List(ctx context.Context, filters repositories.AnggotaFilters) ([]models.AnggotaListItem, int, error) {
	koperasiID, err := s.repo.KoperasiID(ctx)
	if err != nil {
		return nil, 0, err
	}
	items, total, err := s.repo.List(ctx, koperasiID, filters)
	for i := range items {
		items[i].NIK = maskMemberNIK(items[i].NIK)
	}
	return items, total, err
}

func (s *AnggotaService) Detail(ctx context.Context, id int) (*models.AnggotaDetail, error) {
	item, err := s.repo.Detail(ctx, id)
	if err != nil {
		return nil, err
	}
	return s.prepareDetail(ctx, item)
}

func (s *AnggotaService) Create(ctx context.Context, actorID int, input AnggotaCreateInput) (*models.AnggotaDetail, error) {
	if input.IDIndividu <= 0 || input.IDJenisAnggota <= 0 {
		return nil, ErrAnggotaInvalid
	}
	today, err := time.Parse("2006-01-02", time.Now().Format("2006-01-02"))
	if err != nil {
		return nil, err
	}
	if input.TanggalMasuk.After(today) {
		return nil, ErrAnggotaDateInvalid
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	koperasiID, err := repo.KoperasiID(ctx)
	if err != nil {
		return nil, err
	}
	indExists, err := repo.IndividuExists(ctx, input.IDIndividu)
	if err != nil {
		return nil, err
	}
	if !indExists {
		return nil, ErrAnggotaIndividuNotFound
	}
	alreadyMember, err := repo.HasActiveMembership(ctx, koperasiID, input.IDIndividu)
	if err != nil {
		return nil, err
	}
	if alreadyMember {
		return nil, ErrAnggotaAlreadyExists
	}
	jenisAktif, err := repo.ValidateJenis(ctx, koperasiID, input.IDJenisAnggota)
	if err != nil {
		return nil, err
	}
	if !jenisAktif {
		return nil, ErrAnggotaTypeInactive
	}
	if input.UnitID != nil {
		unitAktif, err := repo.ValidateUnit(ctx, koperasiID, *input.UnitID)
		if err != nil {
			return nil, err
		}
		if !unitAktif {
			return nil, ErrAnggotaUnitInactive
		}
	}

	nomor, err := repo.NextMemberNumber(ctx, koperasiID)
	if err != nil {
		return nil, err
	}
	newID, err := repo.Create(ctx, koperasiID, input.IDIndividu, input.IDJenisAnggota, input.UnitID, nomor, input.TanggalMasuk)
	if err != nil {
		return nil, err
	}
	if err := s.keputusan.RecordTx(ctx, tx, KeputusanInput{
		Entitas: "anggota", IDEntitas: newID, Jenis: "terima", Dasar: "pengurus",
		IDPengurus: &actorID, Status: "sementara", Catatan: "penambahan anggota langsung oleh pengurus",
	}); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	if ownerID, err := s.repo.UserID(ctx, newID); err == nil {
		_ = s.perm.InvalidateCache(ctx, ownerID)
	}
	return s.Detail(ctx, newID)
}

func (s *AnggotaService) prepareDetail(ctx context.Context, item *models.AnggotaDetail) (*models.AnggotaDetail, error) {
	item.Individu.NIK = maskMemberNIK(item.Individu.NIK)
	for i := range item.Individu.NoTelepon {
		item.Individu.NoTelepon[i] = maskMemberPhone(item.Individu.NoTelepon[i])
	}
	for i := range item.Dokumen {
		urlPreview, err := s.storage.SignedURL(ctx, item.Dokumen[i].StorageKey)
		if err != nil {
			return item, err
		}
		item.Dokumen[i].URLPreview = urlPreview
	}
	return item, nil
}

func (s *AnggotaService) Update(ctx context.Context, userID, id int, patch repositories.AnggotaPatch) (*models.AnggotaDetail, *models.AnggotaDetail, error) {
	if id <= 0 || !hasAnggotaPatch(patch) {
		return nil, nil, ErrAnggotaInvalid
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	before, err := repo.Lock(ctx, id)
	if err != nil {
		return nil, nil, mapAnggotaNotFound(err)
	}

	koperasiID, err := repo.KoperasiID(ctx)
	if err != nil {
		return nil, nil, err
	}
	if patch.JenisID != nil {
		active, err := repo.ValidateJenis(ctx, koperasiID, *patch.JenisID)
		if err != nil {
			return nil, nil, err
		}
		if !active {
			return nil, nil, ErrAnggotaTypeInactive
		}
	}
	if patch.SetUnit && patch.UnitID != nil {
		active, err := repo.ValidateUnit(ctx, koperasiID, *patch.UnitID)
		if err != nil {
			return nil, nil, err
		}
		if !active {
			return nil, nil, ErrAnggotaUnitInactive
		}
	}

	tanggalMasuk := before.TanggalMasuk
	if patch.TanggalMasuk != nil {
		tanggalMasuk = *patch.TanggalMasuk
	}
	today, err := time.Parse("2006-01-02", time.Now().Format("2006-01-02"))
	if err != nil {
		return nil, nil, err
	}
	if tanggalMasuk.After(today) {
		return nil, nil, ErrAnggotaDateInvalid
	}
	status := before.Status
	if patch.Status != nil {
		status = *patch.Status
	}
	tanggalKeluar := before.TanggalKeluar
	if patch.SetTanggalKeluar {
		tanggalKeluar = patch.TanggalKeluar
	}
	if status == "Keluar" {
		if tanggalKeluar == nil {
			return nil, nil, ErrAnggotaDateInvalid
		}
		if tanggalKeluar.Before(tanggalMasuk) || tanggalKeluar.After(today) {
			return nil, nil, ErrAnggotaDateInvalid
		}
	}
	if patch.TanggalKeluar != nil && patch.TanggalKeluar.Before(tanggalMasuk) {
		return nil, nil, ErrAnggotaDateInvalid
	}

	if status == "Keluar" && before.Status != "Keluar" {
		active, err := repo.HasActivePosition(ctx, id)
		if err != nil {
			return nil, nil, err
		}
		if active {
			return nil, nil, ErrAnggotaHasPosition
		}
		ownerID, err := repo.UserID(ctx, id)
		if err != nil && !errors.Is(err, repositories.ErrNotFound) {
			return nil, nil, err
		}
		if err == nil && ownerID == userID {
			return nil, nil, ErrAnggotaCannotRemoveSelf
		}
	}
	if err := repo.Update(ctx, id, patch); err != nil {
		if repositories.IsUniqueViolation(err) {
			return nil, nil, ErrAnggotaDuplicate
		}
		return nil, nil, err
	}
	if patch.JenisID != nil && *patch.JenisID != before.IDJenisAnggota {
		if err := s.keputusan.RecordTx(ctx, tx, KeputusanInput{
			Entitas: "anggota", IDEntitas: id, Jenis: "ubah_jenis", Dasar: "pengurus",
			IDPengurus: &userID, Status: "sementara",
			Catatan: fmt.Sprintf("jenis anggota diubah dari %d ke %d", before.IDJenisAnggota, *patch.JenisID),
		}); err != nil {
			return nil, nil, err
		}
	}
	if status == "Keluar" && before.Status != "Keluar" {
		if err := s.keputusan.RecordTx(ctx, tx, KeputusanInput{
			Entitas: "anggota", IDEntitas: id, Jenis: "keluarkan", Dasar: "pengurus",
			IDPengurus: &userID, Status: "sementara", Catatan: "menunggu ratifikasi rapat",
		}); err != nil {
			return nil, nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}

	after, err := s.repo.Detail(ctx, id)
	if err != nil {
		return before, nil, err
	}
	after, err = s.prepareDetail(ctx, after)
	if err != nil {
		return before, after, err
	}
	if patch.JenisID != nil && *patch.JenisID != before.IDJenisAnggota || status == "Keluar" && before.Status != "Keluar" {
		ownerID, err := s.repo.UserID(ctx, id)
		if err == nil {
			if err := s.perm.InvalidateCache(ctx, ownerID); err != nil {
				return before, after, err
			}
			if status == "Keluar" && before.Status != "Keluar" {
				if err := s.auth.RevokeAllUserTokens(ctx, ownerID); err != nil {
					return before, after, err
				}
			}
		} else if !errors.Is(err, repositories.ErrNotFound) {
			return before, after, err
		}
	}
	return before, after, nil
}

func (s *AnggotaService) Remove(ctx context.Context, userID, id int) (*models.AnggotaDetail, error) {
	if id <= 0 {
		return nil, ErrAnggotaInvalid
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	before, err := repo.Lock(ctx, id)
	if err != nil {
		return nil, mapAnggotaNotFound(err)
	}
	if before.Status == "Keluar" {
		return nil, ErrAnggotaAlreadyRemoved
	}
	ownerID, err := repo.UserID(ctx, id)
	if err != nil && !errors.Is(err, repositories.ErrNotFound) {
		return nil, err
	}
	if err == nil && ownerID == userID {
		return nil, ErrAnggotaCannotRemoveSelf
	}
	active, err := repo.HasActivePosition(ctx, id)
	if err != nil {
		return nil, err
	}
	if active {
		return nil, ErrAnggotaHasPosition
	}
	if _, err := repo.Remove(ctx, id); err != nil {
		return nil, err
	}
	if err := s.keputusan.RecordTx(ctx, tx, KeputusanInput{
		Entitas: "anggota", IDEntitas: id, Jenis: "keluarkan", Dasar: "pengurus",
		IDPengurus: &userID, Status: "sementara", Catatan: "menunggu ratifikasi rapat",
	}); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	if err == nil {
		if err := s.perm.InvalidateCache(ctx, ownerID); err != nil {
			return before, err
		}
		if err := s.auth.RevokeAllUserTokens(ctx, ownerID); err != nil {
			return before, err
		}
	}
	return before, nil
}

func (s *AnggotaService) History(ctx context.Context, id int) ([]models.AnggotaHistoryItem, error) {
	if _, err := s.repo.Detail(ctx, id); err != nil {
		return nil, err
	}
	return s.repo.History(ctx, id)
}

func (s *AnggotaService) CanManage(ctx context.Context, userID int) (bool, error) {
	return s.perm.UserHasPermission(ctx, userID, "anggota.manage")
}

func hasAnggotaPatch(p repositories.AnggotaPatch) bool {
	return p.Nomor != nil || p.Status != nil || p.JenisID != nil ||
		p.TanggalMasuk != nil || p.SetTanggalKeluar || p.SetUnit
}

func mapAnggotaNotFound(err error) error {
	if errors.Is(err, repositories.ErrNotFound) {
		return ErrAnggotaNotFound
	}
	return err
}

func validAnggotaStatus(status string) bool {
	switch strings.TrimSpace(status) {
	case "Aktif", "Tidak Aktif", "Calon", "Keluar":
		return true
	default:
		return false
	}
}

func maskMemberNIK(value string) string {
	if len(value) < 6 {
		return strings.Repeat("*", len(value))
	}
	return value[:4] + strings.Repeat("*", len(value)-6) + value[len(value)-2:]
}

func maskMemberPhone(value string) string {
	runes := []rune(value)
	if len(runes) <= 4 {
		return strings.Repeat("*", len(runes))
	}
	return string(runes[:3]) + strings.Repeat("*", len(runes)-5) + string(runes[len(runes)-2:])
}
