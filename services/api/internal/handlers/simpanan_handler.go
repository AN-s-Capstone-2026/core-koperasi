package handlers

import (
	"encoding/json"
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

func (h *SimpananHandler) PreviewConfiguration(c fiber.Ctx) error {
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
	result, err := h.service.PreviewConfiguration(
		c.Context(), koperasiID, *req.NominalPokok, *req.NominalWajib,
		*req.JatuhTempoHari, req.BerlakuMulai,
	)
	if err != nil {
		return simpananServiceError(c, "preview configuration", err)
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

func (h *SimpananHandler) RecordTransaction(c fiber.Ctx) error {
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	koperasiID, err := parseSimpananKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	key := c.Get("Idempotency-Key")
	if key == "" {
		return response.Fail(c, 400, "MISSING_IDEMPOTENCY_KEY", "header Idempotency-Key wajib diisi")
	}
	if !services.ValidIdempotencyKey(key) {
		return response.Fail(c, 400, "IDEMPOTENCY_KEY_INVALID",
			"Idempotency-Key harus memiliki panjang 8 sampai 255 karakter dengan format yang didukung")
	}
	body := append([]byte(nil), c.Body()...)
	requestHash := services.CanonicalRequestHash(body)
	var req services.CatatTransaksiSimpananInput
	if err := json.Unmarshal(body, &req); err != nil {
		result, persistErr := h.service.PersistIdempotencyFailure(
			c.Context(), koperasiID, key, requestHash, 400,
			"VALIDATION_ERROR", "format request tidak valid",
		)
		if persistErr != nil {
			return simpananInternalError(c, "persist invalid transaction request", persistErr)
		}
		return sendTransactionResult(c, result)
	}
	result, err := h.service.RecordTransaction(
		c.Context(), koperasiID, userID, key, requestHash, req,
	)
	if err != nil {
		return simpananInternalError(c, "record transaction", err)
	}
	return sendTransactionResult(c, result)
}

func sendTransactionResult(c fiber.Ctx, result *services.TransactionHTTPResult) error {
	if result == nil {
		return simpananInternalError(c, "return transaction result", errors.New("empty transaction result"))
	}
	if result.Replayed {
		c.Set("Idempotent-Replayed", "true")
	}
	if result.RetryAfter {
		c.Set("Retry-After", "2")
	}
	return c.Status(result.StatusCode).Send(result.Body)
}

func (h *SimpananHandler) ListTransactions(c fiber.Ctx) error {
	koperasiID, err := parseSimpananKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	memberID := 0
	if raw := c.Query("id_anggota"); raw != "" {
		memberID, err = strconv.Atoi(raw)
		if err != nil || memberID <= 0 {
			return response.Fail(c, 400, "VALIDATION_ERROR", "id_anggota tidak valid")
		}
	}
	canView, err := h.service.HasCooperativePermission(c.Context(), userID, koperasiID, "simpanan.view")
	if err != nil {
		return simpananInternalError(c, "check transaction access", err)
	}
	if !canView {
		member, memberErr := h.service.MemberForUser(c.Context(), koperasiID, userID)
		if memberErr != nil || member.Status != "Aktif" {
			return response.Fail(c, 403, "FORBIDDEN", "tidak memiliki akses ke riwayat transaksi")
		}
		if memberID != 0 && memberID != member.ID {
			return response.Fail(c, 403, "FORBIDDEN", "anggota hanya dapat melihat transaksi miliknya sendiri")
		}
		memberID = member.ID
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	var from, through *string
	if raw := c.Query("dari"); raw != "" {
		from = &raw
	}
	if raw := c.Query("sampai"); raw != "" {
		through = &raw
	}
	items, total, err := h.service.ListTransactions(c.Context(), koperasiID, repositories.TransaksiFilter{
		MemberID: memberID, Kind: c.Query("jenis"), From: from, Through: through,
		Limit: limit, Offset: (page - 1) * limit,
	})
	if err != nil {
		return simpananServiceError(c, "list transactions", err)
	}
	return c.JSON(fiber.Map{
		"success": true, "data": items,
		"meta": fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

func (h *SimpananHandler) TransactionDetails(c fiber.Ctx) error {
	koperasiID, err := parseSimpananKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	transactionID, err := strconv.ParseInt(c.Params("idTransaksi"), 10, 64)
	if err != nil || transactionID <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idTransaksi tidak valid")
	}
	item, err := h.service.TransactionDetails(c.Context(), koperasiID, transactionID)
	if errors.Is(err, repositories.ErrNotFound) {
		return response.Fail(c, 404, "TRANSAKSI_NOT_FOUND", "transaksi tidak ditemukan")
	}
	if err != nil {
		return simpananInternalError(c, "get transaction", err)
	}
	return response.OK(c, item)
}

func (h *SimpananHandler) MemberSavings(c fiber.Ctx) error {
	koperasiID, err := parseSimpananKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	memberID, err := strconv.Atoi(c.Params("idAnggota"))
	if err != nil || memberID <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idAnggota tidak valid")
	}
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	canView, err := h.service.HasCooperativePermission(c.Context(), userID, koperasiID, "simpanan.view")
	if err != nil {
		return simpananInternalError(c, "check member savings access", err)
	}
	if !canView {
		member, memberErr := h.service.MemberForUser(c.Context(), koperasiID, userID)
		if memberErr != nil || member.Status != "Aktif" || member.ID != memberID {
			return response.Fail(c, 403, "FORBIDDEN", "anggota hanya dapat melihat simpanannya sendiri")
		}
	}
	item, err := h.service.MemberSavings(c.Context(), koperasiID, memberID)
	if errors.Is(err, repositories.ErrNotFound) {
		return response.Fail(c, 404, "ANGGOTA_NOT_FOUND", "anggota tidak ditemukan")
	}
	if err != nil {
		return simpananInternalError(c, "get member savings", err)
	}
	return response.OK(c, item)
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
