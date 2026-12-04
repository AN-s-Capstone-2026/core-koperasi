package routes

import (
	"fmt"
	"testing"

	"github.com/gofiber/fiber/v3"
)

// ac38Route — route modul baru beserta permission yang dinyatakan kontrak
// docs/api 06–12. `permissions` boleh berisi lebih dari satu kode: middleware
// memakai semantik OR, sesuai kontrak yang menyebut alternatif.
//
// Dua kelompok route sengaja TIDAK ada di daftar ini karena gerbang
// permission-nya memang di service, bukan di route:
//   - baca RAT (§1): anggota aktif boleh membaca tanpa memegang `rat.view`;
//   - unggah dokumen RAT (#5): kode permission bergantung pada `jenis` body.
//
// Route `/me/*` juga tidak ada karena koperasi diturunkan dari sesi.
type ac38Route struct {
	method      string
	path        string
	permissions []string
}

func ac38Routes() []ac38Route {
	r := func(method, path string, perms ...string) ac38Route {
		return ac38Route{method: method, path: path, permissions: perms}
	}
	return []ac38Route{
		// docs/api/06-pengurus-endpoints.md — satu kode untuk seluruh modul.
		r("GET", "/koperasi/:idKoperasi/pendaftaran/konfigurasi", "anggota.update"),
		r("PUT", "/koperasi/:idKoperasi/pendaftaran/konfigurasi", "anggota.update"),
		r("GET", "/koperasi/:idKoperasi/pendaftaran", "anggota.update"),
		r("GET", "/koperasi/:idKoperasi/pendaftaran/:idPendaftaran", "anggota.update"),
		r("PATCH", "/koperasi/:idKoperasi/pendaftaran/:idPendaftaran/status", "anggota.update"),
		r("POST", "/koperasi/:idKoperasi/pendaftaran/:idPendaftaran/setujui", "anggota.update"),
		r("POST", "/koperasi/:idKoperasi/pendaftaran/:idPendaftaran/tolak", "anggota.update"),
		r("GET", "/koperasi/:idKoperasi/anggota", "anggota.update"),
		r("GET", "/koperasi/:idKoperasi/anggota/:idAnggota", "anggota.update"),
		r("PATCH", "/koperasi/:idKoperasi/anggota/:idAnggota", "anggota.update"),
		r("POST", "/koperasi/:idKoperasi/anggota/:idAnggota/jabatan", "anggota.update"),
		r("PATCH", "/koperasi/:idKoperasi/anggota/:idAnggota/jabatan/:idJabatan", "anggota.update"),
		r("PUT", "/koperasi/:idKoperasi/anggota/:idAnggota/peran", "anggota.update"),

		// docs/api/06-simpanan-endpoints.md
		r("GET", "/koperasi/:idKoperasi/simpanan/konfigurasi", "simpanan.view"),
		r("PUT", "/koperasi/:idKoperasi/simpanan/konfigurasi", "simpanan.config"),
		r("POST", "/koperasi/:idKoperasi/simpanan/konfigurasi/pratinjau", "simpanan.view"),
		r("GET", "/koperasi/:idKoperasi/simpanan/nominal-periode", "simpanan.view"),
		r("PUT", "/koperasi/:idKoperasi/simpanan/nominal-periode/:periode", "simpanan.config"),
		r("GET", "/koperasi/:idKoperasi/simpanan/tagihan", "simpanan.view"),
		r("GET", "/koperasi/:idKoperasi/simpanan/tagihan/ringkasan", "simpanan.view"),
		r("GET", "/koperasi/:idKoperasi/simpanan/tagihan/matriks", "simpanan.view"),
		r("POST", "/koperasi/:idKoperasi/simpanan/tagihan/generate", "simpanan.config"),
		r("POST", "/koperasi/:idKoperasi/simpanan/transaksi", "simpanan.record"),
		r("GET", "/koperasi/:idKoperasi/simpanan/transaksi", "simpanan.view"),
		r("GET", "/koperasi/:idKoperasi/simpanan/transaksi/:idTransaksi", "simpanan.view"),

		// docs/api/07-unit-usaha-endpoints.md
		r("GET", "/koperasi/:idKoperasi/unit-usaha", "unit_usaha.view"),
		r("POST", "/koperasi/:idKoperasi/unit-usaha", "unit_usaha.manage"),
		r("GET", "/koperasi/:idKoperasi/jenis-unit-usaha", "unit_usaha.view"),
		r("GET", "/koperasi/:idKoperasi/unit-usaha/kategori-transaksi", "unit_usaha.transaksi.view"),
		r("GET", "/koperasi/:idKoperasi/unit-usaha/transaksi", "unit_usaha.transaksi.view"),
		r("GET", "/koperasi/:idKoperasi/unit-usaha/:idUnit", "unit_usaha.view"),
		r("PATCH", "/koperasi/:idKoperasi/unit-usaha/:idUnit", "unit_usaha.manage"),
		r("GET", "/koperasi/:idKoperasi/unit-usaha/:idUnit/ringkasan", "unit_usaha.view"),
		r("GET", "/koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi", "unit_usaha.transaksi.view"),
		r("POST", "/koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi", "unit_usaha.transaksi.create"),
		r("GET", "/koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi/:idTransaksi", "unit_usaha.transaksi.view"),
		r("POST", "/koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi/:idTransaksi/reversal", "unit_usaha.transaksi.reverse"),
		r("GET", "/koperasi/:idKoperasi/dana/ringkasan", "dana_koperasi.view"),
		r("GET", "/koperasi/:idKoperasi/pengelola", "pengelola.view.all", "unit_usaha.manage"),
		r("POST", "/koperasi/:idKoperasi/pengelola", "pengelola.manage"),
		r("PATCH", "/koperasi/:idKoperasi/pengelola/:idPengelola", "pengelola.manage", "unit_usaha.manage"),

		// docs/api/09-retail-endpoints.md
		r("GET", "/koperasi/:idKoperasi/unit-usaha/:idUnit/barang", "unit_usaha.barang.view"),
		r("POST", "/koperasi/:idKoperasi/unit-usaha/:idUnit/barang", "unit_usaha.barang.manage"),
		r("GET", "/koperasi/:idKoperasi/unit-usaha/:idUnit/barang/:idBarang", "unit_usaha.barang.view"),
		r("PATCH", "/koperasi/:idKoperasi/unit-usaha/:idUnit/barang/:idBarang", "unit_usaha.barang.manage"),
		r("GET", "/koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian", "unit_usaha.pembelian.view"),
		r("POST", "/koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian", "unit_usaha.pembelian.create"),
		r("GET", "/koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian/:idPembelian", "unit_usaha.pembelian.view"),
		r("POST", "/koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian/:idPembelian/reversal", "unit_usaha.pembelian.reverse"),
		r("GET", "/koperasi/:idKoperasi/unit-usaha/:idUnit/stok", "unit_usaha.barang.view"),
		r("GET", "/koperasi/:idKoperasi/unit-usaha/:idUnit/stok/mutasi", "unit_usaha.barang.view"),
		r("GET", "/koperasi/:idKoperasi/unit-usaha/:idUnit/penjualan", "unit_usaha.penjualan.view"),
		r("POST", "/koperasi/:idKoperasi/unit-usaha/:idUnit/penjualan", "unit_usaha.penjualan.create"),
		r("GET", "/koperasi/:idKoperasi/unit-usaha/:idUnit/penjualan/:idPenjualan", "unit_usaha.penjualan.view"),
		r("POST", "/koperasi/:idKoperasi/unit-usaha/:idUnit/penjualan/:idPenjualan/reversal", "unit_usaha.penjualan.reverse"),
		r("GET", "/koperasi/:idKoperasi/pemasok", "pemasok.manage"),
		r("POST", "/koperasi/:idKoperasi/pemasok", "pemasok.manage"),
		r("PATCH", "/koperasi/:idKoperasi/pemasok/:idPemasok", "pemasok.manage"),
		r("GET", "/koperasi/:idKoperasi/buku-kas/ringkasan", "buku_kas.view"),
		r("GET", "/koperasi/:idKoperasi/buku-kas/pelaku", "buku_kas.view"),
		r("GET", "/koperasi/:idKoperasi/buku-kas", "buku_kas.view"),
		r("GET", "/koperasi/:idKoperasi/buku-kas/:idBaris", "buku_kas.view"),

		// docs/api/11-pengelola-access-endpoints.md
		r("GET", "/koperasi/:idKoperasi/access-templates", "access_template.view"),
		r("POST", "/koperasi/:idKoperasi/access-templates", "access_template.create"),
		r("GET", "/koperasi/:idKoperasi/access-templates/:idTemplate", "access_template.view"),
		r("PATCH", "/koperasi/:idKoperasi/access-templates/:idTemplate", "access_template.update"),
		r("DELETE", "/koperasi/:idKoperasi/access-templates/:idTemplate", "access_template.delete"),
		r("PATCH", "/koperasi/:idKoperasi/pengelola/:idPengelola/access-template", "unit.manager.assign"),

		// docs/api/12-rat-endpoints.md — hanya mutasi.
		r("POST", "/koperasi/:idKoperasi/rat/", "rat.manage"),
		r("PATCH", "/koperasi/:idKoperasi/rat/:idRat", "rat.manage"),
	}
}

