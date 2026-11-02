package handlers

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/pkg/response"
)

type UnitKerjaHandler struct {
	repo *repositories.UnitKerjaRepository
}

func NewUnitKerjaHandler(repo *repositories.UnitKerjaRepository) *UnitKerjaHandler {
	return &UnitKerjaHandler{repo: repo}
}

// T-911A: GET /unit-kerja (auth required — read-only untuk dropdown)
func (h *UnitKerjaHandler) List(c fiber.Ctx) error {
	data, err := h.repo.ListActive(c.Context())
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, data)
}
