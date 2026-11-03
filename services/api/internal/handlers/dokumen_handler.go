package handlers

import (
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

type DokumenHandler struct {
	dokumenSvc *services.DokumenService
	permSvc    *services.PermissionService
	auditSvc   *services.AuditService
}

func NewDokumenHandler(
	dokumenSvc *services.DokumenService,
	permSvc *services.PermissionService,
	auditSvc *services.AuditService,
) *DokumenHandler {
	return &DokumenHandler{dokumenSvc: dokumenSvc, permSvc: permSvc, auditSvc: auditSvc}
}

func (h *DokumenHandler) Upload(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int)
	if !ok || userID <= 0 {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}

	fileHeader, err := c.FormFile("file")
	if err != nil {
		return response.Fail(c, 400, "MISSING_FILE", "file wajib diunggah")
	}
	if fileHeader.Size > services.MaxDokumenBytes() {
		return response.Fail(c, 400, "FILE_TOO_LARGE", "ukuran file maksimal 5 MB")
	}
	file, err := fileHeader.Open()
	if err != nil {
		log.Printf("[DOKUMEN] open uploaded file: %v", err)
		return response.Fail(c, 400, "INVALID_FILE", "file tidak dapat dibaca")
	}
	defer file.Close()

	content, err := io.ReadAll(io.LimitReader(file, services.MaxDokumenBytes()+1))
	if err != nil {
		log.Printf("[DOKUMEN] read uploaded file: %v", err)
		return response.Fail(c, 400, "INVALID_FILE", "file tidak dapat dibaca")
	}
	if int64(len(content)) > services.MaxDokumenBytes() {
		return response.Fail(c, 400, "FILE_TOO_LARGE", "ukuran file maksimal 5 MB")
	}
	if len(content) == 0 {
		return response.Fail(c, 400, "INVALID_FILE", "file tidak boleh kosong")
	}

	mimeType := http.DetectContentType(content[:min(len(content), 512)])
	if mimeType != "image/jpeg" && mimeType != "image/png" && mimeType != "application/pdf" {
		return response.Fail(c, 400, "INVALID_FORMAT", "format file harus jpg, jpeg, png, atau pdf")
	}

	jenis := c.FormValue("jenis")
	tujuan := c.FormValue("tujuan")
	var idPendaftaran *int
	if rawID := c.FormValue("id_pendaftaran"); rawID != "" {
		id, err := strconv.Atoi(rawID)
		if err != nil || id <= 0 {
			return response.Fail(c, 400, "INVALID_ID_PENDAFTARAN", "id_pendaftaran harus berupa bilangan positif")
		}
		idPendaftaran = &id
	}

	document, err := h.dokumenSvc.Upload(c.Context(), services.UploadDokumenInput{
		UserID: userID, FileName: fileHeader.Filename, Content: content, MIMEType: mimeType,
		Jenis: jenis, Tujuan: tujuan, IDPendaftaran: idPendaftaran,
	})
	if err != nil {
		if errors.Is(err, services.ErrDokumenProfileIncomplete) {
			return response.Fail(c, 400, "PROFILE_INCOMPLETE", "lengkapi profil sebelum mengunggah dokumen")
		}
		if errors.Is(err, services.ErrDokumenTooLarge) {
			return response.Fail(c, 400, "FILE_TOO_LARGE", "ukuran file maksimal 5 MB")
		}
		if errors.Is(err, services.ErrDokumenInvalidFormat) {
			return response.Fail(c, 400, "INVALID_FORMAT", "format file harus jpg, jpeg, png, atau pdf")
		}
		if errors.Is(err, services.ErrDokumenInvalidInput) {
			return response.Fail(c, 400, "INVALID_INPUT", "jenis, tujuan, atau id_pendaftaran tidak valid")
		}
		if errors.Is(err, services.ErrDokumenMaxExceeded) {
			return response.Fail(c, 409, "MAX_DOKUMEN_EXCEEDED", "maksimal 5 dokumen aktif")
		}
		if errors.Is(err, services.ErrPendaftaranNotFound) {
			return response.Fail(c, 404, "PENDAFTARAN_NOT_FOUND", "pendaftaran tidak ditemukan")
		}
		log.Printf("[DOKUMEN] upload failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal menyimpan dokumen")
	}

	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID: &userID, Aksi: "CREATE", Entitas: "dokumen", IDEntitas: strconv.Itoa(document.ID),
		DataBaru: map[string]any{"jenis": document.Jenis, "tujuan": document.Tujuan, "status": document.Status},
		IP: c.IP(), UserAgent: c.Get("User-Agent"), Status: "Sukses",
	})
	return response.Created(c, fiber.Map{
		"id_dokumen": document.ID,
		"jenis": document.Jenis,
		"status": document.Status,
		"url_preview": document.URLPreview,
	})
}

func (h *DokumenHandler) Get(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int)
	if !ok || userID <= 0 {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	id, err := parseDokumenID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id dokumen tidak valid")
	}
	document, err := h.dokumenSvc.GetByID(c.Context(), id)
	if errors.Is(err, repositories.ErrNotFound) {
		return response.Fail(c, 404, "NOT_FOUND", "dokumen tidak ditemukan")
	}
	if err != nil {
		log.Printf("[DOKUMEN] get failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mengambil dokumen")
	}

	owner, err := h.dokumenSvc.CanAccess(c.Context(), userID, document)
	if err != nil {
		log.Printf("[DOKUMEN] ownership check failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memeriksa hak akses")
	}
	if !owner {
		hasPermission, err := h.permSvc.UserHasPermission(c.Context(), userID, "dokumen.verify")
		if err != nil {
			log.Printf("[DOKUMEN] permission check failed: %v", err)
			return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memeriksa hak akses")
		}
		if !hasPermission {
			return response.Fail(c, 403, "FORBIDDEN", "tidak berhak melihat dokumen ini")
		}
	}
	return response.OK(c, dokumenResponse(document))
}