// ac38GrantedPermissions mengembalikan kode permission yang diberikan kepada
// Ketua pada tenant uji: gabungan seluruh permission yang dirujuk daftar route
// di atas, sehingga aktor "Ketua" benar-benar boleh pada semua route itu.
func ac38GrantedPermissions() []string {
	seen := map[string]bool{}
	var out []string
	for _, route := range ac38Routes() {
		for _, code := range route.permissions {
			if seen[code] {
				continue
			}
			seen[code] = true
			out = append(out, code)
		}
	}
	return out
}

// ac38StdParams mengisi setiap parameter path dengan nilai yang tidak
// memengaruhi hasil: middleware menolak/mengizinkan sebelum handler berjalan.
func ac38StdParams(tenant ac38Tenant) map[string]string {
	return map[string]string{
		"idKoperasi":    fmt.Sprint(tenant.KoperasiA),
		"idUnit":        fmt.Sprint(tenant.UnitA),
		"idAnggota":     fmt.Sprint(tenant.AnggotaIDs[0]),
		"idPendaftaran": "1",
		"idJabatan":     "1",
		"idTransaksi":   "1",
		"idBarang":      "1",
		"idPembelian":   "1",
		"idPenjualan":   "1",
		"idPemasok":     "1",
		"idBaris":       "1",
		"idTemplate":    "system:petugas-operasional",
		"idPengelola":   "1",
		"idRat":         "1",
		"periode":       "2026-01",
	}
}

