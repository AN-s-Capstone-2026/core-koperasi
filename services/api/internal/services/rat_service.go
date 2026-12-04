package services

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
	"koperasi-api/internal/storage"
)

// RatService — logika bisnis RAT (docs/api/12-rat-endpoints.md).
//
// Kewenangan selalu diturunkan dari sesi + database lewat ScopeService, tidak
// pernah dari body. RAT koperasi lain sengaja dijawab 404 (bukan 403) agar
// keberadaan resource tidak bocor.
var (
	ErrRatNotFound          = errors.New("rat tidak ditemukan pada tenant pemanggil")
	ErrRatTahunSudahAda     = errors.New("sudah ada RAT aktif pada tahun buku tersebut")
	ErrRatTerkunci          = errors.New("RAT sudah selesai atau dibatalkan")
	ErrRatPeriodeBerakhir   = errors.New("periode unggah dokumen sudah berakhir")
	ErrRatInvalidInput      = errors.New("input RAT tidak valid")
	ErrRatDokumenTidakValid = errors.New("dokumen RAT tidak valid")
	ErrRatForbidden         = errors.New("tidak berwenang pada RAT koperasi ini")
)

// RatTahunConflict membawa id RAT yang sudah ada agar handler dapat
// mengirimkannya pada `details.id_rat` (kontrak R3).
type RatTahunConflict struct {
	IDRat int
}

func (e *RatTahunConflict) Error() string { return ErrRatTahunSudahAda.Error() }
func (e *RatTahunConflict) Unwrap() error { return ErrRatTahunSudahAda }

const (
	// ratMaxDokumenBytes — batas unggah dokumen RAT (kontrak §6 #1).
	ratMaxDokumenBytes = 10 * 1024 * 1024
	// ratDokumenPrefix — prefix object key agar dokumen RAT terpisah dari
	// dokumen pendaftaran pada bucket yang sama.
	ratDokumenPrefix = "rat"
	// ratSignedURLExpiry — kontrak R6: signed URL maksimal 5 menit.
	ratSignedURLExpiry = 5 * time.Minute
)

// RatService — dependencies: pool (transaksi), repository, scope (otorisasi),
// idempotency (R3), storage (dokumen), audit.
type RatService struct {
	pool    *pgxpool.Pool
	repo    *repositories.RatRepository
	scope   *ScopeService
	idem    *IdempotencyService
	storage *storage.MinIOStorage
	audit   *AuditService
	// scanner bersifat opsional (kontrak §6 #6 "jika scanner tersedia").
	scanner RatMalwareScanner
}

func NewRatService(
	pool *pgxpool.Pool,
	repo *repositories.RatRepository,
	scope *ScopeService,
	idem *IdempotencyService,
	objectStorage *storage.MinIOStorage,
	audit *AuditService,
) *RatService {
	return &RatService{pool: pool, repo: repo, scope: scope, idem: idem, storage: objectStorage, audit: audit}
}

// SetMalwareScanner menyuntikkan pemindai malware untuk dokumen RAT.
func (s *RatService) SetMalwareScanner(scanner RatMalwareScanner) {
	s.scanner = scanner
}

// MaxRatDokumenBytes — diekspor untuk handler agar batas multipart konsisten.
func MaxRatDokumenBytes() int64 { return ratMaxDokumenBytes }

func jakartaNow() time.Time {
	return time.Now().In(time.FixedZone("Asia/Jakarta", 7*3600))
}

// ----------------------------------------------------------------------------
// Otorisasi
// ----------------------------------------------------------------------------

// authorizeRead memuat aktor dan memutuskan boleh-tidaknya membaca RAT.
//
// Kontrak §1: Anggota melihat jadwal/agenda/status/versi terbaru dokumen.
// Permission `rat.view` diberikan kepada jabatan pengurus/pengawas, tetapi
// anggota biasa tidak memegang jabatan sehingga tidak pernah punya baris
// permission. Karena itu akses baca diberikan kepada aktor yang terbukti
// terikat pada koperasi (pengurus, pengawas, pengelola, atau anggota aktif)
// ATAU yang memegang `rat.view`. Aktor di luar koperasi selalu ditolak.
func (s *RatService) authorizeRead(ctx context.Context, userID, koperasiID int) (Actor, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if errors.Is(err, ErrScopeNotFound) {
		return Actor{}, ErrRatNotFound
	}
	if err != nil {
		return Actor{}, err
	}
	if actor.Pengurus || actor.Pengawas || actor.IsPengelola() || actor.IDAnggota != nil {
		return actor, nil
	}
	allowed, err := s.scope.HasCooperativePermission(ctx, actor, "rat.view")
	if err != nil {
		return Actor{}, err
	}
	if allowed {
		return actor, nil
	}
	return Actor{}, ErrRatForbidden
}

// requirePermission menegakkan satu kode permission pada aktor.
func (s *RatService) requirePermission(ctx context.Context, actor Actor, permission string) error {
	allowed, err := s.scope.HasCooperativePermission(ctx, actor, permission)
	if err != nil {
		return err
	}
	if !allowed {
		return ErrRatForbidden
	}
	return nil
}

// lockableHeader memastikan RAT ada di tenant dan belum terkunci
// (kontrak §2 #4: status Selesai/Dibatalkan membekukan jadwal & dokumen).
func ratLocked(status string) bool {
	return status == "Selesai" || status == "Dibatalkan"
}

// ----------------------------------------------------------------------------
// R1 / R2
// ----------------------------------------------------------------------------

// RatListFilters — filter daftar RAT.
type RatListFilters struct {
	Tahun  *int
	Status *string
	Page   int
	Limit  int
}

// List membaca daftar RAT satu koperasi (R1).
func (s *RatService) List(
	ctx context.Context, userID, koperasiID int, f RatListFilters,
) ([]models.RatListItem, int, error) {
	if _, err := s.authorizeRead(ctx, userID, koperasiID); err != nil {
		return nil, 0, err
	}
	offset := (f.Page - 1) * f.Limit
	return s.repo.ListRAT(ctx, koperasiID, repositories.RatListFilters{
		Tahun: f.Tahun, Status: f.Status, Limit: f.Limit, Offset: offset,
	})
}

// Detail membaca satu RAT (R2). allVersions hanya untuk pengurus/pengawas
// dengan `rat.audit.view`; anggota selalu menerima versi terbaru.
func (s *RatService) Detail(
	ctx context.Context, userID, koperasiID, idRat int, allVersions bool,
) (*models.Rat, error) {
	actor, err := s.authorizeRead(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	latestOnly := true
	if allVersions {
		allowed, permErr := s.scope.HasCooperativePermission(ctx, actor, "rat.audit.view")
		if permErr != nil {
			return nil, permErr
		}
		if allowed || actor.Pengurus || actor.Pengawas {
			latestOnly = false
		}
	}
	item, err := s.repo.GetRAT(ctx, koperasiID, idRat, latestOnly)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrRatNotFound
	}
	return item, err
}

