package handlers

import (
	"errors"
	"fmt"
	"strconv"

	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/repositories"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// JabatanHandler — handler untuk endpoint jabatan & struktural.
type JabatanHandler struct {
	repo         *repositories.JabatanRepository
	pool         *pgxpool.Pool
	keputusanSvc *services.KeputusanService
	permSvc      *services.PermissionService
	auditSvc     *services.AuditService
}

func NewJabatanHandler(
	repo *repositories.JabatanRepository,
	pool *pgxpool.Pool,
	keputusanSvc *services.KeputusanService,
	permSvc *services.PermissionService,
	auditSvc *services.AuditService,
) *JabatanHandler {
	return &JabatanHandler{
		repo:         repo,
		pool:         pool,
		keputusanSvc: keputusanSvc,
		permSvc:      permSvc,
		auditSvc:     auditSvc,
	}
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

// ============================================================
// T-906: GET /jabatan-anggota
// ============================================================

func (h *JabatanHandler) GetJabatanAnggota(c fiber.Ctx) error {
	// Parse query params
	status := c.Query("status", "")
	idJabatan := 0
	if s := c.Query("id_jabatan", ""); s != "" {
		if v, err := strconv.Atoi(s); err == nil {
			idJabatan = v
		}
	}
	page := 1
	if s := c.Query("page", ""); s != "" {
		if v, err := strconv.Atoi(s); err == nil && v > 0 {
			page = v
		}
	}
	limit := 20
	if s := c.Query("limit", ""); s != "" {
		if v, err := strconv.Atoi(s); err == nil && v > 0 {
			limit = v
			if limit > 100 {
				limit = 100
			}
		}
	}

	// Validate status
	if status != "" && status != "Aktif" && status != "Selesai" && status != "Dibatalkan" {
		return response.Fail(c, 400, "INVALID_STATUS", "status harus Aktif, Selesai, atau Dibatalkan")
	}

	items, total, err := h.repo.ListJabatanAnggota(c.Context(), repositories.ListJabatanAnggotaFilter{
		Status:    status,
		IDJabatan: idJabatan,
		Page:      page,
		Limit:     limit,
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
// T-907: GET /jabatan-anggota/:id_anggota/:id_jabatan
// ============================================================

func (h *JabatanHandler) GetJabatanAnggotaDetail(c fiber.Ctx) error {
	idAnggota, err := strconv.Atoi(c.Params("id_anggota"))
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id_anggota tidak valid")
	}
	idJabatan, err := strconv.Atoi(c.Params("id_jabatan"))
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id_jabatan tidak valid")
	}

	data, err := h.repo.FindJabatanAnggota(c.Context(), idAnggota, idJabatan)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "jabatan anggota tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	return response.OK(c, data)
}

// ============================================================
// T-908: POST /jabatan-anggota
// ============================================================

type CreateJabatanAnggotaRequest struct {
	IDAnggota      int     `json:"id_anggota"`
	IDJabatan      int     `json:"id_jabatan"`
	PeriodeMulai   string  `json:"periode_mulai"`
	PeriodeSelesai *string `json:"periode_selesai"`
	NoSK           string  `json:"no_sk"`
	TanggalSK      string  `json:"tanggal_sk"`
}

func (h *JabatanHandler) CreateJabatanAnggota(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	var req CreateJabatanAnggotaRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.IDAnggota == 0 || req.IDJabatan == 0 || req.PeriodeMulai == "" || req.NoSK == "" || req.TanggalSK == "" {
		return response.Fail(c, 400, "MISSING_FIELD", "id_anggota, id_jabatan, periode_mulai, no_sk, tanggal_sk wajib")
	}

	// 1. Cek anggota aktif
	anggota, err := h.repo.FindAnggotaByID(c.Context(), req.IDAnggota)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "ANGGOTA_NOT_FOUND", "anggota tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if anggota.StatusKeanggotaan != "Aktif" {
		return response.Fail(c, 400, "ANGGOTA_NOT_ACTIVE", "anggota tidak aktif")
	}

	// 2. Cek jabatan di struktural aktif
	if _, err := h.repo.FindStruktural(c.Context(), 1, req.IDJabatan); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 400, "STRUKTURAL_NOT_ACTIVE", "jabatan tidak aktif di struktural")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 3. Cek sudah pernah pegang jabatan ini (PK composite — tidak support multi-periode)
	held, _ := h.repo.CheckActiveJabatan(c.Context(), req.IDAnggota, req.IDJabatan)
	if held {
		return response.Fail(c, 409, "JABATAN_ALREADY_HELD",
			"anggota sudah pernah memegang jabatan ini, gunakan PATCH untuk update periode/status")
	}

	// 4. Validasi periode
	if req.PeriodeSelesai != nil && *req.PeriodeSelesai != "" {
		if req.PeriodeMulai > *req.PeriodeSelesai {
			return response.Fail(c, 400, "INVALID_PERIODE", "periode_mulai harus <= periode_selesai")
		}
	}

	// Tentukan status
	status := "Selesai"
	if req.PeriodeSelesai == nil || *req.PeriodeSelesai == "" {
		status = "Aktif"
		req.PeriodeSelesai = nil
	} else if *req.PeriodeSelesai == "" {
		req.PeriodeSelesai = nil
	}

	// 5. Begin tx
	tx, err := h.pool.Begin(c.Context())
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memulai transaksi")
	}
	defer tx.Rollback(c.Context())

	repoTx := h.repo.WithTx(tx)

	// 6. INSERT
	if err := repoTx.CreateJabatanAnggota(c.Context(), tx, req.IDAnggota, req.IDJabatan,
		req.PeriodeMulai, req.PeriodeSelesai, req.NoSK, req.TanggalSK, status); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal menyimpan jabatan")
	}

	// 7. Record keputusan (dalam tx yang sama)
	if err := h.keputusanSvc.RecordTx(c.Context(), tx, services.KeputusanInput{
		Entitas:    "jabatan_anggota",
		IDEntitas:  req.IDAnggota,
		Jenis:      "angkat",
		Dasar:      "pengurus",
		IDPengurus: &userID,
		Status:     "sementara",
		Catatan:    fmt.Sprintf("angkat %s untuk anggota %d", "jabatan", req.IDAnggota),
	}); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mencatat keputusan")
	}

	// 8. Commit
	if err := tx.Commit(c.Context()); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal commit")
	}

	// 9. Invalidate permission cache user (kalau ada user)
	if anggota.IDUser != nil {
		_ = h.permSvc.InvalidateCache(c.Context(), *anggota.IDUser)
	}

	// 10. Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:     &userID,
		Aksi:       "CREATE",
		Entitas:    "jabatan_anggota",
		IDEntitas:  fmt.Sprintf("%d", req.IDAnggota),
		DataBaru:   map[string]any{"id_jabatan": req.IDJabatan, "status": status},
		IP:         c.IP(),
		UserAgent:  c.Get("User-Agent"),
		Status:     "Sukses",
		Keterangan: fmt.Sprintf("angkat jabatan anggota %d", req.IDAnggota),
	})

	// 11. Response
	data, _ := h.repo.FindJabatanAnggota(c.Context(), req.IDAnggota, req.IDJabatan)
	return response.Created(c, data)
}

