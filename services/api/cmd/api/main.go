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
	"koperasi-api/internal/handlers"
	"koperasi-api/internal/repositories"
	"koperasi-api/internal/routes"
	"koperasi-api/internal/services"
	"koperasi-api/internal/storage"
	"koperasi-api/pkg/mail"
)

func main() {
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
	defer rdb.Close()

	objectStorage, err := storage.NewMinIOStorage(
		ctx, cfg.MinIOEndpoint, cfg.MinIOAccessKey, cfg.MinIOSecretKey, cfg.MinIOBucket,
	)
	if err != nil {
		log.Fatalf("minio: %v", err)
	}

	// Repository
	userRepo := repositories.NewUserRepository(pool)
	individuRepo := repositories.NewIndividuRepository(pool)
	tokenRepo := repositories.NewTokenRepository(pool)
	permRepo := repositories.NewPermissionRepository(pool)
	jabatanRepo := repositories.NewJabatanRepository(pool)
	koperasiRepo := repositories.NewKoperasiRepository(pool)
	jenisAnggotaRepo := repositories.NewJenisAnggotaRepository(pool)
	unitKerjaRepo := repositories.NewUnitKerjaRepository(pool)
	hakAksesRepo := repositories.NewHakAksesRepository(pool)
	dokumenRepo := repositories.NewDokumenRepository(pool)
	pendaftaranRepo := repositories.NewPendaftaranRepository(pool)
	anggotaRepo := repositories.NewAnggotaRepository(pool)
	pengelolaRepo := repositories.NewPengelolaRepository(pool)
	pengunduranDiriRepo := repositories.NewPengunduranDiriRepository(pool)
	adminUserRepo := repositories.NewAdminUserRepository(pool)
	auditLogRepo := repositories.NewAuditLogRepository(pool)

	// Service
	authSvc := services.NewAuthService(userRepo, tokenRepo, rdb, cfg)
	permSvc := services.NewPermissionService(permRepo, rdb)
	userSvc := services.NewUserService(pool, userRepo, individuRepo, jabatanRepo, permSvc)
	auditSvc := services.NewAuditService(pool)
	keputusanSvc := services.NewKeputusanService(pool)
	dokumenSvc := services.NewDokumenService(pool, dokumenRepo, objectStorage)
	var pendaftaranMailer *mail.Sender
	if cfg.SMTPHost != "" {
		pendaftaranMailer = mail.NewSender(cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPUser, cfg.SMTPPassword, cfg.SMTPFrom)
	}
	pendaftaranSvc := services.NewPendaftaranService(
		pool, pendaftaranRepo, objectStorage, keputusanSvc, pendaftaranMailer,
	)
	anggotaSvc := services.NewAnggotaService(pool, anggotaRepo, objectStorage, keputusanSvc, permSvc, authSvc)
	pengelolaSvc := services.NewPengelolaService(pool, pengelolaRepo, keputusanSvc, permSvc)
	pengelolaSvc.SetTokenRevoker(authSvc)
	pengunduranDiriSvc := services.NewPengunduranDiriService(pool, pengunduranDiriRepo, keputusanSvc, permSvc, authSvc)

	// Modul endpoint baru (docs/api 06-pengurus, 06-simpanan, dst.)
	pengurusRepo := repositories.NewPengurusRepository(pool)
	simpananRepo := repositories.NewSimpananRepository(pool)
	ratRepo := repositories.NewRatRepository(pool)
	notifikasiRepo := repositories.NewNotifikasiRepository(pool)
	unitUsahaRepo := repositories.NewUnitUsahaRepository(pool)
	retailRepo := repositories.NewRetailRepository(pool)
	bukuKasRepo := repositories.NewBukuKasRepository(pool)
	pengelolaAccessRepo := repositories.NewPengelolaAccessRepository(pool)
	pengelolaUnitRepo := repositories.NewPengelolaUnitRepository(pool)
	shuRepo := repositories.NewShuRepository(pool)
	scopeSvc := services.NewScopeService(pool)
	idempotencySvc := services.NewIdempotencyService(pool)
	pengurusSvc := services.NewPengurusService(pool, pengurusRepo, permSvc, auditSvc)
	pengurusSvc.SetStorage(objectStorage)
	simpananSvc := services.NewSimpananService(pool, simpananRepo)
	unitUsahaSvc := services.NewUnitUsahaService(pool, unitUsahaRepo, scopeSvc, idempotencySvc)
	retailSvc := services.NewRetailService(pool, retailRepo, scopeSvc, idempotencySvc)
	bukuKasSvc := services.NewBukuKasService(pool, bukuKasRepo, scopeSvc, retailRepo, unitUsahaRepo, simpananRepo)
	pengelolaAccessSvc := services.NewPengelolaAccessService(pool, pengelolaAccessRepo, scopeSvc, idempotencySvc)
	pengelolaAccessSvc.SetPermissionService(permSvc)
	pengelolaUnitSvc := services.NewPengelolaUnitService(pool, pengelolaUnitRepo, pengurusRepo, auditSvc)
	shuSvc := services.NewShuService(pool, shuRepo, scopeSvc, idempotencySvc)
	ratSvc := services.NewRatService(pool, ratRepo, scopeSvc, idempotencySvc, objectStorage, auditSvc)
	notifikasiSvc := services.NewNotifikasiService(notifikasiRepo)

	_ = keputusanSvc

	// Handler
	dokumenHandler := handlers.NewDokumenHandler(dokumenSvc, permSvc, auditSvc)
	pendaftaranHandler := handlers.NewPendaftaranHandler(pendaftaranSvc, permSvc, auditSvc)
	anggotaHandler := handlers.NewAnggotaHandler(anggotaSvc, permSvc, auditSvc)
	pengelolaHandler := handlers.NewPengelolaHandler(pengelolaSvc, auditSvc)
	pengunduranDiriHandler := handlers.NewPengunduranDiriHandler(pengunduranDiriSvc, auditSvc)
	authHandler := handlers.NewAuthHandler(authSvc, userSvc, auditSvc)
	userHandler := handlers.NewUserHandler(userRepo, userSvc, authSvc, auditSvc)
	koperasiHandler := handlers.NewKoperasiHandler(koperasiRepo, auditSvc)
	jabatanHandler := handlers.NewJabatanHandler(jabatanRepo, pool, keputusanSvc, permSvc, auditSvc)
	jenisAnggotaHandler := handlers.NewJenisAnggotaHandler(jenisAnggotaRepo, permSvc, auditSvc)
	unitKerjaHandler := handlers.NewUnitKerjaHandler(unitKerjaRepo)
	hakAksesHandler := handlers.NewHakAksesHandler(hakAksesRepo, jabatanRepo, permSvc, auditSvc)
	adminUserHandler := handlers.NewAdminUserHandler(adminUserRepo, auditSvc)
	auditLogHandler := handlers.NewAuditLogHandler(auditLogRepo)

	// Handler modul baru
	pengurusHandler := handlers.NewPengurusHandler(pengurusSvc, auditSvc)
	berkasHandler := handlers.NewBerkasHandler(pengurusSvc, objectStorage)
	simpananHandler := handlers.NewSimpananHandler(simpananSvc)
	unitUsahaHandler := handlers.NewUnitUsahaHandler(unitUsahaSvc, auditSvc)
	retailHandler := handlers.NewRetailHandler(retailSvc, auditSvc)
	bukuKasHandler := handlers.NewBukuKasHandler(bukuKasSvc)
	pengelolaAccessHandler := handlers.NewPengelolaAccessHandler(pengelolaAccessSvc, auditSvc)
	pengelolaUnitHandler := handlers.NewPengelolaUnitHandler(pengelolaUnitSvc)
	shuHandler := handlers.NewShuHandler(shuSvc, auditSvc)
	ratHandler := handlers.NewRatHandler(ratSvc, auditSvc)
	notifikasiHandler := handlers.NewNotifikasiHandler(notifikasiSvc)

	// Fiber app
	app := fiber.New(fiber.Config{
		AppName:     "koperasi-api",
		ReadTimeout: 5 * time.Second,
		BodyLimit:   6 * 1024 * 1024,
	})

	app.Use(recover.New())
	app.Use(logger.New())
	app.Use(cors.New())

	// Health check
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

	// Routes
	routes.Register(
		app,
		authHandler,
		userHandler,
		koperasiHandler,
		jabatanHandler,
		jenisAnggotaHandler,
		unitKerjaHandler,
		hakAksesHandler,
		dokumenHandler,
		pendaftaranHandler,
		anggotaHandler,
		pengelolaHandler,
		pengunduranDiriHandler,
		adminUserHandler,
		auditLogHandler,
		authSvc,
		permSvc,
		rdb,
	)

	// Modul endpoint baru (docs/api 06–12)
	routes.RegisterModules(app, routes.ModuleDeps{
		AuthSvc:     authSvc,
		PermSvc:     permSvc,
		ScopeSvc:    scopeSvc,
		Idempotency: idempotencySvc,
		Pengurus:    pengurusHandler,
		Berkas:      berkasHandler,
		Simpanan:    simpananHandler,
		UnitUsaha:   unitUsahaHandler,
		Retail:      retailHandler,
		BukuKas:     bukuKasHandler,
		Pengelola:   pengelolaUnitHandler,
		Access:      pengelolaAccessHandler,
		Shu:         shuHandler,
		Rat:         ratHandler,
		Notifikasi:  notifikasiHandler,
	})

	// Consumer outbox: mengubah event RAT menjadi notifikasi in-app untuk
	// anggota. Dijalankan sebagai goroutine sehingga pengiriman benar-benar
	// terjadi; kegagalan dicatat dan dicoba ulang dengan backoff.
	consumerCtx, stopConsumer := context.WithCancel(context.Background())
	defer stopConsumer()
	go notifikasiSvc.Run(consumerCtx, 2*time.Second)

	// Signal & listen
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)

	go func() {
		if err := app.Listen(":" + cfg.Port); err != nil {
			log.Printf("listen Err: %v", err)
			quit <- syscall.SIGTERM
		}
	}()

	log.Printf("koperasi-api listening on :%s", cfg.Port)

	<-quit
	log.Println("shutting down...")
	stopConsumer()

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := app.ShutdownWithContext(shutdownCtx); err != nil {
		log.Printf("shutdown error: %v", err)
	}
}
