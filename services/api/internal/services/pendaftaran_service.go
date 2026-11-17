package services

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/binary"
	"errors"
	"fmt"
	"html"
	"log"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
	"koperasi-api/internal/storage"
	"koperasi-api/pkg/mail"
)

var (
	ErrPendaftaranProfileIncomplete = errors.New("applicant profile is incomplete")
	ErrPendaftaranNoPhone           = errors.New("applicant has no phone number")
	ErrPendaftaranJenisNotFound     = errors.New("active member type not found")
	ErrPendaftaranFinalJenisInvalid = errors.New("final member type is not active")
	ErrPendaftaranExists            = errors.New("active application already exists")
	ErrPendaftaranKTPRequired       = errors.New("accepted active KTP is required")
	ErrPendaftaranKKRequired        = errors.New("accepted active KK is required")
	ErrPendaftaranInvalidStatus     = errors.New("invalid application status")
	ErrPendaftaranTransition        = errors.New("invalid application status transition")
	ErrPendaftaranDocuments         = errors.New("required documents are incomplete")
	ErrPendaftaranAlreadyMember     = errors.New("individual is already a member")
	ErrPendaftaranCannotDelete      = errors.New("application cannot be deleted")
	ErrPendaftaranInvalidInput      = errors.New("invalid application input")
	ErrPendaftaranExceptionalReason = errors.New("extraordinary membership reason is required")
	ErrPendaftaranUnexpectedReason  = errors.New("exception reason only applies to extraordinary membership")
)

const koperasiID = 1
const extraordinaryMemberTypeName = "Anggota Luar Biasa"

type storedDocumentObject struct {
	key      string
	content  []byte
	mimeType string
}

type PendaftaranService struct {
	pool      *pgxpool.Pool
	repo      *repositories.PendaftaranRepository
	storage   *storage.MinIOStorage
	keputusan *KeputusanService
	mailer    *mail.Sender
}

func NewPendaftaranService(
	pool *pgxpool.Pool,
	repo *repositories.PendaftaranRepository,
	objectStorage *storage.MinIOStorage,
	keputusan *KeputusanService,
	mailer *mail.Sender,
) *PendaftaranService {
	return &PendaftaranService{
		pool: pool, repo: repo, storage: objectStorage, keputusan: keputusan, mailer: mailer,
	}
}

func (s *PendaftaranService) CreateDraft(ctx context.Context, userID, memberTypeID int) (*models.PendaftaranListItem, error) {
	if userID <= 0 || memberTypeID <= 0 {
		return nil, ErrPendaftaranInvalidInput
	}
	profile, err := s.repo.ApplicantProfile(ctx, userID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPendaftaranProfileIncomplete
	}
	if err != nil {
		return nil, err
	}
	return s.createDraftForProfile(ctx, profile, memberTypeID)
}

