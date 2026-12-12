package handlers

import (
	"errors"
	"io"
	"log"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/models"
	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// RatHandler — endpoint RAT (docs/api/12-rat-endpoints.md R1–R7).
//
// Kewenangan diturunkan dari sesi + DB di service; handler hanya memvalidasi
// bentuk request, memetakan error ke kode kontrak, dan menyajikan respons.
type RatHandler struct {
	service *services.RatService
	audit   *services.AuditService
}

func NewRatHandler(service *services.RatService, audit *services.AuditService) *RatHandler {
	return &RatHandler{service: service, audit: audit}
}

// ----------------------------------------------------------------------------
// R1 — GET /koperasi/:idKoperasi/rat
// ----------------------------------------------------------------------------

func (h *RatHandler) List(c fiber.Ctx) error {
	userID, koperasiID, ok := ratScope(c)
	if !ok {
		return ratAuthError(c)
	}
	page, limit, err := simpananPagination(c)
	if err != nil {
		return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
	}

	filters := services.RatListFilters{Page: page, Limit: limit}
	if raw := strings.TrimSpace(c.Query("tahun")); raw != "" {
		tahun, convErr := strconv.Atoi(raw)
		if convErr != nil || tahun < 1900 || tahun > 2999 {
			return response.Fail(c, 400, "VALIDATION_ERROR", "tahun tidak valid")
		}
		filters.Tahun = &tahun
	}
	if raw := strings.TrimSpace(c.Query("status")); raw != "" {
		filters.Status = &raw
	}

	items, total, err := h.service.List(c.Context(), userID, koperasiID, filters)
	if err != nil {
		return ratServiceError(c, "list rat", err)
	}
	return c.JSON(fiber.Map{
		"success": true, "data": items,
		"meta": fiber.Map{"page": page, "limit": limit, "total": total},
	})
}

// ----------------------------------------------------------------------------
// R2 — GET /koperasi/:idKoperasi/rat/:idRat
// ----------------------------------------------------------------------------

func (h *RatHandler) Detail(c fiber.Ctx) error {
	userID, koperasiID, ok := ratScope(c)
	if !ok {
		return ratAuthError(c)
	}
	idRat, err := strconv.Atoi(c.Params("idRat"))
	if err != nil || idRat <= 0 {
		return response.Fail(c, 404, "RAT_NOT_FOUND", "RAT tidak ditemukan")
	}
	allVersions := c.Query("semua_versi") == "true" || c.Query("semua_versi") == "1"
	item, err := h.service.Detail(c.Context(), userID, koperasiID, idRat, allVersions)
	if err != nil {
		return ratServiceError(c, "get rat", err)
	}
	return response.OK(c, item)
}

// ----------------------------------------------------------------------------
// R3 — POST /koperasi/:idKoperasi/rat
// ----------------------------------------------------------------------------

func (h *RatHandler) Create(c fiber.Ctx) error {
	userID, koperasiID, ok := ratScope(c)
	if !ok {
		return ratAuthError(c)
	}
	key := strings.TrimSpace(c.Get("Idempotency-Key"))
	if key == "" {
		return response.Fail(c, 400, "MISSING_IDEMPOTENCY_KEY",
			"header Idempotency-Key wajib diisi")
	}
	if !services.ValidIdempotencyKey(key) {
		return response.Fail(c, 400, "IDEMPOTENCY_KEY_INVALID",
			"Idempotency-Key harus 8-255 karakter [A-Za-z0-9._:-]")
	}

	var req models.RatScheduleInput
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_JSON", "body tidak dapat diparsing")
	}

	result, err := h.service.CreateSchedule(c.Context(), userID, koperasiID, key, req)
	if err != nil {
		return ratServiceError(c, "create rat", err)
	}
	if result.Claim != nil && result.Claim.Replayed {
		return ratReplay(c, result.Claim)
	}

	body, err := ratJSONBody(c, 201, result.Rat)
	if err != nil {
		return ratServiceError(c, "encode rat", err)
	}
	h.service.CompleteIdempotency(c.Context(), koperasiID, key, 201, body)
	return c.Status(201).Send(body)
}

// ----------------------------------------------------------------------------
// R4 — PATCH /koperasi/:idKoperasi/rat/:idRat
// ----------------------------------------------------------------------------

