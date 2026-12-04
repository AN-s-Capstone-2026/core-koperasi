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

// RetailHandler — endpoint retail / toko (docs/api/09-retail-endpoints.md).
//
// Handler hanya memvalidasi bentuk request, meneruskan ke service (yang
// menegakkan scope koperasi + permission + unit), lalu memetakan error ke kode
// kontrak. Route didaftarkan oleh pemanggil; file ini tidak menambah route.
type RetailHandler struct {
	service *services.RetailService
	audit   *services.AuditService
}

func NewRetailHandler(service *services.RetailService, audit *services.AuditService) *RetailHandler {
	return &RetailHandler{service: service, audit: audit}
}

// ----------------------------------------------------------------------------
// #1–#4 Barang
// ----------------------------------------------------------------------------

// ListBarang — GET /koperasi/:idKoperasi/unit-usaha/:idUnit/barang.
func (h *RetailHandler) ListBarang(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	items, total, err := h.service.ListBarang(c.Context(), userID, koperasiID, unitID,
		retailQuery(c, "q"), retailQuery(c, "status"), retailQuery(c, "stok"), page, limit)
	if err != nil {
		return retailServiceError(c, "list barang", err)
	}
	return retailList(c, items, page, limit, total)
}

// CreateBarang — POST /koperasi/:idKoperasi/unit-usaha/:idUnit/barang.
func (h *RetailHandler) CreateBarang(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	if err := rejectRetailStockFields(c.Body()); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	var req models.RetailBarangInput
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	item, err := h.service.CreateBarang(c.Context(), userID, koperasiID, unitID, req)
	if err != nil {
		return retailServiceError(c, "create barang", err)
	}
	h.logAudit(c, userID, "CREATE", "barang", item.IDBarang, nil, retailBarangAudit(item))
	return response.Created(c, item)
}

// BarangDetail — GET /koperasi/:idKoperasi/unit-usaha/:idUnit/barang/:idBarang.
func (h *RetailHandler) BarangDetail(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	barangID, err := retailParamID(c, "idBarang")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	item, serr := h.service.BarangDetail(c.Context(), userID, koperasiID, unitID, barangID)
	if serr != nil {
		return retailServiceError(c, "barang detail", serr)
	}
	return response.OK(c, item)
}

// UpdateBarang — PATCH /koperasi/:idKoperasi/unit-usaha/:idUnit/barang/:idBarang.
func (h *RetailHandler) UpdateBarang(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	barangID, err := retailParamID(c, "idBarang")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	if err := rejectRetailStockFields(c.Body()); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	var req models.RetailBarangPatch
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	item, serr := h.service.UpdateBarang(c.Context(), userID, koperasiID, unitID, barangID, req)
	if serr != nil {
		return retailServiceError(c, "update barang", serr)
	}
	h.logAudit(c, userID, "UPDATE", "barang", barangID, nil, retailBarangAudit(&item.RetailBarang))
	return response.OK(c, item)
}

// ----------------------------------------------------------------------------
// #5–#8 Pembelian
// ----------------------------------------------------------------------------

// ListPembelian — GET /koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian.
func (h *RetailHandler) ListPembelian(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	var idPemasok *int
	if raw := c.Query("id_pemasok"); raw != "" {
		v, perr := strconv.Atoi(raw)
		if perr != nil || v <= 0 {
			return response.Fail(c, 400, "VALIDATION_ERROR", "id_pemasok tidak valid")
		}
		idPemasok = &v
	}
	items, total, serr := h.service.ListPembelian(c.Context(), userID, koperasiID, unitID,
		retailQuery(c, "dari"), retailQuery(c, "sampai"), retailQuery(c, "q"),
		retailQuery(c, "status"), idPemasok, page, limit)
	if serr != nil {
		return retailServiceError(c, "list pembelian", serr)
	}
	return retailList(c, items, page, limit, total)
}

