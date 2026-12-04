package handlers

import (
	"errors"
	"log"
	"strings"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/models"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

type PengunduranDiriHandler struct {
	service  *services.PengunduranDiriService
	auditSvc *services.AuditService
}

func NewPengunduranDiriHandler(
	service *services.PengunduranDiriService,
	auditSvc *services.AuditService,
) *PengunduranDiriHandler {
	return &PengunduranDiriHandler{
		service:  service,
		auditSvc: auditSvc,
	}
}

func (h *PengunduranDiriHandler) MeContext(c fiber.Ctx) error {
	userID, ok := pengunduranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}

	ctxData, err := h.service.MeContext(c.Context(), userID)
	if err != nil {
		return handlePengunduranError(c, "me context", err)
	}
	return response.OK(c, ctxData)
}

func (h *PengunduranDiriHandler) MeSubmit(c fiber.Ctx) error {
	userID, ok := pengunduranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}

	var req models.SubmitPengunduranDiriRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}

	item, err := h.service.Submit(c.Context(), userID, req)
	if err != nil {
		return handlePengunduranError(c, "me submit", err)
	}

	h.audit(c, userID, "CREATE", item.IDPengajuan, nil, map[string]any{
		"id_pengajuan":      item.IDPengajuan,
		"id_anggota":        item.IDAnggota,
		"no_anggota":        item.NoAnggota,
		"tanggal_pengajuan": item.TanggalPengajuan,
		"status":            item.Status,
	}, "Pengajuan pengunduran diri anggota dikirim")

	return response.Created(c, item)
}

func (h *PengunduranDiriHandler) MeCancel(c fiber.Ctx) error {
	userID, ok := pengunduranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}

	id := c.Params("id")
	item, err := h.service.Cancel(c.Context(), userID, id)
	if err != nil {
		return handlePengunduranError(c, "me cancel", err)
	}

	h.audit(c, userID, "UPDATE", item.IDPengajuan,
		map[string]any{"status": "Diajukan"},
		map[string]any{"status": item.Status},
		"Anggota membatalkan pengajuan pengunduran diri",
	)
	return response.OK(c, item)
}

func (h *PengunduranDiriHandler) List(c fiber.Ctx) error {
	userID, ok := pengunduranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	var statusFilter, queryFilter *string
	if raw := strings.TrimSpace(c.Query("status")); raw != "" {
		statusFilter = &raw
	}
	if raw := strings.TrimSpace(c.Query("q")); raw != "" {
		queryFilter = &raw
	}

	items, err := h.service.List(c.Context(), userID, statusFilter, queryFilter)
	if err != nil {
		return handlePengunduranError(c, "list", err)
	}
	return response.OK(c, items)
}

func (h *PengunduranDiriHandler) Review(c fiber.Ctx) error {
	userID, ok := pengunduranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}

	item, err := h.service.Review(c.Context(), userID, c.Params("id"))
	if err != nil {
		return handlePengunduranError(c, "review", err)
	}

	h.audit(c, userID, "UPDATE", item.IDPengajuan,
		map[string]any{"status": "Diajukan"},
		map[string]any{"status": item.Status},
		"Pengurus mulai meninjau pengajuan pengunduran diri",
	)
	return response.OK(c, item)
}

func (h *PengunduranDiriHandler) NotifyObligation(c fiber.Ctx) error {
	userID, ok := pengunduranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}

	var req models.KewajibanPengunduranDiriRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}

	item, err := h.service.NotifyObligation(c.Context(), userID, c.Params("id"), req)
	if err != nil {
		return handlePengunduranError(c, "notify obligation", err)
	}

	h.audit(c, userID, "UPDATE", item.IDPengajuan, nil, map[string]any{
		"status":                  item.Status,
		"pemberitahuan_kewajiban": item.PemberitahuanKewajiban,
	}, "Pemberitahuan kewajiban pengunduran diri dikirim")
	return response.OK(c, item)
}

