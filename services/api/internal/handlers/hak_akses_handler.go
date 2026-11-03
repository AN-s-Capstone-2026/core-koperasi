package handlers

import (
	"errors"
	"fmt"
	"log"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

type HakAksesHandler struct {
	repo        *repositories.HakAksesRepository
	jabatanRepo *repositories.JabatanRepository
	permSvc     *services.PermissionService
	auditSvc    *services.AuditService
}

func NewHakAksesHandler(
	repo *repositories.HakAksesRepository,
	jabatanRepo *repositories.JabatanRepository,
	permSvc *services.PermissionService,
	auditSvc *services.AuditService,
) *HakAksesHandler {
	return &HakAksesHandler{repo: repo, jabatanRepo: jabatanRepo, permSvc: permSvc, auditSvc: auditSvc}
}

// ============================================================
// T-919: GET /permissions
// ============================================================

func (h *HakAksesHandler) ListPermissions(c fiber.Ctx) error {
	data, err := h.repo.ListAllPermissions(c.Context())
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, data)
}

// ============================================================
// T-920: GET /hak-akses/jabatan
// ============================================================

func (h *HakAksesHandler) ListJabatanPermission(c fiber.Ctx) error {
	idJabatan := 0
	if s := c.Query("id_jabatan", ""); s != "" {
		if v, err := strconv.Atoi(s); err == nil && v > 0 {
			idJabatan = v
		}
	}

	data, err := h.repo.ListJabatanPermission(c.Context(), idJabatan)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, data)
}

// ============================================================
// T-921: POST /hak-akses/jabatan
// ============================================================

type AssignJabatanPermissionRequest struct {
	IDJabatan      int    `json:"id_jabatan"`
	KodePermission string `json:"kode_permission"`
}

func (h *HakAksesHandler) AssignJabatanPermission(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	var req AssignJabatanPermissionRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.IDJabatan == 0 || req.KodePermission == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "id_jabatan dan kode_permission wajib diisi")
	}

	// 1. Cek struktural aktif
	if _, err := h.jabatanRepo.FindStruktural(c.Context(), 1, req.IDJabatan); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 400, "STRUKTURAL_NOT_ACTIVE", "jabatan tidak aktif di struktural")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 2. Cek permission ada di katalog
	exists, err := h.repo.ExistsPermission(c.Context(), req.KodePermission)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if !exists {
		return response.Fail(c, 404, "PERMISSION_NOT_FOUND", "permission tidak ditemukan")
	}

	// 3. Cek belum di-assign
	assigned, err := h.repo.ExistsJabatanPermission(c.Context(), 1, req.IDJabatan, req.KodePermission)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if assigned {
		return response.Fail(c, 409, "ALREADY_ASSIGNED", "permission sudah di-assign ke jabatan ini")
	}

	// 4. Insert
	if err := h.repo.AssignJabatanPermission(c.Context(), 1, req.IDJabatan, req.KodePermission, userID); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 5. Invalidate cache
	h.invalidateCacheForJabatan(c, req.IDJabatan)

	// 6. Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "GRANT",
		Entitas:   "hak_akses_jabatan",
		IDEntitas: fmt.Sprintf("%d", req.IDJabatan),
		DataBaru: map[string]any{
			"id_jabatan":      req.IDJabatan,
			"kode_permission": req.KodePermission,
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.Message(c, 201, "permission berhasil di-assign ke jabatan")
}

// ============================================================
// T-922: DELETE /hak-akses/jabatan/:id_jabatan/:kode_permission
// ============================================================

func (h *HakAksesHandler) RevokeJabatanPermission(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)
	idJabatan, err := strconv.Atoi(c.Params("id_jabatan"))
	if err != nil || idJabatan <= 0 {
		return response.Fail(c, 400, "INVALID_ID", "id_jabatan tidak valid")
	}
	kode := c.Params("kode_permission")
	if kode == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "kode_permission wajib diisi")
	}

	// 1. Cek assignment ada
	assigned, err := h.repo.ExistsJabatanPermission(c.Context(), 1, idJabatan, kode)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if !assigned {
		return response.Fail(c, 404, "NOT_ASSIGNED", "permission tidak di-assign ke jabatan ini")
	}

	// 2. Delete
	if err := h.repo.RevokeJabatanPermission(c.Context(), 1, idJabatan, kode); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 3. Invalidate cache
	h.invalidateCacheForJabatan(c, idJabatan)

	// 4. Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "REVOKE",
		Entitas:   "hak_akses_jabatan",
		IDEntitas: fmt.Sprintf("%d", idJabatan),
		DataLama: map[string]any{
			"id_jabatan":      idJabatan,
			"kode_permission": kode,
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.Message(c, 200, "permission berhasil dicabut dari jabatan")
}

