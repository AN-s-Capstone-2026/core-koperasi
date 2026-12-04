package handlers

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// PengelolaAccessHandler — endpoint template hak akses pengelola
// (docs/api/11-pengelola-access-endpoints.md, A1–A8) beserta endpoint
// pendukung override langsung dan pemeriksaan permission.
//
// Route tidak didaftarkan di sini; pendaftaran route diserahkan ke routes/.
type PengelolaAccessHandler struct {
	service *services.PengelolaAccessService
	audit   *services.AuditService
}

func NewPengelolaAccessHandler(
	service *services.PengelolaAccessService,
	audit *services.AuditService,
) *PengelolaAccessHandler {
	return &PengelolaAccessHandler{service: service, audit: audit}
}

// ----------------------------------------------------------------------------
// A1 — GET /permissions/pengelola
// ----------------------------------------------------------------------------

// PermissionCatalog — katalog permission assignable, dikelompokkan per modul.
func (h *PengelolaAccessHandler) PermissionCatalog(c fiber.Ctx) error {
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	koperasiID, err := accessOptionalKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	modules, err := h.service.PermissionCatalog(c.Context(), userID, koperasiID)
	if err != nil {
		return accessServiceError(c, "list permission catalog", err)
	}
	return response.OK(c, modules)
}

// ----------------------------------------------------------------------------
// A2 — GET /koperasi/:idKoperasi/access-templates
// ----------------------------------------------------------------------------

// ListAccessTemplates — seluruh template yang terlihat oleh koperasi
// (SYSTEM global + CUSTOM milik koperasi tersebut).
func (h *PengelolaAccessHandler) ListAccessTemplates(c fiber.Ctx) error {
	userID, koperasiID, ok := accessScope(c)
	if !ok {
		return accessScopeError(c)
	}
	items, err := h.service.ListTemplates(c.Context(), userID, koperasiID)
	if err != nil {
		return accessServiceError(c, "list access templates", err)
	}
	return response.OK(c, items)
}

// ----------------------------------------------------------------------------
// A3 — POST /koperasi/:idKoperasi/access-templates
// ----------------------------------------------------------------------------

func (h *PengelolaAccessHandler) CreateAccessTemplate(c fiber.Ctx) error {
	userID, koperasiID, ok := accessScope(c)
	if !ok {
		return accessScopeError(c)
	}
	key, requestHash, err := accessIdempotency(c)
	if err != nil {
		return err
	}
	var req struct {
		Name          string   `json:"name"`
		Description   *string  `json:"description"`
		Permissions   []string `json:"permissions"`
		DuplicateFrom *string  `json:"duplicate_from"`
	}
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	result, err := h.service.CreateTemplate(c.Context(), userID, koperasiID, key, requestHash,
		services.AccessTemplateCreateInput{
			Name:          req.Name,
			Description:   req.Description,
			Permissions:   req.Permissions,
			DuplicateFrom: req.DuplicateFrom,
		})
	if err != nil {
		return accessServiceError(c, "create access template", err)
	}
	h.accessAudit(c, "CREATE", "access_template", accessTemplateIDFromBody(result.Body), nil, nil)
	return sendAccessMutation(c, result)
}

// ----------------------------------------------------------------------------
// A4 — GET /koperasi/:idKoperasi/access-templates/:idTemplate
// ----------------------------------------------------------------------------

func (h *PengelolaAccessHandler) AccessTemplateDetail(c fiber.Ctx) error {
	userID, koperasiID, ok := accessScope(c)
	if !ok {
		return accessScopeError(c)
	}
	idTemplate := strings.TrimSpace(c.Params("idTemplate"))
	if idTemplate == "" {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idTemplate wajib diisi")
	}
	item, err := h.service.TemplateDetail(c.Context(), userID, koperasiID, idTemplate)
	if err != nil {
		return accessServiceError(c, "get access template detail", err)
	}
	return response.OK(c, item)
}

