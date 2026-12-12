package routes

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/middleware"
)

// registerRetailModule — docs/api/09-retail-endpoints.md #1–#20.
//
// Permission per route mengikuti label `Auth:` pada kontrak. Middleware
// permission berjalan setelah gerbang peran koperasi; scope unit untuk
// Pengelola tetap ditegakkan di service karena middleware tidak membaca
// `:idUnit`. `pemasok.manage` meliputi baca master pemasok (kontrak hanya
// mendefinisikan satu kode untuk seluruh aksi pemasok).
func registerRetailModule(app *fiber.App, deps ModuleDeps) {
	if deps.Retail == nil {
		return
	}
	auth := middleware.AuthRequired(deps.AuthSvc)
	kop := app.Group("/koperasi/:idKoperasi", auth, middleware.RequireKoperasiRole(deps.ScopeSvc))
	barangView := middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit_usaha.barang.view")
	barangManage := middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit_usaha.barang.manage")
	beliView := middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit_usaha.pembelian.view")
	beliCreate := middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit_usaha.pembelian.create")
	beliReverse := middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit_usaha.pembelian.reverse")
	jualView := middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit_usaha.penjualan.view")
	jualCreate := middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit_usaha.penjualan.create")
	jualReverse := middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit_usaha.penjualan.reverse")
	pemasok := middleware.RequireKoperasiPermission(deps.ScopeSvc, "pemasok.manage")

	// #1–#4 master barang
	kop.Get("/unit-usaha/:idUnit/barang", barangView, deps.Retail.ListBarang)
	kop.Post("/unit-usaha/:idUnit/barang", barangManage, deps.Retail.CreateBarang)
	kop.Get("/unit-usaha/:idUnit/barang/:idBarang", barangView, deps.Retail.BarangDetail)
	kop.Patch("/unit-usaha/:idUnit/barang/:idBarang", barangManage, deps.Retail.UpdateBarang)

	// #5–#8 pembelian stok
	kop.Get("/unit-usaha/:idUnit/pembelian", beliView, deps.Retail.ListPembelian)
	kop.Post("/unit-usaha/:idUnit/pembelian", beliCreate, deps.Retail.CreatePembelian)
	kop.Get("/unit-usaha/:idUnit/pembelian/:idPembelian", beliView, deps.Retail.PembelianDetail)
	kop.Post("/unit-usaha/:idUnit/pembelian/:idPembelian/reversal", beliReverse, deps.Retail.ReversePembelian)

	// #9/#10 stok dan ledger mutasi (read-only)
	kop.Get("/unit-usaha/:idUnit/stok", barangView, deps.Retail.ListStok)
	kop.Get("/unit-usaha/:idUnit/stok/mutasi", barangView, deps.Retail.ListMutasiStok)

	// #14–#17 penjualan
	kop.Get("/unit-usaha/:idUnit/penjualan", jualView, deps.Retail.ListPenjualan)
	kop.Post("/unit-usaha/:idUnit/penjualan", jualCreate, deps.Retail.CreatePenjualan)
	kop.Get("/unit-usaha/:idUnit/penjualan/:idPenjualan", jualView, deps.Retail.PenjualanDetail)
	kop.Post("/unit-usaha/:idUnit/penjualan/:idPenjualan/reversal", jualReverse, deps.Retail.ReversePenjualan)

	// #18–#20 master pemasok (scope koperasi)
	kop.Get("/pemasok", pemasok, deps.Retail.ListPemasok)
	kop.Post("/pemasok", pemasok, deps.Retail.CreatePemasok)
	kop.Patch("/pemasok/:idPemasok", pemasok, deps.Retail.UpdatePemasok)
}
