package handlers

import (
	"errors"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/models"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// BukuKasHandler — endpoint Buku Kas (docs/api/09-retail-endpoints.md #11–#13a).
//
// Buku Kas tidak memiliki endpoint mutasi: baris hanya dibuat oleh transaksi
// sumber. Handler memvalidasi bentuk parameter, menyerahkan otorisasi dan
// perhitungan ke service, lalu memetakan error ke kode kontrak.
type BukuKasHandler struct {
	service *services.BukuKasService
}

func NewBukuKasHandler(service *services.BukuKasService) *BukuKasHandler {
	return &BukuKasHandler{service: service}
}

// Ringkasan — GET /koperasi/:idKoperasi/buku-kas/ringkasan.
func (h *BukuKasHandler) Ringkasan(c fiber.Ctx) error {
	userID, koperasiID, ok := retailKoperasiScope(c)
	if !ok {
		return retailAuthError(c)
	}
	filter, err := bukuKasFilter(c, 1, 20)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	item, serr := h.service.Ringkasan(c.Context(), userID, koperasiID, filter,
		bukuKasOptionalQuery(c, "as_of"))
	if serr != nil {
		return bukuKasServiceError(c, serr)
	}
	return response.OK(c, item)
}

// List — GET /koperasi/:idKoperasi/buku-kas.
func (h *BukuKasHandler) List(c fiber.Ctx) error {
	userID, koperasiID, ok := retailKoperasiScope(c)
	if !ok {
		return retailAuthError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	filter, err := bukuKasFilter(c, page, limit)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	result, serr := h.service.List(c.Context(), userID, koperasiID, filter,
		bukuKasOptionalQuery(c, "as_of"))
	if serr != nil {
		return bukuKasServiceError(c, serr)
	}
	// `access` adalah bagian kontrak #12 untuk Pengawas (read-only + watermark).
	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    result.Items,
		"meta": fiber.Map{
			"page": page, "limit": limit, "total": result.Total,
		},
		"access": result.Access,
	})
}

// Detail — GET /koperasi/:idKoperasi/buku-kas/:idBaris.
func (h *BukuKasHandler) Detail(c fiber.Ctx) error {
	userID, koperasiID, ok := retailKoperasiScope(c)
	if !ok {
		return retailAuthError(c)
	}
	idBaris, err := strconv.ParseInt(c.Params("idBaris"), 10, 64)
	if err != nil || idBaris <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idBaris harus berupa bilangan positif")
	}
	item, serr := h.service.Detail(c.Context(), userID, koperasiID, idBaris)
	if serr != nil {
		return bukuKasServiceError(c, serr)
	}
	return response.OK(c, item)
}

// Pelaku — GET /koperasi/:idKoperasi/buku-kas/pelaku.
func (h *BukuKasHandler) Pelaku(c fiber.Ctx) error {
	userID, koperasiID, ok := retailKoperasiScope(c)
	if !ok {
		return retailAuthError(c)
	}
	unitID, err := services.BukuKasParseID(c.Query("id_unit_usaha"))
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "id_unit_usaha tidak valid")
	}
	items, serr := h.service.Pelaku(c.Context(), userID, koperasiID, unitID)
	if serr != nil {
		return bukuKasServiceError(c, serr)
	}
	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    items,
		"meta": fiber.Map{
			"page": 1, "limit": len(items), "total": len(items),
		},
	})
}

// ----------------------------------------------------------------------------
// Helper
// ----------------------------------------------------------------------------

func bukuKasOptionalQuery(c fiber.Ctx, name string) *string {
	raw := c.Query(name)
	if raw == "" {
		return nil
	}
	return &raw
}

func bukuKasFilter(c fiber.Ctx, page, limit int) (models.BukuKasFilter, error) {
	filter := models.BukuKasFilter{
		Dari:     bukuKasOptionalQuery(c, "dari"),
		Sampai:   bukuKasOptionalQuery(c, "sampai"),
		Kategori: bukuKasOptionalQuery(c, "kategori"),
		Query:    bukuKasOptionalQuery(c, "q"),
		Limit:    limit,
		Offset:   (page - 1) * limit,
	}
	unitID, err := services.BukuKasParseID(c.Query("id_unit_usaha"))
	if err != nil {
		return filter, errors.New("id_unit_usaha tidak valid")
	}
	filter.IDUnitUsaha = unitID

	pelakuID, err := services.BukuKasParseID(c.Query("id_pelaku"))
	if err != nil {
		return filter, errors.New("id_pelaku tidak valid")
	}
	filter.IDPelaku = pelakuID

	if sisi := bukuKasOptionalQuery(c, "sisi"); sisi != nil {
		filter.Sisi = sisi
	}
	return filter, nil
}

func bukuKasServiceError(c fiber.Ctx, err error) error {
	switch {
	case errors.Is(err, services.ErrBukuKasForbidden):
		return response.Fail(c, 403, "FORBIDDEN", "Anda tidak berwenang mengakses Buku Kas ini.")
	case errors.Is(err, services.ErrBukuKasNotFound):
		return response.Fail(c, 404, "BUKU_KAS_NOT_FOUND", "baris Buku Kas tidak ditemukan")
	case errors.Is(err, services.ErrBukuKasInvalidInput):
		return response.Fail(c, 400, "VALIDATION_ERROR",
			strings.TrimPrefix(err.Error(), services.ErrBukuKasInvalidInput.Error()+": "))
	default:
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada modul Buku Kas")
	}
}
