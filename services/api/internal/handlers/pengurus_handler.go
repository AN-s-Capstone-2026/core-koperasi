package handlers

import (
	"errors"
	"log"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/models"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// PengurusHandler — endpoint Dashboard Pengurus
// (docs/api/06-pengurus-endpoints.md).
type PengurusHandler struct {
	service *services.PengurusService
	audit   *services.AuditService
}

func NewPengurusHandler(service *services.PengurusService, audit *services.AuditService) *PengurusHandler {
	return &PengurusHandler{service: service, audit: audit}
}

// ----------------------------------------------------------------------------
// GET /me/pengurus
// ----------------------------------------------------------------------------

func (h *PengurusHandler) MePositions(c fiber.Ctx) error {
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	items, err := h.service.Positions(c.Context(), userID)
	if err != nil {
		log.Printf("[PENGURUS] positions failed: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mengambil jabatan pengurus")
	}
	return response.OK(c, items)
}

// ----------------------------------------------------------------------------
// Konfigurasi pendaftaran #4/#5
// ----------------------------------------------------------------------------

func (h *PengurusHandler) RegistrationConfiguration(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	result, err := h.service.RegistrationConfiguration(c.Context(), userID, koperasiID)
	if err != nil {
		return pengurusServiceError(c, "get registration configuration", err)
	}
	return response.OK(c, result)
}

type syaratBerkasRequest struct {
	IDSyarat   int      `json:"id_syarat"`
	NamaBerkas string   `json:"nama_berkas"`
	Wajib      bool     `json:"wajib"`
	TipeFile   []string `json:"tipe_file"`
	MaxSizeKB  int      `json:"max_size_kb"`
	Urutan     int      `json:"urutan"`
}

type registrationConfigurationRequest struct {
	Status       string               `json:"status"`
	SyaratBerkas []syaratBerkasRequest `json:"syarat_berkas"`
}

func (h *PengurusHandler) SaveRegistrationConfiguration(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	var req registrationConfigurationRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	items := make([]models.SyaratBerkas, 0, len(req.SyaratBerkas))
	for i, s := range req.SyaratBerkas {
		urutan := s.Urutan
		if urutan <= 0 {
			urutan = i + 1
		}
		items = append(items, models.SyaratBerkas{
			IDSyarat: s.IDSyarat, NamaBerkas: strings.TrimSpace(s.NamaBerkas),
			Wajib: s.Wajib, TipeFile: s.TipeFile, MaxSizeKB: s.MaxSizeKB, Urutan: urutan,
		})
	}
	result, err := h.service.SaveRegistrationConfiguration(c.Context(), userID, koperasiID,
		services.SaveConfigurationInput{Status: req.Status, SyaratBerkas: items})
	if err != nil {
		return pengurusServiceError(c, "save registration configuration", err)
	}
	return response.OK(c, result)
}

// ----------------------------------------------------------------------------
// Verifikasi pendaftaran #6/#7/#8/#9/#10
// ----------------------------------------------------------------------------

func (h *PengurusHandler) ListRegistrations(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	var status *string
	if raw := c.Query("status"); raw != "" {
		status = &raw
	}
	var query *string
	if raw := c.Query("q"); raw != "" {
		query = &raw
	}
	items, total, err := h.service.ListRegistrations(c.Context(), userID, koperasiID,
		status, query, page, limit)
	if err != nil {
		return pengurusServiceError(c, "list registrations", err)
	}
	return c.JSON(fiber.Map{
		"success": true, "data": items,
		"meta": fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

func (h *PengurusHandler) RegistrationDetail(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	id, err := strconv.Atoi(c.Params("idPendaftaran"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idPendaftaran harus berupa bilangan positif")
	}
	item, err := h.service.RegistrationDetail(c.Context(), userID, koperasiID, id)
	if err != nil {
		return pengurusServiceError(c, "get registration detail", err)
	}
	return response.OK(c, item)
}

type registrationStatusRequest struct {
	Status string `json:"status"`
}

// MoveRegistrationToReview — PATCH status Diajukan → Ditinjau.
func (h *PengurusHandler) MoveRegistrationToReview(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	id, err := strconv.Atoi(c.Params("idPendaftaran"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idPendaftaran harus berupa bilangan positif")
	}
	var req registrationStatusRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	if req.Status != "Ditinjau" {
		return response.Fail(c, 409, "INVALID_STATUS_TRANSITION",
			"transisi status hanya Diajukan -> Ditinjau")
	}
	if err := h.service.MoveRegistrationToReview(c.Context(), userID, koperasiID, id); err != nil {
		return pengurusServiceError(c, "move registration to review", err)
	}
	return response.Message(c, 200, "Status formulir diperbarui")
}

func (h *PengurusHandler) ApproveRegistration(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	id, err := strconv.Atoi(c.Params("idPendaftaran"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idPendaftaran harus berupa bilangan positif")
	}
	result, err := h.service.ApproveRegistration(c.Context(), userID, koperasiID, id)
	if err != nil {
		return pengurusServiceError(c, "approve registration", err)
	}
	return response.OK(c, fiber.Map{
		"message":       "Pendaftaran disetujui",
		"id_anggota":    result.IDAnggota,
		"no_anggota":    result.NomorAnggota,
		"status_ratifikasi": result.StatusRatifikasi,
		"catatan":       result.Catatan,
	})
}

type rejectRegistrationRequest struct {
	Alasan string `json:"alasan"`
}

func (h *PengurusHandler) RejectRegistration(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	id, err := strconv.Atoi(c.Params("idPendaftaran"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idPendaftaran harus berupa bilangan positif")
	}
	var req rejectRegistrationRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	if len(strings.TrimSpace(req.Alasan)) < 1 {
		return response.Fail(c, 400, "MISSING_FIELD", "alasan wajib diisi")
	}
	if err := h.service.RejectRegistration(c.Context(), userID, koperasiID, id, req.Alasan); err != nil {
		return pengurusServiceError(c, "reject registration", err)
	}
	return response.Message(c, 200, "Pendaftaran ditolak")
}

// ----------------------------------------------------------------------------
// Buku anggota #12/#13/#14
// ----------------------------------------------------------------------------

func (h *PengurusHandler) ListMembers(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}
	filters := services.MemberListFilters{Page: page, Limit: limit}
	if raw := c.Query("q"); raw != "" {
		filters.Query = &raw
	}
	if raw := c.Query("status"); raw != "" {
		filters.Status = &raw
	}
	if raw := c.Query("id_jenis_anggota"); raw != "" {
		v, err := strconv.Atoi(raw)
		if err != nil || v <= 0 {
			return response.Fail(c, 400, "VALIDATION_ERROR", "id_jenis_anggota tidak valid")
		}
		filters.JenisID = &v
	}
	if raw := c.Query("id_unit_kerja"); raw != "" {
		v, err := strconv.Atoi(raw)
		if err != nil || v <= 0 {
			return response.Fail(c, 400, "VALIDATION_ERROR", "id_unit_kerja tidak valid")
		}
		filters.UnitKerjaID = &v
	}

	items, total, err := h.service.ListMembers(c.Context(), userID, koperasiID, filters)
	if err != nil {
		return pengurusServiceError(c, "list members", err)
	}
	for i := range items {
		items[i].NIK = maskNIK(items[i].NIK)
	}
	return c.JSON(fiber.Map{
		"success": true, "data": items,
		"meta": fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

func (h *PengurusHandler) MemberDetail(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	id, err := strconv.Atoi(c.Params("idAnggota"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idAnggota harus berupa bilangan positif")
	}
	item, err := h.service.MemberDetail(c.Context(), userID, koperasiID, id)
	if err != nil {
		return pengurusServiceError(c, "get member detail", err)
	}
	return response.OK(c, maskMemberDetail(item))
}

type memberPatchRequest struct {
	NoAnggota         *string `json:"no_anggota"`
	IDJenisAnggota    *int    `json:"id_jenis_anggota"`
	StatusKeanggotaan *string `json:"status_keanggotaan"`
	TanggalMasuk      *string `json:"tanggal_masuk"`
	TanggalKeluar     *string `json:"tanggal_keluar"`
	IDUnitKerja       *int    `json:"id_unit_kerja"`
}

func (h *PengurusHandler) UpdateMember(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	id, err := strconv.Atoi(c.Params("idAnggota"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idAnggota harus berupa bilangan positif")
	}
	var req memberPatchRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}

	var masuk, keluar *time.Time
	if req.TanggalMasuk != nil {
		parsed, perr := parseDateOnly(*req.TanggalMasuk)
		if perr != nil {
			return response.Fail(c, 400, "VALIDATION_ERROR", "tanggal_masuk harus YYYY-MM-DD")
		}
		masuk = parsed
	}
	setTanggalKeluar := req.TanggalKeluar != nil
	if setTanggalKeluar && strings.TrimSpace(*req.TanggalKeluar) != "" {
		parsed, perr := parseDateOnly(*req.TanggalKeluar)
		if perr != nil {
			return response.Fail(c, 400, "VALIDATION_ERROR", "tanggal_keluar harus YYYY-MM-DD")
		}
		keluar = parsed
	}

	// id_unit_kerja: null (lepas unit) vs tidak dikirim (tidak diubah).
	setUnit := false
	var unitID *int
	if raw := c.Body(); len(raw) > 0 {
		var probe map[string]any
		if err := c.Bind().Body(&probe); err == nil {
			if _, ok := probe["id_unit_kerja"]; ok {
				setUnit = true
				unitID = req.IDUnitKerja
			}
		}
	}

	item, err := h.service.UpdateMember(c.Context(), userID, koperasiID, id,
		req.NoAnggota, req.IDJenisAnggota, req.StatusKeanggotaan,
		masuk, keluar, setTanggalKeluar, unitID, setUnit)
	if err != nil {
		return pengurusServiceError(c, "update member", err)
	}
	return response.OK(c, maskMemberDetail(item))
}

// ----------------------------------------------------------------------------
// Dropdown #15/#16/#17 + peran #20
// ----------------------------------------------------------------------------

func (h *PengurusHandler) JenisAnggotaOptions(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	items, err := h.service.JenisAnggotaOptions(c.Context(), userID, koperasiID)
	if err != nil {
		return pengurusServiceError(c, "jenis anggota options", err)
	}
	return response.OK(c, items)
}

func (h *PengurusHandler) UnitKerjaOptions(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	items, err := h.service.UnitKerjaOptions(c.Context(), userID, koperasiID)
	if err != nil {
		return pengurusServiceError(c, "unit kerja options", err)
	}
	return response.OK(c, items)
}

func (h *PengurusHandler) JabatanOptions(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	items, err := h.service.JabatanOptions(c.Context(), userID, koperasiID)
	if err != nil {
		return pengurusServiceError(c, "jabatan options", err)
	}
	return response.OK(c, items)
}

func (h *PengurusHandler) PeranOptions(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	items, err := h.service.PeranOptions(c.Context(), userID, koperasiID)
	if err != nil {
		return pengurusServiceError(c, "peran options", err)
	}
	return response.OK(c, items)
}

// ----------------------------------------------------------------------------
// Jabatan anggota #18/#19
// ----------------------------------------------------------------------------

type addPositionRequest struct {
	IDJabatan      int     `json:"id_jabatan"`
	PeriodeMulai   string  `json:"periode_mulai"`
	PeriodeSelesai *string `json:"periode_selesai"`
	NoSK           string  `json:"no_sk"`
	TanggalSK      string  `json:"tanggal_sk"`
}

func (h *PengurusHandler) AddMemberPosition(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	id, err := strconv.Atoi(c.Params("idAnggota"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idAnggota harus berupa bilangan positif")
	}
	var req addPositionRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	item, err := h.service.AddMemberPosition(c.Context(), userID, koperasiID, id,
		services.JabatanPositionInput{
			IDJabatan: req.IDJabatan, PeriodeMulai: req.PeriodeMulai,
			PeriodeSelesai: req.PeriodeSelesai, NoSK: req.NoSK, TanggalSK: req.TanggalSK,
		})
	if err != nil {
		return pengurusServiceError(c, "add member position", err)
	}
	return response.Created(c, maskMemberDetail(item))
}

type patchPositionRequest struct {
	PeriodeMulai   *string `json:"periode_mulai"`
	PeriodeSelesai *string `json:"periode_selesai"`
	NoSK           *string `json:"no_sk"`
	TanggalSK      *string `json:"tanggal_sk"`
	Status         *string `json:"status"`
}

func (h *PengurusHandler) UpdateMemberPosition(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	idAnggota, err := strconv.Atoi(c.Params("idAnggota"))
	if err != nil || idAnggota <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idAnggota harus berupa bilangan positif")
	}
	idJabatan, err := strconv.Atoi(c.Params("idJabatan"))
	if err != nil || idJabatan <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idJabatan harus berupa bilangan positif")
	}
	var req patchPositionRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	if req.Status != nil && *req.Status != "Aktif" && *req.Status != "Selesai" && *req.Status != "Dibatalkan" {
		return response.Fail(c, 400, "VALIDATION_ERROR", "status jabatan tidak valid")
	}
	item, err := h.service.UpdateMemberPosition(c.Context(), userID, koperasiID, idAnggota, idJabatan,
		services.JabatanPositionPatch{
			PeriodeMulai: req.PeriodeMulai, PeriodeSelesai: req.PeriodeSelesai,
			NoSK: req.NoSK, TanggalSK: req.TanggalSK, Status: req.Status,
		})
	if err != nil {
		return pengurusServiceError(c, "update member position", err)
	}
	return response.OK(c, maskMemberDetail(item))
}

// ----------------------------------------------------------------------------
// Peran anggota #21
// ----------------------------------------------------------------------------

type changeRoleRequest struct {
	// id_peran wajib ada, boleh null (melepas peran) — karena itu pointer
	// dibungkus struct agar "tidak dikirim" bisa dibedakan dari "null".
	IDPeran      *int    `json:"id_peran"`
	PeriodeMulai string  `json:"periode_mulai"`
	NoSK         *string `json:"no_sk"`
	TanggalSK    *string `json:"tanggal_sk"`
	Catatan      *string `json:"catatan"`
}

func (h *PengurusHandler) ChangeMemberRole(c fiber.Ctx) error {
	userID, koperasiID, ok := pengurusScope(c)
	if !ok {
		return pengurusAuthError(c)
	}
	id, err := strconv.Atoi(c.Params("idAnggota"))
	if err != nil || id <= 0 {
		return response.Fail(c, 400, "VALIDATION_ERROR", "idAnggota harus berupa bilangan positif")
	}
	var req changeRoleRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", "format request tidak valid")
	}
	result, err := h.service.ChangeMemberRole(c.Context(), userID, koperasiID, id,
		services.PeranChangeInput{
			IDPeran: req.IDPeran, PeriodeMulai: req.PeriodeMulai,
			NoSK: req.NoSK, TanggalSK: req.TanggalSK, Catatan: req.Catatan,
		})
	if err != nil {
		return pengurusServiceError(c, "change member role", err)
	}
	// Bentuk #13 menyertakan data INDIVIDU; masking wajib juga di sini.
	maskMemberDetail(&result.BukuAnggotaDetail)
	if result.Berubah {
		return c.Status(200).JSON(fiber.Map{
			"success": true,
			"message": "Peran anggota diperbarui",
			"data":    result,
		})
	}
	return response.OK(c, result)
}

// ----------------------------------------------------------------------------
// Helper
// ----------------------------------------------------------------------------

func pengurusScope(c fiber.Ctx) (int, int, bool) {
	userID, ok := c.Locals("user_id").(int)
	if !ok || userID <= 0 {
		return 0, 0, false
	}
	koperasiID, err := strconv.Atoi(c.Params("idKoperasi"))
	if err != nil || koperasiID <= 0 {
		return 0, 0, false
	}
	return userID, koperasiID, true
}

func pengurusAuthError(c fiber.Ctx) error {
	return response.Fail(c, 400, "VALIDATION_ERROR", "idKoperasi harus berupa bilangan positif")
}

func pengurusServiceError(c fiber.Ctx, operation string, err error) error {
	switch {
	case errors.Is(err, services.ErrPengurusNoActiveRole),
		errors.Is(err, services.ErrPengurusForbidden):
		return response.Fail(c, 403, "FORBIDDEN", "tidak memiliki hak akses pada koperasi ini")
	case errors.Is(err, services.ErrPengurusNotFound):
		return response.Fail(c, 404, notFoundCodeFor(operation), "data tidak ditemukan")
	case errors.Is(err, services.ErrPengurusInvalidInput):
		return response.Fail(c, 400, "VALIDATION_ERROR", "data yang dikirim tidak valid")
	case errors.Is(err, services.ErrPengurusAlasanRequired):
		return response.Fail(c, 400, "MISSING_FIELD", "alasan wajib diisi")
	case errors.Is(err, services.ErrPengurusTransition):
		return response.Fail(c, 409, "INVALID_STATUS_TRANSITION", "transisi status tidak sah")
	case errors.Is(err, services.ErrPengurusMemberExists):
		if operation == "update member" {
			return response.Fail(c, 409, "NO_ANGGOTA_DUPLICATE", "nomor anggota sudah digunakan")
		}
		return response.Fail(c, 409, "ANGGOTA_EXISTS", "individu sudah menjadi anggota koperasi")
	case errors.Is(err, services.ErrPengurusKeluarDate):
		return response.Fail(c, 400, "VALIDATION_ERROR",
			"tanggal_keluar wajib dan tidak boleh sebelum tanggal_masuk")
	case errors.Is(err, services.ErrPengurusPositionExists):
		if operation == "update member" {
			return response.Fail(c, 409, "HAS_ACTIVE_JABATAN", "anggota masih memiliki jabatan aktif")
		}
		return response.Fail(c, 409, "JABATAN_AKTIF_DUPLICATE", "anggota sudah memegang jabatan ini")
	case errors.Is(err, services.ErrPengurusJabatanNotFound):
		return response.Fail(c, 404, "JABATAN_NOT_FOUND", "jabatan tidak ditemukan pada struktur koperasi")
	case errors.Is(err, services.ErrPengurusMemberPositionNotFound):
		return response.Fail(c, 404, "JABATAN_ANGGOTA_NOT_FOUND",
			"periode jabatan anggota tidak ditemukan")
	case errors.Is(err, services.ErrPengurusRoleNotFound):
		return response.Fail(c, 404, "PERAN_NOT_FOUND", "peran tidak ditemukan")
	case errors.Is(err, services.ErrPengurusRoleIncomplete):
		return response.Fail(c, 400, "VALIDATION_ERROR",
			"no_sk dan tanggal_sk wajib lengkap; tanggal_sk tidak boleh melewati periode_mulai")
	case errors.Is(err, services.ErrPengurusMemberInactive):
		return response.Fail(c, 409, "ANGGOTA_TIDAK_AKTIF", "anggota tidak aktif")
	case errors.Is(err, services.ErrPengurusBerkasForbidden):
		return response.Fail(c, 404, "BERKAS_NOT_FOUND", "berkas tidak ditemukan")
	}
	log.Printf("[PENGURUS] %s failed: %v", operation, err)
	return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada modul pengurus")
}

// notFoundCodeFor memilih kode error 404 sesuai kontrak tiap endpoint.
func notFoundCodeFor(operation string) string {
	switch operation {
	case "get registration detail", "move registration to review",
		"approve registration", "reject registration":
		return "PENDAFTARAN_NOT_FOUND"
	case "get member detail", "update member", "add member position",
		"update member position", "change member role":
		return "ANGGOTA_NOT_FOUND"
	default:
		return "NOT_FOUND"
	}
}

// maskMemberDetail menyamarkan NIK & telepon sesuai data dictionary.
func maskMemberDetail(item *models.BukuAnggotaDetail) *models.BukuAnggotaDetail {
	if item == nil {
		return item
	}
	item.Individu.NIK = maskNIK(item.Individu.NIK)
	phones := make([]string, len(item.Individu.NoTelepon))
	for i, p := range item.Individu.NoTelepon {
		phones[i] = maskPhone(p)
	}
	item.Individu.NoTelepon = phones
	return item
}

func parseDateOnly(value string) (*time.Time, error) {
	parsed, err := time.Parse("2006-01-02", strings.TrimSpace(value))
	if err != nil {
		return nil, err
	}
	return &parsed, nil
}
