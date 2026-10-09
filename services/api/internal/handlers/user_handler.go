package handlers

import (
	"errors"
	"time"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// UserHandler — handler untuk endpoint user.
type UserHandler struct {
	userRepo *repositories.UserRepository
	userSvc  *services.UserService    // ← tambah
}

func NewUserHandler(
	userRepo *repositories.UserRepository,
	userSvc *services.UserService,     // ← tambah
) *UserHandler {
	return &UserHandler{
		userRepo: userRepo,
		userSvc:  userSvc,
	}
}

// Me — GET /me (butuh login)
func (h *UserHandler) Me(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	u, err := h.userRepo.FindByID(c.Context(), userID)
	if err != nil {
		return response.Fail(c, 404, "USER_NOT_FOUND", "user tidak ditemukan")
	}

	return response.OK(c, fiber.Map{
		"id_user":            u.ID,
		"email":              u.Email,
		"username":           u.Username,
		"status":             u.Status,
		"email_terverifikasi": u.EmailTerverifikasi,
	})
}

// CreateIndividuRequest — body untuk POST /me/individu
type CreateIndividuRequest struct {
	NamaDepan    string `json:"nama_depan"`
	NamaBelakang string `json:"nama_belakang"`
	Kota         string `json:"kota"`
	Kecamatan    string `json:"kecamatan"`
	Desa         string `json:"desa"`
	RTRW         string `json:"rt_rw"`
	NIK          string `json:"nik"`
	TempatLahir  string `json:"tempat_lahir"`
	TanggalLahir string `json:"tanggal_lahir"` // format: "2006-01-02"
	JenisKelamin string `json:"jenis_kelamin"` // "L" atau "P"
}

// CreateIndividu — POST /me/individu (butuh login)
func (h *UserHandler) CreateIndividu(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	// 1. Parse body
	var req CreateIndividuRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}

	// 2. Validasi field wajib
	if req.NamaDepan == "" || req.NIK == "" || req.Kota == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "nama_depan, nik, dan kota wajib diisi")
	}
	if len(req.NIK) != 16 {
		return response.Fail(c, 400, "INVALID_NIK", "NIK harus 16 digit")
	}
	if req.JenisKelamin != "L" && req.JenisKelamin != "P" {
		return response.Fail(c, 400, "INVALID_GENDER", "jenis_kelamin harus 'L' atau 'P'")
	}

	// 3. Parse tanggal lahir
	tglLahir, err := time.Parse("2006-01-02", req.TanggalLahir)
	if err != nil {
		return response.Fail(c, 400, "INVALID_DATE", "format tanggal_lahir harus YYYY-MM-DD")
	}

	// 4. Panggil service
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
	})
	if err != nil {
		if errors.Is(err, services.ErrIndividuExists) {
			return response.Fail(c, 409, "INDIVIDU_EXISTS", "profil sudah ada, gunakan PATCH untuk mengubah")
		}
		if errors.Is(err, services.ErrNIKTaken) {
			return response.Fail(c, 409, "NIK_TAKEN", "NIK sudah terdaftar")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 5. Response
	return response.Created(c, fiber.Map{
		"id_individu":  ind.ID,
		"nama_depan":   ind.NamaDepan,
		"nama_belakang": ind.NamaBelakang,
		"nik":          ind.NIK,
		"kota":         ind.Kota,
	})
}