func (s *PendaftaranService) createDraftForProfile(
	ctx context.Context,
	profile *repositories.ApplicantProfile,
	memberTypeID int,
) (*models.PendaftaranListItem, error) {
	if !completeApplicantProfile(profile) {
		return nil, ErrPendaftaranProfileIncomplete
	}
	if profile.JumlahTelepon < 1 {
		return nil, ErrPendaftaranNoPhone
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	if err := repo.LockIndividu(ctx, profile.IDIndividu); err != nil {
		return nil, err
	}
	isMember, err := repo.HasMember(ctx, koperasiID, profile.IDIndividu)
	if err != nil {
		return nil, err
	}
	if isMember {
		return nil, ErrPendaftaranAlreadyMember
	}

	active, err := repo.ActiveJenisExists(ctx, memberTypeID)
	if err != nil {
		return nil, err
	}
	if !active {
		return nil, ErrPendaftaranJenisNotFound
	}
	hasActive, err := repo.HasActiveApplication(ctx, profile.IDIndividu)
	if err != nil {
		return nil, err
	}
	if hasActive {
		return nil, ErrPendaftaranExists
	}
	for _, requiredType := range []string{"KTP", "KK"} {
		accepted, err := repo.HasAcceptedDocument(ctx, profile.IDIndividu, requiredType)
		if err != nil {
			return nil, err
		}
		if !accepted {
			if requiredType == "KTP" {
				return nil, ErrPendaftaranKTPRequired
			}
			return nil, ErrPendaftaranKKRequired
		}
	}

	number, err := generateRegistrationNumber(time.Now())
	if err != nil {
		return nil, err
	}
	var applicationID int
	created := false
	for attempt := 0; attempt < 3; attempt++ {
		applicationID, err = repo.CreateDraft(ctx, profile.IDIndividu, memberTypeID, number)
		if err == nil {
			created = true
			break
		}
		if !repositories.IsUniqueViolation(err) {
			return nil, err
		}
		if attempt == 2 {
			return nil, ErrPendaftaranExists
		}
		number, err = generateRegistrationNumber(time.Now())
		if err != nil {
			return nil, err
		}
	}
	if !created {
		return nil, ErrPendaftaranExists
	}
	if err := tx.Commit(ctx); err != nil {
		if repositories.IsUniqueViolation(err) {
			return nil, ErrPendaftaranExists
		}
		return nil, err
	}

	return &models.PendaftaranListItem{
		ID: applicationID, Nomor: number, Status: "Draft", IDJenisAnggota: memberTypeID,
	}, nil
}

func (s *PendaftaranService) List(
	ctx context.Context,
	userID int,
	reviewAll bool,
	status *string,
	page, limit int,
) ([]models.PendaftaranListItem, int, error) {
	maxInt := int(^uint(0) >> 1)
	if page < 1 || limit < 1 || (page-1) > maxInt/limit {
		return nil, 0, ErrPendaftaranInvalidInput
	}
	offset := (page - 1) * limit
	return s.repo.List(ctx, userID, reviewAll, status, limit, offset)
}

func (s *PendaftaranService) Get(ctx context.Context, applicationID int) (*models.PendaftaranDetail, error) {
	detail, err := s.repo.FindByID(ctx, applicationID)
	if err != nil {
		return nil, err
	}
	detail.NIK = maskNIK(detail.NIK)
	if detail.NoTelepon != "" {
		detail.NoTelepon = maskPhone(detail.NoTelepon)
	}
	detail.Dokumen, err = s.repo.Documents(ctx, applicationID)
	if err != nil {
		return nil, err
	}
	for i := range detail.Dokumen {
		detail.Dokumen[i].URLPreview, err = s.storage.SignedURL(ctx, detail.Dokumen[i].PathMinIO)
		if err != nil {
			return nil, err
		}
	}
	return detail, nil
}

func (s *PendaftaranService) IsOwner(ctx context.Context, applicationID, userID int) (bool, error) {
	return s.repo.IsOwner(ctx, applicationID, userID)
}

func (s *PendaftaranService) Submit(ctx context.Context, applicationID, userID int) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	application, err := repo.FindForOwnerUpdate(ctx, applicationID, userID)
	if err != nil {
		return err
	}
	if application.Status != "Draft" && application.Status != "Revision" {
		return ErrPendaftaranInvalidStatus
	}
	if err := s.validateRequiredDocuments(ctx, repo, application.IDIndividu); err != nil {
		return err
	}
	if err := repo.SetStatus(ctx, applicationID, application.Status, "Submitted", nil, nil); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *PendaftaranService) MoveToReview(ctx context.Context, applicationID, reviewerID int) error {
	return s.transition(ctx, applicationID, "Submitted", "In_Review", &reviewerID, nil)
}

func (s *PendaftaranService) Reject(ctx context.Context, applicationID, reviewerID int, reason string) error {
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return ErrPendaftaranInvalidInput
	}
	if len([]rune(reason)) > 500 {
		return ErrPendaftaranInvalidInput
	}
	return s.transition(ctx, applicationID, "In_Review", "Rejected", &reviewerID, &reason)
}

