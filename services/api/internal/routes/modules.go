package routes

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/handlers"
	"koperasi-api/internal/middleware"
	"koperasi-api/internal/services"
)

// ModuleDeps — dependensi modul endpoint baru (docs/api 06-pengurus,
// 06-simpanan, 07-unit-usaha, 09-retail, 10-shu, 11-pengelola-access,
// 12-rat).
//
// Dipisah dari Register() supaya penambahan modul tidak mengubah signature
// registrasi lama dan tiap modul tetap punya blok route sendiri.
type ModuleDeps struct {
	AuthSvc     *services.AuthService
	PermSvc     *services.PermissionService
	ScopeSvc    *services.ScopeService
	Scope       middleware.ScopeChecker
	Idempotency *services.IdempotencyService

	Pengurus *handlers.PengurusHandler
	Berkas   *handlers.BerkasHandler
	Simpanan *handlers.SimpananHandler

	UnitUsaha  *handlers.UnitUsahaHandler
	Retail     *handlers.RetailHandler
	BukuKas    *handlers.BukuKasHandler
	Pengelola  *handlers.PengelolaUnitHandler
	Access     *handlers.PengelolaAccessHandler
	Shu        *handlers.ShuHandler
	Rat        *handlers.RatHandler
	Notifikasi *handlers.NotifikasiHandler
}

// RegisterModules mendaftarkan seluruh endpoint modul baru.
func RegisterModules(app *fiber.App, deps ModuleDeps) {
	registerPengurusModule(app, deps)
	registerSimpananModule(app, deps)
	registerUnitUsahaModule(app, deps)
	registerRetailModule(app, deps)
	registerBukuKasModule(app, deps)
	registerPengelolaUnitModule(app, deps)
	registerAccessModule(app, deps)
	registerShuModule(app, deps)
	registerRatModule(app, deps)
	registerNotifikasiModule(app, deps)
}
