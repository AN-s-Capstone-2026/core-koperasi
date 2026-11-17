package handlers

import (
	"errors"
	"fmt"
	"log"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

type PendaftaranHandler struct {
	service  *services.PendaftaranService
	permSvc  *services.PermissionService
	auditSvc *services.AuditService
}

func NewPendaftaranHandler(
	service *services.PendaftaranService,
	permSvc *services.PermissionService,
	auditSvc *services.AuditService,
) *PendaftaranHandler {
	return &PendaftaranHandler{service: service, permSvc: permSvc, auditSvc: auditSvc}
}

type createPendaftaranRequest struct {
	IDJenisAnggota int `json:"id_jenis_anggota"`
}

func (h *PendaftaranHandler) Create(c fiber.Ctx) error {
	userID, ok := pendaftaranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	var req createPendaftaranRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.IDJenisAnggota <= 0 {
		return response.Fail(c, 400, "MISSING_FIELD", "id_jenis_anggota wajib berupa bilangan positif")
	}

	application, err := h.service.CreateDraft(c.Context(), userID, req.IDJenisAnggota)
	if err != nil {
		if errors.Is(err, services.ErrPendaftaranProfileIncomplete) {
			return response.Fail(c, 400, "PROFILE_INCOMPLETE", "lengkapi profil individu sebelum mendaftar")
		}
		if errors.Is(err, services.ErrPendaftaranNoPhone) {
			return response.Fail(c, 400, "NO_TELEPON", "minimal satu nomor telepon wajib tersedia")
		}
		if errors.Is(err, services.ErrPendaftaranJenisNotFound) {
			return response.Fail(c, 404, "JENIS_NOT_FOUND", "jenis anggota aktif tidak ditemukan")
		}
		if errors.Is(err, services.ErrPendaftaranExists) {
			return response.Fail(c, 409, "PENDAFTARAN_EXISTS", "masih ada pendaftaran aktif")
		}
		if errors.Is(err, services.ErrPendaftaranAlreadyMember) {
			return response.Fail(c, 409, "ALREADY_MEMBER", "individu sudah menjadi anggota koperasi")
		}
		if errors.Is(err, services.ErrPendaftaranKTPRequired) {
			return response.Fail(c, 400, "DOKUMEN_KTP_REQUIRED", "dokumen KTP aktif harus berstatus Diterima")
		}
		if errors.Is(err, services.ErrPendaftaranKKRequired) {
			return response.Fail(c, 400, "DOKUMEN_KK_REQUIRED", "dokumen KK aktif harus berstatus Diterima")
		}
		log.Printf("[PENDAFTARAN] create draft failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal membuat pendaftaran")
	}
	h.audit(c, userID, "CREATE", application.ID, nil, map[string]any{
		"no_pendaftaran":   application.Nomor,
		"status":           application.Status,
		"id_jenis_anggota": application.IDJenisAnggota,
	}, "Sukses", "")
	return response.Created(c, fiber.Map{
		"id_pendaftaran":   application.ID,
		"no_pendaftaran":   application.Nomor,
		"status":           application.Status,
		"id_jenis_anggota": application.IDJenisAnggota,
	})
}

func (h *PendaftaranHandler) List(c fiber.Ctx) error {
	userID, ok := pendaftaranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	reviewAll, err := h.permSvc.UserHasPermission(c.Context(), userID, "pendaftaran.review")
	if err != nil {
		log.Printf("[PENDAFTARAN] list permission check failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memeriksa hak akses")
	}

	var status *string
	if rawStatus := c.Query("status"); rawStatus != "" {
		if !validPendaftaranStatus(rawStatus) {
			return response.Fail(c, 400, "INVALID_STATUS", "filter status tidak valid")
		}
		status = &rawStatus
	}
	page, limit, err := parsePagination(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_PAGINATION", err.Error())
	}

	items, total, err := h.service.List(c.Context(), userID, reviewAll, status, page, limit)
	if err != nil {
		log.Printf("[PENDAFTARAN] list failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mengambil daftar pendaftaran")
	}
	return c.JSON(fiber.Map{
		"success": true,
		"data":    items,
		"meta": fiber.Map{
			"page": page, "limit": limit, "total": total,
		},
	})
}

func (h *PendaftaranHandler) Get(c fiber.Ctx) error {
	userID, ok := pendaftaranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	id, err := parsePendaftaranID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id pendaftaran tidak valid")
	}
	exists, err := h.service.Exists(c.Context(), id)
	if err != nil {
		return pendaftaranInternalError(c, "check detail application", err)
	}
	if !exists {
		return response.Fail(c, 404, "NOT_FOUND", "pendaftaran tidak ditemukan")
	}
	owner, err := h.service.IsOwner(c.Context(), id, userID)
	if err != nil {
		log.Printf("[PENDAFTARAN] owner check failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memeriksa hak akses")
	}
	if !owner {
		reviewer, err := h.permSvc.UserHasPermission(c.Context(), userID, "pendaftaran.review")
		if err != nil {
			log.Printf("[PENDAFTARAN] detail permission check failed: %v", err)
			return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memeriksa hak akses")
		}
		if !reviewer {
			return response.Fail(c, 403, "FORBIDDEN", "tidak berhak melihat pendaftaran ini")
		}
	}
	application, err := h.service.Get(c.Context(), id)
	if errors.Is(err, repositories.ErrNotFound) {
		return response.Fail(c, 404, "NOT_FOUND", "pendaftaran tidak ditemukan")
	}
	if err != nil {
		log.Printf("[PENDAFTARAN] get detail failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mengambil detail pendaftaran")
	}
	return response.OK(c, application)
}