func (h *DokumenHandler) Delete(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int)
	if !ok || userID <= 0 {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	id, err := parseDokumenID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id dokumen tidak valid")
	}
	if err := h.dokumenSvc.Delete(c.Context(), userID, id); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "dokumen tidak ditemukan")
		}
		if errors.Is(err, services.ErrDokumenForbidden) {
			return response.Fail(c, 403, "FORBIDDEN", "dokumen hanya dapat dihapus pemiliknya")
		}
		if errors.Is(err, services.ErrDokumenCannotDelete) {
			return response.Fail(c, 400, "CANNOT_DELETE_VERIFIED", "dokumen yang sudah diverifikasi tidak dapat dihapus")
		}
		log.Printf("[DOKUMEN] delete failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal menghapus dokumen")
	}
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID: &userID, Aksi: "DELETE", Entitas: "dokumen", IDEntitas: strconv.Itoa(id),
		IP: c.IP(), UserAgent: c.Get("User-Agent"), Status: "Sukses",
	})
	return response.Message(c, 200, "dokumen berhasil dihapus")
}

func (h *DokumenHandler) List(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int)
	if !ok || userID <= 0 {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	var jenis *string
	if rawJenis := c.Query("jenis"); rawJenis != "" {
		if !validDokumenJenisRequest(rawJenis) {
			return response.Fail(c, 400, "INVALID_JENIS", "jenis dokumen tidak valid")
		}
		jenis = &rawJenis
	}
	var statusAktif *bool
	if rawStatus := c.Query("status_aktif"); rawStatus != "" {
		value, err := strconv.ParseBool(rawStatus)
		if err != nil {
			return response.Fail(c, 400, "INVALID_STATUS_AKTIF", "status_aktif harus true atau false")
		}
		statusAktif = &value
	}
	documents, err := h.dokumenSvc.List(c.Context(), userID, jenis, statusAktif)
	if err != nil {
		log.Printf("[DOKUMEN] list failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mengambil daftar dokumen")
	}
	result := make([]fiber.Map, 0, len(documents))
	for _, document := range documents {
		result = append(result, dokumenResponse(document))
	}
	return response.OK(c, result)
}

type verifyDokumenRequest struct {
	Status  string  `json:"status"`
	Catatan *string `json:"catatan"`
}

func (h *DokumenHandler) Verify(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int)
	if !ok || userID <= 0 {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	id, err := parseDokumenID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id dokumen tidak valid")
	}
	var req verifyDokumenRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.Status != "Diterima" && req.Status != "Ditolak" {
		return response.Fail(c, 400, "INVALID_STATUS", "status harus Diterima atau Ditolak")
	}
	if req.Status == "Ditolak" && (req.Catatan == nil || strings.TrimSpace(*req.Catatan) == "") {
		return response.Fail(c, 400, "CATATAN_REQUIRED", "catatan wajib diisi saat menolak dokumen")
	}

	if err := h.dokumenSvc.Verify(c.Context(), id, userID, req.Status, req.Catatan); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "dokumen tidak ditemukan")
		}
		if errors.Is(err, services.ErrDokumenAlreadyVerified) {
			return response.Fail(c, 400, "ALREADY_VERIFIED", "dokumen sudah diverifikasi")
		}
		if errors.Is(err, services.ErrDokumenNoteRequired) {
			return response.Fail(c, 400, "CATATAN_REQUIRED", "catatan wajib diisi saat menolak dokumen")
		}
		if errors.Is(err, services.ErrDokumenInvalidInput) {
			return response.Fail(c, 400, "INVALID_INPUT", "data verifikasi tidak valid")
		}
		log.Printf("[DOKUMEN] verify failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memverifikasi dokumen")
	}
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID: &userID, Aksi: "UPDATE", Entitas: "dokumen", IDEntitas: strconv.Itoa(id),
		DataBaru: map[string]any{"status": req.Status, "catatan_verifikasi": req.Catatan},
		IP: c.IP(), UserAgent: c.Get("User-Agent"), Status: "Sukses",
	})
	return response.Message(c, 200, "dokumen berhasil diverifikasi")
}

func parseDokumenID(c fiber.Ctx) (int, error) {
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("invalid document ID")
	}
	return id, nil
}

func dokumenResponse(document *models.Dokumen) fiber.Map {
	return fiber.Map{
		"id_dokumen": document.ID,
		"jenis": document.Jenis,
		"status": document.Status,
		"status_aktif": document.StatusAktif,
		"url_preview": document.URLPreview,
		"catatan_verifikasi": document.CatatanVerifikasi,
		"tanggal_verifikasi": document.TanggalVerifikasi,
		"created_at": document.CreatedAt,
	}
}

func validDokumenJenisRequest(value string) bool {
	switch value {
	case "KTP", "KK", "Pas_Foto", "Surat_Kerja", "Slip_Gaji", "NPWP", "Lainnya":
		return true
	default:
		return false
	}
}