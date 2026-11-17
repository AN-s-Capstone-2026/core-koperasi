package handlers

import (
	"errors"
	"fmt"
	"log"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

type SimpananHandler struct {
	service *services.SimpananService
}

func NewSimpananHandler(service *services.SimpananService) *SimpananHandler {
	return &SimpananHandler{service: service}
}

func (h *SimpananHandler) Configuration(c fiber.Ctx) error {
	koperasiID, err := parseSimpananKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	result, err := h.service.Configuration(c.Context(), koperasiID)
	if err != nil {
		return simpananInternalError(c, "get configuration", err)
	}
	return response.OK(c, result)
}

type saveSimpananConfigurationRequest struct {
	NominalPokok   *int64 `json:"nominal_pokok"`
	NominalWajib   *int64 `json:"nominal_wajib"`
	JatuhTempoHari *int   `json:"jatuh_tempo_hari"`
	BerlakuMulai   string `json:"berlaku_mulai"`
}

func (h *SimpananHandler) SaveConfiguration(c fiber.Ctx) error {
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	koperasiID, err := parseSimpananKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	var req saveSimpananConfigurationRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	if req.NominalPokok == nil || req.NominalWajib == nil ||
		req.JatuhTempoHari == nil || req.BerlakuMulai == "" {
		return response.Fail(c, 400, "VALIDATION_ERROR", "semua field konfigurasi wajib diisi")
	}
	result, err := h.service.SaveConfiguration(
		c.Context(), koperasiID, userID, *req.NominalPokok,
		*req.NominalWajib, *req.JatuhTempoHari, req.BerlakuMulai,
	)
	if err != nil {
		return simpananServiceError(c, "save configuration", err)
	}
	return response.OK(c, result)
}

func (h *SimpananHandler) ListOverrides(c fiber.Ctx) error {
	koperasiID, err := parseSimpananKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	var from, through *string
	if value := c.Query("dari"); value != "" {
		from = &value
	}
	if value := c.Query("sampai"); value != "" {
		through = &value
	}
	items, total, err := h.service.ListOverrides(c.Context(), koperasiID, from, through, page, limit)
	if err != nil {
		return simpananServiceError(c, "list period overrides", err)
	}
	return c.JSON(fiber.Map{
		"success": true, "data": items,
		"meta": fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

type savePeriodOverrideRequest struct {
	NominalWajib *int64 `json:"nominal_wajib"`
}

func (h *SimpananHandler) SavePeriodOverride(c fiber.Ctx) error {
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	koperasiID, err := parseSimpananKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	var req savePeriodOverrideRequest
	if err := c.Bind().Body(&req); err != nil || req.NominalWajib == nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "nominal_wajib wajib diisi")
	}
	result, err := h.service.SavePeriodOverride(
		c.Context(), koperasiID, userID, c.Params("periode"), *req.NominalWajib,
	)
	if err != nil {
		return simpananServiceError(c, "save period override", err)
	}
	return response.OK(c, result)
}

func (h *SimpananHandler) ListInvoices(c fiber.Ctx) error {
	koperasiID, err := parseSimpananKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	orderBy := c.Query("urut", "periode")
	direction := c.Query("order", "desc")
	items, total, err := h.service.ListInvoices(
		c.Context(), koperasiID, c.Query("jenis"), c.Query("periode"),
		c.Query("status"), c.Query("q"), orderBy, direction, page, limit,
	)
	if err != nil {
		return simpananServiceError(c, "list invoices", err)
	}
	return c.JSON(fiber.Map{
		"success": true, "data": items,
		"meta": fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

func (h *SimpananHandler) InvoiceSummary(c fiber.Ctx) error {
	koperasiID, err := parseSimpananKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	result, err := h.service.InvoiceSummary(c.Context(), koperasiID, c.Query("periode"))
	if err != nil {
		return simpananServiceError(c, "get invoice summary", err)
	}
	return response.OK(c, result)
}

func (h *SimpananHandler) Matrix(c fiber.Ctx) error {
	koperasiID, err := parseSimpananKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	year := 0
	if raw := c.Query("tahun"); raw != "" {
		year, err = strconv.Atoi(raw)
		if err != nil {
			return response.Fail(c, 400, "VALIDATION_ERROR", "tahun harus berupa bilangan tahun")
		}
	} else {
		year = currentJakartaYear()
	}
	kind := c.Query("jenis", "Wajib")
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	result, total, err := h.service.Matrix(c.Context(), koperasiID, year, kind, page, limit)
	if err != nil {
		return simpananServiceError(c, "get invoice matrix", err)
	}
	return c.JSON(fiber.Map{
		"success": true, "data": result,
		"meta": fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

type generateSimpananInvoicesRequest struct {
	Through string `json:"sampai,omitempty"`
	Kind    string `json:"jenis_simpanan,omitempty"`
}

func (h *SimpananHandler) GenerateInvoices(c fiber.Ctx) error {
	koperasiID, err := parseSimpananKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	var req generateSimpananInvoicesRequest
	if len(c.Body()) > 0 {
		if err := c.Bind().Body(&req); err != nil {
			return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
		}
	}
	if req.Through == "" {
		req.Through = currentJakartaPeriod()
	}
	created, skipped, err := h.service.Generate(c.Context(), koperasiID, req.Through, req.Kind)
	if err != nil {
		return simpananServiceError(c, "generate invoices", err)
	}
	return response.OK(c, fiber.Map{
		"sampai": req.Through, "dibuat": created, "dilewati": skipped,
	})
}

func parseSimpananKoperasiID(c fiber.Ctx) (int, error) {
	id, err := strconv.Atoi(c.Params("idKoperasi"))
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("idKoperasi harus berupa bilangan positif")
	}
	return id, nil
}

func simpananUserID(c fiber.Ctx) (int, bool) {
	id, ok := c.Locals("user_id").(int)
	return id, ok && id > 0
}

func simpananPagination(c fiber.Ctx) (int, int, error) {
	page, limit := 1, 20
	var err error
	if raw := c.Query("page"); raw != "" {
		page, err = strconv.Atoi(raw)
		if err != nil || page < 1 {
			return 0, 0, fmt.Errorf("page harus berupa bilangan positif")
		}
	}
	if raw := c.Query("limit"); raw != "" {
		limit, err = strconv.Atoi(raw)
		if err != nil || limit < 1 || limit > 100 {
			return 0, 0, fmt.Errorf("limit harus antara 1 dan 100")
		}
	}
	maxInt := int(^uint(0) >> 1)
	if page-1 > maxInt/limit {
		return 0, 0, fmt.Errorf("page terlalu besar")
	}
	return page, limit, nil
}

func simpananServiceError(c fiber.Ctx, operation string, err error) error {
	if errors.Is(err, services.ErrSimpananInvalidInput) {
		return response.Fail(c, 400, "VALIDATION_ERROR", "parameter atau data simpanan tidak valid")
	}
	if errors.Is(err, services.ErrPeriodeNotApplicable) {
		return response.Fail(c, 409, "PERIODE_TIDAK_BERLAKU", "periode belum berada dalam rentang konfigurasi")
	}
	var conflict *services.SimpananConflictError
	if errors.As(err, &conflict) {
		return response.FailWithDetails(
			c, 409, "NOMINAL_DI_BAWAH_TERBAYAR",
			"nominal baru lebih kecil dari jumlah yang sudah dibayar", conflict.Conflicts,
		)
	}
	if errors.Is(err, repositories.ErrNotFound) {
		return response.Fail(c, 404, "NOT_FOUND", "koperasi tidak ditemukan")
	}
	log.Printf("[SIMPANAN] %s failed: %v", operation, err)
	return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada simpanan")
}

func simpananInternalError(c fiber.Ctx, operation string, err error) error {
	if errors.Is(err, repositories.ErrNotFound) {
		return response.Fail(c, 404, "NOT_FOUND", "koperasi tidak ditemukan")
	}
	log.Printf("[SIMPANAN] %s failed: %v", operation, err)
	return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada simpanan")
}

func currentJakartaPeriod() string {
	now := timeNowJakarta()
	return now.Format("2006-01")
}

func currentJakartaYear() int {
	return timeNowJakarta().Year()
}

func timeNowJakarta() time.Time {
	return time.Now().In(time.FixedZone("Asia/Jakarta", 7*60*60))
}