// CreatePembelian — POST /koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian.
func (h *RetailHandler) CreatePembelian(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	key := strings.TrimSpace(c.Get("Idempotency-Key"))
	if key == "" {
		return response.Fail(c, 400, "MISSING_IDEMPOTENCY_KEY", "header Idempotency-Key wajib diisi")
	}
	if !services.ValidIdempotencyKey(key) {
		return response.Fail(c, 400, "IDEMPOTENCY_KEY_INVALID",
			"Idempotency-Key harus memiliki panjang 8 sampai 255 karakter dengan format yang didukung")
	}
	body := append([]byte(nil), c.Body()...)
	var req models.RetailPembelianInput
	if err := json.Unmarshal(body, &req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	hash := services.HashIdempotentRequest(body)
	result, err := h.service.CreatePembelian(c.Context(), userID, koperasiID, unitID, key, hash, req)
	if err != nil {
		return retailServiceError(c, "create pembelian", err)
	}
	if result.Replayed {
		return retailSendResult(c, result)
	}
	if id := retailPembelianIDFromBody(result.Body); id > 0 {
		h.logAudit(c, userID, "CREATE", "pembelian", id, nil, map[string]any{
			"id_pembelian": id, "id_unit_kerja": unitID,
			"nomor_faktur": req.NomorFaktur,
		})
	}
	return retailSendResult(c, result)
}

// PembelianDetail — GET /koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian/:idPembelian.
func (h *RetailHandler) PembelianDetail(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	pembelianID, err := retailParamID(c, "idPembelian")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	item, serr := h.service.PembelianDetail(c.Context(), userID, koperasiID, unitID, pembelianID)
	if serr != nil {
		return retailServiceError(c, "pembelian detail", serr)
	}
	return response.OK(c, item)
}

// ReversePembelian — POST /koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian/:idPembelian/reversal.
func (h *RetailHandler) ReversePembelian(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	pembelianID, err := retailParamID(c, "idPembelian")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	key := strings.TrimSpace(c.Get("Idempotency-Key"))
	if key == "" {
		return response.Fail(c, 400, "MISSING_IDEMPOTENCY_KEY", "header Idempotency-Key wajib diisi")
	}
	if !services.ValidIdempotencyKey(key) {
		return response.Fail(c, 400, "IDEMPOTENCY_KEY_INVALID",
			"Idempotency-Key harus memiliki panjang 8 sampai 255 karakter dengan format yang didukung")
	}
	body := append([]byte(nil), c.Body()...)
	var req models.RetailPembalikanInput
	if len(body) > 0 {
		if err := json.Unmarshal(body, &req); err != nil {
			return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
		}
	}
	hash := services.HashIdempotentRequest(body)
	result, serr := h.service.ReversePembelian(c.Context(), userID, koperasiID, unitID,
		pembelianID, key, hash, req.Alasan)
	if serr != nil {
		return retailServiceError(c, "reverse pembelian", serr)
	}
	if !result.Replayed {
		h.logAudit(c, userID, "UPDATE", "pembelian", pembelianID, nil, map[string]any{
			"status": "Dibalik", "alasan": req.Alasan,
			"id_unit_kerja": unitID,
		})
	}
	return retailSendResult(c, result)
}

// ----------------------------------------------------------------------------
// #9, #10 Stok (read-only)
// ----------------------------------------------------------------------------

// ListStok — GET /koperasi/:idKoperasi/unit-usaha/:idUnit/stok.
func (h *RetailHandler) ListStok(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	items, total, serr := h.service.ListStok(c.Context(), userID, koperasiID, unitID,
		retailQuery(c, "q"), retailQuery(c, "status"), retailQuery(c, "stok"), page, limit)
	if serr != nil {
		return retailServiceError(c, "list stok", serr)
	}
	return retailList(c, items, page, limit, total)
}

// ListMutasiStok — GET /koperasi/:idKoperasi/unit-usaha/:idUnit/stok/mutasi.
func (h *RetailHandler) ListMutasiStok(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	var barangID *int
	if raw := c.Query("id_barang"); raw != "" {
		v, perr := strconv.Atoi(raw)
		if perr != nil || v <= 0 {
			return response.Fail(c, 400, "VALIDATION_ERROR", "id_barang tidak valid")
		}
		barangID = &v
	}
	items, total, serr := h.service.ListMutasiStok(c.Context(), userID, koperasiID, unitID,
		barangID, retailQuery(c, "jenis"), retailQuery(c, "dari"), retailQuery(c, "sampai"),
		page, limit)
	if serr != nil {
		return retailServiceError(c, "list mutasi stok", serr)
	}
	return retailList(c, items, page, limit, total)
}

// ----------------------------------------------------------------------------
// #14–#17 Penjualan
// ----------------------------------------------------------------------------

// ListPenjualan — GET /koperasi/:idKoperasi/unit-usaha/:idUnit/penjualan.
func (h *RetailHandler) ListPenjualan(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	var idAnggota *int
	if raw := c.Query("id_anggota"); raw != "" {
		v, perr := strconv.Atoi(raw)
		if perr != nil || v <= 0 {
			return response.Fail(c, 400, "VALIDATION_ERROR", "id_anggota tidak valid")
		}
		idAnggota = &v
	}
	items, total, serr := h.service.ListPenjualan(c.Context(), userID, koperasiID, unitID,
		retailQuery(c, "dari"), retailQuery(c, "sampai"), retailQuery(c, "q"),
		retailQuery(c, "status"), retailQuery(c, "jenis_pelanggan"), idAnggota, page, limit)
	if serr != nil {
		return retailServiceError(c, "list penjualan", serr)
	}
	return retailList(c, items, page, limit, total)
}

// CreatePenjualan — POST /koperasi/:idKoperasi/unit-usaha/:idUnit/penjualan.
func (h *RetailHandler) CreatePenjualan(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	key := strings.TrimSpace(c.Get("Idempotency-Key"))
	if key == "" {
		return response.Fail(c, 400, "MISSING_IDEMPOTENCY_KEY", "header Idempotency-Key wajib diisi")
	}
	if !services.ValidIdempotencyKey(key) {
		return response.Fail(c, 400, "IDEMPOTENCY_KEY_INVALID",
			"Idempotency-Key harus memiliki panjang 8 sampai 255 karakter dengan format yang didukung")
	}
	body := append([]byte(nil), c.Body()...)
	var req models.RetailPenjualanInput
	if err := json.Unmarshal(body, &req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	hash := services.HashIdempotentRequest(body)
	result, err := h.service.CreatePenjualan(c.Context(), userID, koperasiID, unitID, key, hash, req)
	if err != nil {
		return retailServiceError(c, "create penjualan", err)
	}
	if result.Replayed {
		return retailSendResult(c, result)
	}
	if id := retailPenjualanIDFromBody(result.Body); id > 0 {
		h.logAudit(c, userID, "CREATE", "penjualan", int(id), nil, map[string]any{
			"id_penjualan": id, "id_unit_kerja": unitID,
			"jenis_pelanggan": req.JenisPelanggan,
		})
	}
	return retailSendResult(c, result)
}

// PenjualanDetail — GET /koperasi/:idKoperasi/unit-usaha/:idUnit/penjualan/:idPenjualan.
func (h *RetailHandler) PenjualanDetail(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	penjualanID, err := retailParamID(c, "idPenjualan")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	item, serr := h.service.PenjualanDetail(c.Context(), userID, koperasiID, unitID, penjualanID)
	if serr != nil {
		return retailServiceError(c, "penjualan detail", serr)
	}
	return response.OK(c, item)
}

// ReversePenjualan — POST /koperasi/:idKoperasi/unit-usaha/:idUnit/penjualan/:idPenjualan/reversal.
func (h *RetailHandler) ReversePenjualan(c fiber.Ctx) error {
	userID, koperasiID, unitID, ok := retailScope(c)
	if !ok {
		return retailAuthError(c)
	}
	penjualanID, err := retailParamID(c, "idPenjualan")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	key := strings.TrimSpace(c.Get("Idempotency-Key"))
	if key == "" {
		return response.Fail(c, 400, "MISSING_IDEMPOTENCY_KEY", "header Idempotency-Key wajib diisi")
	}
	if !services.ValidIdempotencyKey(key) {
		return response.Fail(c, 400, "IDEMPOTENCY_KEY_INVALID",
			"Idempotency-Key harus memiliki panjang 8 sampai 255 karakter dengan format yang didukung")
	}
	body := append([]byte(nil), c.Body()...)
	var req models.RetailPembalikanInput
	if len(body) > 0 {
		if err := json.Unmarshal(body, &req); err != nil {
			return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
		}
	}
	hash := services.HashIdempotentRequest(body)
	result, serr := h.service.ReversePenjualan(c.Context(), userID, koperasiID, unitID,
		penjualanID, key, hash, req.Alasan)
	if serr != nil {
		return retailServiceError(c, "reverse penjualan", serr)
	}
	if !result.Replayed {
		h.logAudit(c, userID, "UPDATE", "penjualan", penjualanID, nil, map[string]any{
			"status": "Dibalik", "alasan": req.Alasan,
			"id_unit_kerja": unitID,
		})
	}
	return retailSendResult(c, result)
}

// ----------------------------------------------------------------------------
// #18–#20 Master Pemasok (scope koperasi)
// ----------------------------------------------------------------------------

// ListPemasok — GET /koperasi/:idKoperasi/pemasok.
func (h *RetailHandler) ListPemasok(c fiber.Ctx) error {
	userID, koperasiID, ok := retailKoperasiScope(c)
	if !ok {
		return retailAuthError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	items, total, serr := h.service.ListPemasok(c.Context(), userID, koperasiID,
		retailQuery(c, "q"), retailQuery(c, "status"), page, limit)
	if serr != nil {
		return retailServiceError(c, "list pemasok", serr)
	}
	return retailList(c, items, page, limit, total)
}

// CreatePemasok — POST /koperasi/:idKoperasi/pemasok.
func (h *RetailHandler) CreatePemasok(c fiber.Ctx) error {
	userID, koperasiID, ok := retailKoperasiScope(c)
	if !ok {
		return retailAuthError(c)
	}
	var req models.RetailPemasokInput
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	item, err := h.service.CreatePemasok(c.Context(), userID, koperasiID, req)
	if err != nil {
		return retailServiceError(c, "create pemasok", err)
	}
	h.logAudit(c, userID, "CREATE", "pemasok", item.IDPemasok, nil, retailPemasokAudit(item))
	return response.Created(c, item)
}

// UpdatePemasok — PATCH /koperasi/:idKoperasi/pemasok/:idPemasok.
func (h *RetailHandler) UpdatePemasok(c fiber.Ctx) error {
	userID, koperasiID, ok := retailKoperasiScope(c)
	if !ok {
		return retailAuthError(c)
	}
	pemasokID, err := retailParamID(c, "idPemasok")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	var req models.RetailPemasokPatch
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	item, serr := h.service.UpdatePemasok(c.Context(), userID, koperasiID, pemasokID, req)
	if serr != nil {
		return retailServiceError(c, "update pemasok", serr)
	}
	h.logAudit(c, userID, "UPDATE", "pemasok", pemasokID, nil, retailPemasokAudit(item))
	return response.OK(c, item)
}

// ----------------------------------------------------------------------------
// Helper
// ----------------------------------------------------------------------------

// retailScope membaca user_id + idKoperasi + idUnit dari path. Nilai ini bukan
// bukti kewenangan: service menurunkan Actor dari DB.
func retailScope(c fiber.Ctx) (userID, koperasiID, unitID int, ok bool) {
	userID, authenticated := simpananUserID(c)
	if !authenticated {
		return 0, 0, 0, false
	}
	koperasiID, err := strconv.Atoi(c.Params("idKoperasi"))
	if err != nil || koperasiID <= 0 {
		return 0, 0, 0, false
	}
	unitID, err = strconv.Atoi(c.Params("idUnit"))
	if err != nil || unitID <= 0 {
		return 0, 0, 0, false
	}
	return userID, koperasiID, unitID, true
}

func retailKoperasiScope(c fiber.Ctx) (userID, koperasiID int, ok bool) {
	userID, authenticated := simpananUserID(c)
	if !authenticated {
		return 0, 0, false
	}
	koperasiID, err := strconv.Atoi(c.Params("idKoperasi"))
	if err != nil || koperasiID <= 0 {
		return 0, 0, false
	}
	return userID, koperasiID, true
}

func retailAuthError(c fiber.Ctx) error {
	return response.Fail(c, 400, "VALIDATION_ERROR",
		"idKoperasi dan idUnit harus berupa bilangan positif serta user terautentikasi")
}

func retailParamID(c fiber.Ctx, name string) (int, error) {
	id, err := strconv.Atoi(c.Params(name))
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("%s harus berupa bilangan positif", name)
	}
	return id, nil
}

func retailQuery(c fiber.Ctx, name string) *string {
	raw := strings.TrimSpace(c.Query(name))
	if raw == "" {
		return nil
	}
	return &raw
}

func retailList(c fiber.Ctx, items any, page, limit, total int) error {
	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    items,
		"meta":    fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

// rejectRetailStockFields menolak stok dari klien pada endpoint master barang
// (kontrak #5.2/#5.4: stok hanya berubah lewat pembelian/penjualan/reversal).
func rejectRetailStockFields(body []byte) error {
	if len(body) == 0 {
		return nil
	}
	var probe map[string]json.RawMessage
	if err := json.Unmarshal(body, &probe); err != nil {
		return fmt.Errorf("format request tidak valid")
	}
	for _, field := range []string{"stok", "stok_saat_ini", "stok_awal", "stok_minimum"} {
		if _, exists := probe[field]; exists {
			return fmt.Errorf("%s tidak boleh diisi melalui endpoint master barang; "+
				"stok hanya berubah melalui pembelian, penjualan, atau pembalikan", field)
		}
	}
	return nil
}

func retailSendResult(c fiber.Ctx, result *services.RetailHTTPResult) error {
	if result == nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada modul retail")
	}
	if result.Replayed {
		c.Set("Idempotent-Replayed", "true")
	}
	return c.Status(result.StatusCode).Send(result.Body)
}

// retailPembelianIDFromBody membaca id_pembelian dari body respons tersimpan
// agar audit mencatat id entitas yang benar.
func retailPembelianIDFromBody(body []byte) int {
	var probe struct {
		Data struct {
			IDPembelian int `json:"id_pembelian"`
		} `json:"data"`
	}
	if err := json.Unmarshal(body, &probe); err != nil {
		return 0
	}
	return probe.Data.IDPembelian
}

func retailPenjualanIDFromBody(body []byte) int64 {
	var probe struct {
		Data struct {
			IDPenjualan int64 `json:"id_penjualan"`
		} `json:"data"`
	}
	if err := json.Unmarshal(body, &probe); err != nil {
		return 0
	}
	return probe.Data.IDPenjualan
}

func (h *RetailHandler) logAudit(
	c fiber.Ctx, userID int, aksi, entitas string, id int, before, after any,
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

func retailBarangAudit(item *models.RetailBarang) map[string]any {
	if item == nil {
		return nil
	}
	return map[string]any{
		"id_barang":        item.IDBarang,
		"kode_barang":      item.KodeBarang,
		"nama_barang":      item.NamaBarang,
		"satuan":           item.Satuan,
		"harga_jual_aktif": item.HargaJualAktif,
		"stok_saat_ini":    item.StokSaatIni,
		"status":           item.Status,
	}
}

func retailPemasokAudit(item *models.RetailPemasok) map[string]any {
	if item == nil {
		return nil
	}
	return map[string]any{
		"id_pemasok": item.IDPemasok,
		"nama":       item.Nama,
		"status":     item.Status,
	}
}

// retailServiceError memetakan error service ke kode + status kontrak.
func retailServiceError(c fiber.Ctx, operation string, err error) error {
	var opErr *services.RetailOperationError
	if errors.As(err, &opErr) {
		if opErr.Details != nil {
			return response.FailWithDetails(c, opErr.HTTPStatus, opErr.Code, opErr.Message, opErr.Details)
		}
		return response.Fail(c, opErr.HTTPStatus, opErr.Code, opErr.Message)
	}
	switch {
	case errors.Is(err, services.ErrRetailInvalidInput):
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	case errors.Is(err, services.ErrScopeForbidden):
		return response.Fail(c, 403, "FORBIDDEN", "tidak berwenang mengakses unit usaha ini")
	case errors.Is(err, services.ErrScopeNotFound):
		return response.Fail(c, 404, "UNIT_USAHA_NOT_FOUND", "unit usaha tidak ditemukan")
	case errors.Is(err, services.ErrRetailBarangNotFound):
		return response.Fail(c, 404, "BARANG_NOT_FOUND", "barang tidak ditemukan")
	case errors.Is(err, services.ErrRetailBarangExists):
		return response.Fail(c, 409, "BARANG_EXISTS",
			"kode barang sudah digunakan pada unit usaha ini")
	case errors.Is(err, services.ErrRetailBarangNonaktif):
		return response.Fail(c, 409, "BARANG_NONAKTIF", "barang tidak aktif")
	case errors.Is(err, services.ErrRetailUnitNotFound):
		return response.Fail(c, 404, "UNIT_USAHA_NOT_FOUND", "unit usaha tidak ditemukan")
	case errors.Is(err, services.ErrRetailUnitNonaktif):
		return response.Fail(c, 409, "UNIT_USAHA_NONAKTIF", "unit usaha tidak aktif")
	case errors.Is(err, services.ErrRetailPembelianNotFound):
		return response.Fail(c, 404, "PEMBELIAN_NOT_FOUND", "pembelian tidak ditemukan")
	case errors.Is(err, services.ErrRetailPembelianReversed):
		return response.Fail(c, 409, "PEMBELIAN_ALREADY_REVERSED", "pembelian sudah dibalik")
	case errors.Is(err, services.ErrRetailPenjualanNotFound):
		return response.Fail(c, 404, "PENJUALAN_NOT_FOUND", "penjualan tidak ditemukan")
	case errors.Is(err, services.ErrRetailPenjualanReversed):
		return response.Fail(c, 409, "PENJUALAN_ALREADY_REVERSED", "penjualan sudah dibalik")
	case errors.Is(err, services.ErrRetailPemasokNotFound):
		return response.Fail(c, 404, "PEMASOK_NOT_FOUND", "pemasok tidak ditemukan")
	case errors.Is(err, services.ErrRetailPemasokExists):
		return response.Fail(c, 409, "PEMASOK_EXISTS",
			"nama pemasok sudah digunakan pada koperasi ini")
	case errors.Is(err, services.ErrRetailSaldoTidakCukup):
		return response.Fail(c, 409, "SALDO_BUKU_KAS_TIDAK_CUKUP",
			"Saldo Buku Kas unit tidak cukup untuk pembelian ini.")
	case errors.Is(err, services.ErrRetailStokTidakCukup):
		return response.Fail(c, 409, "STOK_TIDAK_CUKUP", "stok barang tidak mencukupi")
	case errors.Is(err, services.ErrRetailStokTidakCukupReversal):
		return response.Fail(c, 409, "STOK_TIDAK_CUKUP_UNTUK_REVERSAL",
			"stok barang tidak cukup untuk membalik transaksi ini")
	case errors.Is(err, services.ErrRetailDuplicateInvoice):
		return response.Fail(c, 409, "DUPLICATE_INVOICE",
			"nomor faktur sudah digunakan pada unit usaha ini")
	case errors.Is(err, services.ErrRetailAnggotaNotFound):
		return response.Fail(c, 404, "ANGGOTA_NOT_FOUND", "anggota tidak ditemukan")
	case errors.Is(err, repositories.ErrNotFound):
		return response.Fail(c, 404, "NOT_FOUND", "data tidak ditemukan")
	case errors.Is(err, repositories.ErrDuplicate):
		return response.Fail(c, 409, "DUPLICATE", "data sudah ada")
	}
	log.Printf("[RETAIL] %s failed: %v", operation, err)
	return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada modul retail")
}
