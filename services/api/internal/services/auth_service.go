package services

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"log"
	"strconv"
	"strings"
	"time"

	"koperasi-api/internal/config"
	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
	"koperasi-api/pkg/hash"
	"koperasi-api/pkg/jwt"
	"koperasi-api/pkg/mail"

	"github.com/redis/go-redis/v9"
)

// Error yang bisa dikembalikan service.
// Handler akan mapping error ini ke HTTP status.
var (
	ErrEmailTaken         = errors.New("email already taken")
	ErrInvalidToken       = errors.New("invalid or expired token")
	ErrInvalidCredentials = errors.New("invalid credentials")
	ErrEmailNotVerified   = errors.New("email not verified")
	ErrUserInactive       = errors.New("user is not active")
	ErrInvalidOldPassword = errors.New("invalid old password")
	ErrSamePassword       = errors.New("new password same as old")
)

// AuthService — pusat logika autentikasi.
type AuthService struct {
	userRepo  *repositories.UserRepository
	tokenRepo *repositories.TokenRepository
	rdb       *redis.Client
	cfg       *config.Config
	jwtMgr    *jwt.Manager
	mailer    *mail.Sender
}

// NewAuthService — constructor.
func NewAuthService(
	userRepo *repositories.UserRepository,
	tokenRepo *repositories.TokenRepository,
	rdb *redis.Client,
	cfg *config.Config,
) *AuthService {
	return &AuthService{
		userRepo:  userRepo,
		tokenRepo: tokenRepo,
		rdb:       rdb,
		cfg:       cfg,
		jwtMgr:    jwt.NewManager(cfg.JWTSecret, cfg.JWTAccessTTL, cfg.JWTRefreshTTL),
		mailer:    mail.NewSender(cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPUser, cfg.SMTPPassword, cfg.SMTPFrom),
	}
}

// RegisterInput — data yang dibutuhkan untuk register.
type RegisterInput struct {
	Email    string
	Password string
}

// Register — daftar user baru.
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
// Return user ID yang diverifikasi (untuk audit).
func (s *AuthService) VerifyEmail(ctx context.Context, rawToken string) (int, error) {
	t, err := s.tokenRepo.FindValid(ctx, "verify_email", hashToken(rawToken))
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return 0, ErrInvalidToken
		}
		return 0, err
	}

	if err := s.userRepo.MarkEmailVerified(ctx, t.IDUser); err != nil {
		return 0, err
	}

	if err := s.tokenRepo.MarkUsed(ctx, t.ID, ""); err != nil {
		return 0, err
	}

	return t.IDUser, nil
}

// LoginInput — data untuk login.
type LoginInput struct {
	Identity string // email atau username
	Password string
}

// LoginOutput — hasil login.
type LoginOutput struct {
	AccessToken  string       `json:"access_token"`
	RefreshToken string       `json:"refresh_token"`
	User         *models.User `json:"user"`
}

// Login — verifikasi kredensial & generate JWT.
func (s *AuthService) Login(ctx context.Context, in LoginInput) (*LoginOutput, error) {
	// 1. Cari user by email/username
	u, err := s.userRepo.FindByIdentity(ctx, in.Identity)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return nil, ErrInvalidCredentials
		}
		return nil, err
	}

	// 2. Cek password
	if u.Password == nil {
		return nil, ErrInvalidCredentials
	}
	ok, err := hash.VerifyPassword(in.Password, *u.Password)
	if err != nil || !ok {
		return nil, ErrInvalidCredentials
	}

	// 3. Cek email sudah diverifikasi
	if !u.EmailTerverifikasi {
		return nil, ErrEmailNotVerified
	}

	// 4. Cek status aktif
	if u.Status != "Aktif" {
		return nil, ErrUserInactive
	}

	// 5. Generate JWT
	accessToken, accessJTI, err := s.jwtMgr.GenerateAccessToken(u.ID)
	if err != nil {
		return nil, err
	}
	refreshToken, refreshJTI, err := s.jwtMgr.GenerateRefreshToken(u.ID)
	if err != nil {
		return nil, err
	}

	// 6. Simpan jti di Redis (untuk bisa revoke)
	pipe := s.rdb.Pipeline()
	pipe.Set(ctx, "active_jti:"+accessJTI, u.ID, s.cfg.JWTAccessTTL)
	pipe.Set(ctx, "refresh_jti:"+refreshJTI, u.ID, s.cfg.JWTRefreshTTL)
	if _, err := pipe.Exec(ctx); err != nil {
		return nil, err
	}

	return &LoginOutput{
		AccessToken:  accessToken,
		RefreshToken: refreshToken,
		User:         u,
	}, nil
}

