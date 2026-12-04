package routes

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/handlers"
	"koperasi-api/internal/middleware"
	"koperasi-api/internal/services"
)

// Uji AC6: rute lama yang sudah digantikan wajib mengirim sinyal deprecation
// yang bisa dibaca mesin, dan rute yang masih satu-satunya jalur untuk
// fungsinya tidak boleh mengaku deprecated.
//
// Aplikasi dirakit dengan handler zero-value dan service `nil`. Uji tingkat
// `Register` hanya memakai route yang dijaga `AuthRequired`, sehingga
// permintaan tanpa header Authorization ditolak 401 sebelum handler menyentuh
// service. Justru itu yang dibuktikan: middleware deprecation dipasang sebelum
// gerbang otorisasi, jadi 401 pun tetap membawa header. Kalau middleware itu
// dipindah ke belakang `AuthRequired`, uji ini gagal.
func legacyApp() *fiber.App {
	app := fiber.New()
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
		nil, // authSvc: gerbang auth menolak sebelum service dipakai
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
	return app
}

// headerDeprecation mengirim permintaan tanpa kredensial dan mengembalikan
// header Deprecation/Link dari respons 401.
func headerDeprecation(t *testing.T, app *fiber.App, method, path string) (deprecation, link string) {
	t.Helper()

	res, err := app.Test(httptest.NewRequest(method, path, nil))
	if err != nil {
		t.Fatalf("%s %s: %v", method, path, err)
	}
	defer res.Body.Close()

	// 401 membuktikan path benar-benar terdaftar dan gerbang auth berjalan
	// sesudah middleware deprecation.
	if res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("%s %s: status = %d, want 401", method, path, res.StatusCode)
	}
	return res.Header.Get("Deprecation"), res.Header.Get("Link")
}

// TestDeprecationMiddlewareMarksLegacyPaths menguji middleware secara langsung.
//
// Di sini bisa dipakai route publik (yang di aplikasi asli menyentuh service),
// karena route-nya stub 204. Yang diuji perilaku pencocokan: bentuk parameter,
// garis miring akhir, query string, metode, dan path ber-scope koperasi.
func TestDeprecationMiddlewareMarksLegacyPaths(t *testing.T) {
	legacy := []middleware.DeprecatedRoute{
		{Method: "GET", Path: "/anggota", Successor: "/koperasi/{idKoperasi}/anggota"},
		{Method: "DELETE", Path: "/anggota/:id", Successor: "/koperasi/{idKoperasi}/anggota/{idAnggota}"},
	}

	noop := func(c fiber.Ctx) error { return c.SendStatus(http.StatusNoContent) }
	app := fiber.New()
	app.Use(middleware.DeprecatedRoutes(legacy))
	// Path permintaan yang perlu dicocokkan, termasuk yang tidak terdaftar
	// sebagai route nyata; stub ini hanya memberi respons akhir.
	app.Get("/anggota", noop)
	app.Delete("/anggota/:id", noop)
	app.Get("/jabatan-anggota", noop)
	app.Get("/koperasi/:idKoperasi/anggota", noop)
	app.Get("/koperasi/:idKoperasi/anggota/:idAnggota", noop)

	cases := []struct {
		name, method, path string
		deprecated         bool
	}{
		{"path legacy", "GET", "/anggota", true},
		{"garis miring akhir", "GET", "/anggota/", true},
		{"query string", "GET", "/anggota?status=Aktif", true},
		{"parameter cocok", "DELETE", "/anggota/7", true},
		{"metode lain", "POST", "/anggota", false},
		{"path lain", "GET", "/jabatan-anggota", false},
		{"successor ber-scope", "GET", "/koperasi/1/anggota", false},
		{"successor ber-scope berparameter", "GET", "/koperasi/1/anggota/7", false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			res, err := app.Test(httptest.NewRequest(tc.method, tc.path, nil))
			if err != nil {
				t.Fatalf("request: %v", err)
			}
			defer res.Body.Close()

			got := res.Header.Get("Deprecation")
			if tc.deprecated && got != "true" {
				t.Errorf("%s %s: Deprecation = %q, want \"true\"", tc.method, tc.path, got)
			}
			if !tc.deprecated && got != "" {
				t.Errorf("%s %s: Deprecation = %q, want empty", tc.method, tc.path, got)
			}
		})
	}
}

