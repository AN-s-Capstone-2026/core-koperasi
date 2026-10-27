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
	authSvc *services.AuthService,
	permSvc *services.PermissionService,
	rdb *redis.Client,
) {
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
	me.Post("/individu", userHandler.CreateIndividu)
	me.Patch("/individu", userHandler.UpdateIndividu)

	// Route test T-801 — hapus setelah yakin bekerja
	test := app.Group("/test", middleware.AuthRequired(authSvc))
	test.Get("/admin-only",
		middleware.RequirePermission(permSvc, "struktural.manage"),
		func(c fiber.Ctx) error {
			return c.JSON(fiber.Map{"ok": true, "msg": "anda punya permission struktural.manage"})
		},
	)
	test.Get("/any-logged-in", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{"ok": true, "msg": "anda login"})
	})
}
