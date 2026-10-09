package main

import (
    "context"
    "log"
    "os"
    "os/signal"
    "syscall"
    "time"

    "github.com/gofiber/fiber/v3"
    "github.com/gofiber/fiber/v3/middleware/cors"
    "github.com/gofiber/fiber/v3/middleware/logger"
    "github.com/gofiber/fiber/v3/middleware/recover"

    "koperasi-api/internal/config"
    "koperasi-api/internal/database"
    "koperasi-api/internal/repositories"
    "koperasi-api/internal/handlers"
    "koperasi-api/internal/routes"
    "koperasi-api/internal/services"
)

func main() {
    // Initialize a new Fiber app
    cfg := config.Load()
    ctx := context.Background()

    pool, err := database.NewPostgres(ctx, cfg.DatabaseURL)
    if err != nil {
    	log.Fatalf("postgres: %v", err)
    }
    defer pool.Close()

    rdb, err := database.NewRedis(ctx, cfg.RedisURL)
    if err != nil {
    	log.Fatalf("redis: %v", err)
    }
    // Repository
    // Repository
    userRepo := repositories.NewUserRepository(pool)
    individuRepo := repositories.NewIndividuRepository(pool)
    tokenRepo := repositories.NewTokenRepository(pool)

    _ = individuRepo // belum dipakai
    _ = rdb
    // Service
    authSvc := services.NewAuthService(userRepo, tokenRepo, cfg)

    // Handler
    authHandler := handlers.NewAuthHandler(authSvc)

    app := fiber.New(fiber.Config{
    	AppName: "koperasi-api",
     	ReadTimeout: 5 * time.Second,
    })

    app.Use(recover.New())
    app.Use(logger.New())
    app.Use(cors.New())

    routes.Register(app, authHandler)

    app.Get("/health", func(c fiber.Ctx) error {
        smtpStatus := "stub"
        if cfg.SMTPHost != "" {
            smtpStatus = "configured"
        }

        return c.JSON(fiber.Map{
            "status": "ok",
            "app":    cfg.AppEnv,
            "smtp":   smtpStatus,
        })
    })

    quit := make(chan os.Signal, 1)
    signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)

    go func() {
    	if err := app.Listen(":" + cfg.Port); err != nil {
     		log.Printf("listen Err: %v", err)
       		quit <- syscall.SIGTERM
     	}
    }()

    <-quit
    log.Println("shutting down...")

    shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
    defer cancel()
    if err := app.ShutdownWithContext(shutdownCtx); err != nil {
        log.Printf("shutdown error: %v", err)
    }
}
