package handlers

import (
	"errors"
	"fmt"
	"strconv"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

type JenisAnggotaHandler struct {
	repo     *repositories.JenisAnggotaRepository
	permSvc  *services.PermissionService
	auditSvc *services.AuditService
}

func NewJenisAnggotaHandler(
	repo *repositories.JenisAnggotaRepository,
	permSvc *services.PermissionService,
	auditSvc *services.AuditService,
) *JenisAnggotaHandler {
	return &JenisAnggotaHandler{repo: repo, permSvc: permSvc, auditSvc: auditSvc}
}

// ============================================================
// T-911: GET /jenis-anggota (public)
// ============================================================

func (h *JenisAnggotaHandler) List(c fiber.Ctx) error {
	data, err := h.repo.ListActive(c.Context())
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, data)
}

// ============================================================
// T-912: GET /jenis-anggota/:id (public)
// ============================================================

func (h *JenisAnggotaHandler) Get(c fiber.Ctx) error {
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "INVALID_ID", "id tidak valid")
	}

	jenis, jumlah, err := h.repo.FindByID(c.Context(), id)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "jenis anggota tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	return response.OK(c, fiber.Map{
		"id_jenis_anggota": jenis.IDJenisAnggota,
		"nama_jenis":       jenis.NamaJenis,
		"deskripsi":        jenis.Deskripsi,
		"urutan":           jenis.Urutan,
		"status":           jenis.Status,
		"jumlah_anggota":   jumlah,
	})
}

// ============================================================
// T-913: POST /jenis-anggota
// ============================================================

type CreateJenisAnggotaRequest struct {
	NamaJenis string  `json:"nama_jenis"`
	Deskripsi *string `json:"deskripsi"`
	Urutan    int     `json:"urutan"`
}

func (h *JenisAnggotaHandler) Create(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	var req CreateJenisAnggotaRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.NamaJenis == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "nama_jenis wajib diisi")
	}
	if req.Urutan < 1 {
		req.Urutan = 1
	}

	// Cek duplikat nama
	exists, err := h.repo.ExistsByNama(c.Context(), req.NamaJenis, 0)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if exists {
		return response.Fail(c, 409, "JENIS_EXISTS", "nama jenis anggota sudah ada")
	}

	// Insert
	id, err := h.repo.Create(c.Context(), req.NamaJenis, req.Deskripsi, req.Urutan)
	if err != nil {
		h.auditSvc.Log(c.Context(), services.AuditLogInput{
			UserID:     &userID,
			Aksi:       "CREATE",
			Entitas:    "jenis_anggota",
			IP:         c.IP(),
			UserAgent:  c.Get("User-Agent"),
			Status:     "Gagal",
			Keterangan: fmt.Sprintf("create jenis gagal: %v", err),
		})
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// Ambil data lengkap
	jenis, _, _ := h.repo.FindByID(c.Context(), id)

	// Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "CREATE",
		Entitas:   "jenis_anggota",
		IDEntitas: fmt.Sprintf("%d", id),
		DataBaru: map[string]any{
			"nama_jenis": req.NamaJenis,
			"urutan":     req.Urutan,
			"status":     "Aktif",
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.Created(c, jenis)
}

// ============================================================
// T-914: PATCH /jenis-anggota/:id
// ============================================================

type UpdateJenisAnggotaRequest struct {
	NamaJenis *string `json:"nama_jenis"`
	Deskripsi *string `json:"deskripsi"`
	Urutan    *int    `json:"urutan"`
	Status    *string `json:"status"`
}

func (h *JenisAnggotaHandler) Update(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "INVALID_ID", "id tidak valid")
	}

	var req UpdateJenisAnggotaRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.NamaJenis == nil && req.Deskripsi == nil && req.Urutan == nil && req.Status == nil {
		return response.Fail(c, 400, "NO_FIELD", "tidak ada field yang diubah")
	}
	if req.Status != nil && *req.Status != "Aktif" && *req.Status != "Nonaktif" {
		return response.Fail(c, 400, "INVALID_STATUS", "status harus Aktif atau Nonaktif")
	}
	if req.NamaJenis != nil && *req.NamaJenis == "" {
		return response.Fail(c, 400, "EMPTY_NAMA", "nama_jenis tidak boleh kosong")
	}

	// Cek existing
	existing, _, err := h.repo.FindByID(c.Context(), id)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "jenis anggota tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// Cek duplikat nama kalau nama berubah
	if req.NamaJenis != nil && *req.NamaJenis != existing.NamaJenis {
		exists, err := h.repo.ExistsByNama(c.Context(), *req.NamaJenis, id)
		if err != nil {
			return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
		}
		if exists {
			return response.Fail(c, 409, "JENIS_EXISTS", "nama jenis anggota sudah ada")
		}
	}

	// Kalau mau nonaktifkan, cek anggota aktif
	if req.Status != nil && *req.Status == "Nonaktif" && existing.Status == "Aktif" {
		count, err := h.repo.CountActiveAnggota(c.Context(), id)
		if err != nil {
			return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
		}
		if count > 0 {
			return response.Fail(c, 409, "HAS_ACTIVE_ANGGOTA",
				fmt.Sprintf("masih ada %d anggota aktif dengan jenis ini", count))
		}
	}

	// Update
	if err := h.repo.Update(c.Context(), id, req.NamaJenis, req.Deskripsi, req.Urutan, req.Status); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// Ambil data baru
	updated, _, _ := h.repo.FindByID(c.Context(), id)

	// Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "UPDATE",
		Entitas:   "jenis_anggota",
		IDEntitas: fmt.Sprintf("%d", id),
		DataLama: map[string]any{
			"nama_jenis": existing.NamaJenis,
			"urutan":     existing.Urutan,
			"status":     existing.Status,
		},
		DataBaru: map[string]any{
			"nama_jenis": updated.NamaJenis,
			"urutan":     updated.Urutan,
			"status":     updated.Status,
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.OK(c, updated)
}

