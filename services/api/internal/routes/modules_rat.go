package routes

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/middleware"
)

// registerRatModule — docs/api/12-rat-endpoints.md R1–R7.
//
// Kewenangan baca diberikan kepada pihak yang terikat koperasi (anggota,
// pengurus, pengawas, pengelola), sehingga R1/R2/R6/R7 tetap ditegakkan di
// service: anggota aktif boleh membaca versi terbaru tanpa memegang
// `rat.view`. Mutasi R3/R4 memakai middleware `rat.manage` sesuai label
// `Permission:` kontrak. R5 tetap di service karena permission bergantung pada
// `jenis` berkas (`rat.document.manage` vs `rat.lhp.upload`).
func registerRatModule(app *fiber.App, deps ModuleDeps) {
	if deps.Rat == nil {
		return
	}
	auth := middleware.AuthRequired(deps.AuthSvc)
	rat := app.Group("/koperasi/:idKoperasi/rat", auth)
	manage := middleware.RequireKoperasiPermission(deps.ScopeSvc, "rat.manage")

	rat.Get("/", deps.Rat.List)
	rat.Post("/", manage, deps.Rat.Create)
	rat.Get("/:idRat", deps.Rat.Detail)
	rat.Patch("/:idRat", manage, deps.Rat.Update)

	// R5/R7 berbagi path; dibedakan oleh method HTTP.
	rat.Post("/:idRat/dokumen", deps.Rat.UploadDokumen)
	rat.Get("/:idRat/dokumen", deps.Rat.ListDokumen)
	rat.Get("/:idRat/dokumen/:idDokumen", deps.Rat.DownloadDokumen)
}

// registerNotifikasiModule — jalur baca notifikasi in-app (Assumption A3).
func registerNotifikasiModule(app *fiber.App, deps ModuleDeps) {
	if deps.Notifikasi == nil {
		return
	}
	auth := middleware.AuthRequired(deps.AuthSvc)
	app.Get("/me/notifikasi", auth, deps.Notifikasi.List)
	app.Get("/me/notifikasi/jumlah", auth, deps.Notifikasi.JumlahBelumDibaca)
	app.Patch("/me/notifikasi/:idNotifikasi/dibaca", auth, deps.Notifikasi.TandaiDibaca)
	app.Post("/me/notifikasi/dibaca-semua", auth, deps.Notifikasi.TandaiSemuaDibaca)
}
