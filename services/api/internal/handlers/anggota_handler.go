package handlers

import (
	"encoding/json"
	"errors"
	"log"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

type AnggotaHandler struct {
	service  *services.AnggotaService
	permSvc  *services.PermissionService
	auditSvc *services.AuditService
}

func NewAnggotaHandler(service *services.AnggotaService, permSvc *services.PermissionService, auditSvc *services.AuditService) *AnggotaHandler {
	return &AnggotaHandler{service: service, permSvc: permSvc, auditSvc: auditSvc}
}

func (h *AnggotaHandler) Me(c fiber.Ctx) error {
	userID, ok := anggotaUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	item, err := h.service.Current(c.Context(), userID)
	if err != nil {
		log.Printf("[ANGGOTA] current membership lookup failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mengambil status keanggotaan")
	}
	if item == nil {
		return response.OK(c, nil)
	}
	return response.OK(c, fiber.Map{
		"id_anggota": item.ID, "no_anggota": item.Nomor, "nama_jenis": item.NamaJenis,
		"tanggal_masuk":      item.TanggalMasuk.Format("2006-01-02"),
		"status_keanggotaan": item.Status, "status_ratifikasi": item.StatusRatifikasi,
	})
}

func (h *AnggotaHandler) List(c fiber.Ctx) error {
	page, limit, err := anggotaPage(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_PAGINATION", "page atau limit tidak valid")
	}
	var query, status *string
	if raw := strings.TrimSpace(c.Query("q")); raw != "" {
		query = &raw
	}
	if raw := c.Query("status"); raw != "" {
		if !validAnggotaStatusRequest(raw) {
			return response.Fail(c, 400, "INVALID_STATUS", "status tidak valid")
		}
		status = &raw
	}
	var jenisID *int
	if raw := c.Query("id_jenis_anggota"); raw != "" {
		id, err := strconv.Atoi(raw)
		if err != nil || id <= 0 {
			return response.Fail(c, 400, "INVALID_ID_JENIS_ANGGOTA", "id_jenis_anggota tidak valid")
		}
		jenisID = &id
	}
	items, total, err := h.service.List(c.Context(), repositories.AnggotaFilters{
		Query: query, Status: status, JenisID: jenisID,
		Limit: limit, Offset: (page - 1) * limit,
	})
	if err != nil {
		log.Printf("[ANGGOTA] list failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mengambil daftar anggota")
	}
	return c.JSON(fiber.Map{"success": true, "data": items, "meta": fiber.Map{"page": page, "limit": limit, "total": total}})
}

func (h *AnggotaHandler) Get(c fiber.Ctx) error {
	id, err := parseAnggotaID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id anggota tidak valid")
	}
	item, err := h.service.Detail(c.Context(), id)
	if errors.Is(err, repositories.ErrNotFound) || errors.Is(err, services.ErrAnggotaNotFound) {
		return response.Fail(c, 404, "ANGGOTA_NOT_FOUND", "anggota tidak ditemukan")
	}
	if err != nil {
		log.Printf("[ANGGOTA] detail failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mengambil detail anggota")
	}
	userID, ok := anggotaUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	item.DapatMengubah, err = h.permSvc.UserHasPermission(c.Context(), userID, "anggota.manage")
	if err != nil {
		log.Printf("[ANGGOTA] detail permission check failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memeriksa hak akses")
	}
	return response.OK(c, item)
}

type anggotaCreateRequest struct {
	IDIndividu     int    `json:"id_individu"`
	IDJenisAnggota int    `json:"id_jenis_anggota"`
	IDUnitKerja    *int   `json:"id_unit_kerja"`
	TanggalMasuk   string `json:"tanggal_masuk"`
}