func (s *PendaftaranService) transition(
	ctx context.Context,
	applicationID int,
	expected, next string,
	reviewerID *int,
	note *string,
) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	application, err := repo.FindByIDForUpdate(ctx, applicationID)
	if err != nil {
		return err
	}
	if application.Status != expected {
		return ErrPendaftaranTransition
	}
	if err := repo.SetStatus(ctx, applicationID, expected, next, reviewerID, note); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *PendaftaranService) Approve(
	ctx context.Context,
	applicationID, reviewerID, finalMemberTypeID int,
	exceptionReason string,
) (*models.PendaftaranApproval, error) {
	if applicationID <= 0 || reviewerID <= 0 || finalMemberTypeID <= 0 {
		return nil, ErrPendaftaranInvalidInput
	}
	exceptionReason = strings.TrimSpace(exceptionReason)
	if len([]rune(exceptionReason)) > 500 {
		return nil, ErrPendaftaranInvalidInput
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	application, err := repo.FindByIDForUpdate(ctx, applicationID)
	if err != nil {
		return nil, err
	}
	if application.Status != "In_Review" {
		return nil, ErrPendaftaranTransition
	}
	if err := s.validateRequiredDocuments(ctx, repo, application.IDIndividu); err != nil {
		return nil, err
	}
	finalTypeName, activeType, err := repo.LockActiveJenis(ctx, finalMemberTypeID)
	if err != nil {
		return nil, err
	}
	if !activeType {
		return nil, ErrPendaftaranFinalJenisInvalid
	}
	if finalTypeName == extraordinaryMemberTypeName && exceptionReason == "" {
		return nil, ErrPendaftaranExceptionalReason
	}
	if finalTypeName != extraordinaryMemberTypeName && exceptionReason != "" {
		return nil, ErrPendaftaranUnexpectedReason
	}
	if err := repo.LockKoperasi(ctx, koperasiID); err != nil {
		return nil, err
	}
	isMember, err := repo.HasMember(ctx, koperasiID, application.IDIndividu)
	if err != nil {
		return nil, err
	}
	if isMember {
		return nil, ErrPendaftaranAlreadyMember
	}
	number, err := repo.NextMemberNumber(ctx, koperasiID)
	if err != nil {
		return nil, err
	}
	memberID, err := repo.CreateMember(ctx, koperasiID, application, finalMemberTypeID, number)
	if err != nil {
		if repositories.IsUniqueViolation(err) {
			return nil, ErrPendaftaranAlreadyMember
		}
		return nil, err
	}
	if err := repo.SetApproved(ctx, applicationID, memberID, reviewerID); err != nil {
		return nil, err
	}
	decisionNote := fmt.Sprintf(
		"Disetujui dari pendaftaran %s; jenis diajukan %d, jenis final %d",
		application.Nomor, application.IDJenisAnggota, finalMemberTypeID,
	)
	if exceptionReason != "" {
		decisionNote += "; alasan pengecualian: " + exceptionReason
	}
	if err := s.keputusan.RecordTx(ctx, tx, KeputusanInput{
		Entitas: "anggota", IDEntitas: memberID, Jenis: "approve",
		Dasar: "pengurus", IDPengurus: &reviewerID, Status: "sementara",
		Catatan: decisionNote,
	}); err != nil {
		return nil, err
	}
	email, name, err := repo.ApplicantContact(ctx, application.IDIndividu)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		if repositories.IsUniqueViolation(err) {
			return nil, ErrPendaftaranAlreadyMember
		}
		return nil, err
	}

	result := &models.PendaftaranApproval{
		IDAnggota: memberID, NomorAnggota: number,
		IDJenisAnggotaDiajukan: application.IDJenisAnggota,
		IDJenisAnggotaFinal:    finalMemberTypeID,
		AlasanPengecualian:     exceptionReason,
		StatusRatifikasi:       "sementara",
		Catatan:                "menunggu ratifikasi Rapat Anggota",
		Email:                  email, Nama: name,
	}
	if result.Email != nil && *result.Email != "" && s.mailer != nil {
		body := fmt.Sprintf(
			"<h2>Pendaftaran Anggota Disetujui</h2><p>Halo %s,</p><p>Pendaftaran Anda disetujui. Nomor anggota Anda: <strong>%s</strong>.</p><p>Status keputusan: sementara, menunggu ratifikasi Rapat Anggota.</p>",
			html.EscapeString(result.Nama), html.EscapeString(result.NomorAnggota),
		)
		if err := s.mailer.Send(*result.Email, "Pendaftaran Anggota Disetujui", body); err != nil {
			log.Printf("[PENDAFTARAN EMAIL FAIL] application=%d error=%v", applicationID, err)
		}
	}
	return result, nil
}

