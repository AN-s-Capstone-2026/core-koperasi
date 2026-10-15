package handlers

import (
	"errors"
	"time"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// AuthHandler — HTTP handler untuk endpoint auth.
type AuthHandler struct {
	svc *services.AuthService
}

func NewAuthHandler(svc *services.AuthService) *AuthHandler {
	return &AuthHandler{svc: svc}
}


//
//REGISTER REGISTER

// RegisterRequest — bentuk JSON yang dikirim client.
type RegisterRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// Register — POST /auth/register
func (h *AuthHandler) Register(c fiber.Ctx) error {
	// 1. Parse body
	var req RegisterRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}

	// 2. Validasi minimal
	if req.Email == "" || req.Password == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "email dan password wajib diisi")
	}
	if len(req.Password) < 8 {
		return response.Fail(c, 400, "WEAK_PASSWORD", "password minimal 8 karakter")
	}

	// 3. Panggil service
	user, err := h.svc.Register(c.Context(), services.RegisterInput{
		Email:    req.Email,
		Password: req.Password,
	})
	if err != nil {
		// Mapping error service ke HTTP status
		if errors.Is(err, services.ErrEmailTaken) {
			return response.Fail(c, 409, "EMAIL_TAKEN", "email sudah terdaftar")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 4. Response (jangan kirim password!)
	return response.Created(c, fiber.Map{
		"id_user": user.ID,
		"email":   user.Email,
		"status":  user.Status,
	})
}


//
//VERIF VERIF

// VerifyEmailRequest — body untuk verify email.
type VerifyEmailRequest struct {
	Token string `json:"token"`
}

// VerifyEmail — POST /auth/verify-email
func (h *AuthHandler) VerifyEmail(c fiber.Ctx) error {
	var req VerifyEmailRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.Token == "" {
		return response.Fail(c, 400, "MISSING_TOKEN", "token wajib diisi")
	}

	if err := h.svc.VerifyEmail(c.Context(), req.Token); err != nil {
		if errors.Is(err, services.ErrInvalidToken) {
			return response.Fail(c, 400, "INVALID_TOKEN", "token tidak valid atau kadaluarsa")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	return response.Message(c, 200, "email berhasil diverifikasi")
}

// ForgotPasswordRequest — body untuk minta reset password.
type ForgotPasswordRequest struct {
	Email string `json:"email"`
}

// ForgotPassword — POST /auth/forgot-password
func (h *AuthHandler) ForgotPassword(c fiber.Ctx) error {
	var req ForgotPasswordRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.Email == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "email wajib diisi")
	}

	// Panggil service (selalu sukses, kecuali error internal)
	if err := h.svc.ForgotPassword(c.Context(), services.ForgotPasswordInput{
		Email: req.Email,
	}); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// Response SELALU sama, baik email terdaftar maupun tidak
	return response.Message(c, 200, "Jika email terdaftar, link reset telah dikirim")
}

// ResetPasswordRequest — body untuk set password baru.
type ResetPasswordRequest struct {
	Token       string `json:"token"`
	NewPassword string `json:"new_password"`
}

// ResetPassword — POST /auth/reset-password
func (h *AuthHandler) ResetPassword(c fiber.Ctx) error {
	var req ResetPasswordRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.Token == "" || req.NewPassword == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "token dan new_password wajib diisi")
	}
	if len(req.NewPassword) < 8 {
		return response.Fail(c, 400, "WEAK_PASSWORD", "password minimal 8 karakter")
	}

	if err := h.svc.ResetPassword(c.Context(), services.ResetPasswordInput{
		Token:       req.Token,
		NewPassword: req.NewPassword,
	}); err != nil {
		if errors.Is(err, services.ErrInvalidToken) {
			return response.Fail(c, 400, "INVALID_TOKEN", "token tidak valid atau kadaluarsa")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	return response.Message(c, 200, "password berhasil direset, silakan login")
}

//
// LOGIN LOGIN

// LoginRequest — body untuk login.
type LoginRequest struct {
	Identity string `json:"identity"` // email atau username
	Password string `json:"password"`
}

// Login — POST /auth/login
func (h *AuthHandler) Login(c fiber.Ctx) error {
	var req LoginRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.Identity == "" || req.Password == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "identity dan password wajib diisi")
	}

	out, err := h.svc.Login(c.Context(), services.LoginInput{
		Identity: req.Identity,
		Password: req.Password,
	})
	if err != nil {
		if errors.Is(err, services.ErrInvalidCredentials) {
			return response.Fail(c, 401, "INVALID_CREDENTIALS", "email/username atau password salah")
		}
		if errors.Is(err, services.ErrEmailNotVerified) {
			return response.Fail(c, 403, "EMAIL_NOT_VERIFIED", "email belum diverifikasi")
		}
		if errors.Is(err, services.ErrUserInactive) {
			return response.Fail(c, 403, "USER_INACTIVE", "akun tidak aktif")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	return response.OK(c, fiber.Map{
		"access_token":  out.AccessToken,
		"refresh_token": out.RefreshToken,
		"user": fiber.Map{
			"id_user": out.User.ID,
			"email":   out.User.Email,
			"status":  out.User.Status,
		},
	})
}

// Logout — POST /auth/logout (butuh login)
func (h *AuthHandler) Logout(c fiber.Ctx) error {
	// Ambil jti & expires_at dari middleware
	jti, ok := c.Locals("jti").(string)
	if !ok || jti == "" {
		return response.Fail(c, 500, "INTERNAL_ERROR", "jti tidak ditemukan di context")
	}

	expiresAt, ok := c.Locals("expires_at").(time.Time)
	if !ok {
		return response.Fail(c, 500, "INTERNAL_ERROR", "expires_at tidak ditemukan di context")
	}

	if err := h.svc.Logout(c.Context(), jti, expiresAt); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal logout")
	}

	return response.Message(c, 200, "berhasil logout")
}
