package handlers

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// UserHandler — handler untuk endpoint user.
type UserHandler struct {
	userRepo *repositories.UserRepository
	userSvc  *services.UserService
	authSvc  *services.AuthService
	auditSvc *services.AuditService
}

func NewUserHandler(
	userRepo *repositories.UserRepository,
	userSvc *services.UserService,
	authSvc *services.AuthService,
	auditSvc *services.AuditService,
) *UserHandler {
	return &UserHandler{
		userRepo: userRepo,
		userSvc:  userSvc,
		authSvc:  authSvc,
		auditSvc: auditSvc,
	}
}

// ============================================================
// GET /me
// ============================================================

func (h *UserHandler) Me(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	u, err := h.userRepo.FindByID(c.Context(), userID)
	if err != nil {
		return response.Fail(c, 404, "USER_NOT_FOUND", "user tidak ditemukan")
	}

	resp := fiber.Map{
		"id_user":            u.ID,
		"email":              u.Email,
		"username":           u.Username,
		"status":             u.Status,
		"email_terverifikasi": u.EmailTerverifikasi,
	}

	if u.IDIndividu != nil {
		ind, err := h.userSvc.GetIndividu(c.Context(), *u.IDIndividu)
		if err == nil {
			resp["individu"] = ind
		}
	}

	return response.OK(c, resp)
}

// ============================================================
// POST /me/individu
// ============================================================

type CreateIndividuRequest struct {
	NamaDepan    string   `json:"nama_depan"`
	NamaBelakang string   `json:"nama_belakang"`
	Kota         string   `json:"kota"`
	Kecamatan    string   `json:"kecamatan"`
	Desa         string   `json:"desa"`
	RTRW         string   `json:"rt_rw"`
	NIK          string   `json:"nik"`
	TempatLahir  string   `json:"tempat_lahir"`
	TanggalLahir string   `json:"tanggal_lahir"`
	JenisKelamin string   `json:"jenis_kelamin"`
	NoTelepon    []string `json:"no_telepon"`
}