func (h *PendaftaranHandler) Submit(c fiber.Ctx) error {
	userID, ok := pendaftaranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	id, err := parsePendaftaranID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id pendaftaran tidak valid")
	}
	owner, err := h.service.IsOwner(c.Context(), id, userID)
	if err != nil {
		return pendaftaranInternalError(c, "check submit owner", err)
	}
	if !owner {
		return h.applicationNotFoundOrForbidden(c, id)
	}
	if err := h.service.Submit(c.Context(), id, userID); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "pendaftaran tidak ditemukan")
		}
		if errors.Is(err, services.ErrPendaftaranInvalidStatus) {
			return response.Fail(c, 400, "INVALID_STATUS", "hanya Draft atau Revision yang dapat disubmit")
		}
		if errors.Is(err, services.ErrPendaftaranDocuments) {
			return response.Fail(c, 400, "DOKUMEN_INCOMPLETE", "dokumen KTP dan KK aktif harus berstatus Diterima")
		}
		return pendaftaranInternalError(c, "submit", err)
	}
	h.audit(c, userID, "UPDATE", id, map[string]any{"status": "Draft atau Revision"}, map[string]any{"status": "Submitted"}, "Sukses", "")
	return response.Message(c, 200, "pendaftaran disubmit")
}

type updatePendaftaranStatusRequest struct {
	Status string `json:"status"`
}

type approvePendaftaranRequest struct {
	IDJenisAnggotaFinal int `json:"id_jenis_anggota_final"`
	AlasanPengecualian  string `json:"alasan_pengecualian,omitempty"`
}

func (h *PendaftaranHandler) MoveToReview(c fiber.Ctx) error {
	userID, ok := pendaftaranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	id, err := parsePendaftaranID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id pendaftaran tidak valid")
	}
	var req updatePendaftaranStatusRequest
	if err := c.Bind().Body(&req); err != nil || req.Status != "In_Review" {
		return response.Fail(c, 400, "INVALID_STATUS", "status harus In_Review")
	}
	if err := h.service.MoveToReview(c.Context(), id, userID); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "pendaftaran tidak ditemukan")
		}
		if errors.Is(err, services.ErrPendaftaranTransition) {
			return response.Fail(c, 409, "INVALID_STATUS_TRANSITION", "status pendaftaran harus Submitted")
		}
		return pendaftaranInternalError(c, "move to review", err)
	}
	h.audit(c, userID, "UPDATE", id, map[string]any{"status": "Submitted"}, map[string]any{"status": "In_Review"}, "Sukses", "")
	return response.Message(c, 200, "status diubah ke In_Review")
}