func (h *AnggotaHandler) Create(c fiber.Ctx) error {
	userID, ok := anggotaUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	var req anggotaCreateRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	if req.IDIndividu <= 0 || req.IDJenisAnggota <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "id_individu dan id_jenis_anggota wajib diisi")
	}
	if req.IDUnitKerja != nil && *req.IDUnitKerja <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "id_unit_kerja tidak valid")
	}
	tanggalMasuk := time.Now()
	if raw := strings.TrimSpace(req.TanggalMasuk); raw != "" {
		parsed, err := time.Parse("2006-01-02", raw)
		if err != nil {
			return response.Fail(c, 400, "VALIDATION_ERROR", "tanggal_masuk harus berformat YYYY-MM-DD")
		}
		tanggalMasuk = parsed
	} else {
		tanggalMasuk, _ = time.Parse("2006-01-02", time.Now().Format("2006-01-02"))
	}

	created, err := h.service.Create(c.Context(), userID, services.AnggotaCreateInput{
		IDIndividu:     req.IDIndividu,
		IDJenisAnggota: req.IDJenisAnggota,
		UnitID:         req.IDUnitKerja,
		TanggalMasuk:   tanggalMasuk,
	})
	if errors.Is(err, services.ErrAnggotaIndividuNotFound) {
		return response.Fail(c, 404, "INDIVIDU_NOT_FOUND", "data individu tidak ditemukan")
	}
	if errors.Is(err, services.ErrAnggotaAlreadyExists) {
		return response.Fail(c, 409, "ANGGOTA_EXISTS", "individu ini sudah terdaftar sebagai anggota aktif")
	}
	if errors.Is(err, services.ErrAnggotaTypeInactive) {
		return response.Fail(c, 400, "VALIDATION_ERROR", "jenis anggota tidak ditemukan atau tidak aktif")
	}
	if errors.Is(err, services.ErrAnggotaUnitInactive) {
		return response.Fail(c, 400, "VALIDATION_ERROR", "unit kerja tidak ditemukan atau tidak aktif")
	}
	if errors.Is(err, services.ErrAnggotaDateInvalid) || errors.Is(err, services.ErrAnggotaInvalid) {
		return response.Fail(c, 400, "VALIDATION_ERROR", "data keanggotaan atau tanggal masuk tidak valid")
	}
	if err != nil {
		log.Printf("[ANGGOTA] create failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal menambahkan anggota")
	}

	h.audit(c, userID, "CREATE", created.ID, nil, anggotaAuditData(created), "Sukses")
	return response.Created(c, created)
}

type anggotaPatchRequest struct {
	Nomor         *string         `json:"no_anggota"`
	JenisID       *int            `json:"id_jenis_anggota"`
	Status        *string         `json:"status_keanggotaan"`
	TanggalMasuk  *string         `json:"tanggal_masuk"`
	TanggalKeluar json.RawMessage `json:"tanggal_keluar"`
	UnitID        json.RawMessage `json:"id_unit_kerja"`
}

func (h *AnggotaHandler) Update(c fiber.Ctx) error {
	userID, ok := anggotaUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	id, err := parseAnggotaID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id anggota tidak valid")
	}
	var req anggotaPatchRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_BODY", "format request tidak valid")
	}
	patch, err := parseAnggotaPatch(req)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	before, after, err := h.service.Update(c.Context(), userID, id, patch)
	if err != nil && after != nil {
		h.audit(c, userID, "UPDATE", id, anggotaAuditData(before), anggotaAuditData(after), "Sukses")
	}
	if errors.Is(err, services.ErrAnggotaNotFound) {
		return response.Fail(c, 404, "ANGGOTA_NOT_FOUND", "anggota tidak ditemukan")
	}
	if errors.Is(err, services.ErrAnggotaDuplicate) {
		return response.Fail(c, 409, "NO_ANGGOTA_DUPLICATE", "nomor anggota sudah digunakan")
	}
	if errors.Is(err, services.ErrAnggotaTypeInactive) {
		return response.Fail(c, 400, "VALIDATION_ERROR", "jenis anggota tidak aktif")
	}
	if errors.Is(err, services.ErrAnggotaUnitInactive) {
		return response.Fail(c, 400, "VALIDATION_ERROR", "unit kerja tidak aktif")
	}
	if errors.Is(err, services.ErrAnggotaDateInvalid) || errors.Is(err, services.ErrAnggotaInvalid) {
		return response.Fail(c, 400, "VALIDATION_ERROR", "data perubahan anggota tidak valid")
	}
	if errors.Is(err, services.ErrAnggotaHasPosition) {
		return response.Fail(c, 409, "HAS_ACTIVE_JABATAN", "anggota masih memiliki jabatan aktif")
	}
	if errors.Is(err, services.ErrAnggotaCannotRemoveSelf) {
		return response.Fail(c, 400, "CANNOT_REMOVE_SELF", "tidak dapat mengeluarkan keanggotaan sendiri")
	}
	if err != nil {
		log.Printf("[ANGGOTA] update failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memperbarui anggota")
	}
	h.audit(c, userID, "UPDATE", id, anggotaAuditData(before), anggotaAuditData(after), "Sukses")
	return response.OK(c, after)
}