func (h *RatHandler) Update(c fiber.Ctx) error {
	userID, koperasiID, ok := ratScope(c)
	if !ok {
		return ratAuthError(c)
	}
	idRat, err := strconv.Atoi(c.Params("idRat"))
	if err != nil || idRat <= 0 {
		return response.Fail(c, 404, "RAT_NOT_FOUND", "RAT tidak ditemukan")
	}
	var req models.RatSchedulePatch
	if err := c.Bind().Body(&req); err != nil {
		return response.Fail(c, 400, "INVALID_JSON", "body tidak dapat diparsing")
	}
	// lokasi/tautan: bedakan "tidak dikirim" dari "null eksplisit".
	setOptionalString(c, "lokasi", &req.Lokasi)
	setOptionalString(c, "tautan", &req.Tautan)

	item, err := h.service.UpdateSchedule(c.Context(), userID, koperasiID, idRat, req)
	if err != nil {
		return ratServiceError(c, "update rat", err)
	}
	return response.OK(c, item)
}

// setOptionalString mengisi target hanya bila field benar-benar ada di body.
// Nilai null tetap menghasilkan pointer nil, yang oleh service dibaca sebagai
// "kosongkan kolom" karena field tersebut memang dikirim.
func setOptionalString(c fiber.Ctx, field string, target **string) {
	raw := c.Body()
	if len(raw) == 0 {
		return
	}
	var probe map[string]any
	if err := c.Bind().Body(&probe); err != nil {
		return
	}
	if _, ok := probe[field]; !ok {
		return
	}
	// Field dikirim: nilai null tetap nil, string diisi.
	if *target == nil {
		empty := ""
		*target = &empty
	}
}

// ----------------------------------------------------------------------------
// R5 — POST /koperasi/:idKoperasi/rat/:idRat/dokumen
// ----------------------------------------------------------------------------

// UploadDokumen menerima multipart/form-data (`jenis`, `file`).
// Untuk kompatibilitas klien lama yang masih mengirim metadata JSON, body
// application/json ditolak dengan 422 DOKUMEN_TIDAK_VALID karena kontrak
// produksi mewajibkan berkas nyata.
func (h *RatHandler) UploadDokumen(c fiber.Ctx) error {
	userID, koperasiID, ok := ratScope(c)
	if !ok {
		return ratAuthError(c)
	}
	idRat, err := strconv.Atoi(c.Params("idRat"))
	if err != nil || idRat <= 0 {
		return response.Fail(c, 404, "RAT_NOT_FOUND", "RAT tidak ditemukan")
	}

	jenis := strings.TrimSpace(c.FormValue("jenis"))
	if jenis == "" {
		return response.Fail(c, 422, "DOKUMEN_TIDAK_VALID", "field jenis wajib diisi")
	}
	// Kontrak §6 #7: operasi metadata dan finalisasi object harus idempoten.
	key := strings.TrimSpace(c.Get("Idempotency-Key"))
	if key == "" {
		return response.Fail(c, 400, "MISSING_IDEMPOTENCY_KEY",
			"header Idempotency-Key wajib diisi")
	}
	if !services.ValidIdempotencyKey(key) {
		return response.Fail(c, 400, "IDEMPOTENCY_KEY_INVALID",
			"Idempotency-Key harus 8-255 karakter [A-Za-z0-9._:-]")
	}
	fileHeader, err := c.FormFile("file")
	if err != nil {
		return response.Fail(c, 422, "DOKUMEN_TIDAK_VALID", "field file wajib berisi berkas PDF")
	}
	if fileHeader.Size > services.MaxRatDokumenBytes() {
		return response.Fail(c, 422, "DOKUMEN_TIDAK_VALID", "ukuran berkas maksimal 10 MiB")
	}
	file, err := fileHeader.Open()
	if err != nil {
		return response.Fail(c, 422, "DOKUMEN_TIDAK_VALID", "berkas tidak dapat dibaca")
	}
	defer file.Close()

	content, err := io.ReadAll(io.LimitReader(file, services.MaxRatDokumenBytes()+1))
	if err != nil {
		return response.Fail(c, 422, "DOKUMEN_TIDAK_VALID", "berkas tidak dapat dibaca")
	}
	if int64(len(content)) > services.MaxRatDokumenBytes() {
		return response.Fail(c, 422, "DOKUMEN_TIDAK_VALID", "ukuran berkas maksimal 10 MiB")
	}

	result, err := h.service.UploadDokumen(c.Context(), userID, koperasiID, idRat,
		services.RatUploadInput{
			Jenis: jenis, FileName: fileHeader.Filename,
			MIME: fileHeader.Header.Get("Content-Type"), Content: content,
			Key: key,
		})
	if err != nil {
		return ratServiceError(c, "upload rat document", err)
	}
	if result.Claim != nil && result.Claim.Replayed {
		return ratReplay(c, result.Claim)
	}

	body, err := ratJSONBody(c, 201, result.Rat)
	if err != nil {
		return ratServiceError(c, "encode rat document", err)
	}
	h.service.CompleteIdempotency(c.Context(), koperasiID, key, 201, body)
	return c.Status(201).Send(body)
}

