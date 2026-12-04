package routes

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/middleware"
)

// registerSimpananModule — docs/api/06-simpanan-endpoints.md S1–S13.
//
// Permission per aksi ditegakkan middleware.RequireKoperasiPermission, yang
// menurunkan kewenangan dari jabatan/pengelola di DB (bukan idKoperasi di path).
func registerSimpananModule(app *fiber.App, deps ModuleDeps) {
	auth := middleware.AuthRequired(deps.AuthSvc)

	simpanan := app.Group("/koperasi/:idKoperasi/simpanan", auth)
	view := middleware.RequireKoperasiPermission(deps.ScopeSvc, "simpanan.view")
	config := middleware.RequireKoperasiPermission(deps.ScopeSvc, "simpanan.config")
	record := middleware.RequireKoperasiPermission(deps.ScopeSvc, "simpanan.record")

	simpanan.Get("/konfigurasi", view, deps.Simpanan.Configuration)
	simpanan.Put("/konfigurasi", config, deps.Simpanan.SaveConfiguration)
	simpanan.Post("/konfigurasi/pratinjau", view, deps.Simpanan.PreviewConfiguration)
	simpanan.Get("/nominal-periode", view, deps.Simpanan.ListOverrides)
	simpanan.Put("/nominal-periode/:periode", config, deps.Simpanan.SavePeriodOverride)
	simpanan.Get("/tagihan", view, deps.Simpanan.ListInvoices)
	simpanan.Get("/tagihan/ringkasan", view, deps.Simpanan.InvoiceSummary)
	simpanan.Get("/tagihan/matriks", view, deps.Simpanan.Matrix)
	simpanan.Post("/tagihan/generate", config, deps.Simpanan.GenerateInvoices)
	simpanan.Post("/transaksi", record, deps.Simpanan.RecordTransaction)
	simpanan.Get("/transaksi", view, deps.Simpanan.ListTransactions)
	simpanan.Get("/transaksi/:idTransaksi", view, deps.Simpanan.TransactionDetails)

	// S8 — tagihan + saldo + riwayat satu anggota. Otorisasi di service:
	// anggota pemilik data boleh membaca dirinya sendiri, pemegang
	// simpanan.view boleh membaca anggota lain pada koperasi yang sama.
	app.Get("/koperasi/:idKoperasi/anggota/:idAnggota/simpanan", auth,
		deps.Simpanan.MemberSavings)
}