func (h *AnggotaHandler) Remove(c fiber.Ctx) error {
	userID, ok := anggotaUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	id, err := parseAnggotaID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id anggota tidak valid")
	}
	before, err := h.service.Remove(c.Context(), userID, id)
	if err != nil && before != nil {
		h.audit(c, userID, "UPDATE", id, anggotaAuditData(before), map[string]string{"status_keanggotaan": "Keluar"}, "Sukses")
	}
	if errors.Is(err, services.ErrAnggotaNotFound) {
		return response.Fail(c, 404, "ANGGOTA_NOT_FOUND", "anggota tidak ditemukan")
	}
	if errors.Is(err, services.ErrAnggotaHasPosition) {
		return response.Fail(c, 409, "HAS_ACTIVE_JABATAN", "anggota masih memiliki jabatan aktif")
	}
	if errors.Is(err, services.ErrAnggotaCannotRemoveSelf) {
		return response.Fail(c, 400, "CANNOT_REMOVE_SELF", "tidak dapat mengeluarkan keanggotaan sendiri")
	}
	if errors.Is(err, services.ErrAnggotaAlreadyRemoved) {
		return response.Fail(c, 409, "INVALID_STATUS", "anggota sudah berstatus Keluar")
	}
	if err != nil {
		log.Printf("[ANGGOTA] remove failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mengeluarkan anggota")
	}
	h.audit(c, userID, "UPDATE", id, anggotaAuditData(before), map[string]string{"status_keanggotaan": "Keluar"}, "Sukses")
	return response.Message(c, 200, "anggota dikeluarkan, menunggu ratifikasi rapat")
}

func (h *AnggotaHandler) History(c fiber.Ctx) error {
	id, err := parseAnggotaID(c)
	if err != nil {
		return response.Fail(c, 400, "INVALID_ID", "id anggota tidak valid")
	}
	items, err := h.service.History(c.Context(), id)
	if errors.Is(err, repositories.ErrNotFound) || errors.Is(err, services.ErrAnggotaNotFound) {
		return response.Fail(c, 404, "ANGGOTA_NOT_FOUND", "anggota tidak ditemukan")
	}
	if err != nil {
		log.Printf("[ANGGOTA] history failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mengambil riwayat anggota")
	}
	return response.OK(c, items)
}

func (h *AnggotaHandler) audit(c fiber.Ctx, userID int, action string, id int, old, updated any, status string) {
	h.auditSvc.Log(c.Context(), services.AuditLogInput{
		UserID: &userID, Aksi: action, Entitas: "anggota", IDEntitas: strconv.Itoa(id),
		DataLama: old, DataBaru: updated, IP: c.IP(), UserAgent: c.Get("User-Agent"),
		Status: status,
	})
}