// Logout — cabut token (blacklist jti).
func (s *AuthService) Logout(ctx context.Context, jti string, expiresAt time.Time) error {
	// Hitung sisa umur token
	ttl := time.Until(expiresAt)
	if ttl <= 0 {
		// Token sudah expired, tidak perlu diapa-apakan
		return nil
	}

	// Hapus dari whitelist + tambah ke blacklist
	pipe := s.rdb.Pipeline()
	pipe.Del(ctx, "active_jti:"+jti)
	pipe.Set(ctx, "revoked_jti:"+jti, 1, ttl)
	_, err := pipe.Exec(ctx)
	return err
}

// ValidateAccessToken — cek token valid & ada di Redis.
// Dipakai middleware.
func (s *AuthService) ValidateAccessToken(ctx context.Context, token string) (*jwt.Claims, error) {
	claims, err := s.jwtMgr.Verify(token)
	if err != nil {
		return nil, err
	}
	if claims.Type != jwt.AccessToken {
		return nil, ErrInvalidToken
	}

	// Cek ada di Redis (whitelist)
	exists, err := s.rdb.Exists(ctx, "active_jti:"+claims.ID).Result()
	if err != nil || exists == 0 {
		return nil, ErrInvalidToken
	}

	// Cek tidak di-revoke
	revoked, _ := s.rdb.Exists(ctx, "revoked_jti:"+claims.ID).Result()
	if revoked > 0 {
		return nil, ErrInvalidToken
	}

	return claims, nil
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
func hashToken(raw string) string {
	h := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(h[:])
}

// ForgotPasswordInput — input untuk minta reset password.
type ForgotPasswordInput struct {
	Email string
}

// ForgotPassword — kirim link reset password ke email user.
// PENTING: response SELALU sukses, baik email terdaftar maupun tidak.
func (s *AuthService) ForgotPassword(ctx context.Context, in ForgotPasswordInput) error {
	// Cari user by email
	u, err := s.userRepo.FindByIdentity(ctx, in.Email)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			// Email tidak terdaftar — JANGAN kasih tahu
			// Return nil (sukses) supaya response sama
			return nil
		}
		return err
	}

	// Kalau email NULL (bot), skip
	if u.Email == nil {
		return nil
	}

	// 1. Cabut semua token reset_password lama user ini
	//    Biar cuma token terbaru yang valid
	_ = s.tokenRepo.RevokeAllByUser(ctx, u.ID, "reset_password")

	// 2. Generate token random 64 karakter
	rawToken, err := generateRawToken()
	if err != nil {
		return err
	}

	// 3. Simpan HASH token (bukan token mentah)
	t := &models.Token{
		IDUser:            u.ID,
		Jenis:             "reset_password",
		TokenHash:         hashToken(rawToken),
		TanggalKadaluarsa: time.Now().Add(30 * time.Minute),
		Status:            "Aktif",
	}
	if err := s.tokenRepo.Create(ctx, t); err != nil {
		return err
	}

	// 4. Kirim email (kalau error, tetap return nil biar response konsisten)
	_ = s.mailer.SendResetPasswordEmail(*u.Email, rawToken, s.cfg.FrontendURL)

	return nil
}