func (h *PendaftaranHandler) Approve(c fiber.Ctx) error {
	userID, ok := pendaftaranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	var req approvePendaftaranRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.IDJenisAnggotaFinal <= 0 {
		return response.Fail(c, 400, "MISSING_FIELD", "id_jenis_anggota_final wajib berupa bilangan positif")
	}
	id, err := parsePendaftaranID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id pendaftaran tidak valid")
	}
	approved, err := h.service.Approve(c.Context(), id, userID, req.IDJenisAnggotaFinal, req.AlasanPengecualian)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "pendaftaran atau koperasi tidak ditemukan")
		}
		if errors.Is(err, services.ErrPendaftaranTransition) {
			return response.Fail(c, 409, "INVALID_STATUS_TRANSITION", "pendaftaran harus berstatus In_Review")
		}
		if errors.Is(err, services.ErrPendaftaranDocuments) {
			return response.Fail(c, 400, "DOKUMEN_INCOMPLETE", "dokumen KTP dan KK aktif harus berstatus Diterima")
		}
		if errors.Is(err, services.ErrPendaftaranFinalJenisInvalid) {
			return response.Fail(c, 400, "INVALID_JENIS_ANGGOTA_FINAL", "jenis anggota final tidak aktif atau tidak ditemukan")
		}
		if errors.Is(err, services.ErrPendaftaranExceptionalReason) {
			return response.Fail(c, 400, "EXCEPTION_REASON_REQUIRED", "alasan pengecualian wajib diisi untuk Anggota Luar Biasa")
		}
		if errors.Is(err, services.ErrPendaftaranUnexpectedReason) {
			return response.Fail(c, 400, "EXCEPTION_REASON_NOT_APPLICABLE", "alasan pengecualian hanya berlaku untuk Anggota Luar Biasa")
		}
		if errors.Is(err, services.ErrPendaftaranInvalidInput) {
			return response.Fail(c, 400, "INVALID_INPUT", "alasan pengecualian maksimal 500 karakter")
		}
		if errors.Is(err, services.ErrPendaftaranAlreadyMember) {
			return response.Fail(c, 409, "ALREADY_MEMBER", "individu sudah menjadi anggota koperasi")
		}
		return pendaftaranInternalError(c, "approve", err)
	}
	h.audit(c, userID, "APPROVE", id,
		map[string]any{"status": "In_Review"},
		map[string]any{
			"status":                    "Approved",
			"id_anggota":                approved.IDAnggota,
			"no_anggota":                approved.NomorAnggota,
			"id_jenis_anggota_diajukan": approved.IDJenisAnggotaDiajukan,
			"id_jenis_anggota_final":    approved.IDJenisAnggotaFinal,
			"alasan_pengecualian":       approved.AlasanPengecualian,
		},
		"Sukses", "",
	)
	return c.JSON(fiber.Map{
		"success": true,
		"message": "Pendaftaran disetujui",
		"data": fiber.Map{
			"id_anggota":                approved.IDAnggota,
			"no_anggota":                approved.NomorAnggota,
			"id_jenis_anggota_diajukan": approved.IDJenisAnggotaDiajukan,
			"id_jenis_anggota_final":    approved.IDJenisAnggotaFinal,
			"alasan_pengecualian":       approved.AlasanPengecualian,
			"status_ratifikasi":         approved.StatusRatifikasi,
			"catatan":                   approved.Catatan,
		},
	})
}

type rejectPendaftaranRequest struct {
	Alasan string `json:"alasan"`
}

func (h *PendaftaranHandler) Reject(c fiber.Ctx) error {
	userID, ok := pendaftaranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	id, err := parsePendaftaranID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id pendaftaran tidak valid")
	}
	var req rejectPendaftaranRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if strings.TrimSpace(req.Alasan) == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "alasan penolakan wajib diisi")
	}
	if err := h.service.Reject(c.Context(), id, userID, req.Alasan); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "pendaftaran tidak ditemukan")
		}
		if errors.Is(err, services.ErrPendaftaranInvalidInput) {
			return response.Fail(c, 400, "INVALID_INPUT", "alasan maksimal 500 karakter")
		}
		if errors.Is(err, services.ErrPendaftaranTransition) {
			return response.Fail(c, 409, "INVALID_STATUS_TRANSITION", "pendaftaran harus berstatus In_Review")
		}
		return pendaftaranInternalError(c, "reject", err)
	}
	h.audit(c, userID, "APPROVE", id,
		map[string]any{"status": "In_Review"},
		map[string]any{"status": "Rejected", "alasan": req.Alasan},
		"Sukses", "pendaftaran ditolak",
	)
	return response.Message(c, 200, "Pendaftaran ditolak")
}