// TestAC38PermissionMiddlewareDeclaredOnRoutes membuktikan setiap route modul
// baru benar-benar memasang middleware permission: anggota aktif tanpa
// permission ditolak 403, sedangkan Ketua yang memegang seluruh permission
// tidak ditolak. Bila middleware dicabut dari sebuah route, aktor tanpa
// permission akan mencapai stub dan menerima 204 sehingga uji gagal.
func TestAC38PermissionMiddlewareDeclaredOnRoutes(t *testing.T) {
	pool := ac38Pool(t)
	tenant, cleanup := ac38Seed(t, pool)
	defer cleanup()

	app := ac38ModuleApp(pool)
	routes := ac38Routes()
	if len(routes) == 0 {
		t.Fatal("daftar route AC38 kosong")
	}
	params := ac38StdParams(tenant)

	for _, route := range routes {
		route := route
		t.Run(route.method+" "+route.path, func(t *testing.T) {
			status, code := ac38RouteStatus(t, app, route.method, route.path,
				tenant.AnggotaA, params)
			if status == fiber.StatusNoContent {
				t.Fatalf("anggota tanpa permission lolos middleware %v (status %d)",
					route.permissions, status)
			}
			if status != fiber.StatusForbidden {
				t.Fatalf("status = %d (%s), want 403", status, code)
			}

			statusKetua, codeKetua := ac38RouteStatus(t, app, route.method, route.path,
				tenant.KetuaA, params)
			if statusKetua == fiber.StatusForbidden {
				t.Fatalf("Ketua ditolak padahal memegang %v (%s)",
					route.permissions, codeKetua)
			}
			if statusKetua != fiber.StatusNoContent {
				t.Fatalf("Ketua seharusnya lolos middleware, status = %d (%s)",
					statusKetua, codeKetua)
			}
		})
	}
}