func (h *UserHandler) CreateIndividu(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	var req CreateIndividuRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}

	if req.NamaDepan == "" || req.NIK == "" || req.Kota == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "nama_depan, nik, dan kota wajib diisi")
	}
	if len(req.NIK) != 16 {
		return response.Fail(c, 400, "INVALID_NIK", "NIK harus 16 digit")
	}
	if req.JenisKelamin != "L" && req.JenisKelamin != "P" {
		return response.Fail(c, 400, "INVALID_GENDER", "jenis_kelamin harus 'L' atau 'P'")
	}

	tglLahir, err := time.Parse("2006-01-02", req.TanggalLahir)
	if err != nil {
		return response.Fail(c, 400, "INVALID_DATE", "format tanggal_lahir harus YYYY-MM-DD")
	}

	telepons, err := validateTelepon(req.NoTelepon)
	if err != nil {
		return response.Fail(c, 400, "INVALID_TELEPON", err.Error())
	}

	var namaBelakang *string
	if req.NamaBelakang != "" {
		namaBelakang = &req.NamaBelakang
	}

	ind, err := h.userSvc.CreateIndividuForUser(c.Context(), userID, services.CreateIndividuInput{
		NamaDepan:    req.NamaDepan,
		NamaBelakang: namaBelakang,
		Kota:         req.Kota,
		Kecamatan:    req.Kecamatan,
		Desa:         req.Desa,
		RTRW:         req.RTRW,
		NIK:          req.NIK,
		TempatLahir:  req.TempatLahir,
		TanggalLahir: tglLahir,
		JenisKelamin: req.JenisKelamin,
		NoTelepon:    telepons,
	})
	if err != nil {
		h.auditSvc.Log(c.Context(), services.AuditLogInput{
			UserID:     &userID,
			Aksi:       "CREATE",
			Entitas:    "individu",
			IP:         c.IP(),
			UserAgent:  c.Get("User-Agent"),
			Status:     "Gagal",
			Keterangan: fmt.Sprintf("create individu failed: %v", err),
		})
		if errors.Is(err, services.ErrIndividuExists) {
			return response.Fail(c, 409, "INDIVIDU_EXISTS", "profil sudah ada, gunakan PATCH untuk mengubah")
		}
		if errors.Is(err, services.ErrNIKTaken) {
			return response.Fail(c, 409, "NIK_TAKEN", "NIK sudah terdaftar")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// Audit: masking NIK & phone
	maskedTelepons := make([]string, len(telepons))
	for i, p := range telepons {
		maskedTelepons[i] = maskPhone(p)
	}

	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "CREATE",
		Entitas:   "individu",
		IDEntitas: fmt.Sprintf("%d", ind.ID),
		DataBaru: map[string]any{
			"nik":         maskNIK(ind.NIK),
			"nama_depan":  ind.NamaDepan,
			"kota":        ind.Kota,
			"no_telepon":  maskedTelepons,
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.Created(c, fiber.Map{
		"id_individu":   ind.ID,
		"nama_depan":    ind.NamaDepan,
		"nama_belakang": ind.NamaBelakang,
		"nik":           ind.NIK,
		"kota":          ind.Kota,
		"no_telepon":    telepons,
	})
}

// ============================================================
// PATCH /me/individu
// ============================================================

type UpdateIndividuRequest struct {
	Kota      *string   `json:"kota"`
	Kecamatan *string   `json:"kecamatan"`
	Desa      *string   `json:"desa"`
	RTRW      *string   `json:"rt_rw"`
	NoTelepon *[]string `json:"no_telepon"`
}

func (h *UserHandler) UpdateIndividu(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	var req UpdateIndividuRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}

	if req.Kota == nil && req.Kecamatan == nil && req.Desa == nil &&
		req.RTRW == nil && req.NoTelepon == nil {
		return response.Fail(c, 400, "NO_FIELD", "tidak ada field yang diubah")
	}

	if req.Kota != nil && *req.Kota == "" {
		return response.Fail(c, 400, "EMPTY_KOTA", "kota tidak boleh kosong")
	}
	if req.Kecamatan != nil && *req.Kecamatan == "" {
		return response.Fail(c, 400, "EMPTY_KECAMATAN", "kecamatan tidak boleh kosong")
	}
	if req.Desa != nil && *req.Desa == "" {
		return response.Fail(c, 400, "EMPTY_DESA", "desa tidak boleh kosong")
	}
	if req.RTRW != nil && *req.RTRW == "" {
		return response.Fail(c, 400, "EMPTY_RTRW", "rt_rw tidak boleh kosong")
	}

	var telepons []string
	if req.NoTelepon != nil {
		var err error
		telepons, err = validateTelepon(*req.NoTelepon)
		if err != nil {
			return response.Fail(c, 400, "INVALID_TELEPON", err.Error())
		}
	}

	// Ambil data lama (untuk audit) — dari user ID, cek dulu punya individu
	var oldIndMasked map[string]any
	if u, err := h.userRepo.FindByID(c.Context(), userID); err == nil && u.IDIndividu != nil {
    if old, err := h.userSvc.GetIndividu(c.Context(), *u.IDIndividu); err == nil {
        oldIndMasked = maskIndividuForAudit(old)
    }
	}

	ind, err := h.userSvc.UpdateIndividu(c.Context(), userID, services.UpdateIndividuInput{
		Kota:      req.Kota,
		Kecamatan: req.Kecamatan,
		Desa:      req.Desa,
		RTRW:      req.RTRW,
		NoTelepon: telepons,
	})

	if err != nil {
		h.auditSvc.Log(c.Context(), services.AuditLogInput{
			UserID:     &userID,
			Aksi:       "UPDATE",
			Entitas:    "individu",
			IP:         c.IP(),
			UserAgent:  c.Get("User-Agent"),
			Status:     "Gagal",
			Keterangan: fmt.Sprintf("update individu failed: %v", err),
		})
		if errors.Is(err, services.ErrIndividuNotFound) {
			return response.Fail(c, 404, "INDIVIDU_NOT_FOUND", "profil belum ada, gunakan POST untuk membuat")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// Audit: masking
	maskedTelepons := make([]string, len(telepons))
	for i, p := range telepons {
		maskedTelepons[i] = maskPhone(p)
	}

	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "UPDATE",
		Entitas:   "individu",
		IDEntitas: fmt.Sprintf("%d", ind.ID),
		DataLama:  oldIndMasked,
		DataBaru: map[string]any{
			"kota":       ind.Kota,
			"kecamatan":  ind.Kecamatan,
			"desa":       ind.Desa,
			"rt_rw":      ind.RTRW,
			"no_telepon": maskedTelepons,
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.OK(c, fiber.Map{
		"id_individu": ind.ID,
		"kota":        ind.Kota,
		"kecamatan":   ind.Kecamatan,
		"desa":        ind.Desa,
		"rt_rw":       ind.RTRW,
		"no_telepon":  telepons,
	})
}

// ChangePasswordRequest — body untuk POST /me/change-password
type ChangePasswordRequest struct {
	OldPassword string `json:"old_password"`
	NewPassword string `json:"new_password"`
}

// ChangePassword — POST /me/change-password (butuh login)
func (h *UserHandler) ChangePassword(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	var req ChangePasswordRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.OldPassword == "" || req.NewPassword == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "old_password dan new_password wajib diisi")
	}
	if len(req.NewPassword) < 8 {
		return response.Fail(c, 400, "WEAK_PASSWORD", "password baru minimal 8 karakter")
	}
	if req.OldPassword == req.NewPassword {
		return response.Fail(c, 400, "SAME_PASSWORD", "password baru harus beda dari password lama")
	}

	if err := h.authSvc.ChangePassword(c.Context(), services.ChangePasswordInput{
		UserID:      userID,
		OldPassword: req.OldPassword,
		NewPassword: req.NewPassword,
	}); err != nil {
		h.auditSvc.Log(c.Context(), services.AuditLogInput{
			UserID:     &userID,
			Aksi:       "UPDATE",
			Entitas:    "users",
			IDEntitas:  fmt.Sprintf("%d", userID),
			IP:         c.IP(),
			UserAgent:  c.Get("User-Agent"),
			Status:     "Gagal",
			Keterangan: fmt.Sprintf("change password failed: %v", err),
		})
		if errors.Is(err, services.ErrInvalidOldPassword) {
			return response.Fail(c, 401, "INVALID_OLD_PASSWORD", "password lama salah")
		}
		if errors.Is(err, services.ErrSamePassword) {
			return response.Fail(c, 400, "SAME_PASSWORD", "password baru harus beda dari password lama")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:     &userID,
		Aksi:       "UPDATE",
		Entitas:    "users",
		IDEntitas:  fmt.Sprintf("%d", userID),
		IP:         c.IP(),
		UserAgent:  c.Get("User-Agent"),
		Status:     "Sukses",
		Keterangan: "password changed, all sessions revoked",
	})

	return response.Message(c, 200, "password berhasil diubah, silakan login ulang")
}

// ============================================================
// Helpers
// ============================================================

func validateTelepon(input []string) ([]string, error) {
	seen := make(map[string]bool)
	var result []string

	for _, no := range input {
		no = strings.TrimSpace(no)
		if no == "" {
			continue
		}
		if seen[no] {
			continue
		}
		seen[no] = true
		result = append(result, no)
	}

	if len(result) == 0 {
		return nil, errors.New("minimal 1 nomor telepon")
	}
	if len(result) > 5 {
		return nil, errors.New("maksimal 5 nomor telepon")
	}
	return result, nil
}