// ----------------------------------------------------------------------------
// A5 — PATCH /koperasi/:idKoperasi/access-templates/:idTemplate
// ----------------------------------------------------------------------------

func (h *PengelolaAccessHandler) UpdateAccessTemplate(c fiber.Ctx) error {
	userID, koperasiID, ok := accessScope(c)
	if !ok {
		return accessScopeError(c)
	}
	idTemplate := strings.TrimSpace(c.Params("idTemplate"))
	if idTemplate == "" {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idTemplate wajib diisi")
	}
	key, requestHash, err := accessIdempotency(c)
	if err != nil {
		return err
	}
	var req struct {
		Name        *string   `json:"name"`
		Description *string   `json:"description"`
		Permissions *[]string `json:"permissions"`
	}
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	// description: null (kosongkan) vs tidak dikirim (tidak diubah).
	setDescription := accessBodyHasKey(c, "description")
	result, err := h.service.UpdateTemplate(c.Context(), userID, koperasiID, idTemplate,
		key, requestHash, services.AccessTemplatePatchInput{
			Name:           req.Name,
			Description:    req.Description,
			SetDescription: setDescription,
			Permissions:    req.Permissions,
		})
	if err != nil {
		return accessServiceError(c, "update access template", err)
	}
	h.accessAudit(c, "UPDATE", "access_template", idTemplate, nil, nil)
	return sendAccessMutation(c, result)
}

// ----------------------------------------------------------------------------
// A6 — DELETE /koperasi/:idKoperasi/access-templates/:idTemplate
// ----------------------------------------------------------------------------

func (h *PengelolaAccessHandler) DeleteAccessTemplate(c fiber.Ctx) error {
	userID, koperasiID, ok := accessScope(c)
	if !ok {
		return accessScopeError(c)
	}
	idTemplate := strings.TrimSpace(c.Params("idTemplate"))
	if idTemplate == "" {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idTemplate wajib diisi")
	}
	key, requestHash, err := accessIdempotency(c)
	if err != nil {
		return err
	}
	result, err := h.service.DeleteTemplate(c.Context(), userID, koperasiID, idTemplate,
		key, requestHash)
	if err != nil {
		return accessServiceError(c, "delete access template", err)
	}
	h.accessAudit(c, "DELETE", "access_template", idTemplate, nil, nil)
	return sendAccessMutation(c, result)
}

// ----------------------------------------------------------------------------
// A7 — PATCH /koperasi/:idKoperasi/pengelola/:idPengelola/access-template
// ----------------------------------------------------------------------------

func (h *PengelolaAccessHandler) AssignAccessTemplate(c fiber.Ctx) error {
	userID, koperasiID, ok := accessScope(c)
	if !ok {
		return accessScopeError(c)
	}
	idPengelola, err := accessPengelolaParam(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idPengelola harus berupa bilangan positif")
	}
	key, requestHash, err := accessIdempotency(c)
	if err != nil {
		return err
	}
	var req struct {
		IDTemplate *string `json:"id_template"`
	}
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	if req.IDTemplate == nil || strings.TrimSpace(*req.IDTemplate) == "" {
		return response.Fail(c, 400, "VALIDATION_ERROR", "id_template wajib diisi")
	}
	result, err := h.service.AssignTemplate(c.Context(), userID, koperasiID, idPengelola,
		*req.IDTemplate, key, requestHash)
	if err != nil {
		return accessServiceError(c, "assign access template", err)
	}
	h.accessAudit(c, "UPDATE", "pengelola", strconv.Itoa(idPengelola),
		nil, map[string]any{"id_template": *req.IDTemplate})
	return sendAccessMutation(c, result)
}

// ----------------------------------------------------------------------------
// A8 — GET /me/pengelola
// ----------------------------------------------------------------------------

func (h *PengelolaAccessHandler) MyPengelolaContext(c fiber.Ctx) error {
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	koperasiID, err := accessOptionalKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	contextItems, err := h.service.MyPengelolaContext(c.Context(), userID, koperasiID)
	if err != nil {
		return accessServiceError(c, "get pengelola context", err)
	}
	return response.OK(c, contextItems)
}