// TestAC38PermissionDeniedForRoleWithoutGrant memastikan Pengawas — yang hanya
// memegang `buku_kas.view`/`rat.view`/`rat.audit.view` — ditolak pada modul
// lain, dan tetap dilayani pada Buku Kas.
func TestAC38PermissionDeniedForRoleWithoutGrant(t *testing.T) {
	pool := ac38Pool(t)
	tenant, cleanup := ac38Seed(t, pool)
	defer cleanup()

	app := ac38ModuleApp(pool)
	params := ac38StdParams(tenant)

	denied := []ac38Route{
		{method: "GET", path: "/koperasi/:idKoperasi/anggota"},
		{method: "GET", path: "/koperasi/:idKoperasi/simpanan/tagihan"},
		{method: "POST", path: "/koperasi/:idKoperasi/simpanan/transaksi"},
		{method: "POST", path: "/koperasi/:idKoperasi/unit-usaha"},
		{method: "POST", path: "/koperasi/:idKoperasi/pemasok"},
		{method: "POST", path: "/koperasi/:idKoperasi/rat/"},
		{method: "GET", path: "/koperasi/:idKoperasi/dana/ringkasan"},
		{method: "GET", path: "/koperasi/:idKoperasi/access-templates"},
		{method: "GET", path: "/koperasi/:idKoperasi/unit-usaha/:idUnit/penjualan"},
	}
	for _, route := range denied {
		status, code := ac38RouteStatus(t, app, route.method, route.path, tenant.PengawasA, params)
		if status != fiber.StatusForbidden {
			t.Fatalf("Pengawas pada %s %s: status = %d (%s), want 403",
				route.method, route.path, status, code)
		}
	}

	// Buku Kas adalah satu-satunya modul data yang memang diberikan ke Pengawas.
	status, code := ac38RouteStatus(t, app, "GET", "/koperasi/:idKoperasi/buku-kas",
		tenant.PengawasA, params)
	if status != fiber.StatusNoContent {
		t.Fatalf("Pengawas harus lolos gerbang buku_kas.view, status = %d (%s)", status, code)
	}
}

// TestAC39CrossTenantDeniedBeforeHandler memastikan `:idKoperasi` pada path
// bukan bukti kewenangan: Ketua koperasi A ditolak 403 pada seluruh route modul
// baru ketika path menunjuk koperasi B.
func TestAC39CrossTenantDeniedBeforeHandler(t *testing.T) {
	pool := ac38Pool(t)
	tenant, cleanup := ac38Seed(t, pool)
	defer cleanup()

	app := ac38ModuleApp(pool)
	params := ac38StdParams(tenant)
	params["idKoperasi"] = fmt.Sprint(tenant.KoperasiB)

	for _, route := range ac38Routes() {
		route := route
		t.Run(route.method+" "+route.path, func(t *testing.T) {
			status, code := ac38RouteStatus(t, app, route.method, route.path,
				tenant.KetuaA, params)
			if status == fiber.StatusNoContent {
				t.Fatalf("Ketua A lolos ke koperasi B pada %s %s", route.method, route.path)
			}
			if status != fiber.StatusForbidden {
				t.Fatalf("lintas tenant: status = %d (%s), want 403", status, code)
			}
		})
	}

	// Route yang gerbang permission-nya di service (SHU, dropdown anggota)
	// hanya memasang RequireKoperasiRole. Penolakan lintas tenant di sini
	// membuktikan gerbang peran itu sendiri yang menolak — bukan middleware
	// permission yang kebetulan tidak menemukan grant di koperasi B.
	roleOnly := []ac38Route{
		{method: "GET", path: "/koperasi/:idKoperasi/shu/informasi/ringkasan"},
		{method: "GET", path: "/koperasi/:idKoperasi/shu/informasi/unit-usaha"},
		{method: "GET", path: "/koperasi/:idKoperasi/jenis-anggota"},
		{method: "GET", path: "/koperasi/:idKoperasi/unit-kerja"},
		{method: "GET", path: "/koperasi/:idKoperasi/jabatan"},
		{method: "GET", path: "/koperasi/:idKoperasi/rat/"},
		{method: "GET", path: "/koperasi/:idKoperasi/rat/:idRat"},
	}
	for _, route := range roleOnly {
		status, code := ac38RouteStatus(t, app, route.method, route.path, tenant.KetuaA, params)
		if status != fiber.StatusForbidden {
			t.Fatalf("gerbang peran lintas tenant pada %s %s: status = %d (%s), want 403",
				route.method, route.path, status, code)
		}
	}
}