func anggotaAuditData(item *models.AnggotaDetail) any {
	if item == nil {
		return nil
	}
	return map[string]any{
		"id_anggota": item.ID, "no_anggota": item.Nomor,
		"id_jenis_anggota": item.IDJenisAnggota, "id_unit_kerja": item.IDUnitKerja,
		"status_keanggotaan": item.Status,
		"tanggal_masuk":      item.TanggalMasuk.Format("2006-01-02"),
		"tanggal_keluar":     item.TanggalKeluar,
	}
}

func anggotaUserID(c fiber.Ctx) (int, bool) {
	userID, ok := c.Locals("user_id").(int)
	return userID, ok && userID > 0
}

func parseAnggotaID(c fiber.Ctx) (int, error) {
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil || id <= 0 {
		return 0, errors.New("invalid id")
	}
	return id, nil
}

func anggotaPage(c fiber.Ctx) (int, int, error) {
	page, limit := 1, 20
	if raw := c.Query("page"); raw != "" {
		value, err := strconv.Atoi(raw)
		if err != nil || value < 1 {
			return 0, 0, errors.New("invalid page")
		}
		page = value
	}
	if raw := c.Query("limit"); raw != "" {
		value, err := strconv.Atoi(raw)
		if err != nil || value < 1 || value > 100 {
			return 0, 0, errors.New("invalid limit")
		}
		limit = value
	}
	return page, limit, nil
}

func validAnggotaStatusRequest(value string) bool {
	switch value {
	case "Aktif", "Tidak Aktif", "Calon", "Keluar":
		return true
	default:
		return false
	}
}

func parseAnggotaPatch(req anggotaPatchRequest) (repositories.AnggotaPatch, error) {
	var patch repositories.AnggotaPatch
	if req.Nomor != nil {
		value := strings.TrimSpace(*req.Nomor)
		if value == "" || len(value) > 50 {
			return patch, errors.New("no_anggota tidak valid")
		}
		patch.Nomor = &value
	}
	if req.JenisID != nil {
		if *req.JenisID <= 0 {
			return patch, errors.New("id_jenis_anggota tidak valid")
		}
		patch.JenisID = req.JenisID
	}
	if req.Status != nil {
		if !validAnggotaStatusRequest(*req.Status) {
			return patch, errors.New("status_keanggotaan tidak valid")
		}
		patch.Status = req.Status
	}
	parseDate := func(raw *string) (*time.Time, error) {
		if raw == nil {
			return nil, nil
		}
		value, err := time.Parse("2006-01-02", *raw)
		if err != nil {
			return nil, errors.New("tanggal harus berformat YYYY-MM-DD")
		}
		return &value, nil
	}
	var err error
	patch.TanggalMasuk, err = parseDate(req.TanggalMasuk)
	if err != nil {
		return patch, err
	}
	if len(req.TanggalKeluar) > 0 {
		patch.SetTanggalKeluar = true
		if string(req.TanggalKeluar) != "null" {
			var raw string
			if err := json.Unmarshal(req.TanggalKeluar, &raw); err != nil {
				return patch, errors.New("tanggal_keluar harus berupa tanggal atau null")
			}
			patch.TanggalKeluar, err = parseDate(&raw)
			if err != nil {
				return patch, err
			}
		}
	}
	if len(req.UnitID) > 0 {
		patch.SetUnit = true
		if string(req.UnitID) != "null" {
			var id int
			if err := json.Unmarshal(req.UnitID, &id); err != nil || id <= 0 {
				return patch, errors.New("id_unit_kerja harus berupa bilangan positif atau null")
			}
			patch.UnitID = &id
		}
	}
	if patch.Status != nil && *patch.Status == "Keluar" && !patch.SetTanggalKeluar {
		return patch, errors.New("tanggal_keluar wajib saat status Keluar")
	}
	if patch.Nomor == nil && patch.Status == nil && patch.JenisID == nil &&
		patch.TanggalMasuk == nil && !patch.SetTanggalKeluar && !patch.SetUnit {
		return patch, errors.New("minimal satu field wajib diubah")
	}
	return patch, nil
}
