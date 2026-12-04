package handlers

import (
	"errors"
	"log"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/services"
	"koperasi-api/internal/storage"
	"koperasi-api/pkg/response"
)

// BerkasHandler — GET /berkas/:idBerkas
// (docs/api/06-pengurus-endpoints.md #11).
//
// Berkas disimpan privat di MinIO; endpoint ini mengalirkannya setelah
// memverifikasi bahwa pemanggil adalah pengurus koperasi pemilik berkas atau
// pemilik pendaftaran itu sendiri.
type BerkasHandler struct {
	service *services.PengurusService
	storage *storage.MinIOStorage
}

func NewBerkasHandler(service *services.PengurusService, objectStorage *storage.MinIOStorage) *BerkasHandler {
	return &BerkasHandler{service: service, storage: objectStorage}
}

// Batas baca sama dengan batas unggah dokumen pendaftaran.
const maxBerkasStreamBytes = 5 * 1024 * 1024

func (h *BerkasHandler) Download(c fiber.Ctx) error {
	userID, ok := simpananUserID(c)
	if !ok {
		return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	id, err := strconv.Atoi(c.Params("idBerkas"))
	if err != nil || id <= 0 {
		return response.Fail(c, 404, "BERKAS_NOT_FOUND", "berkas tidak ditemukan")
	}

	path, namaFile, mime, err := h.service.BerkasForDownload(c.Context(), userID, id)
	if errors.Is(err, services.ErrPengurusNotFound) ||
		errors.Is(err, services.ErrPengurusBerkasForbidden) {
		return response.Fail(c, 404, "BERKAS_NOT_FOUND", "berkas tidak ditemukan")
	}
	if err != nil {
		log.Printf("[BERKAS] resolusi akses gagal: %v", err)
		return response.Fail(c, 500, "INTERNAL_ERROR", "gagal mengambil berkas")
	}

	content, err := h.storage.Read(c.Context(), path, maxBerkasStreamBytes)
	if err != nil {
		log.Printf("[BERKAS] baca objek gagal: %v", err)
		return response.Fail(c, 404, "BERKAS_NOT_FOUND", "berkas tidak ditemukan")
	}

	c.Set("Content-Type", mime)
	c.Set("Content-Disposition", "inline; filename=\""+sanitizeBerkasName(namaFile)+"\"")
	c.Set("X-Content-Type-Options", "nosniff")
	return c.Status(200).Send(content)
}

// sanitizeBerkasName membersihkan nama file sebelum masuk header agar tidak
// bisa menyuntikkan header tambahan atau traversal.
func sanitizeBerkasName(name string) string {
	base := filepath.Base(strings.ReplaceAll(name, "\\", "/"))
	base = strings.Map(func(r rune) rune {
		switch r {
		case '"', '\r', '\n', 0:
			return -1
		}
		if r < 0x20 {
			return -1
		}
		return r
	}, base)
	if base == "" || base == "." || base == ".." {
		return "berkas"
	}
	return base
}
