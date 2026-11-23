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
	pendaftaranHandler *handlers.PendaftaranHandler,
	anggotaHandler *handlers.AnggotaHandler,
	pengelolaHandler *handlers.PengelolaHandler,
	adminUserHandler *handlers.AdminUserHandler,
	auditLogHandler *handlers.AuditLogHandler,
	simpananHandler *handlers.SimpananHandler,
	authSvc *services.AuthService,
	permSvc *services.PermissionService,
	simpananSvc *services.SimpananService,
	rdb *redis.Client,
) {

	// Koperasi (public)
	app.Get("/koperasi", koperasiHandler.Get)
	app.Patch("/koperasi",
		middleware.AuthRequired(authSvc),
		middleware.RequirePermission(permSvc, "koperasi.update"),
		koperasiHandler.Update,
	)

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
	me.Get("/anggota", anggotaHandler.Me)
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
	hakAkses.Get("/pengelola",
		middleware.RequirePermission(permSvc, "hak_akses.view"),
		hakAksesHandler.ListPengelolaPermission,
	)
	hakAkses.Post("/pengelola",
		middleware.RequirePermission(permSvc, "hak_akses.manage"),
		hakAksesHandler.AssignPengelolaPermission,
	)
	hakAkses.Delete("/pengelola/:id_karyawan/:kode_permission",
		middleware.RequirePermission(permSvc, "hak_akses.manage"),
		hakAksesHandler.RevokePengelolaPermission,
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

	// ===== Pendaftaran anggota =====
	pendaftaran := app.Group("/pendaftaran-anggota", middleware.AuthRequired(authSvc))
	pendaftaran.Post("/", pendaftaranHandler.Create)
	pendaftaran.Get("/", pendaftaranHandler.List)
	pendaftaran.Get("/:id", pendaftaranHandler.Get)
	pendaftaran.Post("/:id/submit", pendaftaranHandler.Submit)
	pendaftaran.Patch("/:id/status",
		middleware.RequirePermission(permSvc, "pendaftaran.review"),
		pendaftaranHandler.MoveToReview,
	)
	pendaftaran.Post("/:id/setujui",
		middleware.RequirePermission(permSvc, "pendaftaran.review"),
		pendaftaranHandler.Approve,
	)
	pendaftaran.Post("/:id/tolak",
		middleware.RequirePermission(permSvc, "pendaftaran.review"),
		pendaftaranHandler.Reject,
	)
	pendaftaran.Delete("/:id", pendaftaranHandler.Delete)
	pendaftaran.Get("/:id/riwayat",
		middleware.RequirePermission(permSvc, "pendaftaran.review"),
		pendaftaranHandler.History,
	)

	// ===== Simpanan & tagihan =====
	simpanan := app.Group(
		"/koperasi/:idKoperasi/simpanan",
		middleware.AuthRequired(authSvc),
	)
	simpanan.Get("/konfigurasi",
		middleware.RequireCooperativePermission(simpananSvc, "simpanan.view"),
		simpananHandler.Configuration,
	)
	simpanan.Put("/konfigurasi",
		middleware.RequireCooperativePermission(simpananSvc, "simpanan.config"),
		simpananHandler.SaveConfiguration,
	)
	simpanan.Post("/konfigurasi/pratinjau",
		middleware.RequireCooperativePermission(simpananSvc, "simpanan.view"),
		simpananHandler.PreviewConfiguration,
	)
	simpanan.Get("/nominal-periode",
		middleware.RequireCooperativePermission(simpananSvc, "simpanan.view"),
		simpananHandler.ListOverrides,
	)
	simpanan.Put("/nominal-periode/:periode",
		middleware.RequireCooperativePermission(simpananSvc, "simpanan.config"),
		simpananHandler.SavePeriodOverride,
	)
	simpanan.Get("/tagihan",
		middleware.RequireCooperativePermission(simpananSvc, "simpanan.view"),
		simpananHandler.ListInvoices,
	)
	simpanan.Get("/tagihan/ringkasan",
		middleware.RequireCooperativePermission(simpananSvc, "simpanan.view"),
		simpananHandler.InvoiceSummary,
	)
	simpanan.Get("/tagihan/matriks",
		middleware.RequireCooperativePermission(simpananSvc, "simpanan.view"),
		simpananHandler.Matrix,
	)
	simpanan.Post("/tagihan/generate",
		middleware.RequireCooperativePermission(simpananSvc, "simpanan.config"),
		simpananHandler.GenerateInvoices,
	)
	simpanan.Post("/transaksi",
		middleware.RequireCooperativePermission(simpananSvc, "simpanan.record"),
		simpananHandler.RecordTransaction,
	)
	simpanan.Get("/transaksi", simpananHandler.ListTransactions)
	simpanan.Get("/transaksi/:idTransaksi",
		middleware.RequireCooperativePermission(simpananSvc, "simpanan.view"),
		simpananHandler.TransactionDetails,
	)
	app.Get(
		"/koperasi/:idKoperasi/anggota/:idAnggota/simpanan",
		middleware.AuthRequired(authSvc),
		simpananHandler.MemberSavings,
	)

	// ===== Anggota =====
	anggota := app.Group("/anggota", middleware.AuthRequired(authSvc))
	anggota.Get("/",
		middleware.RequirePermission(permSvc, "anggota.view.all"),
		anggotaHandler.List,
	)
	anggota.Get("/:id/riwayat",
		middleware.RequirePermission(permSvc, "anggota.view.all"),
		anggotaHandler.History,
	)
	anggota.Get("/:id",
		middleware.RequirePermission(permSvc, "anggota.view.all"),
		anggotaHandler.Get,
	)
	anggota.Patch("/:id",
		middleware.RequirePermission(permSvc, "anggota.manage"),
		anggotaHandler.Update,
	)
	anggota.Delete("/:id",
		middleware.RequirePermission(permSvc, "anggota.keluarkan"),
		anggotaHandler.Remove,
	)

	// ===== Pengelola =====
	pengelola := app.Group("/pengelola", middleware.AuthRequired(authSvc))
	pengelola.Get("/",
		middleware.RequirePermission(permSvc, "pengelola.view.all"),
		pengelolaHandler.List,
	)
	pengelola.Get("/:id",
		middleware.RequirePermission(permSvc, "pengelola.view.all"),
		pengelolaHandler.Get,
	)
	pengelola.Post("/",
		middleware.RequirePermission(permSvc, "pengelola.manage"),
		pengelolaHandler.Create,
	)
	pengelola.Patch("/:id",
		middleware.RequirePermission(permSvc, "pengelola.manage"),
		pengelolaHandler.Update,
	)
	pengelola.Delete("/:id",
		middleware.RequirePermission(permSvc, "pengelola.manage"),
		pengelolaHandler.Delete,
	)

	// ===== Admin User Management =====
	users := app.Group("/users", middleware.AuthRequired(authSvc))
	users.Get("/",
		middleware.RequirePermission(permSvc, "user.view.all"),
		adminUserHandler.List,
	)
	users.Get("/:id",
		middleware.RequirePermission(permSvc, "user.view.all"),
		adminUserHandler.Get,
	)
	users.Patch("/:id",
		middleware.RequirePermission(permSvc, "user.manage"),
		adminUserHandler.Update,
	)

	// ===== Audit Log =====
	auditLog := app.Group("/audit-log",
		middleware.AuthRequired(authSvc),
		middleware.RequirePermission(permSvc, "audit_log.view"),
	)
	auditLog.Get("/", auditLogHandler.List)
	auditLog.Get("/:id", auditLogHandler.Get)
}
