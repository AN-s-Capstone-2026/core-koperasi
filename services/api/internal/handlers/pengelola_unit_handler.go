package handlers

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/models"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// PengelolaUnitHandler — penugasan Pengelola ke unit usaha
// (docs/api/07-unit-usaha-endpoints.md #6–#8, docs/api/07-usulan-pengelola.md
// #1–#3).
//
// Handler hanya memvalidasi bentuk request; otorisasi (permission + tenant)
// ditegakkan service sehingga idKoperasi/idPengelola di path tidak pernah
// menjadi bukti kewenangan.
type PengelolaUnitHandler struct {
	service *services.PengelolaUnitService
}

func NewPengelolaUnitHandler(service *services.PengelolaUnitService) *PengelolaUnitHandler {
	return &PengelolaUnitHandler{service: service}
}

// List — GET /koperasi/:idKoperasi/pengelola.
func (h *PengelolaUnitHandler) List(c fiber.Ctx) error {
	userID, koperasiID, ok := retailKoperasiScope(c)
	if !ok {
		return retailAuthError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	idUnit, err := services.BukuKasParseID(c.Query("id_unit_usaha"))
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "id_unit_usaha tidak valid")
	}
	idIndividu, err := services.BukuKasParseID(c.Query("id_individu"))
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "id_individu tidak valid")
	}
	items, total, serr := h.service.List(c.Context(), userID, koperasiID,
		retailQuery(c, "q"), retailQuery(c, "status"), idUnit,
		c.Query("tanpa_unit") == "true", idIndividu, page, limit)
	if serr != nil {
		return pengelolaUnitServiceError(c, serr)
	}
	return retailList(c, items, page, limit, total)
}

// Detail — GET /koperasi/:idKoperasi/pengelola/:idPengelola.
//
// Endpoint ini bukan tambahan kontrak; dipakai UI penugasan untuk memuat satu
// pengelola setelah PATCH tanpa harus mengambil seluruh daftar.
func (h *PengelolaUnitHandler) Detail(c fiber.Ctx) error {
	userID, koperasiID, ok := retailKoperasiScope(c)
	if !ok {
		return retailAuthError(c)
	}
	idPengelola, err := retailParamID(c, "idPengelola")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	item, serr := h.service.ListDetail(c.Context(), userID, koperasiID, idPengelola)
	if serr != nil {
		return pengelolaUnitServiceError(c, serr)
	}
	return response.OK(c, item)
}

// Update — PATCH /koperasi/:idKoperasi/pengelola/:idPengelola.
//
// `id_unit_usaha: null` melepas penugasan; field yang tidak dikirim tidak
// mengubah unit. `id_template` opsional; keduanya ditulis atomik.
func (h *PengelolaUnitHandler) Update(c fiber.Ctx) error {
	userID, koperasiID, ok := retailKoperasiScope(c)
	if !ok {
		return retailAuthError(c)
	}
	idPengelola, err := retailParamID(c, "idPengelola")
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	patch, err := decodePengelolaUnitPatch(c.Body())
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	// `role_unit` bukan input otoritatif: nilai body diabaikan secara eksplisit.
	item, serr := h.service.UpdatePenugasan(c.Context(), userID, koperasiID, idPengelola, patch)
	if serr != nil {
		return pengelolaUnitServiceError(c, serr)
	}
	return response.OK(c, item)
}

// Create — POST /koperasi/:idKoperasi/pengelola.
func (h *PengelolaUnitHandler) Create(c fiber.Ctx) error {
	userID, koperasiID, ok := retailKoperasiScope(c)
	if !ok {
		return retailAuthError(c)
	}
	var req models.PengelolaCreate
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	item, serr := h.service.Create(c.Context(), userID, koperasiID, req)
	if serr != nil {
		return pengelolaUnitServiceError(c, serr)
	}
	return response.Created(c, item)
}

// CreateAnggota — POST /koperasi/:idKoperasi/anggota (07-usulan-pengelola #3).
func (h *PengelolaUnitHandler) CreateAnggota(c fiber.Ctx) error {
	userID, koperasiID, ok := retailKoperasiScope(c)
	if !ok {
		return retailAuthError(c)
	}
	var req models.AnggotaCreate
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	item, serr := h.service.CreateAnggota(c.Context(), userID, koperasiID, req)
	if serr != nil {
		return pengelolaUnitServiceError(c, serr)
	}
	return response.Created(c, item)
}

// ----------------------------------------------------------------------------
// Helper
// ----------------------------------------------------------------------------

