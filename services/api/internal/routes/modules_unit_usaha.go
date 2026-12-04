package routes

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/middleware"
)

// registerUnitUsahaModule — docs/api/07-unit-usaha-endpoints.md #1–#5a, #9–#14,
// #15.
//
// Setiap route memakai permission yang disebut dokumen kontrak sebagai
// `Auth:`. Middleware permission berjalan setelah gerbang peran koperasi
// sehingga koperasi lain tetap dijawab 403 (bukan membocorkan keberadaan
// resource), sedangkan pemegang peran tanpa permission dijawab 403 oleh
// middleware — sama seperti jawaban service. Scope unit untuk Pengelola tetap
// ditegakkan di service karena middleware tidak membaca `:idUnit`.
func registerUnitUsahaModule(app *fiber.App, deps ModuleDeps) {
	if deps.UnitUsaha == nil {
		return
	}
	auth := middleware.AuthRequired(deps.AuthSvc)
	kop := app.Group("/koperasi/:idKoperasi", auth, middleware.RequireKoperasiRole(deps.ScopeSvc))
	view := middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit_usaha.view")
	manage := middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit_usaha.manage")
	txView := middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit_usaha.transaksi.view")
	txCreate := middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit_usaha.transaksi.create")
	txReverse := middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit_usaha.transaksi.reverse")
	danaView := middleware.RequireKoperasiPermission(deps.ScopeSvc, "dana_koperasi.view")

	// #1/#2 master unit
	kop.Get("/unit-usaha", view, deps.UnitUsaha.List)
	kop.Post("/unit-usaha", manage, deps.UnitUsaha.Create)

	// #5a katalog jenis
	kop.Get("/jenis-unit-usaha", view, deps.UnitUsaha.JenisCatalog)

	// #9/#10 kategori & ledger lintas unit
	kop.Get("/unit-usaha/kategori-transaksi", txView, deps.UnitUsaha.KategoriTransaksi)
	kop.Get("/unit-usaha/transaksi", txView, deps.UnitUsaha.ListAllTransactions)

	// #3/#4/#5 detail, ubah, ringkasan
	kop.Get("/unit-usaha/:idUnit", view, deps.UnitUsaha.Detail)
	kop.Patch("/unit-usaha/:idUnit", manage, deps.UnitUsaha.Update)
	kop.Get("/unit-usaha/:idUnit/ringkasan", view, deps.UnitUsaha.Ringkasan)

	// #11–#14 transaksi per unit
	kop.Get("/unit-usaha/:idUnit/transaksi", txView, deps.UnitUsaha.ListUnitTransactions)
	kop.Post("/unit-usaha/:idUnit/transaksi", txCreate, deps.UnitUsaha.CreateTransaction)
	kop.Get("/unit-usaha/:idUnit/transaksi/:idTransaksi", txView, deps.UnitUsaha.TransactionDetail)
	kop.Post("/unit-usaha/:idUnit/transaksi/:idTransaksi/reversal", txReverse, deps.UnitUsaha.ReverseTransaction)

	// #15 dana koperasi
	kop.Get("/dana/ringkasan", danaView, deps.UnitUsaha.DanaRingkasan)
}
