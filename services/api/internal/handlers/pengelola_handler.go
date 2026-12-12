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

type PengelolaHandler struct {
	service  *services.PengelolaService
	auditSvc *services.AuditService
}

func NewPengelolaHandler(service *services.PengelolaService, auditSvc *services.AuditService) *PengelolaHandler {
	return &PengelolaHandler{service: service, auditSvc: auditSvc}
}

func (h *PengelolaHandler) List(c fiber.Ctx) error {
	page, limit := 1, 20
	var err error
	if raw := c.Query("page"); raw != "" {
		page, err = strconv.Atoi(raw)
		if err != nil || page < 1 {
			return response.Fail(c, 400, "INVALID_PAGE", "page tidak valid")
		}
	}
	if raw := c.Query("limit"); raw != "" {
		limit, err = strconv.Atoi(raw)
		if err != nil || limit < 1 || limit > 100 {
			return response.Fail(c, 400, "INVALID_LIMIT", "limit harus antara 1 dan 100")
		}
	}
	var status *string
	if raw := strings.TrimSpace(c.Query("status")); raw != "" {
		status = &raw
	}
	var unitID *int
	if raw := c.Query("id_unit_kerja"); raw != "" {
		parsed, parseErr := strconv.Atoi(raw)
		if parseErr != nil || parsed <= 0 {
			return response.Fail(c, 400, "INVALID_UNIT", "id_unit_kerja tidak valid")
		}
		unitID = &parsed
	}
	items, total, err := h.service.List(c.Context(), status, unitID, page, limit)
	if err != nil {
		return h.fail(c, err)
	}
	return c.Status(fiber.StatusOK).JSON(fiber.Map{
		"success": true,
		"data":    items,
		"meta":    fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

func (h *PengelolaHandler) Get(c fiber.Ctx) error {
	id, err := pengelolaIDParam(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id_karyawan tidak valid")
	}
	detail, err := h.service.Get(c.Context(), id)
	if err != nil {
		return h.fail(c, err)
	}
	return response.OK(c, detail)
}

type CreatePengelolaRequest struct {
	IDIndividu        int    `json:"id_individu"`
	NIP               string `json:"nip"`
	PosisiFungsional  string `json:"posisi_fungsional"`
	IDUnitKerja       *int   `json:"id_unit_kerja"`
	TanggalMasukKerja string `json:"tanggal_masuk_kerja"`
}

func (h *PengelolaHandler) Create(c fiber.Ctx) error {
	actorID, ok := pengelolaActorID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "autentikasi diperlukan")
	}
	var req CreatePengelolaRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	detail, err := h.service.Create(c.Context(), actorID, services.PengelolaCreateInput{
		IDIndividu: req.IDIndividu, NIP: req.NIP, PosisiFungsional: req.PosisiFungsional,
		IDUnitKerja: req.IDUnitKerja, TanggalMasukKerja: req.TanggalMasukKerja,
	})
	if err != nil {
		if detail != nil {
			h.audit(c, actorID, "CREATE", detail.ID, nil, pengelolaAuditData(detail))
		}
		return h.fail(c, err)
	}
	h.audit(c, actorID, "CREATE", detail.ID, nil, pengelolaAuditData(detail))
	return response.Created(c, detail)
}

type UpdatePengelolaRequest struct {
	PosisiFungsional *string         `json:"posisi_fungsional"`
	IDUnitKerja      json.RawMessage `json:"id_unit_kerja"`
	Status           *string         `json:"status"`
}

func (h *PengelolaHandler) Update(c fiber.Ctx) error {
	actorID, ok := pengelolaActorID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "autentikasi diperlukan")
	}
	id, err := pengelolaIDParam(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id_karyawan tidak valid")
	}
	var req UpdatePengelolaRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	var unitID *int
	setUnit := len(req.IDUnitKerja) > 0
	if setUnit && string(req.IDUnitKerja) != "null" {
		var idUnit int
		if err := json.Unmarshal(req.IDUnitKerja, &idUnit); err != nil || idUnit <= 0 {
			return response.Fail(c, 400, "INVALID_INPUT", "id_unit_kerja harus berupa bilangan positif atau null")
		}
		unitID = &idUnit
	}
	result, err := h.service.Update(c.Context(), id, services.PengelolaUpdateInput{
		IDUnitKerja: unitID, SetUnit: setUnit, PosisiFungsional: req.PosisiFungsional, Status: req.Status,
	})
	if err != nil {
		if result != nil {
			h.audit(c, actorID, "UPDATE", id, pengelolaAuditData(result.Before), pengelolaAuditData(result.After))
		}
		return h.fail(c, err)
	}
	h.audit(c, actorID, "UPDATE", id, pengelolaAuditData(result.Before), pengelolaAuditData(result.After))
	return response.OK(c, result.After)
}

