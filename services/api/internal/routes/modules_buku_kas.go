package routes

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/middleware"
)

// registerBukuKasModule — docs/api/09-retail-endpoints.md #11–#13a.
//
// Buku Kas read-only: tidak ada route POST/PATCH/DELETE. Baris hanya dibuat
// oleh transaksi sumber (Simpanan, Unit Usaha, Retail). Seluruh route
// memakai permission `buku_kas.view` sesuai kontrak; batasan read-only dan
// watermark Pengawas diterapkan di service.
func registerBukuKasModule(app *fiber.App, deps ModuleDeps) {
	if deps.BukuKas == nil {
		return
	}
	auth := middleware.AuthRequired(deps.AuthSvc)
	kop := app.Group("/koperasi/:idKoperasi", auth, middleware.RequireKoperasiRole(deps.ScopeSvc))
	view := middleware.RequireKoperasiPermission(deps.ScopeSvc, "buku_kas.view")

	// #11 ringkasan saldo (didaftarkan sebelum /buku-kas/:idBaris agar
	// "ringkasan" tidak tertangkap sebagai id).
	kop.Get("/buku-kas/ringkasan", view, deps.BukuKas.Ringkasan)

	// #13a opsi pelaku untuk filter UI (harus sebelum /buku-kas/:idBaris).
	kop.Get("/buku-kas/pelaku", view, deps.BukuKas.Pelaku)

	// #12 ledger ter-paginasi
	kop.Get("/buku-kas", view, deps.BukuKas.List)

	// #13 detail satu baris beserta sumbernya
	kop.Get("/buku-kas/:idBaris", view, deps.BukuKas.Detail)
}