func TestLegacyRoutesSendDeprecationSignal(t *testing.T) {
	app := legacyApp()

	cases := []struct {
		method, path string
		successor    string
	}{
		{"GET", "/anggota", "/koperasi/{idKoperasi}/anggota"},
		{"POST", "/anggota", "/koperasi/{idKoperasi}/anggota"},
		{"GET", "/anggota/7", "/koperasi/{idKoperasi}/anggota/{idAnggota}"},
		{"PATCH", "/anggota/7", "/koperasi/{idKoperasi}/anggota/{idAnggota}"},
		{"DELETE", "/anggota/7", "/koperasi/{idKoperasi}/anggota/{idAnggota}"},
		{"PATCH", "/pendaftaran-anggota/7/status", "/koperasi/{idKoperasi}/pendaftaran/{idPendaftaran}/status"},
		{"POST", "/pendaftaran-anggota/7/setujui", "/koperasi/{idKoperasi}/pendaftaran/{idPendaftaran}/setujui"},
		{"POST", "/pendaftaran-anggota/7/tolak", "/koperasi/{idKoperasi}/pendaftaran/{idPendaftaran}/tolak"},
		{"GET", "/pengelola", "/koperasi/{idKoperasi}/pengelola"},
		{"POST", "/pengelola", "/koperasi/{idKoperasi}/pengelola"},
		{"GET", "/pengelola/7", "/koperasi/{idKoperasi}/pengelola/{idPengelola}"},
		{"PATCH", "/pengelola/7", "/koperasi/{idKoperasi}/pengelola/{idPengelola}"},
		{"DELETE", "/pengelola/7", "/koperasi/{idKoperasi}/pengelola/{idPengelola}"},
		{"POST", "/jabatan-anggota", "/koperasi/{idKoperasi}/anggota/{idAnggota}/jabatan"},
		{"PATCH", "/jabatan-anggota/3/9", "/koperasi/{idKoperasi}/anggota/{idAnggota}/jabatan/{idJabatan}"},
		{"DELETE", "/jabatan-anggota/3/9", "/koperasi/{idKoperasi}/anggota/{idAnggota}/jabatan/{idJabatan}"},
	}

	for _, tc := range cases {
		deprecation, link := headerDeprecation(t, app, tc.method, tc.path)
		if deprecation != "true" {
			t.Errorf("%s %s: Deprecation = %q, want \"true\"", tc.method, tc.path, deprecation)
		}
		want := "<" + tc.successor + `>; rel="successor-version"`
		if link != want {
			t.Errorf("%s %s: Link = %q, want %q", tc.method, tc.path, link, want)
		}
	}
}

// TestStillActiveLegacyRoutesAreNotDeprecated menjaga agar rute yang belum
// punya pengganti tidak ditandai deprecated. Menandainya akan menyesatkan
// klien: tidak ada endpoint lain yang bisa dipanggil untuk fungsi tersebut.
func TestStillActiveLegacyRoutesAreNotDeprecated(t *testing.T) {
	app := legacyApp()

	cases := []struct{ method, path string }{
		{"GET", "/anggota/7/riwayat"},
		{"POST", "/pendaftaran-anggota"},
		{"GET", "/pendaftaran-anggota"},
		{"GET", "/pendaftaran-anggota/7"},
		{"POST", "/pendaftaran-anggota/7/submit"},
		{"DELETE", "/pendaftaran-anggota/7"},
		{"GET", "/pendaftaran-anggota/7/riwayat"},
		{"GET", "/users"},
		{"GET", "/users/7"},
		{"PATCH", "/users/7"},
		{"GET", "/audit-log"},
		{"GET", "/audit-log/7"},
		{"GET", "/dokumen/7"},
	}

	for _, tc := range cases {
		deprecation, link := headerDeprecation(t, app, tc.method, tc.path)
		if deprecation != "" || link != "" {
			t.Errorf("%s %s: masih aktif tapi ditandai deprecated (Deprecation=%q Link=%q)",
				tc.method, tc.path, deprecation, link)
		}
	}
}