// ============================================================
// T-915: DELETE /jenis-anggota/:id
// ============================================================

func (h *JenisAnggotaHandler) Delete(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "INVALID_ID", "id tidak valid")
	}

	// Cek existing
	existing, _, err := h.repo.FindByID(c.Context(), id)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "jenis anggota tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// Cek anggota aktif
	count, err := h.repo.CountActiveAnggota(c.Context(), id)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if count > 0 {
		return response.Fail(c, 409, "HAS_ACTIVE_ANGGOTA",
			fmt.Sprintf("masih ada %d anggota aktif dengan jenis ini", count))
	}

	// Soft delete
	if err := h.repo.SoftDelete(c.Context(), id); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "DELETE",
		Entitas:   "jenis_anggota",
		IDEntitas: fmt.Sprintf("%d", id),
		DataLama: map[string]any{
			"nama_jenis": existing.NamaJenis,
			"status":     existing.Status,
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.Message(c, 200, "jenis anggota dinonaktifkan")
}

// ============================================================
// T-916: GET /jenis-anggota/:id/permissions
// ============================================================

func (h *JenisAnggotaHandler) GetPermissions(c fiber.Ctx) error {
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "INVALID_ID", "id tidak valid")
	}

	// Cek jenis anggota ada
	if _, _, err := h.repo.FindByID(c.Context(), id); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "jenis anggota tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	perms, err := h.repo.ListPermissions(c.Context(), id)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, perms)
}

// ============================================================
// T-917: POST /jenis-anggota/:id/permissions
// ============================================================

type AssignPermissionRequest struct {
	KodePermission string `json:"kode_permission"`
}

func (h *JenisAnggotaHandler) AssignPermission(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "INVALID_ID", "id tidak valid")
	}

	var req AssignPermissionRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.KodePermission == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "kode_permission wajib diisi")
	}

	// 1. Cek jenis anggota ada
	if _, _, err := h.repo.FindByID(c.Context(), id); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "jenis anggota tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 2. Cek permission ada di katalog
	exists, err := h.repo.ExistsPermission(c.Context(), req.KodePermission)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if !exists {
		return response.Fail(c, 404, "PERMISSION_NOT_FOUND", "permission tidak ditemukan di katalog")
	}

	// 3. Cek belum di-assign
	assigned, err := h.repo.ExistsAssignment(c.Context(), id, req.KodePermission)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if assigned {
		return response.Fail(c, 409, "ALREADY_ASSIGNED", "permission sudah di-assign ke jenis ini")
	}

	// 4. Insert
	if err := h.repo.AssignPermission(c.Context(), id, req.KodePermission, userID); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 5. Invalidate cache semua user dengan jenis ini
	h.invalidateCacheForJenis(c, id)

	// 6. Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "GRANT",
		Entitas:   "jenis_anggota_permission",
		IDEntitas: fmt.Sprintf("%d", id),
		DataBaru: map[string]any{
			"id_jenis_anggota": id,
			"kode_permission":  req.KodePermission,
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.Message(c, 200, "permission berhasil di-assign")
}

// ============================================================
// T-918: DELETE /jenis-anggota/:id/permissions/:kode_permission
// ============================================================

func (h *JenisAnggotaHandler) RevokePermission(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "INVALID_ID", "id tidak valid")
	}
	kode := c.Params("kode_permission")
	if kode == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "kode_permission wajib diisi")
	}

	// 1. Cek assignment ada
	assigned, err := h.repo.ExistsAssignment(c.Context(), id, kode)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if !assigned {
		return response.Fail(c, 404, "NOT_ASSIGNED", "permission tidak di-assign ke jenis ini")
	}

	// 2. Delete
	if err := h.repo.RevokePermission(c.Context(), id, kode); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 3. Invalidate cache
	h.invalidateCacheForJenis(c, id)

	// 4. Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "REVOKE",
		Entitas:   "jenis_anggota_permission",
		IDEntitas: fmt.Sprintf("%d", id),
		DataLama: map[string]any{
			"id_jenis_anggota": id,
			"kode_permission":  kode,
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.Message(c, 200, "permission berhasil dicabut")
}

// ============================================================
// Helper: invalidate cache
// ============================================================

func (h *JenisAnggotaHandler) invalidateCacheForJenis(c fiber.Ctx, idJenis int) {
	ids, err := h.repo.InvalidatePermissionCacheForJenis(c.Context(), idJenis)
	if err != nil {
		return
	}
	for _, uid := range ids {
		_ = h.permSvc.InvalidateCache(c.Context(), uid)
	}
}