// ----------------------------------------------------------------------------
// R6 — GET /koperasi/:idKoperasi/rat/:idRat/dokumen/:idDokumen
// ----------------------------------------------------------------------------

// DownloadDokumen mengalirkan PDF inline. Bila klien meminta JSON
// (`?format=json`), dikembalikan signed URL privat berumur <= 5 menit.
func (h *RatHandler) DownloadDokumen(c fiber.Ctx) error {
	userID, koperasiID, ok := ratScope(c)
	if !ok {
		return ratAuthError(c)
	}
	idRat, err := strconv.Atoi(c.Params("idRat"))
	if err != nil || idRat <= 0 {
		return response.Fail(c, 404, "RAT_NOT_FOUND", "RAT tidak ditemukan")
	}
	idDokumen, err := strconv.Atoi(c.Params("idDokumen"))
	if err != nil || idDokumen <= 0 {
		return response.Fail(c, 404, "RAT_NOT_FOUND", "Dokumen RAT tidak ditemukan")
	}

	ref, err := h.service.DokumenUntukUnduh(c.Context(), userID, koperasiID, idRat, idDokumen)
	if err != nil {
		return ratServiceError(c, "resolve rat document", err)
	}

	if c.Query("format") == "json" {
		signed, err := h.service.DokumenSignedURL(ref)
		if err != nil {
			log.Printf("[RAT] signed url gagal: %v", err)
			return response.Fail(c, 500, "INTERNAL_ERROR", "gagal membuat tautan dokumen")
		}
		safeURL, okURL := services.RatDocumentRefURL(signed)
		if !okURL {
			return response.Fail(c, 500, "INTERNAL_ERROR", "tautan dokumen tidak valid")
		}
		return response.OK(c, fiber.Map{
			"url": safeURL, "expires_in": 300, "mime": ref.MIME, "nama_file": ref.NamaFileAsli,
		})
	}

	content, err := h.service.DokumenStream(c.Context(), ref)
	if err != nil {
		log.Printf("[RAT] baca dokumen gagal: %v", err)
		return response.Fail(c, 404, "RAT_NOT_FOUND", "Dokumen RAT tidak ditemukan")
	}
	c.Set("Content-Type", ref.MIME)
	c.Set("Content-Disposition", "inline; filename=\""+services.SanitizeRatFileName(ref.NamaFileAsli)+"\"")
	c.Set("X-Content-Type-Options", "nosniff")
	return c.Status(200).Send(content)
}

// ----------------------------------------------------------------------------
// R7 — GET /koperasi/:idKoperasi/rat/:idRat/dokumen
// ----------------------------------------------------------------------------

func (h *RatHandler) ListDokumen(c fiber.Ctx) error {
	userID, koperasiID, ok := ratScope(c)
	if !ok {
		return ratAuthError(c)
	}
	idRat, err := strconv.Atoi(c.Params("idRat"))
	if err != nil || idRat <= 0 {
		return response.Fail(c, 404, "RAT_NOT_FOUND", "RAT tidak ditemukan")
	}
	var jenis *string
	if raw := strings.TrimSpace(c.Query("jenis")); raw != "" {
		jenis = &raw
	}
	items, err := h.service.ListDokumen(c.Context(), userID, koperasiID, idRat, jenis)
	if err != nil {
		return ratServiceError(c, "list rat documents", err)
	}
	return response.OK(c, items)
}

