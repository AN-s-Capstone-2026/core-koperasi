package routes

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/handlers"
)

// Register — daftarkan semua route ke Fiber app.
func Register(app *fiber.App, authHandler *handlers.AuthHandler) {
	// Group /auth
	auth := app.Group("/auth")
	auth.Post("/register", authHandler.Register)
	auth.Post("/verify-email", authHandler.VerifyEmail)
}
