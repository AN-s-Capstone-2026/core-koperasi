package routes

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/handlers"
	"koperasi-api/internal/middleware"
	"koperasi-api/internal/services"
)

func Register(
	app *fiber.App,
	authHandler *handlers.AuthHandler,
	userHandler *handlers.UserHandler,
	authSvc *services.AuthService,
) {
	// Auth (publik)
	auth := app.Group("/auth")
	auth.Post("/register", authHandler.Register)
	auth.Post("/verify-email", authHandler.VerifyEmail)
	auth.Post("/login", authHandler.Login)

	// Auth (butuh login)
	authProtected := app.Group("/auth", middleware.AuthRequired(authSvc))
	authProtected.Post("/logout", authHandler.Logout)

	// User (butuh login)
	me := app.Group("/me", middleware.AuthRequired(authSvc))
	me.Get("/", userHandler.Me)
	me.Post("/individu", userHandler.CreateIndividu)
}