// ----------------------------------------------------------------------------
// Helper
// ----------------------------------------------------------------------------

func ratScope(c fiber.Ctx) (int, int, bool) {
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

func ratAuthError(c fiber.Ctx) error {
	if userID, ok := simpananUserID(c); !ok || userID <= 0 {
		return response.Fail(c, 401, "UNAUTHORIZED", "sesi tidak valid")
	}
	return response.Fail(c, 400, "VALIDATION_ERROR", "idKoperasi harus berupa bilangan positif")
}

// ratReplay menyajikan respons tersimpan untuk Idempotency-Key yang sama.
func ratReplay(c fiber.Ctx, claim *services.IdempotencyClaim) error {
	c.Set("Idempotent-Replayed", "true")
	return c.Status(claim.HTTPStatus).Send(claim.Body)
}

// ratJSONBody menyusun body sukses kanonik untuk disimpan pada idempotency.
func ratJSONBody(c fiber.Ctx, status int, data any) ([]byte, error) {
	// Fiber v3 menyediakan encoder JSON pada app; gunakan helper yang sama agar
	// format body identik dengan respons normal.
	app := c.App()
	if app == nil {
		return nil, errors.New("app tidak tersedia")
	}
	return app.Config().JSONEncoder(fiber.Map{"success": true, "data": data})
}

func ratServiceError(c fiber.Ctx, operation string, err error) error {
	var conflict *services.RatTahunConflict
	switch {
	case errors.As(err, &conflict):
		return response.FailWithDetails(c, 409, "RAT_TAHUN_SUDAH_ADA",
			"Sudah ada jadwal RAT aktif untuk tahun buku tersebut",
			fiber.Map{"id_rat": conflict.IDRat})
	case errors.Is(err, services.ErrRatNotFound):
		return response.Fail(c, 404, "RAT_NOT_FOUND", "RAT tidak ditemukan")
	case errors.Is(err, services.ErrRatTerkunci):
		return response.Fail(c, 409, "RAT_TERKUNCI",
			"RAT yang sudah selesai atau dibatalkan tidak dapat diubah")
	case errors.Is(err, services.ErrRatPeriodeBerakhir):
		return response.Fail(c, 409, "PERIODE_UNGGAH_BERAKHIR",
			"Periode unggah dokumen LHP sudah berakhir")
	case errors.Is(err, services.ErrRatDokumenTidakValid):
		return response.Fail(c, 422, "DOKUMEN_TIDAK_VALID",
			"Berkas harus PDF valid dengan ukuran maksimal 10 MiB")
	case errors.Is(err, services.ErrRatInvalidInput):
		return response.Fail(c, 422, "VALIDATION_ERROR", "Jadwal, mode, atau agenda tidak valid")
	case errors.Is(err, services.ErrRatForbidden):
		return response.Fail(c, 403, "FORBIDDEN", "peran atau permission tidak cukup")
	case errors.Is(err, services.ErrScopeForbidden):
		return response.Fail(c, 403, "FORBIDDEN", "peran atau permission tidak cukup")
	case errors.Is(err, services.ErrIdempotencyMissing):
		return response.Fail(c, 400, "MISSING_IDEMPOTENCY_KEY",
			"header Idempotency-Key wajib diisi")
	case errors.Is(err, services.ErrIdempotencyInvalid):
		return response.Fail(c, 400, "IDEMPOTENCY_KEY_INVALID",
			"Idempotency-Key harus 8-255 karakter [A-Za-z0-9._:-]")
	case errors.Is(err, services.ErrIdempotencyReused):
		return response.Fail(c, 422, "IDEMPOTENCY_KEY_REUSED",
			"Idempotency-Key sudah dipakai untuk payload berbeda")
	case errors.Is(err, services.ErrIdempotencyInProgress):
		c.Set("Retry-After", "2")
		return response.Fail(c, 409, "REQUEST_IN_PROGRESS",
			"Permintaan dengan Idempotency-Key yang sama sedang diproses")
	}
	log.Printf("[RAT] %s gagal: %v", operation, err)
	return response.Fail(c, 500, "INTERNAL_ERROR", "terjadi kesalahan pada modul RAT")
}
