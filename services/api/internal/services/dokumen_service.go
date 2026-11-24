package services

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"path"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
	"koperasi-api/internal/storage"
)

const maxDokumenBytes = 5 * 1024 * 1024

var (
	ErrDokumenProfileIncomplete = errors.New("user profile is incomplete")
	ErrDokumenInvalidInput      = errors.New("invalid document input")
	ErrDokumenInvalidFormat     = errors.New("invalid document format")
	ErrDokumenTooLarge          = errors.New("document exceeds maximum size")
	ErrDokumenMaxExceeded       = errors.New("maximum active documents exceeded")
	ErrPendaftaranNotFound      = errors.New("registration not found for user")
	ErrDokumenForbidden         = errors.New("document access forbidden")
	ErrDokumenCannotDelete      = errors.New("verified document cannot be deleted")
	ErrDokumenAlreadyVerified   = errors.New("document is already verified")
	ErrDokumenNoteRequired      = errors.New("verification note is required")
)

func MaxDokumenBytes() int64 {
	return maxDokumenBytes
}

type DokumenService struct {
	pool     *pgxpool.Pool
	repo     *repositories.DokumenRepository
	storage  *storage.MinIOStorage
}

func NewDokumenService(pool *pgxpool.Pool, repo *repositories.DokumenRepository, objectStorage *storage.MinIOStorage) *DokumenService {
	return &DokumenService{pool: pool, repo: repo, storage: objectStorage}
}

type UploadDokumenInput struct {
	UserID        int
	FileName      string
	Content       []byte
	MIMEType      string
	Jenis         string
	Tujuan        string
	IDPendaftaran *int
}

