package handlers

import (
	"errors"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/pkg/response"
)

type KoperasiHandler struct {
	repo *repositories.KoperasiRepository
}

func NewKoperasiHandler(repo *repositories.KoperasiRepository) *KoperasiHandler {
	return &KoperasiHandler{repo: repo}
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