// ============================================================
// T-909: PATCH /jabatan-anggota/:id_anggota/:id_jabatan
// ============================================================

type UpdateJabatanAnggotaRequest struct {
	PeriodeMulai   *string `json:"periode_mulai"`
	PeriodeSelesai *string `json:"periode_selesai"`
	NoSK           *string `json:"no_sk"`
	TanggalSK      *string `json:"tanggal_sk"`
	Status         *string `json:"status"`
}

func (h *JabatanHandler) UpdateJabatanAnggota(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)
	idAnggota, _ := strconv.Atoi(c.Params("id_anggota"))
	idJabatan, _ := strconv.Atoi(c.Params("id_jabatan"))

	if idAnggota == 0 || idJabatan == 0 {
		return response.Fail(c, 400, "INVALID_ID", "id tidak valid")
	}

	var req UpdateJabatanAnggotaRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.PeriodeMulai == nil && req.PeriodeSelesai == nil && req.NoSK == nil && req.TanggalSK == nil && req.Status == nil {
		return response.Fail(c, 400, "NO_FIELD", "tidak ada field yang diubah")
	}
	if req.Status != nil && *req.Status != "Aktif" && *req.Status != "Selesai" && *req.Status != "Dibatalkan" {
		return response.Fail(c, 400, "INVALID_STATUS", "status tidak valid")
	}

	// 1. Ambil existing
	existing, err := h.repo.FindJabatanAnggota(c.Context(), idAnggota, idJabatan)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "jabatan anggota tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}

	// 2. Ambil anggota (untuk cache invalidation)
	anggota, _ := h.repo.FindAnggotaByID(c.Context(), idAnggota)

	// 3. Begin tx
	tx, err := h.pool.Begin(c.Context())
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memulai transaksi")
	}
	defer tx.Rollback(c.Context())

	repoTx := h.repo.WithTx(tx)

	// 4. Update
	if err := repoTx.UpdateJabatanAnggota(c.Context(), tx, idAnggota, idJabatan,
		req.PeriodeMulai, req.PeriodeSelesai, req.NoSK, req.TanggalSK, req.Status); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal update")
	}

	// 5. Kalau status berubah ke Selesai/Dibatalkan → catat keputusan
	if req.Status != nil && (*req.Status == "Selesai" || *req.Status == "Dibatalkan") && existing.Status != *req.Status {
		jenis := "copot"
		if *req.Status == "Selesai" {
			jenis = "angkat" // extend/perbaiki, tetap angkat
		}
		if err := h.keputusanSvc.RecordTx(c.Context(), tx, services.KeputusanInput{
			Entitas:    "jabatan_anggota",
			IDEntitas:  idAnggota,
			Jenis:      jenis,
			Dasar:      "pengurus",
			IDPengurus: &userID,
			Status:     "sementara",
			Catatan:    fmt.Sprintf("update status jabatan -> %s", *req.Status),
		}); err != nil {
			return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mencatat keputusan")
		}
	}

	// 6. Commit
	if err := tx.Commit(c.Context()); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal commit")
	}

	// 7. Invalidate cache
	if anggota != nil && anggota.IDUser != nil {
		_ = h.permSvc.InvalidateCache(c.Context(), *anggota.IDUser)
	}

	// 8. Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "UPDATE",
		Entitas:   "jabatan_anggota",
		IDEntitas: fmt.Sprintf("%d", idAnggota),
		DataLama:  map[string]any{"status": existing.Status},
		DataBaru:  map[string]any{"status": req.Status},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	// 9. Response
	data, _ := h.repo.FindJabatanAnggota(c.Context(), idAnggota, idJabatan)
	return response.OK(c, data)
}

