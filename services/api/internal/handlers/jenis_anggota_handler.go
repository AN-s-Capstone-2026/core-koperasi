package handlers

import (
	"errors"
	"strconv"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/pkg/response"
)

type JenisAnggotaHandler struct {
	repo *repositories.JenisAnggotaRepository
}

func NewJenisAnggotaHandler(repo *repositories.JenisAnggotaRepository) *JenisAnggotaHandler {
	return &JenisAnggotaHandler{repo: repo}
}

// ============================================================
// T-911: GET /jenis-anggota (public)
// ============================================================

func (h *JenisAnggotaHandler) List(c fiber.Ctx) error {
	data, err := h.repo.ListActive(c.Context())
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, data)
}

// ============================================================
// T-912: GET /jenis-anggota/:id (public)
// ============================================================

func (h *JenisAnggotaHandler) Get(c fiber.Ctx) error {
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "INVALID_ID", "id tidak valid")
	}

	jenis, jumlah, err := h.repo.FindByID(c.Context(), id)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "jenis anggota tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	return response.OK(c, fiber.Map{
		"id_jenis_anggota": jenis.IDJenisAnggota,
		"nama_jenis":       jenis.NamaJenis,
		"deskripsi":        jenis.Deskripsi,
		"urutan":           jenis.Urutan,
		"status":           jenis.Status,
		"jumlah_anggota":   jumlah,
	})
}