func (s *PendaftaranService) Delete(ctx context.Context, applicationID, userID int) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	application, err := repo.FindForOwnerUpdate(ctx, applicationID, userID)
	if err != nil {
		return err
	}
	if application.Status != "Draft" && application.Status != "Submitted" && application.Status != "Revision" {
		return ErrPendaftaranCannotDelete
	}
	documents, err := repo.DocumentsForApplicationDeletion(ctx, applicationID)
	if err != nil {
		return err
	}
	objects := make([]storedDocumentObject, 0, len(documents))
	for _, document := range documents {
		content, err := s.storage.Read(ctx, document.PathMinIO, maxDokumenBytes)
		if err != nil {
			return err
		}
		objects = append(objects, storedDocumentObject{
			key: document.PathMinIO, content: content, mimeType: document.MIMEType,
		})
	}
	if err := repo.Delete(ctx, applicationID); err != nil {
		return err
	}
	deleted := make([]storedDocumentObject, 0, len(objects))
	for _, object := range objects {
		if err := s.storage.Delete(ctx, object.key); err != nil {
			restoreObjects(s.storage, deleted)
			return err
		}
		deleted = append(deleted, object)
	}
	if err := tx.Commit(ctx); err != nil {
		restoreObjects(s.storage, deleted)
		return err
	}
	return nil
}

func (s *PendaftaranService) History(ctx context.Context, applicationID int) ([]models.PendaftaranAuditItem, error) {
	return s.repo.History(ctx, applicationID)
}

func (s *PendaftaranService) Exists(ctx context.Context, applicationID int) (bool, error) {
	return s.repo.Exists(ctx, applicationID)
}

func (s *PendaftaranService) validateRequiredDocuments(ctx context.Context, repo *repositories.PendaftaranRepository, idIndividu int) error {
	for _, kind := range []string{"KTP", "KK"} {
		accepted, err := repo.HasAcceptedDocument(ctx, idIndividu, kind)
		if err != nil {
			return err
		}
		if !accepted {
			return ErrPendaftaranDocuments
		}
	}
	return nil
}

func completeApplicantProfile(profile *repositories.ApplicantProfile) bool {
	return profile != nil &&
		strings.TrimSpace(profile.NIK) != "" &&
		nonEmpty(profile.TempatLahir) &&
		profile.TanggalLahir != nil &&
		nonEmpty(profile.JenisKelamin) &&
		nonEmpty(profile.Kota) &&
		nonEmpty(profile.Kecamatan) &&
		nonEmpty(profile.Desa) &&
		nonEmpty(profile.RTRW)
}

func nonEmpty(value *string) bool {
	return value != nil && strings.TrimSpace(*value) != ""
}

func generateRegistrationNumber(now time.Time) (string, error) {
	var random [4]byte
	if _, err := rand.Read(random[:]); err != nil {
		return "", fmt.Errorf("generate registration number: %w", err)
	}
	number := binary.BigEndian.Uint32(random[:])%99999 + 1
	return fmt.Sprintf("REG-%s-%05d", now.Format("20060102"), number), nil
}

func restoreObjects(objectStorage *storage.MinIOStorage, objects []storedDocumentObject) {
	for _, object := range objects {
		if err := objectStorage.Upload(context.Background(), object.key,
			bytes.NewReader(object.content), int64(len(object.content)), object.mimeType); err != nil {
			log.Printf("[PENDAFTARAN RESTORE FAIL] key=%s error=%v", object.key, err)
		}
	}
}
