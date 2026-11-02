package handlers

import (
	"errors"
	"fmt"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// JabatanHandler — handler untuk endpoint jabatan & struktural.
type JabatanHandler struct {
	repo     *repositories.JabatanRepository
	auditSvc *services.AuditService
}

func NewJabatanHandler(repo *repositories.JabatanRepository, auditSvc *services.AuditService) *JabatanHandler {
	return &JabatanHandler{repo: repo, auditSvc: auditSvc}
}
// ============================================================
// T-901: GET /jabatan
// ============================================================

// GetJabatan — GET /jabatan (public)
func (h *JabatanHandler) GetJabatan(c fiber.Ctx) error {
	data, err := h.repo.ListAll(c.Context())
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, data)
}

// ============================================================
// T-902: GET /struktural
// ============================================================

// GetStruktural — GET /struktural (public)
func (h *JabatanHandler) GetStruktural(c fiber.Ctx) error {
	// Single koperasi: id=1
	data, err := h.repo.ListStruktural(c.Context(), 1)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, data)
}

// ============================================================
// T-903: POST /struktural
// ============================================================

type CreateStrukturalRequest struct {
	IDJabatan int  `json:"id_jabatan"`
	Urutan    *int `json:"urutan"`
}

func (h *JabatanHandler) CreateStruktural(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	var req CreateStrukturalRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.IDJabatan == 0 {
		return response.Fail(c, 400, "MISSING_FIELD", "id_jabatan wajib diisi")
	}

	// 1. Cek jabatan ada di katalog
	if _, err := h.repo.FindJabatanByID(c.Context(), req.IDJabatan); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "JABATAN_NOT_FOUND", "jabatan tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 2. Cek belum ada di struktural
	if _, err := h.repo.FindStruktural(c.Context(), 1, req.IDJabatan); err == nil {
		return response.Fail(c, 409, "STRUKTURAL_EXISTS", "jabatan sudah ada di struktural")
	} else if !errors.Is(err, repositories.ErrNotFound) {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 3. Insert
	if err := h.repo.CreateStruktural(c.Context(), 1, req.IDJabatan, req.Urutan); err != nil {
		h.auditSvc.Log(c.Context(), services.AuditLogInput{
			UserID:     &userID,
			Aksi:       "CREATE",
			Entitas:    "struktural",
			IP:         c.IP(),
			UserAgent:  c.Get("User-Agent"),
			Status:     "Gagal",
			Keterangan: fmt.Sprintf("create struktural failed: %v", err),
		})
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 4. Ambil data baru
	data, _ := h.repo.FindStruktural(c.Context(), 1, req.IDJabatan)

	// 5. Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "CREATE",
		Entitas:   "struktural",
		IDEntitas: fmt.Sprintf("%d", req.IDJabatan),
		DataBaru: map[string]any{
			"id_jabatan": req.IDJabatan,
			"urutan":     req.Urutan,
			"status":     "Aktif",
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.Created(c, data)
}

// ============================================================
// T-904: PATCH /struktural/:id_jabatan
// ============================================================

type UpdateStrukturalRequest struct {
	Urutan *int    `json:"urutan"`
	Status *string `json:"status"`
}

func (h *JabatanHandler) UpdateStruktural(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)
	idJabatan := c.Params("id_jabatan")
	var idJab int
	if _, err := fmt.Sscanf(idJabatan, "%d", &idJab); err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id_jabatan tidak valid")
	}

	var req UpdateStrukturalRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.Urutan == nil && req.Status == nil {
		return response.Fail(c, 400, "NO_FIELD", "tidak ada field yang diubah")
	}
	if req.Status != nil && *req.Status != "Aktif" && *req.Status != "Nonaktif" {
		return response.Fail(c, 400, "INVALID_STATUS", "status harus Aktif atau Nonaktif")
	}

	// 1. Cek struktural ada
	existing, err := h.repo.FindStruktural(c.Context(), 1, idJab)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "STRUKTURAL_NOT_FOUND", "jabatan tidak ada di struktural")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 2. Kalau mau nonaktifkan, cek pemegang aktif
	if req.Status != nil && *req.Status == "Nonaktif" && existing.Status == "Aktif" {
		count, err := h.repo.CountActiveMembers(c.Context(), idJab)
		if err != nil {
			return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
		}
		if count > 0 {
			return response.Fail(c, 409, "HAS_ACTIVE_MEMBERS",
				fmt.Sprintf("masih ada %d pemegang jabatan aktif", count))
		}
	}

	// 3. Update
	newStatus := existing.Status
	if req.Status != nil {
		newStatus = *req.Status
	}
	if err := h.repo.UpdateStruktural(c.Context(), 1, idJab, req.Urutan, newStatus); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 4. Ambil data baru
	updated, _ := h.repo.FindStruktural(c.Context(), 1, idJab)

	// 5. Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "UPDATE",
		Entitas:   "struktural",
		IDEntitas: fmt.Sprintf("%d", idJab),
		DataLama: map[string]any{
			"urutan": existing.Urutan,
			"status": existing.Status,
		},
		DataBaru: map[string]any{
			"urutan": updated.Urutan,
			"status": updated.Status,
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.OK(c, updated)
}

// ============================================================
// T-905: DELETE /struktural/:id_jabatan
// ============================================================

func (h *JabatanHandler) DeleteStruktural(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)
	idJabatan := c.Params("id_jabatan")
	var idJab int
	if _, err := fmt.Sscanf(idJabatan, "%d", &idJab); err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id_jabatan tidak valid")
	}

	// 1. Cek struktural ada
	existing, err := h.repo.FindStruktural(c.Context(), 1, idJab)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "STRUKTURAL_NOT_FOUND", "jabatan tidak ada di struktural")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 2. Cek pemegang aktif
	count, err := h.repo.CountActiveMembers(c.Context(), idJab)
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if count > 0 {
		return response.Fail(c, 409, "HAS_ACTIVE_MEMBERS",
			fmt.Sprintf("masih ada %d pemegang jabatan aktif", count))
	}

	// 3. Delete
	if err := h.repo.DeleteStruktural(c.Context(), 1, idJab); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 4. Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "DELETE",
		Entitas:   "struktural",
		IDEntitas: fmt.Sprintf("%d", idJab),
		DataLama: map[string]any{
			"id_jabatan": existing.IDJabatan,
			"nama_jabatan": existing.NamaJabatan,
			"status": existing.Status,
		},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.Message(c, 200, "jabatan dinonaktifkan dari struktur")
}