// MyPermissions — permission efektif pemanggil sebagai pengelola aktif.
func (h *PengelolaAccessHandler) MyPermissions(c fiber.Ctx) error {
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	koperasiID, err := accessOptionalKoperasiID(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	permissions, err := h.service.MyPermissions(c.Context(), userID, koperasiID)
	if err != nil {
		return accessServiceError(c, "list my permissions", err)
	}
	return response.OK(c, fiber.Map{"permissions": permissions})
}

// ----------------------------------------------------------------------------
// Pendukung: daftar pengelola + permission efektif
// ----------------------------------------------------------------------------

func (h *PengelolaAccessHandler) ListPengelolaAccess(c fiber.Ctx) error {
	userID, koperasiID, ok := accessScope(c)
	if !ok {
		return accessScopeError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	filter := services.AccessPengelolaFilter{Page: page, Limit: limit}
	if raw := strings.TrimSpace(c.Query("status")); raw != "" {
		filter.Status = &raw
	}
	if raw := strings.TrimSpace(c.Query("id_template")); raw != "" {
		filter.IDTemplate = &raw
	}
	if raw := strings.TrimSpace(c.Query("q")); raw != "" {
		filter.Query = &raw
	}
	if raw := strings.TrimSpace(c.Query("id_unit_kerja")); raw != "" {
		unitID, convErr := strconv.Atoi(raw)
		if convErr != nil || unitID <= 0 {
			return response.Fail(c, 400, "VALIDATION_ERROR", "id_unit_kerja tidak valid")
		}
		filter.IDUnitKerja = &unitID
	}

	items, total, err := h.service.ListPengelolaAccess(c.Context(), userID, koperasiID, filter)
	if err != nil {
		return accessServiceError(c, "list pengelola access", err)
	}
	return c.JSON(fiber.Map{
		"success": true, "data": items,
		"meta": fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

// PengelolaAccessDetail — permission efektif satu pengelola
// (template ∪ override langsung, menghormati scope unit).
func (h *PengelolaAccessHandler) PengelolaAccessDetail(c fiber.Ctx) error {
	userID, koperasiID, ok := accessScope(c)
	if !ok {
		return accessScopeError(c)
	}
	idPengelola, err := accessPengelolaParam(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idPengelola harus berupa bilangan positif")
	}
	item, err := h.service.PengelolaAccessDetail(c.Context(), userID, koperasiID, idPengelola)
	if err != nil {
		return accessServiceError(c, "get pengelola access detail", err)
	}
	return response.OK(c, item)
}

// SetPengelolaDirectPermissions — replace-all override langsung pada
// `hak_akses_pengelola`. Di luar A1–A8 sehingga Idempotency-Key tidak wajib.
func (h *PengelolaAccessHandler) SetPengelolaDirectPermissions(c fiber.Ctx) error {
	userID, koperasiID, ok := accessScope(c)
	if !ok {
		return accessScopeError(c)
	}
	idPengelola, err := accessPengelolaParam(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idPengelola harus berupa bilangan positif")
	}
	var req struct {
		Permissions []string `json:"permissions"`
		IDUnitKerja *int     `json:"id_unit_kerja"`
	}
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	if req.Permissions == nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "permissions wajib dikirim")
	}
	detail, err := h.service.SetDirectPermissions(c.Context(), userID, koperasiID, idPengelola,
		req.Permissions, req.IDUnitKerja)
	if err != nil {
		return accessServiceError(c, "set pengelola direct permissions", err)
	}
	h.accessAudit(c, "GRANT", "hak_akses_pengelola", strconv.Itoa(idPengelola), nil,
		map[string]any{
			"permissions":   detail.DirectGrants,
			"id_unit_kerja": req.IDUnitKerja,
		})
	return response.OK(c, detail)
}

// CheckPengelolaPermission — pemeriksaan satu kode permission efektif.
func (h *PengelolaAccessHandler) CheckPengelolaPermission(c fiber.Ctx) error {
	userID, koperasiID, ok := accessScope(c)
	if !ok {
		return accessScopeError(c)
	}
	idPengelola, err := accessPengelolaParam(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idPengelola harus berupa bilangan positif")
	}
	kode := strings.TrimSpace(c.Query("permission"))
	if kode == "" {
		kode = strings.TrimSpace(c.Params("kodePermission"))
	}
	if kode == "" {
		return response.Fail(c, 400, "VALIDATION_ERROR", "parameter permission wajib diisi")
	}
	check, err := h.service.CheckPermission(c.Context(), userID, koperasiID, idPengelola, kode)
	if err != nil {
		return accessServiceError(c, "check pengelola permission", err)
	}
	return response.OK(c, check)
}

// ----------------------------------------------------------------------------
// Helper
// ----------------------------------------------------------------------------

func accessScope(c fiber.Ctx) (int, int, bool) {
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

// accessScopeError membedakan "belum login" (401) dari idKoperasi tidak valid
// (400) pada satu helper yang dipakai seluruh endpoint modul ini.
func accessScopeError(c fiber.Ctx) error {
	if _, ok := simpananUserID(c); !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	return response.Fail(c, 400, "VALIDATION_ERROR", "idKoperasi harus berupa bilangan positif")
}

// accessOptionalKoperasiID membaca idKoperasi dari path atau query.
// Endpoint `/me/*` dan katalog global tidak membawa path koperasi.
func accessOptionalKoperasiID(c fiber.Ctx) (*int, error) {
	raw := c.Params("idKoperasi")
	if raw == "" {
		raw = c.Query("id_koperasi")
	}
	if raw == "" {
		return nil, nil
	}
	id, err := strconv.Atoi(raw)
	if err != nil || id <= 0 {
		return nil, fmt.Errorf("idKoperasi harus berupa bilangan positif")
	}
	return &id, nil
}

func accessPengelolaParam(c fiber.Ctx) (int, error) {
	raw := c.Params("idPengelola")
	if raw == "" {
		raw = c.Params("id")
	}
	id, err := strconv.Atoi(raw)
	if err != nil || id <= 0 {
		return 0, errors.New("invalid id")
	}
	return id, nil
}

// accessIdempotency mengambil dan memvalidasi header Idempotency-Key.
// Mengembalikan err non-nil (respons error sudah dikirim) bila key tidak
// memenuhi kontrak bersama services.IdempotencyService.
func accessIdempotency(c fiber.Ctx) (string, string, error) {
	key := c.Get("Idempotency-Key")
	if key == "" {
		return "", "", response.Fail(c, 400, "IDEMPOTENCY_KEY_INVALID",
			"header Idempotency-Key wajib diisi")
	}
	if !services.ValidIdempotencyKey(key) {
		return "", "", response.Fail(c, 400, "IDEMPOTENCY_KEY_INVALID",
			"Idempotency-Key harus memiliki panjang 8 sampai 255 karakter dengan format yang didukung")
	}
	return key, services.HashIdempotentRequest(c.Body()), nil
}

// accessBodyHasKey mendeteksi apakah sebuah field dikirim eksplisit
// (termasuk `null`) sehingga "kosongkan" bisa dibedakan dari "tidak diubah".
func accessBodyHasKey(c fiber.Ctx, field string) bool {
	if len(c.Body()) == 0 {
		return false
	}
	var probe map[string]any
	if err := c.Bind().Body(&probe); err != nil {
		return false
	}
	_, exists := probe[field]
	return exists
}

// sendAccessMutation mengirim hasil mutasi idempoten apa adanya, termasuk
// menandai replay lewat header `Idempotent-Replayed`.
func sendAccessMutation(c fiber.Ctx, result *services.AccessMutationResult) error {
	if result == nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada modul akses pengelola")
	}
	if result.Replayed {
		c.Set("Idempotent-Replayed", "true")
	}
	if result.StatusCode <= 0 {
		result.StatusCode = 200
	}
	return c.Status(result.StatusCode).Send(result.Body)
}

// accessTemplateIDFromBody mengambil id_template dari envelope respons mutasi.
func accessTemplateIDFromBody(body []byte) string {
	var envelope struct {
		Data struct {
			IDTemplate string `json:"id_template"`
		} `json:"data"`
	}
	if err := json.Unmarshal(body, &envelope); err != nil {
		return ""
	}
	return envelope.Data.IDTemplate
}

func (h *PengelolaAccessHandler) accessAudit(
	c fiber.Ctx, aksi, entitas, idEntitas string, before, after any,
) {
	if h.audit == nil {
		return
	}
	var userID *int
	if id, ok := simpananUserID(c); ok {
		userID = &id
	}
	h.audit.Log(c.Context(), services.AuditLogInput{
		UserID:    userID,
		Aksi:      aksi,
		Entitas:   entitas,
		IDEntitas: idEntitas,
		DataLama:  before,
		DataBaru:  after,
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})
}

// accessServiceError menerjemahkan error modul ke kode kontrak docs/api/11.
func accessServiceError(c fiber.Ctx, operation string, err error) error {
	var opErr *services.AccessOperationError
	if errors.As(err, &opErr) {
		if opErr.Details != nil {
			return response.FailWithDetails(c, opErr.HTTPStatus, opErr.Code, opErr.Message, opErr.Details)
		}
		return response.Fail(c, opErr.HTTPStatus, opErr.Code, opErr.Message)
	}
	switch {
	case errors.Is(err, services.ErrAccessTemplateNotFound):
		return response.Fail(c, 404, "ACCESS_TEMPLATE_NOT_FOUND", "template hak akses tidak ditemukan")
	case errors.Is(err, services.ErrAccessTemplateImmutable):
		return response.Fail(c, 403, "SYSTEM_TEMPLATE_IMMUTABLE",
			"template sistem tidak dapat diubah atau dihapus")
	case errors.Is(err, services.ErrAccessTemplateInUse):
		return response.Fail(c, 409, "TEMPLATE_IN_USE", "template masih dipakai pengelola")
	case errors.Is(err, services.ErrAccessPengelolaNotFound):
		return response.Fail(c, 404, "PENGELOLA_NOT_FOUND", "pengelola tidak ditemukan")
	case errors.Is(err, services.ErrAccessPengelolaInactive):
		return response.Fail(c, 409, "PENGELOLA_NONAKTIF", "pengelola tidak berstatus aktif")
	case errors.Is(err, services.ErrAccessInvalidInput),
		errors.Is(err, services.ErrAccessTemplateDuplicate):
		return response.Fail(c, 400, "VALIDATION_ERROR", "data yang dikirim tidak valid")
	case errors.Is(err, services.ErrAccessForbidden),
		errors.Is(err, services.ErrScopeForbidden):
		return response.Fail(c, 403, "FORBIDDEN", "tidak memiliki hak akses pada koperasi ini")
	case errors.Is(err, services.ErrScopeNotFound):
		return response.Fail(c, 404, "NOT_FOUND", "koperasi tidak ditemukan")
	case errors.Is(err, services.ErrIdempotencyMissing),
		errors.Is(err, services.ErrIdempotencyInvalid):
		return response.Fail(c, 400, "IDEMPOTENCY_KEY_INVALID", "header Idempotency-Key tidak valid")
	case errors.Is(err, services.ErrIdempotencyReused):
		return response.Fail(c, 422, "IDEMPOTENCY_KEY_REUSED",
			"Idempotency-Key sudah digunakan untuk request berbeda")
	case errors.Is(err, services.ErrIdempotencyInProgress):
		c.Set("Retry-After", "2")
		return response.Fail(c, 409, "REQUEST_IN_PROGRESS",
			"request dengan Idempotency-Key ini masih diproses")
	}
	log.Printf("[AKSES PENGELOLA] %s failed: %v", operation, err)
	return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada modul akses pengelola")
}