// TestScopedSuccessorsAreNotDeprecated memastikan sinyal tidak bocor ke route
// pengganti ber-scope koperasi, termasuk yang punya segmen nama sama
// (`/koperasi/1/anggota` vs `/anggota`).
func TestScopedSuccessorsAreNotDeprecated(t *testing.T) {
	app := legacyApp()

	cases := []struct{ method, path string }{
		{"GET", "/koperasi/1/anggota"},
		{"PATCH", "/koperasi/1/anggota/7"},
		{"GET", "/koperasi/1/pendaftaran"},
		{"PATCH", "/koperasi/1/pendaftaran/7/status"},
		{"POST", "/koperasi/1/pendaftaran/7/setujui"},
		{"GET", "/koperasi/1/pengelola"},
		{"POST", "/koperasi/1/anggota/7/jabatan"},
		{"PATCH", "/koperasi/1/anggota/7/jabatan/9"},
	}

	for _, tc := range cases {
		deprecation, link := headerDeprecation(t, app, tc.method, tc.path)
		if deprecation != "" || link != "" {
			t.Errorf("%s %s: successor tidak boleh deprecated (Deprecation=%q Link=%q)",
				tc.method, tc.path, deprecation, link)
		}
	}
}

// TestDeprecatedRouteTableMatchesRegisteredRoutes memastikan tabel
// `legacyRoutes()` bukan daftar aspirasional: setiap path-nya benar-benar
// terdaftar, dan setiap successor menunjuk route ber-scope koperasi yang juga
// terdaftar. Tanpa ini, header `Link` bisa menunjuk endpoint yang tidak ada.
func TestDeprecatedRouteTableMatchesRegisteredRoutes(t *testing.T) {
	app := legacyApp()

	registered := make(map[string]bool, len(app.GetRoutes()))
	for _, route := range app.GetRoutes() {
		registered[route.Method+" "+normalizeDocPath(route.Path)] = true
	}

	table := legacyRoutes()
	if len(table) == 0 {
		t.Fatal("tabel legacyRoutes() kosong")
	}
	for _, entry := range table {
		if entry.Successor == "" {
			t.Errorf("%s %s: successor kosong", entry.Method, entry.Path)
			continue
		}
		if !strings.HasPrefix(entry.Successor, "/koperasi/{idKoperasi}/") {
			t.Errorf("%s %s: successor %q tidak ber-scope koperasi",
				entry.Method, entry.Path, entry.Successor)
		}
		if !registered[entry.Method+" "+normalizeDocPath(entry.Path)] {
			t.Errorf("%s %s: route legacy tidak terdaftar",
				entry.Method, entry.Path)
		}

		// `Link` menunjuk sumber daya, bukan operasi: kontrak 06 menyatakan
		// pemberhentian anggota/pengelola dan pencopotan jabatan sebagai PATCH
		// parsial, bukan DELETE. Jadi untuk DELETE legacy, successor yang harus
		// terdaftar adalah PATCH pada path yang sama.
		wantMethod := entry.Method
		if entry.Method == "DELETE" {
			wantMethod = "PATCH"
		}
		if !registered[wantMethod+" "+normalizeDocPath(entry.Successor)] {
			t.Errorf("%s %s: successor %q tidak terdaftar sebagai %s",
				entry.Method, entry.Path, entry.Successor, wantMethod)
		}
	}
}

// normalizeDocPath menyamakan bentuk parameter Fiber (`:id`) dengan bentuk
// dokumen kontrak (`{id}`) agar path bisa dibandingkan sebagai string.
func normalizeDocPath(path string) string {
	segments := strings.Split(path, "/")
	for i, segment := range segments {
		switch {
		case strings.HasPrefix(segment, ":"):
			segments[i] = "{param}"
		case strings.HasPrefix(segment, "{") && strings.HasSuffix(segment, "}"):
			segments[i] = "{param}"
		}
	}
	return strings.Join(segments, "/")
}
