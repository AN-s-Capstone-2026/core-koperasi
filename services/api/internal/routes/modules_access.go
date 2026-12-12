package routes

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/middleware"
)

// registerAccessModule — docs/api/11-pengelola-access-endpoints.md A1–A8.
//
// A1 hanya butuh sesi (kewenangan Pengurus diperiksa service), A2–A7 memakai
// gerbang koperasi + permission di service, A8 memakai sesi karena koperasi
// diturunkan dari data Pengelola user, bukan dari path.
func registerAccessModule(app *fiber.App, deps ModuleDeps) {
	if deps.Access == nil {
		return
	}
	auth := middleware.AuthRequired(deps.AuthSvc)

	// A1 katalog permission assignable
	app.Get("/permissions/pengelola", auth, deps.Access.PermissionCatalog)

	// A8 context Pengelola untuk user yang login (tanpa idKoperasi di path)
	app.Get("/me/pengelola", auth, deps.Access.MyPengelolaContext)

	kop := app.Group("/koperasi/:idKoperasi", auth,
		middleware.RequireKoperasiRole(deps.ScopeSvc))
	view := middleware.RequireKoperasiPermission(deps.ScopeSvc, "access_template.view")

	// A2–A6 template hak akses
	kop.Get("/access-templates", view, deps.Access.ListAccessTemplates)
	kop.Post("/access-templates",
		middleware.RequireKoperasiPermission(deps.ScopeSvc, "access_template.create"),
		deps.Access.CreateAccessTemplate)
	kop.Get("/access-templates/:idTemplate", view, deps.Access.AccessTemplateDetail)
	kop.Patch("/access-templates/:idTemplate",
		middleware.RequireKoperasiPermission(deps.ScopeSvc, "access_template.update"),
		deps.Access.UpdateAccessTemplate)
	kop.Delete("/access-templates/:idTemplate",
		middleware.RequireKoperasiPermission(deps.ScopeSvc, "access_template.delete"),
		deps.Access.DeleteAccessTemplate)

	// A7 penugasan template tanpa mengubah unit
	kop.Patch("/pengelola/:idPengelola/access-template",
		middleware.RequireKoperasiPermission(deps.ScopeSvc, "unit.manager.assign"),
		deps.Access.AssignAccessTemplate)
}
