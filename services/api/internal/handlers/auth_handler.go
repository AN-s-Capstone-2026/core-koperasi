package handlers

import (
	"errors"
	"fmt"
	"time"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// AuthHandler — HTTP handler untuk endpoint auth.
type AuthHandler struct {
	svc      *services.AuthService
	userSvc  *services.UserService
	auditSvc *services.AuditService
}

func NewAuthHandler(svc *services.AuthService, userSvc *services.UserService, auditSvc *services.AuditService) *AuthHandler {
	return &AuthHandler{svc: svc, userSvc: userSvc, auditSvc: auditSvc}
}

// ============================================================
// REGISTER
// ============================================================

type RegisterRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (h *AuthHandler) Register(c fiber.Ctx) error {
	var req RegisterRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}

	if req.Email == "" || req.Password == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "email dan password wajib diisi")
	}
	if len(req.Password) < 8 {
		return response.Fail(c, 400, "WEAK_PASSWORD", "password minimal 8 karakter")
	}

	user, err := h.svc.Register(c.Context(), services.RegisterInput{
		Email:    req.Email,
		Password: req.Password,
	})
	if err != nil {
		h.auditSvc.Log(c.Context(), services.AuditLogInput{
			Aksi:       "CREATE",
			Entitas:    "users",
			IP:         c.IP(),
			UserAgent:  c.Get("User-Agent"),
			Status:     "Gagal",
			Keterangan: fmt.Sprintf("register failed for %s: %v", maskEmail(req.Email), err),
		})
		if errors.Is(err, services.ErrEmailTaken) {
			return response.Fail(c, 409, "EMAIL_TAKEN", "email sudah terdaftar")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &user.ID,
		Aksi:      "CREATE",
		Entitas:   "users",
		IDEntitas: fmt.Sprintf("%d", user.ID),
		DataBaru: map[string]any{
			"email":  user.Email,
			"status": user.Status,
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.Created(c, fiber.Map{
		"id_user": user.ID,
		"email":   user.Email,
		"status":  user.Status,
	})
}

// ============================================================
// VERIFY EMAIL
// ============================================================

type VerifyEmailRequest struct {
	Token string `json:"token"`
}

func (h *AuthHandler) VerifyEmail(c fiber.Ctx) error {
	var req VerifyEmailRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.Token == "" {
		return response.Fail(c, 400, "MISSING_TOKEN", "token wajib diisi")
	}

	userID, err := h.svc.VerifyEmail(c.Context(), req.Token)
	if err != nil {
		h.auditSvc.Log(c.Context(), services.AuditLogInput{
			Aksi:       "UPDATE",
			Entitas:    "users",
			IP:         c.IP(),
			UserAgent:  c.Get("User-Agent"),
			Status:     "Gagal",
			Keterangan: "verify email failed: invalid or expired token",
		})
		if errors.Is(err, services.ErrInvalidToken) {
			return response.Fail(c, 400, "INVALID_TOKEN", "token tidak valid atau kadaluarsa")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:     &userID,
		Aksi:       "UPDATE",
		Entitas:    "users",
		IDEntitas:  fmt.Sprintf("%d", userID),
		DataBaru:   map[string]any{"email_terverifikasi": true},
		IP:         c.IP(),
		UserAgent:  c.Get("User-Agent"),
		Status:     "Sukses",
		Keterangan: "email verified",
	})

	return response.Message(c, 200, "email berhasil diverifikasi")
}

// ============================================================
// FORGOT PASSWORD
// ============================================================

type ForgotPasswordRequest struct {
	Email string `json:"email"`
}

func (h *AuthHandler) ForgotPassword(c fiber.Ctx) error {
	var req ForgotPasswordRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.Email == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "email wajib diisi")
	}

	if err := h.svc.ForgotPassword(c.Context(), services.ForgotPasswordInput{
		Email: req.Email,
	}); err != nil {
		h.auditSvc.Log(c.Context(), services.AuditLogInput{
			Aksi:       "UPDATE",
			Entitas:    "users",
			IP:         c.IP(),
			UserAgent:  c.Get("User-Agent"),
			Status:     "Gagal",
			Keterangan: fmt.Sprintf("forgot password failed for %s", maskEmail(req.Email)),
		})
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		Aksi:       "UPDATE",
		Entitas:    "users",
		IP:         c.IP(),
		UserAgent:  c.Get("User-Agent"),
		Status:     "Sukses",
		Keterangan: fmt.Sprintf("forgot password requested for %s", maskEmail(req.Email)),
	})

	return response.Message(c, 200, "Jika email terdaftar, link reset telah dikirim")
}

