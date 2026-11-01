package handlers

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/pkg/response"
)

// JabatanHandler — handler untuk endpoint jabatan & struktural.
type JabatanHandler struct {
	repo *repositories.JabatanRepository
}

func NewJabatanHandler(repo *repositories.JabatanRepository) *JabatanHandler {
	return &JabatanHandler{repo: repo}
}

// ============================================================
// T-901: GET /jabatan
// ============================================================

// GetJabatan — GET /jabatan (public)
func (h *JabatanHandler) GetJabatan(c fiber.Ctx) error {
	data, err := h.repo.ListAll(c.Context())
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, data)
}

// ============================================================
// T-902: GET /struktural
// ============================================================

// GetStruktural — GET /struktural (public)
func (h *JabatanHandler) GetStruktural(c fiber.Ctx) error {
	// Single koperasi: id=1
	data, err := h.repo.ListStruktural(c.Context(), 1)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, data)
}
