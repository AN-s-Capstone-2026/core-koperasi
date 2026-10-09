package services

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"time"

	"koperasi-api/internal/config"
	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
	"koperasi-api/pkg/hash"
	"koperasi-api/pkg/mail"
)

// Error yang bisa dikembalikan service.
// Handler akan mapping error ini ke HTTP status.
var (
	ErrEmailTaken = errors.New("email already taken")
	ErrInvalidToken = errors.New("invalid or expired token")
)

// AuthService — pusat logika autentikasi.
type AuthService struct {
	userRepo  *repositories.UserRepository
	tokenRepo *repositories.TokenRepository
	cfg       *config.Config
	mailer    *mail.Sender
}

// NewAuthService — constructor.
func NewAuthService(
	userRepo *repositories.UserRepository,
	tokenRepo *repositories.TokenRepository,
	cfg *config.Config,
) *AuthService {
	return &AuthService{
		userRepo:  userRepo,
		tokenRepo: tokenRepo,
		cfg:       cfg,
		mailer: mail.NewSender(
			cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPUser,
			cfg.SMTPPassword, cfg.SMTPFrom,
		),
	}
}

// RegisterInput — data yang dibutuhkan untuk register.
type RegisterInput struct {
	Email    string
	Password string
}

// Register — daftar user baru.
//
// Alur:
//  1. Cek email sudah dipakai atau belum
//  2. Hash password
//  3. Insert user (status Pending)
//  4. Generate token verifikasi
//  5. Simpan hash token di DB
//  6. Kirim email berisi token mentah
func (s *AuthService) Register(ctx context.Context, in RegisterInput) (*models.User, error) {
	// 1. Cek email duplikat
	exists, err := s.userRepo.ExistsByEmail(ctx, in.Email)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, ErrEmailTaken
	}

	// 2. Hash password
	hashed, err := hash.HashPassword(in.Password)
	if err != nil {
		return nil, err
	}

	// 3. Insert user
	u := &models.User{
		Email:              &in.Email,
		Password:           &hashed,
		EmailTerverifikasi: false,
		Status:             "Pending",
	}
	if err := s.userRepo.Create(ctx, u); err != nil {
		return nil, err
	}

	// 4. Generate token mentah (yang dikirim via email)
	rawToken, err := generateRawToken()
	if err != nil {
		return nil, err
	}

	// 5. Simpan HASH token di DB (bukan token mentah)
	//    Kenapa? Kalau DB bocor, attacker tidak bisa pakai token-nya.
	t := &models.Token{
		IDUser:            u.ID,
		Jenis:             "verify_email",
		TokenHash:         hashToken(rawToken),
		TanggalKadaluarsa: time.Now().Add(24 * time.Hour),
		Status:            "Aktif",
	}
	if err := s.tokenRepo.Create(ctx, t); err != nil {
		return nil, err
	}

	// 6. Kirim email (stub mode kalau SMTP kosong)
	_ = s.mailer.SendVerificationEmail(in.Email, rawToken, s.cfg.FrontendURL)

	return u, nil
}

// VerifyEmail — verifikasi email pakai token dari link.
func (s *AuthService) VerifyEmail(ctx context.Context, rawToken string) error {
	// Cari token yang valid
	t, err := s.tokenRepo.FindValid(ctx, "verify_email", hashToken(rawToken))
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return ErrInvalidToken
		}
		return err
	}

	// Tandai email user terverifikasi
	if err := s.userRepo.MarkEmailVerified(ctx, t.IDUser); err != nil {
		return err
	}

	// Tandai token sudah dipakai (biar tidak bisa dipakai 2x)
	return s.tokenRepo.MarkUsed(ctx, t.ID, "")
}

// generateRawToken — bikin token random 32 byte (64 karakter hex).
// Ini token MENTAH yang dikirim ke user via email.
func generateRawToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

// hashToken — hash token mentah pakai SHA-256.
// Kenapa SHA-256, bukan Argon2id? Karena token random 32 byte,
// tidak perlu lambat — cukup untuk cegah DB leak.
func hashToken(raw string) string {
	h := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(h[:])
}