// ============================================================
// RESET PASSWORD
// ============================================================

type ResetPasswordRequest struct {
	Token       string `json:"token"`
	NewPassword string `json:"new_password"`
}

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

	userID, err := h.svc.ResetPassword(c.Context(), services.ResetPasswordInput{
		Token:       req.Token,
		NewPassword: req.NewPassword,
	})
	if err != nil {
		h.auditSvc.Log(c.Context(), services.AuditLogInput{
			Aksi:       "UPDATE",
			Entitas:    "users",
			IP:         c.IP(),
			UserAgent:  c.Get("User-Agent"),
			Status:     "Gagal",
			Keterangan: "reset password failed: invalid or expired token",
		})
		if errors.Is(err, services.ErrInvalidToken) {
			return response.Fail(c, 400, "INVALID_TOKEN", "token tidak valid atau kadaluarsa")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:     &userID,
		Aksi:       "UPDATE",
		Entitas:    "users",
		IDEntitas:  fmt.Sprintf("%d", userID),
		DataBaru:   map[string]any{"password": "changed"},
		IP:         c.IP(),
		UserAgent:  c.Get("User-Agent"),
		Status:     "Sukses",
		Keterangan: "password reset successfully",
	})

	return response.Message(c, 200, "password berhasil direset, silakan login")
}

// ============================================================
// LOGIN
// ============================================================

type LoginRequest struct {
	Identity string `json:"identity"`
	Password string `json:"password"`
}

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
		h.auditSvc.Log(c.Context(), services.AuditLogInput{
			Aksi:       "LOGIN",
			Entitas:    "users",
			IP:         c.IP(),
			UserAgent:  c.Get("User-Agent"),
			Status:     "Gagal",
			Keterangan: fmt.Sprintf("login failed for %s: %v", maskEmail(req.Identity), err),
		})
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

	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &out.User.ID,
		Aksi:      "LOGIN",
		Entitas:   "users",
		IDEntitas: fmt.Sprintf("%d", out.User.ID),
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	// Compose detail user (sama seperti /me)
	detail, err := h.userSvc.GetMeDetail(c.Context(), out.User.ID)
	if err != nil {
    // Fallback: return minimal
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

	return response.OK(c, fiber.Map{
    	"access_token":  out.AccessToken,
     	"refresh_token": out.RefreshToken,
     	"user":          detail,
	})
}

// ============================================================
// LOGOUT
// ============================================================

func (h *AuthHandler) Logout(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	jti, ok := c.Locals("jti").(string)
	if !ok || jti == "" {
		return response.Fail(c, 500, "INTERNAL_ERROR", "jti tidak ditemukan di context")
	}

	expiresAt, ok := c.Locals("expires_at").(time.Time)
	if !ok {
		return response.Fail(c, 500, "INTERNAL_ERROR", "expires_at tidak ditemukan di context")
	}

	if err := h.svc.Logout(c.Context(), jti, expiresAt); err != nil {
		h.auditSvc.Log(c.Context(), services.AuditLogInput{
			UserID:     &userID,
			Aksi:       "LOGOUT",
			Entitas:    "users",
			IDEntitas:  fmt.Sprintf("%d", userID),
			IP:         c.IP(),
			UserAgent:  c.Get("User-Agent"),
			Status:     "Gagal",
			Keterangan: fmt.Sprintf("logout failed: %v", err),
		})
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal logout")
	}

	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "LOGOUT",
		Entitas:   "users",
		IDEntitas: fmt.Sprintf("%d", userID),
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.Message(c, 200, "berhasil logout")
}
