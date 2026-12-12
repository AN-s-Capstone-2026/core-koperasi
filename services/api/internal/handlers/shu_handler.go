package handlers

import (
	"errors"
	"log"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// ShuHandler — endpoint informasi dasar SHU
// (docs/api/10-shu-information-endpoints.md).
//
// Seluruh endpoint read-only dan ber-scope koperasi; otorisasi ditegakkan di
// ShuService melalui ScopeService, bukan di handler.
type ShuHandler struct {
	service *services.ShuService
	audit   *services.AuditService
}

func NewShuHandler(service *services.ShuService, audit *services.AuditService) *ShuHandler {
	return &ShuHandler{service: service, audit: audit}
}

// ----------------------------------------------------------------------------
// GET /koperasi/:idKoperasi/shu/informasi/ringkasan
// ----------------------------------------------------------------------------

func (h *ShuHandler) Ringkasan(c fiber.Ctx) error {
	userID, koperasiID, ok := shuScope(c)
	if !ok {
		return shuAuthError(c)
	}
	periode := shuPeriodeInput(c)
	result, err := h.service.Ringkasan(c.Context(), userID, koperasiID, periode)
	if err != nil {
		return shuServiceError(c, "shu ringkasan", err)
	}
	h.logView(c, userID, koperasiID, "shu_ringkasan", "",
		map[string]any{"periode": result.ShuPeriode, "versi": result.VersiPerhitungan})
	return response.OK(c, result)
}

// ----------------------------------------------------------------------------
// GET /koperasi/:idKoperasi/shu/informasi/unit-usaha
// ----------------------------------------------------------------------------

func (h *ShuHandler) UnitUsaha(c fiber.Ctx) error {
	userID, koperasiID, ok := shuScope(c)
	if !ok {
		return shuAuthError(c)
	}
	periode := shuPeriodeInput(c)
	items, err := h.service.UnitUsaha(c.Context(), userID, koperasiID, periode)
	if err != nil {
		return shuServiceError(c, "shu unit usaha", err)
	}
	// Daftar unit tidak terpaginasikan pada kontrak, tetapi tetap mengirim
	// meta agar konsisten dengan daftar lain pada klien.
	h.logView(c, userID, koperasiID, "shu_unit_usaha", "",
		map[string]any{"periode": periode, "jumlah_unit": len(items)})
	return c.JSON(fiber.Map{
		"success": true, "data": items,
		"meta": fiber.Map{"page": 1, "limit": len(items), "total": len(items)},
	})
}

// ----------------------------------------------------------------------------
// GET /koperasi/:idKoperasi/shu/informasi/anggota
// ----------------------------------------------------------------------------

func (h *ShuHandler) Anggota(c fiber.Ctx) error {
	userID, koperasiID, ok := shuScope(c)
	if !ok {
		return shuAuthError(c)
	}
	periode := shuPeriodeInput(c)
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	filter := services.ShuFilterInput{
		Query: strings.TrimSpace(c.Query("q")),
		Urut:  c.Query("urut"),
		Arah:  c.Query("arah"),
		Page:  page,
		Limit: limit,
	}
	items, total, normalized, err := h.service.Anggota(
		c.Context(), userID, koperasiID, periode, filter)
	if err != nil {
		return shuServiceError(c, "shu anggota", err)
	}
	h.logView(c, userID, koperasiID, "shu_anggota", "",
		map[string]any{"periode": periode, "urut": normalized.Urut, "arah": normalized.Arah})
	return c.JSON(fiber.Map{
		"success": true, "data": items,
		"meta": fiber.Map{"page": normalized.Page, "limit": normalized.Limit, "total": total},
	})
}

// ----------------------------------------------------------------------------
// GET /koperasi/:idKoperasi/shu/informasi/anggota/:idAnggota
// ----------------------------------------------------------------------------

func (h *ShuHandler) DetailAnggota(c fiber.Ctx) error {
	userID, koperasiID, ok := shuScope(c)
	if !ok {
		return shuAuthError(c)
	}
	idAnggota, err := strconv.Atoi(c.Params("idAnggota"))
	if err != nil || idAnggota <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idAnggota harus berupa bilangan positif")
	}
	periode := shuPeriodeInput(c)
	result, err := h.service.DetailAnggota(c.Context(), userID, koperasiID, idAnggota, periode)
	if err != nil {
		return shuServiceError(c, "shu detail anggota", err)
	}
	h.logView(c, userID, koperasiID, "shu_detail_anggota",
		strconv.Itoa(idAnggota), map[string]any{"periode": periode})
	return response.OK(c, result)
}

// ----------------------------------------------------------------------------
// Helper
// ----------------------------------------------------------------------------

// shuScope mengambil userID dari sesi dan idKoperasi dari path.
func shuScope(c fiber.Ctx) (int, int, bool) {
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

func shuAuthError(c fiber.Ctx) error {
	if _, ok := simpananUserID(c); !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	return response.Fail(c, 400, "VALIDATION_ERROR", "idKoperasi harus berupa bilangan positif")
}

// shuPeriodeInput membaca `tanggal_mulai` & `tanggal_selesai` dari query.
// Validasi format/urutan dilakukan service agar aturannya satu sumber.
func shuPeriodeInput(c fiber.Ctx) services.ShuPeriodeInput {
	return services.ShuPeriodeInput{
		TanggalMulai:   strings.TrimSpace(c.Query("tanggal_mulai")),
		TanggalSelesai: strings.TrimSpace(c.Query("tanggal_selesai")),
	}
}

// shuServiceError memetakan error service ke kontrak kode HTTP.
func shuServiceError(c fiber.Ctx, operation string, err error) error {
	switch {
	case errors.Is(err, services.ErrShuInvalidInput):
		return response.Fail(c, 400, "VALIDATION_ERROR",
			"periode atau filter SHU tidak valid")
	case errors.Is(err, services.ErrShuForbidden),
		errors.Is(err, services.ErrScopeForbidden):
		return response.Fail(c, 403, "FORBIDDEN",
			"tidak memiliki hak akses informasi SHU pada koperasi ini")
	case errors.Is(err, services.ErrShuNotFound),
		errors.Is(err, services.ErrScopeNotFound):
		return response.Fail(c, 404, "NOT_FOUND", "data tidak ditemukan")
	}
	log.Printf("[SHU] %s failed: %v", operation, err)
	return response.Fail(c, 500, "INTERNAL_ERROR",
		"terjadi kesalahan pada modul informasi SHU")
}

// logView mencatat akses baca agregat SHU. Nil-safe terhadap audit nil.
func (h *ShuHandler) logView(
	c fiber.Ctx, userID, koperasiID int, entitas, idEntitas string, detail any,
) {
	if h.audit == nil {
		return
	}
	user := userID
	h.audit.Log(c.Context(), services.AuditLogInput{
		UserID:     &user,
		Aksi:       "VIEW",
		Entitas:    entitas,
		IDEntitas:  idEntitas,
		DataBaru:   map[string]any{"id_koperasi": koperasiID, "detail": detail},
		IP:         c.IP(),
		UserAgent:  c.Get("User-Agent"),
		Status:     "Sukses",
		Keterangan: "baca informasi dasar SHU",
	})
}