// ResetPasswordInput — input untuk set password baru.
type ResetPasswordInput struct {
	Token       string
	NewPassword string
}

// ResetPassword — set password baru pakai token dari email.
func (s *AuthService) ResetPassword(ctx context.Context, in ResetPasswordInput) (int, error) {
	t, err := s.tokenRepo.FindValid(ctx, "reset_password", hashToken(in.Token))
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return 0, ErrInvalidToken
		}
		return 0, err
	}

	hashed, err := hash.HashPassword(in.NewPassword)
	if err != nil {
		return 0, err
	}

	if err := s.userRepo.UpdatePassword(ctx, t.IDUser, hashed); err != nil {
		return 0, err
	}

	if err := s.tokenRepo.MarkUsed(ctx, t.ID, ""); err != nil {
		return 0, err
	}

	return t.IDUser, nil
}

// ChangePasswordInput — input untuk ganti password (butuh login).
type ChangePasswordInput struct {
	UserID      int
	OldPassword string
	NewPassword string
}

// ChangePassword — ganti password dengan konfirmasi password lama.
// Revoke semua JWT user setelah sukses.
func (s *AuthService) ChangePassword(ctx context.Context, in ChangePasswordInput) error {
	// 1. Ambil user
	u, err := s.userRepo.FindByID(ctx, in.UserID)
	if err != nil {
		return err
	}
	if u.Password == nil {
		return ErrInvalidOldPassword
	}

	// 2. Verify password lama
	ok, err := hash.VerifyPassword(in.OldPassword, *u.Password)
	if err != nil || !ok {
		return ErrInvalidOldPassword
	}

	// 3. Cek password baru beda dari lama
	if in.OldPassword == in.NewPassword {
		return ErrSamePassword
	}

	// 4. Hash password baru
	hashed, err := hash.HashPassword(in.NewPassword)
	if err != nil {
		return err
	}

	// 5. Update password
	if err := s.userRepo.UpdatePassword(ctx, in.UserID, hashed); err != nil {
		return err
	}

	// 6. Revoke semua JWT user (hapus semua active_jti & refresh_jti)
	s.revokeAllUserTokens(ctx, in.UserID)

	return nil
}

// revokeAllUserTokens — hapus semua jti aktif milik user dari Redis.
func (s *AuthService) revokeAllUserTokens(ctx context.Context, userID int) {
	if err := s.RevokeAllUserTokens(ctx, userID); err != nil {
		log.Printf("[AUTH] revoke all user tokens failed for user %d: %v", userID, err)
	}
}

// RevokeAllUserTokens invalidates all access and refresh JWTs issued for a user.
func (s *AuthService) RevokeAllUserTokens(ctx context.Context, userID int) error {
	// Scan pola active_jti:* dan refresh_jti:* yang value-nya = userID
	patterns := []string{"active_jti:*", "refresh_jti:*"}
	for _, pattern := range patterns {
		iter := s.rdb.Scan(ctx, 0, pattern, 100).Iterator()
		for iter.Next(ctx) {
			key := iter.Val()
			val, err := s.rdb.Get(ctx, key).Result()
			if err != nil {
				if errors.Is(err, redis.Nil) {
					continue
				}
				return err
			}
			// Cek value = userID (dalam string)
			if val == strconv.Itoa(userID) {
				if err := s.rdb.Del(ctx, key).Err(); err != nil {
					return err
				}
				// Tandai revoked untuk access token
				if strings.HasPrefix(key, "active_jti:") {
					jti := strings.TrimPrefix(key, "active_jti:")
					if err := s.rdb.Set(ctx, "revoked_jti:"+jti, 1, s.cfg.JWTAccessTTL).Err(); err != nil {
						return err
					}
				}
			}
		}
		if err := iter.Err(); err != nil {
			return err
		}
	}
	return nil
}
