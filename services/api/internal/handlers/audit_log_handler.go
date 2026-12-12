package handlers

import (
	"errors"
	"strconv"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/pkg/response"
)

type AuditLogHandler struct {
	repo *repositories.AuditLogRepository
}

func NewAuditLogHandler(repo *repositories.AuditLogRepository) *AuditLogHandler {
	return &AuditLogHandler{repo: repo}
}

// ============================================================
// T-930: GET /audit-log
// ============================================================

func (h *AuditLogHandler) List(c fiber.Ctx) error {
	idUser := 0
	if s := c.Query("id_user", ""); s != "" {
		if v, err := strconv.Atoi(s); err == nil && v > 0 {
			idUser = v
		}
	}

	page := 1
	limit := 50
	if s := c.Query("page", ""); s != "" {
		if v, err := strconv.Atoi(s); err == nil && v > 0 {
			page = v
		}
	}
	if s := c.Query("limit", ""); s != "" {
		if v, err := strconv.Atoi(s); err == nil && v > 0 {
			limit = v
			if limit > 100 {
				limit = 100
			}
		}
	}

	items, total, err := h.repo.List(c.Context(), repositories.ListAuditLogFilter{
		IDUser:        idUser,
		Entitas:       c.Query("entitas", ""),
		Aksi:          c.Query("aksi", ""),
		TanggalDari:   c.Query("tanggal_dari", ""),
		TanggalSampai: c.Query("tanggal_sampai", ""),
		Page:          page,
		Limit:         limit,
	})
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	return c.JSON(fiber.Map{
		"success": true,
		"data":    items,
		"meta": fiber.Map{
			"page":  page,
			"limit": limit,
			"total": total,
		},
	})
}

// ============================================================
// T-931: GET /audit-log/:id
// ============================================================

func (h *AuditLogHandler) Get(c fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "INVALID_ID", "id tidak valid")
	}

	data, err := h.repo.FindByID(c.Context(), id)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "audit log tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, data)
}