func (s *DokumenService) Upload(ctx context.Context, in UploadDokumenInput) (*models.Dokumen, error) {
	if in.UserID <= 0 || !validDokumenJenis(in.Jenis) || !validDokumenTujuan(in.Tujuan) {
		return nil, ErrDokumenInvalidInput
	}
	if len(in.Content) == 0 {
		return nil, ErrDokumenInvalidInput
	}
	if int64(len(in.Content)) > maxDokumenBytes {
		return nil, ErrDokumenTooLarge
	}
	if !validDokumenMIME(in.MIMEType) {
		return nil, ErrDokumenInvalidFormat
	}
	if (in.Tujuan == "pendaftaran" && in.IDPendaftaran == nil) ||
		(in.Tujuan != "pendaftaran" && in.IDPendaftaran != nil) {
		return nil, ErrDokumenInvalidInput
	}

	idIndividu, err := s.repo.FindIndividuIDByUser(ctx, in.UserID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrDokumenProfileIncomplete
	}
	if err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	repo := s.repo.WithTx(tx)
	if err := repo.LockIndividu(ctx, idIndividu); err != nil {
		return nil, err
	}
	if in.IDPendaftaran != nil {
		owned, err := repo.PendaftaranOwned(ctx, *in.IDPendaftaran, idIndividu)
		if err != nil {
			return nil, err
		}
		if !owned {
			return nil, ErrPendaftaranNotFound
		}
	}

	activeCount, err := repo.CountActiveExceptJenis(ctx, idIndividu, in.Jenis)
	if err != nil {
		return nil, err
	}
	if activeCount >= 5 {
		return nil, ErrDokumenMaxExceeded
	}

	now := time.Now()
	extension := map[string]string{
		"image/jpeg": ".jpg",
		"image/png":  ".png",
		"application/pdf": ".pdf",
	}[in.MIMEType]
	key := fmt.Sprintf("dokumen/%d/%04d/%02d/%s%s",
		idIndividu, now.Year(), int(now.Month()), uuid.NewString(), extension)
	signedURL, err := s.storage.SignedURL(ctx, key)
	if err != nil {
		return nil, err
	}
	if err := s.storage.Upload(ctx, key, bytes.NewReader(in.Content), int64(len(in.Content)), in.MIMEType); err != nil {
		return nil, err
	}
	uploaded := true
	defer func() {
		if uploaded {
			if err := s.storage.Delete(context.Background(), key); err != nil {
				log.Printf("[DOKUMEN CLEANUP FAIL] key=%s error=%v", key, err)
			}
		}
	}()

	sum := sha256.Sum256(in.Content)
	document := &models.Dokumen{
		IDIndividu:    idIndividu,
		IDPendaftaran: in.IDPendaftaran,
		Jenis:         in.Jenis,
		Tujuan:        in.Tujuan,
		NamaFile:      path.Base(strings.ReplaceAll(in.FileName, `\`, `/`)),
		PathMinIO:     key,
		UkuranByte:    int64(len(in.Content)),
		MIMEType:      in.MIMEType,
		HashFile:      hex.EncodeToString(sum[:]),
		Status:        "Pending",
		StatusAktif:   true,
		URLPreview:    signedURL,
	}
	if document.NamaFile == "." || document.NamaFile == "/" || document.NamaFile == "" {
		document.NamaFile = "dokumen" + extension
	}

	if err := repo.CreateReplacingSameJenis(ctx, document); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	uploaded = false
	return document, nil
}

func (s *DokumenService) GetByID(ctx context.Context, id int) (*models.Dokumen, error) {
	document, err := s.repo.FindByID(ctx, id)
	if err != nil {
		return nil, err
	}
	document.URLPreview, err = s.storage.SignedURL(ctx, document.PathMinIO)
	if err != nil {
		return nil, err
	}
	return document, nil
}

func (s *DokumenService) CanAccess(ctx context.Context, userID int, document *models.Dokumen) (bool, error) {
	idIndividu, err := s.repo.FindIndividuIDByUser(ctx, userID)
	if errors.Is(err, repositories.ErrNotFound) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return idIndividu == document.IDIndividu, nil
}

func (s *DokumenService) List(ctx context.Context, userID int, jenis *string, statusAktif *bool) ([]*models.Dokumen, error) {
	idIndividu, err := s.repo.FindIndividuIDByUser(ctx, userID)
	if errors.Is(err, repositories.ErrNotFound) {
		return []*models.Dokumen{}, nil
	}
	if err != nil {
		return nil, err
	}
	documents, err := s.repo.ListOwned(ctx, idIndividu, jenis, statusAktif)
	if err != nil {
		return nil, err
	}
	for _, document := range documents {
		document.URLPreview, err = s.storage.SignedURL(ctx, document.PathMinIO)
		if err != nil {
			return nil, err
		}
	}
	if documents == nil {
		documents = []*models.Dokumen{}
	}
	return documents, nil
}

func (s *DokumenService) Delete(ctx context.Context, userID, documentID int) error {
	idIndividu, err := s.repo.FindIndividuIDByUser(ctx, userID)
	if errors.Is(err, repositories.ErrNotFound) {
		return repositories.ErrNotFound
	}
	if err != nil {
		return err
	}
	documentBeforeLock, err := s.repo.FindByID(ctx, documentID)
	if err != nil {
		return err
	}
	if documentBeforeLock.IDIndividu != idIndividu {
		return ErrDokumenForbidden
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	document, err := repo.FindOwnedForUpdate(ctx, documentID, idIndividu)
	if err != nil {
		return err
	}
	if document.Status != "Pending" {
		return ErrDokumenCannotDelete
	}
	content, err := s.storage.Read(ctx, document.PathMinIO, maxDokumenBytes)
	if err != nil {
		return err
	}
	if err := repo.DeleteByID(ctx, documentID); err != nil {
		return err
	}
	if err := s.storage.Delete(ctx, document.PathMinIO); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		if restoreErr := s.storage.Upload(context.Background(), document.PathMinIO,
			bytes.NewReader(content), int64(len(content)), document.MIMEType); restoreErr != nil {
			log.Printf("[DOKUMEN RESTORE FAIL] key=%s error=%v", document.PathMinIO, restoreErr)
		}
		return err
	}
	return nil
}

func (s *DokumenService) Verify(ctx context.Context, documentID, reviewerID int, status string, note *string) error {
	if status != "Diterima" && status != "Ditolak" {
		return ErrDokumenInvalidInput
	}
	if status == "Ditolak" && (note == nil || strings.TrimSpace(*note) == "") {
		return ErrDokumenNoteRequired
	}
	if note != nil && len(*note) > 255 {
		return ErrDokumenInvalidInput
	}
	err := s.repo.Verify(ctx, documentID, reviewerID, status, note)
	if !errors.Is(err, repositories.ErrNotFound) {
		return err
	}
	document, findErr := s.repo.FindByID(ctx, documentID)
	if errors.Is(findErr, repositories.ErrNotFound) {
		return repositories.ErrNotFound
	}
	if findErr != nil {
		return findErr
	}
	if document.Status != "Pending" {
		return ErrDokumenAlreadyVerified
	}
	return repositories.ErrNotFound
}

func validDokumenJenis(value string) bool {
	switch value {
	case "KTP", "KK", "Pas_Foto", "Surat_Kerja", "Slip_Gaji", "NPWP", "Lainnya":
		return true
	default:
		return false
	}
}

func validDokumenTujuan(value string) bool {
	return value == "pendaftaran" || value == "akses_layanan" || value == "profil" || value == "pengunduran_diri"
}

func validDokumenMIME(value string) bool {
	return value == "image/jpeg" || value == "image/png" || value == "application/pdf"
}
