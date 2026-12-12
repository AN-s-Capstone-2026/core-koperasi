package routes

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/middleware"
)

// registerPengelolaUnitModule — docs/api/07-unit-usaha-endpoints.md #6/#7 dan
// docs/api/07-usulan-pengelola.md #1/#2/#3.
//
// #8 GET /me/pengelola didaftarkan modul akses pengelola (route sesi) karena
// bentuk responsnya mengikuti A8 pada docs/api/11.
//
// Permission mengikuti tabel snackbar kontrak: #6 menerima `pengelola.view.all`
// ATAU `unit_usaha.manage`, #7 `pengelola.manage` ATAU `unit_usaha.manage`.
// #3 menambah anggota sehingga memakai `anggota.update` (sama dengan service).
func registerPengelolaUnitModule(app *fiber.App, deps ModuleDeps) {
	if deps.Pengelola == nil {
		return
	}
	auth := middleware.AuthRequired(deps.AuthSvc)
	kop := app.Group("/koperasi/:idKoperasi", auth, middleware.RequireKoperasiRole(deps.ScopeSvc))
	list := middleware.RequireKoperasiAnyPermission(deps.ScopeSvc,
		"pengelola.view.all", "unit_usaha.manage")
	manage := middleware.RequireKoperasiAnyPermission(deps.ScopeSvc,
		"pengelola.manage", "unit_usaha.manage")

	// #6 / #1 daftar pengelola ber-scope koperasi
	kop.Get("/pengelola", list, deps.Pengelola.List)

	// #2 tambah pengelola dari INDIVIDU yang sudah ada
	kop.Post("/pengelola",
		middleware.RequireKoperasiPermission(deps.ScopeSvc, "pengelola.manage"),
		deps.Pengelola.Create)

	// Detail satu pengelola (pendukung UI penugasan).
	kop.Get("/pengelola/:idPengelola", list, deps.Pengelola.Detail)

	// #7 ubah unit dan/atau template secara atomik
	kop.Patch("/pengelola/:idPengelola", manage, deps.Pengelola.Update)

	// #3 tambah anggota dari INDIVIDU yang sudah ada
	kop.Post("/anggota",
		middleware.RequireKoperasiAnyPermission(deps.ScopeSvc, "anggota.update", "pengelola.manage"),
		deps.Pengelola.CreateAnggota)
}