// ============================================================
// T-923: GET /hak-user-istimewa
// ============================================================

func (h *HakAksesHandler) ListHakUserIstimewa(c fiber.Ctx) error {
	idUser := 0
	if s := c.Query("id_user", ""); s != "" {
		if v, err := strconv.Atoi(s); err == nil && v > 0 {
			idUser = v
		}
	}

	data, err := h.repo.ListHakUserIstimewa(c.Context(), idUser)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, data)
}

// ============================================================
// T-924: POST /hak-user-istimewa
// ============================================================

type CreateHakUserIstimewaRequest struct {
	IDUser         int     `json:"id_user"`
	KodePermission string  `json:"kode_permission"`
	TanggalMulai   string  `json:"tanggal_mulai"`
	TanggalSelesai *string `json:"tanggal_selesai"`
	Jenis          string  `json:"jenis"`
	Alasan         string  `json:"alasan"`
}

func (h *HakAksesHandler) CreateHakUserIstimewa(c fiber.Ctx) error {
	currentUserID := c.Locals("user_id").(int)

	var req CreateHakUserIstimewaRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.IDUser == 0 || req.KodePermission == "" || req.TanggalMulai == "" || req.Jenis == "" || req.Alasan == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "id_user, kode_permission, tanggal_mulai, jenis, alasan wajib")
	}
	if len(req.Alasan) < 10 {
		return response.Fail(c, 400, "ALASAN_TOO_SHORT", "alasan minimal 10 karakter")
	}

	// Validasi jenis
	validJenis := map[string]bool{"delegasi": true, "override": true, "exception": true, "system": true}
	if !validJenis[req.Jenis] {
		return response.Fail(c, 400, "INVALID_JENIS", "jenis harus delegasi, override, exception, atau system")
	}

	// Validasi tanggal
	tglMulai, err := time.Parse("2006-01-02", req.TanggalMulai)
	if err != nil {
		return response.Fail(c, 400, "INVALID_DATE", "tanggal_mulai harus format YYYY-MM-DD")
	}

	// Validasi tanggal_selesai
	if req.Jenis != "system" {
		if req.TanggalSelesai == nil || *req.TanggalSelesai == "" {
			return response.Fail(c, 400, "MISSING_FIELD", "tanggal_selesai wajib untuk jenis selain system")
		}
	}
	if req.TanggalSelesai != nil && *req.TanggalSelesai != "" {
		tglSelesai, err := time.Parse("2006-01-02", *req.TanggalSelesai)
		if err != nil {
			return response.Fail(c, 400, "INVALID_DATE", "tanggal_selesai harus format YYYY-MM-DD")
		}
		if tglSelesai.Before(tglMulai) {
			return response.Fail(c, 400, "INVALID_DATES", "tanggal_selesai harus >= tanggal_mulai")
		}
	}

	// 1. Cek user ada & aktif
	_, userStatus, err := h.repo.FindUserForException(c.Context(), req.IDUser)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "USER_NOT_FOUND", "user tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if userStatus != "Aktif" {
		return response.Fail(c, 400, "USER_NOT_ACTIVE", "user tidak aktif")
	}

	// 2. Cek permission ada
	exists, err := h.repo.ExistsPermission(c.Context(), req.KodePermission)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if !exists {
		return response.Fail(c, 404, "PERMISSION_NOT_FOUND", "permission tidak ditemukan")
	}

	// 3. Insert
	idHak, err := h.repo.InsertHakUserIstimewa(c.Context(),
		req.IDUser, req.IDUser, currentUserID,
		req.KodePermission, req.TanggalMulai, req.TanggalSelesai,
		req.Jenis, req.Alasan,
	)
	if err != nil {
		h.auditSvc.Log(c.Context(), services.AuditLogInput{
			UserID:     &currentUserID,
			Aksi:       "GRANT",
			Entitas:    "hak_user_istimewa",
			IP:         c.IP(),
			UserAgent:  c.Get("User-Agent"),
			Status:     "Gagal",
			Keterangan: fmt.Sprintf("insert exception gagal: %v", err),
		})
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 4. Invalidate cache user target
	_ = h.permSvc.InvalidateCache(c.Context(), req.IDUser)

	// 5. Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &currentUserID,
		Aksi:      "GRANT",
		Entitas:   "hak_user_istimewa",
		IDEntitas: fmt.Sprintf("%d", idHak),
		DataBaru: map[string]any{
			"id_user":         req.IDUser,
			"kode_permission": req.KodePermission,
			"jenis":           req.Jenis,
			"tanggal_mulai":   req.TanggalMulai,
			"tanggal_selesai": req.TanggalSelesai,
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	// 6. Ambil data lengkap
	data, _ := h.repo.FindHakUserIstimewa(c.Context(), idHak)
	return response.Created(c, data)
}

// ============================================================
// T-925: DELETE /hak-user-istimewa/:id_hak
// ============================================================

func (h *HakAksesHandler) RevokeHakUserIstimewa(c fiber.Ctx) error {
	currentUserID := c.Locals("user_id").(int)
	idHak, err := strconv.Atoi(c.Params("id_hak"))
	if err != nil || idHak <= 0 {
		return response.Fail(c, 400, "INVALID_ID", "id_hak tidak valid")
	}

	// 1. Ambil existing
	existing, err := h.repo.FindHakUserIstimewa(c.Context(), idHak)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "hak istimewa tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if existing.Status != "Aktif" {
		return response.Fail(c, 400, "INVALID_STATUS", fmt.Sprintf("hanya status Aktif yang bisa dicabut (saat ini: %s)", existing.Status))
	}

	// 2. Update status
	if err := h.repo.UpdateStatusHakUserIstimewa(c.Context(), idHak, "Dicabut"); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 3. Invalidate cache user
	_ = h.permSvc.InvalidateCache(c.Context(), existing.IDUser)

	// 4. Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &currentUserID,
		Aksi:      "REVOKE",
		Entitas:   "hak_user_istimewa",
		IDEntitas: fmt.Sprintf("%d", idHak),
		DataLama: map[string]any{
			"id_user":         existing.IDUser,
			"kode_permission": existing.KodePermission,
			"status":          "Aktif",
		},
		DataBaru: map[string]any{
			"status": "Dicabut",
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.Message(c, 200, "hak istimewa dicabut")
}

// T-955: GET /hak-akses/pengelola
func (h *HakAksesHandler) ListPengelolaPermission(c fiber.Ctx) error {
	idKaryawan := 0
	if raw := c.Query("id_karyawan"); raw != "" {
		id, err := strconv.Atoi(raw)
		if err != nil || id <= 0 {
			return response.Fail(c, 400, "INVALID_ID", "id_karyawan tidak valid")
		}
		idKaryawan = id
	}
	items, err := h.repo.ListPengelolaPermission(c.Context(), idKaryawan)
	if err != nil {
		log.Printf("[HAK AKSES PENGELOLA] list failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mengambil hak akses pengelola")
	}
	return response.OK(c, items)
}

type AssignPengelolaPermissionRequest struct {
	IDKaryawan     int    `json:"id_karyawan"`
	KodePermission string `json:"kode_permission"`
}

// T-956: POST /hak-akses/pengelola
func (h *HakAksesHandler) AssignPengelolaPermission(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int)
	if !ok || userID <= 0 {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	var req AssignPengelolaPermissionRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	req.KodePermission = strings.TrimSpace(req.KodePermission)
	if req.IDKaryawan <= 0 || req.KodePermission == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "id_karyawan dan kode_permission wajib diisi")
	}
	active, err := h.repo.ActivePengelolaExists(c.Context(), req.IDKaryawan)
	if err != nil {
		log.Printf("[HAK AKSES PENGELOLA] check employee failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memeriksa pengelola")
	}
	if !active {
		return response.Fail(c, 404, "PENGELOLA_NOT_FOUND", "pengelola aktif tidak ditemukan")
	}
	exists, err := h.repo.ExistsPermission(c.Context(), req.KodePermission)
	if err != nil {
		log.Printf("[HAK AKSES PENGELOLA] check permission failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memeriksa permission")
	}
	if !exists {
		return response.Fail(c, 400, "INVALID_PERMISSION", "kode permission tidak ditemukan")
	}
	assigned, err := h.repo.HasPengelolaPermission(c.Context(), req.IDKaryawan, req.KodePermission)
	if err != nil {
		log.Printf("[HAK AKSES PENGELOLA] check assignment failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memeriksa penugasan permission")
	}
	if assigned {
		return response.Fail(c, 409, "ALREADY_ASSIGNED", "permission sudah ditetapkan")
	}
	if err := h.repo.AssignPengelolaPermission(c.Context(), req.IDKaryawan, userID, req.KodePermission); err != nil {
		if repositories.IsUniqueViolation(err) {
			return response.Fail(c, 409, "ALREADY_ASSIGNED", "permission sudah ditetapkan")
		}
		log.Printf("[HAK AKSES PENGELOLA] assignment failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal menetapkan permission")
	}
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID: &userID, Aksi: "GRANT", Entitas: "hak_akses_pengelola",
		IDEntitas: fmt.Sprintf("%d", req.IDKaryawan),
		DataBaru:  map[string]any{"id_karyawan": req.IDKaryawan, "kode_permission": req.KodePermission},
		IP:        c.IP(), UserAgent: c.Get("User-Agent"), Status: "Sukses",
	})
	if err := h.invalidatePengelolaPermissionCache(c, req.IDKaryawan); err != nil {
		log.Printf("[HAK AKSES PENGELOLA] invalidate cache failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "permission tersimpan tetapi cache belum dapat diperbarui")
	}
	return response.Created(c, fiber.Map{"id_karyawan": req.IDKaryawan, "kode_permission": req.KodePermission})
}

