package handlers

import (
	"errors"
	"time"
	"strings"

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

	resp := fiber.Map{
		"id_user":            u.ID,
		"email":              u.Email,
		"username":           u.Username,
		"status":             u.Status,
		"email_terverifikasi": u.EmailTerverifikasi,
	}

	// Kalau user punya individu, ambil data + no telepon
	if u.IDIndividu != nil {
		ind, err := h.userSvc.GetIndividu(c.Context(), *u.IDIndividu)
		if err == nil {
			resp["individu"] = ind
		}
	}

	return response.OK(c, resp)
}

// CreateIndividuRequest — body untuk POST /me/individu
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

	// 4. Validasi no telepon
	telepons, err := validateTelepon(req.NoTelepon)
	if err != nil {
		return response.Fail(c, 400, "INVALID_TELEPON", err.Error())
	}

	// 5. Panggil service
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
		if errors.Is(err, services.ErrIndividuExists) {
			return response.Fail(c, 409, "INDIVIDU_EXISTS", "profil sudah ada, gunakan PATCH untuk mengubah")
		}
		if errors.Is(err, services.ErrNIKTaken) {
			return response.Fail(c, 409, "NIK_TAKEN", "NIK sudah terdaftar")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 6. Response
	return response.Created(c, fiber.Map{
		"id_individu":   ind.ID,
		"nama_depan":    ind.NamaDepan,
		"nama_belakang": ind.NamaBelakang,
		"nik":           ind.NIK,
		"kota":          ind.Kota,
		"no_telepon":    telepons,
	})
}
// UpdateIndividuRequest — field yang boleh diubah.
// Semua pointer = opsional.
type UpdateIndividuRequest struct {
	Kota      *string `json:"kota"`
	Kecamatan *string `json:"kecamatan"`
	Desa      *string `json:"desa"`
	RTRW      *string `json:"rt_rw"`
	NoTelepon *[]string `json:"no_telepon"`
}

// UpdateIndividu — PATCH /me/individu (butuh login)
func (h *UserHandler) UpdateIndividu(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	// 1. Parse body
	var req UpdateIndividuRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}

	// 2. Cek ada field yang dikirim?
	if req.Kota == nil && req.Kecamatan == nil && req.Desa == nil &&
		req.RTRW == nil && req.NoTelepon == nil {
		return response.Fail(c, 400, "NO_FIELD", "tidak ada field yang diubah")
	}

	// 3. Validasi: field yang dikirim tidak boleh kosong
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

	// 4. Panggil service
	ind, err := h.userSvc.UpdateIndividu(c.Context(), userID, services.UpdateIndividuInput{
		Kota:      req.Kota,
		Kecamatan: req.Kecamatan,
		Desa:      req.Desa,
		RTRW:      req.RTRW,
		NoTelepon: telepons,        // ← INI YANG HILANG
	})

	if err != nil {
		if errors.Is(err, services.ErrIndividuNotFound) {
			return response.Fail(c, 404, "INDIVIDU_NOT_FOUND", "profil belum ada, gunakan POST untuk membuat")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 5. Response
	return response.OK(c, fiber.Map{
		"id_individu": ind.ID,
		"kota":        ind.Kota,
		"kecamatan":   ind.Kecamatan,
		"desa":        ind.Desa,
		"rt_rw":       ind.RTRW,
		"no_telepon": telepons,
	})
}

// validateTelepon — validasi & normalisasi array no telepon.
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