func (h *PendaftaranHandler) Delete(c fiber.Ctx) error {
	userID, ok := pendaftaranUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	id, err := parsePendaftaranID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id pendaftaran tidak valid")
	}
	owner, err := h.service.IsOwner(c.Context(), id, userID)
	if err != nil {
		return pendaftaranInternalError(c, "check delete owner", err)
	}
	if !owner {
		return h.applicationNotFoundOrForbidden(c, id)
	}
	if err := h.service.Delete(c.Context(), id, userID); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "pendaftaran tidak ditemukan")
		}
		if errors.Is(err, services.ErrPendaftaranCannotDelete) {
			return response.Fail(c, 400, "CANNOT_DELETE", "pendaftaran pada status ini tidak dapat dihapus")
		}
		return pendaftaranInternalError(c, "delete", err)
	}
	h.audit(c, userID, "DELETE", id, map[string]any{"id_pendaftaran": id}, nil, "Sukses", "")
	return response.Message(c, 200, "pendaftaran berhasil dihapus")
}

func (h *PendaftaranHandler) History(c fiber.Ctx) error {
	id, err := parsePendaftaranID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id pendaftaran tidak valid")
	}
	exists, err := h.service.Exists(c.Context(), id)
	if err != nil {
		return pendaftaranInternalError(c, "check history application", err)
	}
	if !exists {
		return response.Fail(c, 404, "NOT_FOUND", "pendaftaran tidak ditemukan")
	}
	items, err := h.service.History(c.Context(), id)
	if err != nil {
		return pendaftaranInternalError(c, "history", err)
	}
	return response.OK(c, items)
}

func (h *PendaftaranHandler) applicationNotFoundOrForbidden(c fiber.Ctx, id int) error {
	exists, err := h.service.Exists(c.Context(), id)
	if err != nil {
		return pendaftaranInternalError(c, "check application", err)
	}
	if !exists {
		return response.Fail(c, 404, "NOT_FOUND", "pendaftaran tidak ditemukan")
	}
	return response.Fail(c, 403, "FORBIDDEN", "hanya pemilik pendaftaran yang boleh melakukan aksi ini")
}

func (h *PendaftaranHandler) audit(
	c fiber.Ctx,
	userID int,
	action string,
	applicationID int,
	oldData, newData any,
	status, note string,
) {
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID: &userID, Aksi: action, Entitas: "pendaftaran_anggota",
		IDEntitas: strconv.Itoa(applicationID), DataLama: oldData, DataBaru: newData,
		IP: c.IP(), UserAgent: c.Get("User-Agent"), Status: status, Keterangan: note,
	})
}

func pendaftaranUserID(c fiber.Ctx) (int, bool) {
	userID, ok := c.Locals("user_id").(int)
	return userID, ok && userID > 0
}

func parsePendaftaranID(c fiber.Ctx) (int, error) {
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("invalid application ID")
	}
	return id, nil
}

func parsePagination(c fiber.Ctx) (int, int, error) {
	page := 1
	limit := 20
	var err error
	if raw := c.Query("page"); raw != "" {
		page, err = strconv.Atoi(raw)
		if err != nil || page < 1 {
			return 0, 0, fmt.Errorf("page harus bilangan positif")
		}
	}
	if raw := c.Query("limit"); raw != "" {
		limit, err = strconv.Atoi(raw)
		if err != nil || limit < 1 || limit > 100 {
			return 0, 0, fmt.Errorf("limit harus antara 1 dan 100")
		}
	}
	maxInt := int(^uint(0) >> 1)
	if (page - 1) > maxInt/limit {
		return 0, 0, fmt.Errorf("page terlalu besar")
	}
	return page, limit, nil
}

func validPendaftaranStatus(status string) bool {
	switch status {
	case "Draft", "Submitted", "In_Review", "Approved", "Rejected", "Revision":
		return true
	default:
		return false
	}
}

func pendaftaranInternalError(c fiber.Ctx, operation string, err error) error {
	log.Printf("[PENDAFTARAN] %s failed: %v", operation, err)
	return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada pendaftaran")
}
