package routes

import (
	"sort"
	"strings"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/handlers"
	"koperasi-api/internal/services"
)

// RouteEntry adalah satu operasi yang benar-benar didaftarkan oleh `Register`
// atau `RegisterModules`, dalam bentuk path Fiber (`:param`).
type RouteEntry struct {
	Method string
	Path   string
}

// RouteInventory mengembalikan seluruh method+path yang terdaftar oleh
// `Register` + `RegisterModules`, terurut dan tanpa duplikat.
//
// Daftar ini dibangun dengan merakit aplikasi memakai handler zero-value dan
// service `nil`: registrasi route hanya menyusun closure middleware, sehingga
// tidak ada koneksi database, Redis, atau MinIO yang dibuka. Teknik yang sama
// dipakai `ac38_harness_test.go` untuk memeriksa rantai middleware.
//
// Dipakai bersama oleh `cmd/openapi-gen` (menulis `openapi.yaml`) dan
// `openapi_drift_test.go` (menggagalkan uji bila dokumen tertinggal), supaya
// keduanya tidak pernah memakai dua definisi inventaris yang berbeda.
func RouteInventory() []RouteEntry {
	app := fiber.New()
	registerInventoryRoutes(app)
	// `true` menyaring entri `app.Use`/`Group` (prefix middleware tanpa
	// metode nyata), yang akan tampil sebagai `ALL /prefiks` palsu.
	return normalizeRoutes(app.GetRoutes(true))
}

// registerInventoryRoutes merakit aplikasi dengan dependensi zero-value.
//
// `Register` tidak variadic, jadi argumennya ditulis lengkap di sini. Perakitan
// ini sengaja mencerminkan `cmd/api/main.go` apa adanya: bila sebuah modul
// ditambahkan di sana tapi lupa di sini, uji drift tetap hijau padahal
// dokumentasi kurang — karena itu daftar handler di bawah harus diperlakukan
// sebagai bagian dari kontrak registrasi.
func registerInventoryRoutes(app *fiber.App) {
	Register(app,
		&handlers.AuthHandler{},
		&handlers.UserHandler{},
		&handlers.KoperasiHandler{},
		&handlers.JabatanHandler{},
		&handlers.JenisAnggotaHandler{},
		&handlers.UnitKerjaHandler{},
		&handlers.HakAksesHandler{},
		&handlers.DokumenHandler{},
		&handlers.PendaftaranHandler{},
		&handlers.AnggotaHandler{},
		&handlers.PengelolaHandler{},
		&handlers.PengunduranDiriHandler{},
		&handlers.AdminUserHandler{},
		&handlers.AuditLogHandler{},
		nil, // authSvc: hanya dipakai saat request, bukan saat registrasi
		nil, // permSvc
		nil, // rdb
	)

	scopeSvc := services.NewScopeService(nil)
	RegisterModules(app, ModuleDeps{
		ScopeSvc:   scopeSvc,
		Scope:      scopeSvc,
		Pengurus:   &handlers.PengurusHandler{},
		Berkas:     &handlers.BerkasHandler{},
		Simpanan:   &handlers.SimpananHandler{},
		UnitUsaha:  &handlers.UnitUsahaHandler{},
		Retail:     &handlers.RetailHandler{},
		BukuKas:    &handlers.BukuKasHandler{},
		Pengelola:  &handlers.PengelolaUnitHandler{},
		Access:     &handlers.PengelolaAccessHandler{},
		Shu:        &handlers.ShuHandler{},
		Rat:        &handlers.RatHandler{},
		Notifikasi: &handlers.NotifikasiHandler{},
	})
}

// normalizeRoutes membuang entri tanpa path, method bantu Fiber (HEAD
// otomatis), dan duplikat, lalu mengurutkan hasilnya supaya keluaran generator
// stabil antar-jalan.
func normalizeRoutes(routes []fiber.Route) []RouteEntry {
	seen := make(map[RouteEntry]bool, len(routes))
	entries := make([]RouteEntry, 0, len(routes))
	for _, route := range routes {
		if route.Path == "" || !documentedMethod(route.Method) {
			continue
		}
		entry := RouteEntry{Method: route.Method, Path: normalizeTrailingSlash(route.Path)}
		if seen[entry] {
			continue
		}
		seen[entry] = true
		entries = append(entries, entry)
	}
	sort.Slice(entries, func(i, j int) bool {
		if entries[i].Path != entries[j].Path {
			return entries[i].Path < entries[j].Path
		}
		return entries[i].Method < entries[j].Method
	})
	return entries
}

func documentedMethod(method string) bool {
	switch method {
	case fiber.MethodGet, fiber.MethodPost, fiber.MethodPut, fiber.MethodPatch, fiber.MethodDelete:
		return true
	}
	return false
}

// normalizeTrailingSlash menyamakan `/anggota` dan `/anggota/` supaya
// perbandingan dengan dokumen tidak bergantung pada gaya penulisan route.
func normalizeTrailingSlash(path string) string {
	if len(path) > 1 && strings.HasSuffix(path, "/") {
		return strings.TrimRight(path, "/")
	}
	return path
}
