package routes

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/middleware"
)

// registerShuModule — docs/api/10-shu-information-endpoints.md #1–#4.
//
// Kontrak SHU hanya menetapkan empat endpoint baca; tidak ada endpoint
// distribusi/pembagian SHU pada dokumen ini, sehingga modul ini sengaja tidak
// menambahkan route mutasi.
func registerShuModule(app *fiber.App, deps ModuleDeps) {
	if deps.Shu == nil {
		return
	}
	auth := middleware.AuthRequired(deps.AuthSvc)
	kop := app.Group("/koperasi/:idKoperasi", auth, middleware.RequireKoperasiRole(deps.ScopeSvc))

	// #1 ringkasan SHU per periode
	kop.Get("/shu/informasi/ringkasan", deps.Shu.Ringkasan)

	// #2 kontribusi SHU per unit usaha
	kop.Get("/shu/informasi/unit-usaha", deps.Shu.UnitUsaha)

	// #3 daftar SHU anggota
	kop.Get("/shu/informasi/anggota", deps.Shu.Anggota)

	// #4 detail SHU satu anggota
	kop.Get("/shu/informasi/anggota/:idAnggota", deps.Shu.DetailAnggota)
}
