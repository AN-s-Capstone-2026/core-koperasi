package handlers

import (
	"errors"
	"fmt"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

type KoperasiHandler struct {
	repo     *repositories.KoperasiRepository
	auditSvc *services.AuditService
}

func NewKoperasiHandler(repo *repositories.KoperasiRepository, auditSvc *services.AuditService) *KoperasiHandler {
	return &KoperasiHandler{repo: repo, auditSvc: auditSvc}
}

// Get — GET /koperasi (public)
func (h *KoperasiHandler) Get(c fiber.Ctx) error {
	k, err := h.repo.FindPublic(c.Context())
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "KOPERASI_NOT_FOUND", "data koperasi belum tersedia")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, k)
}

// ============================================================
// T-929: PATCH /koperasi
// ============================================================

type UpdateKoperasiRequest struct {
	NamaKoperasi *string  `json:"nama_koperasi"`
	Jenis        *string  `json:"jenis"`
	Kota         *string  `json:"kota"`
	Kecamatan    *string  `json:"kecamatan"`
	Desa         *string  `json:"desa"`
	RTRW         *string  `json:"rt_rw"`
	NomorTelpon  *string  `json:"nomor_telpon"`
	Email        *string  `json:"email"`
	KoordinatX   *float64 `json:"koordinat_x"`
	KoordinatY   *float64 `json:"koordinat_y"`
}

func (h *KoperasiHandler) Update(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	var req UpdateKoperasiRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}

	// Cek minimal 1 field diisi
	if req.NamaKoperasi == nil && req.Jenis == nil && req.Kota == nil && req.Kecamatan == nil &&
		req.Desa == nil && req.RTRW == nil && req.NomorTelpon == nil && req.Email == nil &&
		req.KoordinatX == nil && req.KoordinatY == nil {
		return response.Fail(c, 400, "NO_FIELD", "tidak ada field yang diubah")
	}

	// Ambil data lama untuk audit
	oldData, err := h.repo.FindPublic(c.Context())
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// Update
	if err := h.repo.UpdateKoperasi(c.Context(),
		req.NamaKoperasi, req.Jenis, req.Kota, req.Kecamatan, req.Desa, req.RTRW,
		req.NomorTelpon, req.Email, req.KoordinatX, req.KoordinatY); err != nil {
		h.auditSvc.Log(c.Context(), services.AuditLogInput{
			UserID:     &userID,
			Aksi:       "UPDATE",
			Entitas:    "koperasi",
			IDEntitas:  "1",
			IP:         c.IP(),
			UserAgent:  c.Get("User-Agent"),
			Status:     "Gagal",
			Keterangan: fmt.Sprintf("update koperasi gagal: %v", err),
		})
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// Ambil data baru
	newData, _ := h.repo.FindPublic(c.Context())

	// Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "UPDATE",
		Entitas:   "koperasi",
		IDEntitas: "1",
		DataLama:  oldData,
		DataBaru:  newData,
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.OK(c, newData)
}