func (h *PengunduranDiriHandler) SettleObligation(c fiber.Ctx) error {
	userID, ok := pengunduranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}

	item, err := h.service.SettleObligation(c.Context(), userID, c.Params("id"))
	if err != nil {
		return handlePengunduranError(c, "settle obligation", err)
	}

	h.audit(c, userID, "UPDATE", item.IDPengajuan, nil, map[string]any{
		"status":                  item.Status,
		"total_seluruh_kewajiban": 0,
	}, "Pelunasan kewajiban anggota pada proses pengunduran diri dicatat")
	return response.OK(c, item)
}

func (h *PengunduranDiriHandler) EndPositions(c fiber.Ctx) error {
	userID, ok := pengunduranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}

	item, err := h.service.EndPositions(c.Context(), userID, c.Params("id"))
	if err != nil {
		return handlePengunduranError(c, "end positions", err)
	}

	h.audit(c, userID, "UPDATE", item.IDPengajuan, nil, map[string]any{
		"status":        item.Status,
		"jabatan_aktif": []string{},
	}, "Jabatan aktif anggota diakhiri sebelum persetujuan pengunduran diri")
	return response.OK(c, item)
}

func (h *PengunduranDiriHandler) CreateSettlement(c fiber.Ctx) error {
	userID, ok := pengunduranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}

	var req models.BeritaAcaraPengunduranDiriRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}

	item, err := h.service.CreateSettlement(c.Context(), userID, c.Params("id"), req)
	if err != nil {
		return handlePengunduranError(c, "create settlement", err)
	}

	h.audit(c, userID, "UPDATE", item.IDPengajuan, nil, map[string]any{
		"berita_acara_dibuat": item.BeritaAcaraDibuat,
		"penyelesaian":        item.Penyelesaian,
	}, "Berita Acara / Lembar Penyelesaian pengunduran diri disusun")
	return response.OK(c, item)
}

func (h *PengunduranDiriHandler) Approve(c fiber.Ctx) error {
	userID, ok := pengunduranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}

	var req models.SetujuiPengunduranDiriRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}

	item, err := h.service.Approve(c.Context(), userID, c.Params("id"), req)
	if err != nil {
		return handlePengunduranError(c, "approve", err)
	}

	h.audit(c, userID, "APPROVE", item.IDPengajuan,
		map[string]any{"status": "Ditinjau"},
		map[string]any{
			"status":       item.Status,
			"id_anggota":   item.IDAnggota,
			"penyelesaian": item.Penyelesaian,
		},
		"Pengunduran diri anggota disetujui dan keanggotaan dinyatakan Keluar",
	)
	return response.OK(c, item)
}

func (h *PengunduranDiriHandler) Reject(c fiber.Ctx) error {
	userID, ok := pengunduranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}

	var req models.TolakPengunduranDiriRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}

	item, err := h.service.Reject(c.Context(), userID, c.Params("id"), req)
	if err != nil {
		return handlePengunduranError(c, "reject", err)
	}

	h.audit(c, userID, "UPDATE", item.IDPengajuan, nil, map[string]any{
		"status":           item.Status,
		"alasan_penolakan": item.AlasanPenolakan,
	}, "Pengajuan pengunduran diri ditolak oleh Pengurus")
	return response.OK(c, item)
}

func (h *PengunduranDiriHandler) audit(c fiber.Ctx, userID int, aksi, idPengajuan string, oldData, newData any, keterangan string) {
	if h.auditSvc == nil {
		return
	}
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:     &userID,
		Aksi:       aksi,
		Entitas:    "pengunduran_diri_anggota",
		IDEntitas:  idPengajuan,
		DataLama:   oldData,
		DataBaru:   newData,
		IP:         c.IP(),
		UserAgent:  c.Get("User-Agent"),
		Status:     "Sukses",
		Keterangan: keterangan,
	})
}

func pengunduranUserID(c fiber.Ctx) (int, bool) {
	userID, ok := c.Locals("user_id").(int)
	return userID, ok && userID > 0
}

func handlePengunduranError(c fiber.Ctx, op string, err error) error {
	var domainErr *services.PengunduranDiriError
	if errors.As(err, &domainErr) {
		return response.Fail(c, domainErr.HTTPStatus, domainErr.Code, domainErr.Message)
	}
	log.Printf("[PENGUNDURAN_DIRI] %s failed: %v", op, err)
	return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada layanan pengunduran diri")
}
