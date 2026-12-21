package handlers

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// UnitUsahaHandler — endpoint Unit Usaha & Dana Koperasi
// (docs/api/07-unit-usaha-endpoints.md).
type UnitUsahaHandler struct {
	service *services.UnitUsahaService
	audit   *services.AuditService
}

func NewUnitUsahaHandler(service *services.UnitUsahaService, audit *services.AuditService) *UnitUsahaHandler {
	return &UnitUsahaHandler{service: service, audit: audit}
}

// ----------------------------------------------------------------------------
// GET /koperasi/:idKoperasi/unit-usaha
// ----------------------------------------------------------------------------

func (h *UnitUsahaHandler) List(c fiber.Ctx) error {
	userID, koperasiID, ok := unitUsahaScope(c)
	if !ok {
		return unitUsahaScopeError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	items, total, err := h.service.List(c.Context(), userID, koperasiID,
		unitUsahaOptionalQuery(c, "q"), unitUsahaOptionalQuery(c, "jenis"),
		unitUsahaOptionalQuery(c, "status"), page, limit)
	if err != nil {
		return h.fail(c, "list unit usaha", err)
	}
	return c.JSON(fiber.Map{
		"success": true, "data": items,
		"meta": fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

// ----------------------------------------------------------------------------
// POST /koperasi/:idKoperasi/unit-usaha
// ----------------------------------------------------------------------------

func (h *UnitUsahaHandler) Create(c fiber.Ctx) error {
	userID, koperasiID, ok := unitUsahaScope(c)
	if !ok {
		return unitUsahaScopeError(c)
	}
	var req models.UnitUsahaCreateInput
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	item, err := h.service.Create(c.Context(), userID, koperasiID, req)
	if err != nil {
		return h.fail(c, "create unit usaha", err)
	}
	h.auditLog(c, userID, "CREATE", item.IDUnitUsaha, nil, item)
	return response.Created(c, item)
}

// ----------------------------------------------------------------------------
// GET /koperasi/:idKoperasi/unit-usaha/:idUnit
// ----------------------------------------------------------------------------

func (h *UnitUsahaHandler) Detail(c fiber.Ctx) error {
	userID, koperasiID, ok := unitUsahaScope(c)
	if !ok {
		return unitUsahaScopeError(c)
	}
	unitID, err := unitUsahaPathID(c, "idUnit")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	item, err := h.service.Detail(c.Context(), userID, koperasiID, unitID)
	if err != nil {
		return h.fail(c, "get unit usaha detail", err)
	}
	return response.OK(c, item)
}

// ----------------------------------------------------------------------------
// PATCH /koperasi/:idKoperasi/unit-usaha/:idUnit
// ----------------------------------------------------------------------------

func (h *UnitUsahaHandler) Update(c fiber.Ctx) error {
	userID, koperasiID, ok := unitUsahaScope(c)
	if !ok {
		return unitUsahaScopeError(c)
	}
	unitID, err := unitUsahaPathID(c, "idUnit")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	var req models.UnitUsahaUpdateInput
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	// Snapshot sebelum perubahan untuk audit (best-effort).
	before, _ := h.service.Detail(c.Context(), userID, koperasiID, unitID)
	item, err := h.service.Update(c.Context(), userID, koperasiID, unitID, req)
	if err != nil {
		return h.fail(c, "update unit usaha", err)
	}
	h.auditLog(c, userID, "UPDATE", item.IDUnitUsaha, before, item)
	return response.OK(c, item)
}

// ----------------------------------------------------------------------------
// GET /koperasi/:idKoperasi/unit-usaha/:idUnit/ringkasan
// ----------------------------------------------------------------------------

func (h *UnitUsahaHandler) Ringkasan(c fiber.Ctx) error {
	userID, koperasiID, ok := unitUsahaScope(c)
	if !ok {
		return unitUsahaScopeError(c)
	}
	unitID, err := unitUsahaPathID(c, "idUnit")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	item, err := h.service.Ringkasan(c.Context(), userID, koperasiID, unitID,
		unitUsahaOptionalQuery(c, "dari"), unitUsahaOptionalQuery(c, "sampai"))
	if err != nil {
		return h.fail(c, "get unit usaha ringkasan", err)
	}
	return response.OK(c, item)
}

// ----------------------------------------------------------------------------
// GET /koperasi/:idKoperasi/jenis-unit-usaha
// ----------------------------------------------------------------------------

func (h *UnitUsahaHandler) JenisCatalog(c fiber.Ctx) error {
	userID, koperasiID, ok := unitUsahaScope(c)
	if !ok {
		return unitUsahaScopeError(c)
	}
	items, err := h.service.JenisCatalog(c.Context(), userID, koperasiID)
	if err != nil {
		return h.fail(c, "list jenis unit usaha", err)
	}
	return response.OK(c, items)
}

// ----------------------------------------------------------------------------
// GET /koperasi/:idKoperasi/unit-usaha/kategori-transaksi
// ----------------------------------------------------------------------------

func (h *UnitUsahaHandler) KategoriTransaksi(c fiber.Ctx) error {
	userID, koperasiID, ok := unitUsahaScope(c)
	if !ok {
		return unitUsahaScopeError(c)
	}
	items, err := h.service.KategoriTransaksi(c.Context(), userID, koperasiID,
		unitUsahaOptionalQuery(c, "jenis"))
	if err != nil {
		return h.fail(c, "list kategori transaksi", err)
	}
	return response.OK(c, items)
}

// ----------------------------------------------------------------------------
// GET /koperasi/:idKoperasi/unit-usaha/transaksi (lintas unit, Pengurus)
// ----------------------------------------------------------------------------

func (h *UnitUsahaHandler) ListAllTransactions(c fiber.Ctx) error {
	userID, koperasiID, ok := unitUsahaScope(c)
	if !ok {
		return unitUsahaScopeError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	filter, err := unitUsahaTransaksiFilter(c, page, limit)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	items, total, err := h.service.ListAllTransaksi(c.Context(), userID, koperasiID, filter)
	if err != nil {
		return h.fail(c, "list unit usaha transactions", err)
	}
	return c.JSON(fiber.Map{
		"success": true, "data": items,
		"meta": fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

// ----------------------------------------------------------------------------
// GET /koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi
// ----------------------------------------------------------------------------

func (h *UnitUsahaHandler) ListUnitTransactions(c fiber.Ctx) error {
	userID, koperasiID, ok := unitUsahaScope(c)
	if !ok {
		return unitUsahaScopeError(c)
	}
	unitID, err := unitUsahaPathID(c, "idUnit")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	filter, err := unitUsahaTransaksiFilter(c, page, limit)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	items, total, err := h.service.ListUnitTransaksi(c.Context(), userID, koperasiID, unitID, filter)
	if err != nil {
		return h.fail(c, "list unit transactions", err)
	}
	return c.JSON(fiber.Map{
		"success": true, "data": items,
		"meta": fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

// ----------------------------------------------------------------------------
// GET /koperasi/:idKoperasi/unit-usaha/transaksi/:idTransaksi
// ----------------------------------------------------------------------------

func (h *UnitUsahaHandler) TransactionDetail(c fiber.Ctx) error {
	userID, koperasiID, ok := unitUsahaScope(c)
	if !ok {
		return unitUsahaScopeError(c)
	}
	transaksiID, err := unitUsahaPathID(c, "idTransaksi")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	// Route tanpa :idUnit: unit transaksi ditentukan server, bukan path.
	unitID, err := unitUsahaOptionalPathID(c, "idUnit")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	if unitID == 0 {
		item, err := h.service.TransaksiDetailByID(c.Context(), userID, koperasiID, transaksiID)
		if err != nil {
			return h.fail(c, "get unit transaction detail", err)
		}
		return response.OK(c, item)
	}
	item, err := h.service.TransaksiDetail(c.Context(), userID, koperasiID, unitID, transaksiID)
	if err != nil {
		return h.fail(c, "get unit transaction detail", err)
	}
	return response.OK(c, item)
}

// ----------------------------------------------------------------------------
// POST /koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi
// ----------------------------------------------------------------------------

func (h *UnitUsahaHandler) CreateTransaction(c fiber.Ctx) error {
	userID, koperasiID, ok := unitUsahaScope(c)
	if !ok {
		return unitUsahaScopeError(c)
	}
	unitID, err := unitUsahaPathID(c, "idUnit")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	key, ok := unitUsahaIdempotencyKey(c)
	if !ok {
		return nil
	}
	body := append([]byte(nil), c.Body()...)
	requestHash := services.HashIdempotentRequest(body)
	var req models.UnitUsahaCreateTransaksiInput
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	result, err := h.service.CreateTransaksi(c.Context(), userID, koperasiID, unitID, key, requestHash, req)
	if err != nil {
		return h.fail(c, "create unit transaction", err)
	}
	if result != nil && result.StatusCode == 201 {
		var detail models.UnitUsahaTransaksiDetail
		if id, decodeErr := decodeUnitUsahaData(result.Body, &detail); decodeErr == nil {
			h.auditEntitas(c, "transaksi_unit_usaha", userID, "CREATE", id, nil, &detail)
		}
	}
	return unitUsahaSendResult(c, result)
}

// ----------------------------------------------------------------------------
// POST /koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi/:idTransaksi/pembalikan
// ----------------------------------------------------------------------------

func (h *UnitUsahaHandler) ReverseTransaction(c fiber.Ctx) error {
	userID, koperasiID, ok := unitUsahaScope(c)
	if !ok {
		return unitUsahaScopeError(c)
	}
	transaksiID, err := unitUsahaPathID(c, "idTransaksi")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	unitID, err := unitUsahaOptionalPathID(c, "idUnit")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	if unitID == 0 {
		// Route tanpa :idUnit: resolusi unit dari transaksi itu sendiri.
		detail, detailErr := h.service.TransaksiDetailByID(c.Context(), userID, koperasiID, transaksiID)
		if detailErr != nil {
			return h.fail(c, "reverse unit transaction", detailErr)
		}
		unitID = detail.Unit.IDUnitUsaha
	}
	key, ok := unitUsahaIdempotencyKey(c)
	if !ok {
		return nil
	}
	body := append([]byte(nil), c.Body()...)
	requestHash := services.HashIdempotentRequest(body)
	var req models.UnitUsahaReverseInput
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	result, err := h.service.ReverseTransaksi(c.Context(), userID, koperasiID, unitID,
		transaksiID, key, requestHash, req)
	if err != nil {
		return h.fail(c, "reverse unit transaction", err)
	}
	if result != nil && result.StatusCode == 201 {
		h.auditEntitas(c, "transaksi_unit_usaha", userID, "UPDATE", transaksiID,
			map[string]any{"status": "Tercatat"},
			map[string]any{"status": "Dibalik", "alasan": req.Alasan})
	}
	return unitUsahaSendResult(c, result)
}

// ----------------------------------------------------------------------------
// GET /koperasi/:idKoperasi/dana/ringkasan
// ----------------------------------------------------------------------------

func (h *UnitUsahaHandler) DanaRingkasan(c fiber.Ctx) error {
	userID, koperasiID, ok := unitUsahaScope(c)
	if !ok {
		return unitUsahaScopeError(c)
	}
	item, err := h.service.DanaRingkasan(c.Context(), userID, koperasiID,
		unitUsahaOptionalQuery(c, "as_of"))
	if err != nil {
		return h.fail(c, "get dana koperasi ringkasan", err)
	}
	return response.OK(c, item)
}

// ----------------------------------------------------------------------------
// Helper
// ----------------------------------------------------------------------------

// unitUsahaScope mengambil userID dan koperasiID dari sesi/path. Nilai
// koperasi tetap harus lolos ScopeService di lapisan service.
func unitUsahaScope(c fiber.Ctx) (int, int, bool) {
	userID, ok := simpananUserID(c)
	if !ok {
		return 0, 0, false
	}
	koperasiID, err := strconv.Atoi(c.Params("idKoperasi"))
	if err != nil || koperasiID <= 0 {
		return 0, 0, false
	}
	return userID, koperasiID, true
}

func unitUsahaScopeError(c fiber.Ctx) error {
	return response.Fail(c, 400, "VALIDATION_ERROR", "idKoperasi harus berupa bilangan positif")
}

func unitUsahaPathID(c fiber.Ctx, param string) (int, error) {
	raw := c.Params(param)
	id, err := strconv.Atoi(raw)
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("%s harus berupa bilangan positif", param)
	}
	return id, nil
}

// unitUsahaOptionalPathID membaca parameter path opsional (0 bila tidak ada).
// Dipakai varian route yang menyembunyikan :idUnit karena unit transaksi sudah
// tervalidasi di server.
func unitUsahaOptionalPathID(c fiber.Ctx, param string) (int, error) {
	raw := strings.TrimSpace(c.Params(param))
	if raw == "" {
		return 0, nil
	}
	id, err := strconv.Atoi(raw)
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("%s harus berupa bilangan positif", param)
	}
	return id, nil
}

func unitUsahaOptionalQuery(c fiber.Ctx, name string) *string {
	raw := strings.TrimSpace(c.Query(name))
	if raw == "" {
		return nil
	}
	return &raw
}

// unitUsahaTransaksiFilter merakit filter ledger dari query string.
func unitUsahaTransaksiFilter(
	c fiber.Ctx, page, limit int,
) (models.UnitUsahaTransaksiFilter, error) {
	filter := models.UnitUsahaTransaksiFilter{
		Jenis:  unitUsahaOptionalQuery(c, "jenis"),
		Dari:   unitUsahaOptionalQuery(c, "dari"),
		Sampai: unitUsahaOptionalQuery(c, "sampai"),
		Query:  unitUsahaOptionalQuery(c, "q"),
		Limit:  limit,
		Offset: (page - 1) * limit,
	}
	if raw := c.Query("id_unit_usaha"); strings.TrimSpace(raw) != "" {
		id, err := strconv.Atoi(raw)
		if err != nil || id <= 0 {
			return filter, errors.New("id_unit_usaha tidak valid")
		}
		filter.IDUnitUsaha = &id
	}
	if raw := c.Query("id_kategori"); strings.TrimSpace(raw) != "" {
		id, err := strconv.Atoi(raw)
		if err != nil || id <= 0 {
			return filter, errors.New("id_kategori tidak valid")
		}
		filter.IDKategori = &id
	}
	return filter, nil
}

// unitUsahaIdempotencyKey memvalidasi header Idempotency-Key dan menulis
// respons kegagalan bila tidak valid. Return false berarti respons sudah dikirim.
func unitUsahaIdempotencyKey(c fiber.Ctx) (string, bool) {
	key := strings.TrimSpace(c.Get("Idempotency-Key"))
	if key == "" {
		_ = response.Fail(c, 400, "MISSING_IDEMPOTENCY_KEY", "header Idempotency-Key wajib diisi")
		return "", false
	}
	if !services.ValidIdempotencyKey(key) {
		_ = response.Fail(c, 400, "IDEMPOTENCY_KEY_INVALID",
			"Idempotency-Key harus memiliki panjang 8 sampai 255 karakter dengan format yang didukung")
		return "", false
	}
	return key, true
}

// unitUsahaSendResult mengirim body idempotent apa adanya + header replay.
func unitUsahaSendResult(c fiber.Ctx, result *services.UnitUsahaTransaksiResult) error {
	if result == nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada modul unit usaha")
	}
	if result.Replayed {
		c.Set("Idempotent-Replayed", "true")
	}
	if result.RetryAfter {
		c.Set("Retry-After", "2")
	}
	return c.Status(result.StatusCode).Send(result.Body)
}

// decodeUnitUsahaData mengambil satu objek "data" dari envelope respons
// tersimpan agar audit dapat mencatat id entitas.
func decodeUnitUsahaData(body []byte, target any) (int, error) {
	var envelope struct {
		Data json.RawMessage `json:"data"`
	}
	if err := json.Unmarshal(body, &envelope); err != nil {
		return 0, err
	}
	if len(envelope.Data) == 0 {
		return 0, errors.New("data kosong")
	}
	if err := json.Unmarshal(envelope.Data, target); err != nil {
		return 0, err
	}
	var id struct {
		IDTransaksi int `json:"id_transaksi"`
	}
	if err := json.Unmarshal(envelope.Data, &id); err != nil {
		return 0, err
	}
	return id.IDTransaksi, nil
}

func (h *UnitUsahaHandler) auditLog(c fiber.Ctx, userID int, aksi string, id int, before, after any) {
	h.auditEntitas(c, "unit_usaha", userID, aksi, id, before, after)
}

func (h *UnitUsahaHandler) auditEntitas(
	c fiber.Ctx, entitas string, userID int, aksi string, id int, before, after any,
) {
	if h.audit == nil {
		return
	}
	h.audit.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      aksi,
		Entitas:   entitas,
		IDEntitas: strconv.Itoa(id),
		DataLama:  before,
		DataBaru:  after,
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})
}

// fail menerjemahkan error modul menjadi envelope error kontrak 07 §E.
func (h *UnitUsahaHandler) fail(c fiber.Ctx, operation string, err error) error {
	switch {
	case errors.Is(err, services.ErrUnitUsahaForbidden):
		return response.Fail(c, 403, "FORBIDDEN", "Anda tidak berwenang mengakses unit usaha ini.")
	case errors.Is(err, services.ErrUnitUsahaNotFound):
		return response.Fail(c, 404, "UNIT_USAHA_NOT_FOUND", "unit usaha tidak ditemukan")
	case errors.Is(err, services.ErrUnitUsahaExists):
		return response.Fail(c, 409, "UNIT_USAHA_EXISTS", "nama unit usaha sudah digunakan")
	case errors.Is(err, services.ErrUnitUsahaInactive):
		return response.Fail(c, 409, "UNIT_USAHA_NONAKTIF", "unit usaha nonaktif tidak dapat menerima transaksi baru")
	case errors.Is(err, services.ErrUnitUsahaSaldoTidakCukup):
		return response.Fail(c, 409, "SALDO_BUKU_KAS_TIDAK_CUKUP", "Saldo / modal unit tidak cukup untuk pengeluaran ini.")
	case errors.Is(err, services.ErrUnitUsahaJenisUnknown):
		return response.Fail(c, 400, "VALIDATION_ERROR", "jenis_utama tidak ada pada katalog jenis unit usaha")
	case errors.Is(err, services.ErrUnitUsahaKategoriUnknown):
		return response.Fail(c, 400, "VALIDATION_ERROR", "id_kategori tidak tersedia atau tidak dapat dipakai unit usaha")
	case errors.Is(err, services.ErrUnitUsahaKategoriMismatch):
		return response.Fail(c, 400, "VALIDATION_ERROR", "jenis transaksi tidak sesuai dengan jenis kategori")
	case errors.Is(err, services.ErrUnitUsahaTransaksiNotFound):
		return response.Fail(c, 404, "TRANSAKSI_NOT_FOUND", "transaksi tidak ditemukan")
	case errors.Is(err, services.ErrUnitUsahaAlreadyReversed):
		return response.Fail(c, 409, "TRANSAKSI_ALREADY_REVERSED", "transaksi sudah dibalik")
	case errors.Is(err, services.ErrUnitUsahaAlasanRequired):
		return response.Fail(c, 400, "MISSING_FIELD", "alasan wajib diisi")
	case errors.Is(err, services.ErrUnitUsahaInvalidInput):
		return response.Fail(c, 400, "VALIDATION_ERROR", "data yang dikirim tidak valid")
	case errors.Is(err, repositories.ErrNotFound):
		return response.Fail(c, 404, "UNIT_USAHA_NOT_FOUND", "unit usaha tidak ditemukan")
	}
	log.Printf("[UNIT-USAHA] %s failed: %v", operation, err)
	return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada modul unit usaha")
}