// decodePengelolaUnitPatch membedakan `id_unit_usaha` tidak dikirim (GantiUnit
// false) dari dikirim null (GantiUnit true, IDUnitUsaha nil — melepas unit).
func decodePengelolaUnitPatch(body []byte) (models.PengelolaUnitPatch, error) {
	var patch models.PengelolaUnitPatch
	if len(body) == 0 {
		return patch, errors.New("body request wajib diisi")
	}
	var probe struct {
		IDUnitUsaha json.RawMessage `json:"id_unit_usaha"`
		IDUnitKerja json.RawMessage `json:"id_unit_kerja"`
		IDTemplate  *string         `json:"id_template"`
	}
	if err := json.Unmarshal(body, &probe); err != nil {
		return patch, errors.New("format request tidak valid")
	}
	// `id_unit_kerja` diterima sebagai alias `id_unit_usaha` (doc 07 §F).
	rawUnit := probe.IDUnitUsaha
	if rawUnit == nil {
		rawUnit = probe.IDUnitKerja
	}
	if rawUnit != nil {
		patch.GantiUnit = true
		trimmed := strings.TrimSpace(string(rawUnit))
		if trimmed != "null" {
			var id int
			if err := json.Unmarshal(rawUnit, &id); err != nil || id <= 0 {
				return patch, errors.New("id_unit_usaha harus berupa bilangan positif atau null")
			}
			patch.IDUnitUsaha = &id
		}
	}
	if probe.IDTemplate != nil {
		patch.IDTemplate = probe.IDTemplate
	}
	if !patch.GantiUnit && probe.IDTemplate == nil {
		return patch, errors.New("tidak ada perubahan yang dikirim")
	}
	return patch, nil
}

func pengelolaUnitServiceError(c fiber.Ctx, err error) error {
	switch {
	case errors.Is(err, services.ErrPengelolaUnitForbidden):
		return response.Fail(c, 403, "FORBIDDEN", "Anda tidak berwenang mengelola pengelola pada koperasi ini.")
	case errors.Is(err, services.ErrPengelolaUnitNotFound):
		return response.Fail(c, 404, "PENGELOLA_NOT_FOUND", "pengelola tidak ditemukan")
	case errors.Is(err, services.ErrPengelolaUnitInactive):
		return response.Fail(c, 409, "PENGELOLA_NONAKTIF", "pengelola tidak aktif sehingga tidak dapat diubah")
	case errors.Is(err, services.ErrPengelolaUnitUnitNotFound):
		return response.Fail(c, 404, "UNIT_USAHA_NOT_FOUND", "unit usaha tidak ditemukan")
	case errors.Is(err, services.ErrPengelolaUnitUnitInactive):
		return response.Fail(c, 409, "UNIT_USAHA_NONAKTIF", "unit usaha tidak aktif")
	case errors.Is(err, services.ErrPengelolaUnitIndividuMissing):
		return response.Fail(c, 404, "INDIVIDU_NOT_FOUND", "individu tidak ditemukan")
	case errors.Is(err, services.ErrPengelolaUnitExists):
		return response.Fail(c, 409, "PENGELOLA_EXISTS", "individu sudah terdaftar sebagai pengelola")
	case errors.Is(err, services.ErrPengelolaUnitNIPDuplicate):
		return response.Fail(c, 409, "NIP_DUPLICATE", "NIP sudah dipakai pengelola lain")
	case errors.Is(err, services.ErrPengelolaUnitAnggotaExists):
		return response.Fail(c, 409, "ANGGOTA_EXISTS", "individu sudah menjadi anggota koperasi")
	case errors.Is(err, services.ErrPengelolaUnitJenisMissing):
		return response.Fail(c, 404, "JENIS_ANGGOTA_NOT_FOUND", "jenis anggota tidak ditemukan")
	case errors.Is(err, services.ErrPengelolaUnitTemplateInvalid):
		return response.Fail(c, 404, "ACCESS_TEMPLATE_NOT_FOUND",
			"template hak akses tidak ditemukan pada koperasi ini")
	case errors.Is(err, services.ErrPengelolaUnitInvalidInput):
		return response.Fail(c, 400, "VALIDATION_ERROR",
			strings.TrimPrefix(err.Error(), services.ErrPengelolaUnitInvalidInput.Error()+": "))
	default:
		fmt.Println("[PENGELOLA_UNIT] unexpected error:", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada modul penugasan pengelola")
	}
}