func (h *PengelolaHandler) Delete(c fiber.Ctx) error {
	return h.Resign(c)
}

func (h *PengelolaHandler) Resign(c fiber.Ctx) error {
	actorID, ok := pengelolaActorID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "autentikasi diperlukan")
	}
	id, err := pengelolaIDParam(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id_karyawan tidak valid")
	}
	result, err := h.service.Resign(c.Context(), actorID, id)
	if err != nil {
		if result != nil {
			h.audit(c, actorID, "DELETE", id, pengelolaAuditData(result.Before), pengelolaAuditData(result.After))
		}
		return h.fail(c, err)
	}
	h.audit(c, actorID, "DELETE", id, pengelolaAuditData(result.Before), pengelolaAuditData(result.After))
	return response.OK(c, result.After)
}

func pengelolaIDParam(c fiber.Ctx) (int, error) {
	raw := c.Params("id")
	if raw == "" {
		raw = c.Params("id_karyawan")
	}
	id, err := strconv.Atoi(raw)
	if err != nil || id <= 0 {
		return 0, errors.New("invalid id")
	}
	return id, nil
}

func pengelolaActorID(c fiber.Ctx) (int, bool) {
	id, ok := c.Locals("user_id").(int)
	return id, ok && id > 0
}

func (h *PengelolaHandler) audit(c fiber.Ctx, actorID int, action string, id int, before, after any) {
	if h.auditSvc == nil {
		return
	}
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &actorID,
		Aksi:      action,
		Entitas:   "pengelola",
		IDEntitas: fmt.Sprintf("%d", id),
		DataLama:  before,
		DataBaru:  after,
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})
}

func (h *PengelolaHandler) fail(c fiber.Ctx, err error) error {
	switch {
	case errors.Is(err, services.ErrPengelolaInvalidInput), errors.Is(err, services.ErrPengelolaInvalidStatus):
		return response.Fail(c, 400, "INVALID_INPUT", err.Error())
	case errors.Is(err, services.ErrPengelolaIndividu):
		return response.Fail(c, 404, "INDIVIDU_NOT_FOUND", "individu tidak ditemukan")
	case errors.Is(err, services.ErrPengelolaUnit):
		return response.Fail(c, 404, "UNIT_NOT_FOUND", "unit kerja aktif tidak ditemukan")
	case errors.Is(err, services.ErrPengelolaNotFound), errors.Is(err, services.ErrPengelolaKoperasi):
		return response.Fail(c, 404, "NOT_FOUND", "pengelola tidak ditemukan")
	case errors.Is(err, services.ErrPengelolaExists):
		return response.Fail(c, 409, "PENGELOLA_EXISTS", "individu sudah menjadi pengelola")
	case errors.Is(err, services.ErrPengelolaNIPDuplicate):
		return response.Fail(c, 409, "NIP_DUPLICATE", "NIP sudah digunakan")
	case errors.Is(err, services.ErrPengelolaResigned):
		return response.Fail(c, 409, "INVALID_STATUS", "pengelola sudah berhenti")
	case errors.Is(err, repositories.ErrNotFound):
		return response.Fail(c, 404, "NOT_FOUND", "data tidak ditemukan")
	default:
		log.Printf("[PENGELOLA] request failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
}

func pengelolaAuditData(detail *models.PengelolaDetail) any {
	if detail == nil {
		return nil
	}
	return map[string]any{
		"id_karyawan": detail.ID, "id_individu": detail.IDIndividu,
		"nip": detail.NIP, "posisi_fungsional": detail.PosisiFungsional,
		"id_unit_kerja": detail.IDUnitKerja, "status": detail.Status,
		"tanggal_masuk_kerja":  detail.TanggalMasukKerja,
		"tanggal_keluar_kerja": detail.TanggalKeluarKerja,
	}
}