// T-957: DELETE /hak-akses/pengelola/:id_karyawan/:kode_permission
func (h *HakAksesHandler) RevokePengelolaPermission(c fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(int)
	if !ok || userID <= 0 {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	idKaryawan, err := strconv.Atoi(c.Params("id_karyawan"))
	code := strings.TrimSpace(c.Params("kode_permission"))
	if err != nil || idKaryawan <= 0 || code == "" {
		return response.Fail(c, 400, "INVALID_INPUT", "id_karyawan atau kode_permission tidak valid")
	}
	ownerID, ownerErr := h.repo.UserIDByPengelola(c.Context(), idKaryawan)
	if ownerErr != nil && !errors.Is(ownerErr, repositories.ErrNotFound) {
		log.Printf("[HAK AKSES PENGELOLA] get user failed: %v", ownerErr)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memeriksa pemilik permission")
	}
	revoked, err := h.repo.RevokePengelolaPermission(c.Context(), idKaryawan, code)
	if err != nil {
		log.Printf("[HAK AKSES PENGELOLA] revoke failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mencabut permission")
	}
	if !revoked {
		return response.Fail(c, 404, "NOT_FOUND", "permission pengelola tidak ditemukan")
	}
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID: &userID, Aksi: "REVOKE", Entitas: "hak_akses_pengelola",
		IDEntitas: fmt.Sprintf("%d", idKaryawan),
		DataLama:  map[string]any{"id_karyawan": idKaryawan, "kode_permission": code},
		IP:        c.IP(), UserAgent: c.Get("User-Agent"), Status: "Sukses",
	})
	if ownerErr == nil {
		if err := h.permSvc.InvalidateCache(c.Context(), ownerID); err != nil {
			log.Printf("[HAK AKSES PENGELOLA] invalidate cache failed: %v", err)
			return response.Fail(c, 500, "INTERNAL_ERROR", "permission dicabut tetapi cache belum dapat diperbarui")
		}
	}
	return response.Message(c, 200, "permission pengelola dicabut")
}

func (h *HakAksesHandler) invalidatePengelolaPermissionCache(c fiber.Ctx, idKaryawan int) error {
	userID, err := h.repo.UserIDByPengelola(c.Context(), idKaryawan)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	return h.permSvc.InvalidateCache(c.Context(), userID)
}

// ============================================================
// Helper
// ============================================================

func (h *HakAksesHandler) invalidateCacheForJabatan(c fiber.Ctx, idJabatan int) {
	ids, err := h.repo.InvalidateCacheForJabatan(c.Context(), idJabatan)
	if err != nil {
		return
	}
	for _, uid := range ids {
		_ = h.permSvc.InvalidateCache(c.Context(), uid)
	}
}