// ============================================================
// T-910: DELETE /jabatan-anggota/:id_anggota/:id_jabatan
// ============================================================

func (h *JabatanHandler) DeleteJabatanAnggota(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)
	idAnggota, _ := strconv.Atoi(c.Params("id_anggota"))
	idJabatan, _ := strconv.Atoi(c.Params("id_jabatan"))

	if idAnggota == 0 || idJabatan == 0 {
		return response.Fail(c, 400, "INVALID_ID", "id tidak valid")
	}

	// 1. Ambil existing
	existing, err := h.repo.FindJabatanAnggota(c.Context(), idAnggota, idJabatan)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return response.Fail(c, 404, "NOT_FOUND", "jabatan anggota tidak ditemukan")
		}
		return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan")
	}
	if existing.Status != "Aktif" {
		return response.Fail(c, 400, "INVALID_STATUS", "hanya jabatan aktif yang bisa dicopot")
	}

	// 2. Ambil anggota
	anggota, _ := h.repo.FindAnggotaByID(c.Context(), idAnggota)

	// 3. Begin tx
	tx, err := h.pool.Begin(c.Context())
	if err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memulai transaksi")
	}
	defer tx.Rollback(c.Context())

	repoTx := h.repo.WithTx(tx)

	// 4. Soft delete
	if err := repoTx.SoftDeleteJabatanAnggota(c.Context(), tx, idAnggota, idJabatan); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal copot")
	}

	// 5. Keputusan
	if err := h.keputusanSvc.RecordTx(c.Context(), tx, services.KeputusanInput{
		Entitas:    "jabatan_anggota",
		IDEntitas:  idAnggota,
		Jenis:      "copot",
		Dasar:      "pengurus",
		IDPengurus: &userID,
		Status:     "sementara",
		Catatan:    fmt.Sprintf("copot jabatan %d dari anggota %d", idJabatan, idAnggota),
	}); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mencatat keputusan")
	}

	// 6. Commit
	if err := tx.Commit(c.Context()); err != nil {
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal commit")
	}

	// 7. Invalidate cache
	if anggota != nil && anggota.IDUser != nil {
		_ = h.permSvc.InvalidateCache(c.Context(), *anggota.IDUser)
	}

	// 8. Audit
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID:    &userID,
		Aksi:      "DELETE",
		Entitas:   "jabatan_anggota",
		IDEntitas: fmt.Sprintf("%d", idAnggota),
		DataLama:  map[string]any{"id_jabatan": idJabatan, "status": existing.Status},
		IP:        c.IP(),
		UserAgent: c.Get("User-Agent"),
		Status:    "Sukses",
	})

	return response.Message(c, 200, "jabatan dicopot, menunggu ratifikasi rapat")
}
