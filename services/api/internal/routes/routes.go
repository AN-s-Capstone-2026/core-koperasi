package routes

import (
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/redis/go-redis/v9"

	"koperasi-api/internal/handlers"
	"koperasi-api/internal/middleware"
	"koperasi-api/internal/services"
)

func Register(
	app *fiber.App,
	authHandler *handlers.AuthHandler,
	userHandler *handlers.UserHandler,
	koperasiHandler *handlers.KoperasiHandler,
	jabatanHandler *handlers.JabatanHandler,
	jenisAnggotaHandler *handlers.JenisAnggotaHandler,
	unitKerjaHandler *handlers.UnitKerjaHandler,
	hakAksesHandler *handlers.HakAksesHandler,
	dokumenHandler *handlers.DokumenHandler,
	authSvc *services.AuthService,
	permSvc *services.PermissionService,
	rdb *redis.Client,
) {

	// Koperasi (public)
	app.Get("/koperasi", koperasiHandler.Get)

	// Jabatan & struktural (public)
	app.Get("/jabatan", jabatanHandler.GetJabatan)
	app.Get("/struktural", jabatanHandler.GetStruktural)
	app.Get("/jabatan-anggota", jabatanHandler.GetJabatanAnggota)
	app.Get("/jabatan-anggota/:id_anggota/:id_jabatan", jabatanHandler.GetJabatanAnggotaDetail)

	// Jenis anggota (public)
	app.Get("/jenis-anggota", jenisAnggotaHandler.List)
	app.Get("/jenis-anggota/:id", jenisAnggotaHandler.Get)

	// Unit kerja (auth required — read-only)
	app.Get("/unit-kerja", middleware.AuthRequired(authSvc), unitKerjaHandler.List)

	// ===== Permissions (auth + hak_akses.view) =====
	app.Get("/permissions",
		middleware.AuthRequired(authSvc),
		middleware.RequirePermission(permSvc, "hak_akses.view"),
		hakAksesHandler.ListPermissions,
	)

	// ===== Auth (publik) =====
	auth := app.Group("/auth")

	// Register: max 3x/jam per IP
	auth.Post("/register",
		middleware.RateLimit(rdb, middleware.RateLimitConfig{
			Prefix: "ratelimit:register",
			Max:    10,
			Window: 1 * time.Hour,
			KeyFn: func(c fiber.Ctx) string {
				return c.IP()
			},
		}),
		authHandler.Register,
	)

	// Verify email: max 10x/jam per IP
	auth.Post("/verify-email",
		middleware.RateLimit(rdb, middleware.RateLimitConfig{
			Prefix: "ratelimit:verify",
			Max:    10,
			Window: 1 * time.Hour,
			KeyFn: func(c fiber.Ctx) string {
				return c.IP()
			},
		}),
		authHandler.VerifyEmail,
	)

	// Login: max 5x/15 menit per IP + identity
	auth.Post("/login",
		middleware.RateLimitLogin(rdb, 5, 15*time.Minute),
		authHandler.Login,
	)

	// Forgot password: max 3x/jam per email
	auth.Post("/forgot-password",
		middleware.RateLimit(rdb, middleware.RateLimitConfig{
			Prefix: "ratelimit:forgot",
			Max:    3,
			Window: 1 * time.Hour,
			KeyFn: func(c fiber.Ctx) string {
				return c.IP()
			},
		}),
		authHandler.ForgotPassword,
	)

	// Reset password: max 10x/jam per IP
	auth.Post("/reset-password",
		middleware.RateLimit(rdb, middleware.RateLimitConfig{
			Prefix: "ratelimit:reset",
			Max:    10,
			Window: 1 * time.Hour,
			KeyFn: func(c fiber.Ctx) string {
				return c.IP()
			},
		}),
		authHandler.ResetPassword,
	)

	// ===== Auth (butuh login) =====
	authProtected := app.Group("/auth", middleware.AuthRequired(authSvc))
	authProtected.Post("/logout", authHandler.Logout)

	// ===== User (butuh login) =====
	me := app.Group("/me", middleware.AuthRequired(authSvc))
	me.Get("/", userHandler.Me)
	me.Post("/individu",
		userHandler.CreateIndividu,
	)
	me.Patch("/individu",
		userHandler.UpdateIndividu,
	)
	me.Post("/change-password",
		userHandler.ChangePassword,
	)

	// ===== Struktural (auth + struktural.manage) =====
	struktural := app.Group("/struktural",
		middleware.AuthRequired(authSvc),
		middleware.RequirePermission(permSvc, "struktural.manage"),
	)

	struktural.Post("/",
		jabatanHandler.CreateStruktural,
	)
	struktural.Patch("/:id_jabatan",
		jabatanHandler.UpdateStruktural,
	)
	struktural.Delete("/:id_jabatan",
		jabatanHandler.DeleteStruktural,
	)

	// ===== Jabatan Anggota (auth + jabatan_anggota.assign) =====
	jabatanAnggota := app.Group("/jabatan-anggota",
		middleware.AuthRequired(authSvc),
		middleware.RequirePermission(permSvc, "jabatan_anggota.assign"),
	)

	jabatanAnggota.Post("/",
		jabatanHandler.CreateJabatanAnggota,
	)
	jabatanAnggota.Patch("/:id_anggota/:id_jabatan",
		jabatanHandler.UpdateJabatanAnggota,
	)
	jabatanAnggota.Delete("/:id_anggota/:id_jabatan",
		jabatanHandler.DeleteJabatanAnggota,
	)

	// ===== Jenis Anggota (auth + jenis_anggota.manage) =====
	jenisAnggota := app.Group("/jenis-anggota",
		middleware.AuthRequired(authSvc),
	)

	jenisAnggota.Post("/",
		middleware.RequirePermission(permSvc, "jenis_anggota.manage"),
		jenisAnggotaHandler.Create,
	)
	jenisAnggota.Patch("/:id",
		middleware.RequirePermission(permSvc, "jenis_anggota.manage"),
		jenisAnggotaHandler.Update,
	)
	jenisAnggota.Delete("/:id",
		middleware.RequirePermission(permSvc, "jenis_anggota.manage"),
		jenisAnggotaHandler.Delete,
	)
	jenisAnggota.Get("/:id/permissions",
		middleware.RequirePermission(permSvc, "hak_akses.view"),
		jenisAnggotaHandler.GetPermissions,
	)
	jenisAnggota.Post("/:id/permissions",
		middleware.RequirePermission(permSvc, "jenis_anggota.manage"),
		jenisAnggotaHandler.AssignPermission,
	)
	jenisAnggota.Delete("/:id/permissions/:kode_permission",
		middleware.RequirePermission(permSvc, "jenis_anggota.manage"),
		jenisAnggotaHandler.RevokePermission,
	)

	// ===== Hak Akses Jabatan =====
	hakAkses := app.Group("/hak-akses",
		middleware.AuthRequired(authSvc),
	)

	hakAkses.Get("/jabatan",
		middleware.RequirePermission(permSvc, "hak_akses.view"),
		hakAksesHandler.ListJabatanPermission,
	)
	hakAkses.Post("/jabatan",
		middleware.RequirePermission(permSvc, "hak_akses.manage"),
		hakAksesHandler.AssignJabatanPermission,
	)
	hakAkses.Delete("/jabatan/:id_jabatan/:kode_permission",
		middleware.RequirePermission(permSvc, "hak_akses.manage"),
		hakAksesHandler.RevokeJabatanPermission,
	)
	hakAkses.Get("/user-istimewa",
		middleware.RequirePermission(permSvc, "hak_akses.view"),
		hakAksesHandler.ListHakUserIstimewa,
	)
	hakAkses.Post("/user-istimewa",
		middleware.RequirePermission(permSvc, "hak_akses.manage"),
		hakAksesHandler.CreateHakUserIstimewa,
	)
	hakAkses.Delete("/user-istimewa/:id_hak",
		middleware.RequirePermission(permSvc, "hak_akses.manage"),
		hakAksesHandler.RevokeHakUserIstimewa,
	)
	me.Post("/individu", userHandler.CreateIndividu)
	me.Patch("/individu", userHandler.UpdateIndividu)

	// ===== Dokumen (butuh login) =====
	dokumen := app.Group("/dokumen", middleware.AuthRequired(authSvc))
	dokumen.Post("/upload", dokumenHandler.Upload)
	dokumen.Get("/", dokumenHandler.List)
	dokumen.Get("/:id", dokumenHandler.Get)
	dokumen.Delete("/:id", dokumenHandler.Delete)
	dokumen.Post("/:id/verify",
		middleware.RequirePermission(permSvc, "dokumen.verify"),
		dokumenHandler.Verify,
	)
}
