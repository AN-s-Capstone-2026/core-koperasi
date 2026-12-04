package handlers

import (
	"errors"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// NotifikasiHandler — jalur baca notifikasi in-app milik sesi.
//
// Assumption A3 pada spec: kontrak RAT mewajibkan consumer menulis notifikasi
// in-app untuk anggota, sehingga dibutuhkan read path yang terautentikasi dan
// terisolasi per tenant. Path dipilih di bawah `/me` karena penerima selalu
// ditentukan sesi, bukan parameter request.
type NotifikasiHandler struct {
	service *services.NotifikasiService
}

func NewNotifikasiHandler(service *services.NotifikasiService) *NotifikasiHandler {
	return &NotifikasiHandler{service: service}
}

// List — GET /me/notifikasi?koperasi=&belum_dibaca=&page=&limit=
func (h *NotifikasiHandler) List(c fiber.Ctx) error {
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "sesi tidak valid")
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	koperasiID, err := optionalKoperasiFilter(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	hanyaBelumDibaca := c.Query("belum_dibaca") == "true" || c.Query("belum_dibaca") == "1"

	items, total, err := h.service.List(c.Context(), userID, koperasiID, hanyaBelumDibaca, page, limit)
	if err != nil {
		return notifikasiError(c, "list notifikasi", err)
	}
	return c.JSON(fiber.Map{
		"success": true, "data": items,
		"meta": fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

// JumlahBelumDibaca — GET /me/notifikasi/jumlah
func (h *NotifikasiHandler) JumlahBelumDibaca(c fiber.Ctx) error {
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "sesi tidak valid")
	}
	koperasiID, err := optionalKoperasiFilter(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	total, err := h.service.CountBelumDibaca(c.Context(), userID, koperasiID)
	if err != nil {
		return notifikasiError(c, "count notifikasi", err)
	}
	return response.OK(c, fiber.Map{"belum_dibaca": total})
}

// TandaiDibaca — PATCH /me/notifikasi/:idNotifikasi/dibaca
func (h *NotifikasiHandler) TandaiDibaca(c fiber.Ctx) error {
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "sesi tidak valid")
	}
	id, err := strconv.Atoi(c.Params("idNotifikasi"))
	if err != nil || id <= 0 {
		return response.Fail(c, 404, "NOTIFIKASI_NOT_FOUND", "notifikasi tidak ditemukan")
	}
	if err := h.service.MarkDibaca(c.Context(), userID, id); err != nil {
		return notifikasiError(c, "mark notifikasi dibaca", err)
	}
	return response.Message(c, 200, "Notifikasi ditandai sudah dibaca")
}

// TandaiSemuaDibaca — POST /me/notifikasi/dibaca-semua
func (h *NotifikasiHandler) TandaiSemuaDibaca(c fiber.Ctx) error {
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "sesi tidak valid")
	}
	koperasiID, err := optionalKoperasiFilter(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	jumlah, err := h.service.MarkSemuaDibaca(c.Context(), userID, koperasiID)
	if err != nil {
		return notifikasiError(c, "mark semua notifikasi dibaca", err)
	}
	return response.OK(c, fiber.Map{"ditandai": jumlah})
}

// optionalKoperasiFilter membaca ?koperasi= bila dikirim.
func optionalKoperasiFilter(c fiber.Ctx) (*int, error) {
	raw := strings.TrimSpace(c.Query("koperasi"))
	if raw == "" {
		return nil, nil
	}
	value, err := strconv.Atoi(raw)
	if err != nil || value <= 0 {
		return nil, errors.New("koperasi harus berupa bilangan positif")
	}
	return &value, nil
}

func notifikasiError(c fiber.Ctx, operation string, err error) error {
	if errors.Is(err, services.ErrNotifikasiNotFound) {
		return response.Fail(c, 404, "NOTIFIKASI_NOT_FOUND", "notifikasi tidak ditemukan")
	}
	_ = operation
	return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memproses notifikasi")
}
