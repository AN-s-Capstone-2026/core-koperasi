package config

import (
	"testing"
	"time"
)

func TestLoadUsesDefaultsWhenEnvironmentIsUnset(t *testing.T) {
	keys := []string{
		"APP_ENV", "PORT", "DATABASE_URL", "REDIS_URL", "JWT_SECRET",
		"JWT_ACCESS_TTL", "JWT_REFRESH_TTL", "FRONTEND_URL",
		"SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM",
		"MINIO_ENDPOINT", "MINIO_ACCESS_KEY", "MINIO_SECRET_KEY", "MINIO_BUCKET",
	}
	for _, key := range keys {
		t.Setenv(key, "")
	}

	got := Load()
	if got.AppEnv != "development" || got.Port != "8000" {
		t.Errorf("app defaults = (%q, %q), want (development, 8000)", got.AppEnv, got.Port)
	}
	if got.JWTAccessTTL != 15*time.Minute || got.JWTRefreshTTL != 7*24*time.Hour {
		t.Errorf("JWT TTL defaults = (%v, %v)", got.JWTAccessTTL, got.JWTRefreshTTL)
	}
	if got.FrontendURL != "http://localhost:3000" || got.SMTPPort != "587" {
		t.Errorf("URL/SMTP defaults = (%q, %q)", got.FrontendURL, got.SMTPPort)
	}
	if got.SMTPFrom != "noreply@koperasi.local" {
		t.Errorf("SMTP_FROM default = %q", got.SMTPFrom)
	}
	if got.DatabaseURL != "" || got.RedisURL != "" || got.JWTSecret != "" ||
		got.SMTPHost != "" || got.MinIOEndpoint != "" || got.MinIOBucket != "" {
		t.Fatal("unset optional/required secrets and endpoints must remain empty")
	}
}

func TestLoadReadsEnvironmentOverrides(t *testing.T) {
	t.Setenv("APP_ENV", "test")
	t.Setenv("PORT", "9000")
	t.Setenv("DATABASE_URL", "postgres://test")
	t.Setenv("REDIS_URL", "redis://test")
	t.Setenv("JWT_SECRET", "test-only-secret")
	t.Setenv("JWT_ACCESS_TTL", "3m")
	t.Setenv("JWT_REFRESH_TTL", "48h")
	t.Setenv("FRONTEND_URL", "https://example.test")
	t.Setenv("SMTP_HOST", "smtp.example.test")
	t.Setenv("SMTP_PORT", "2525")
	t.Setenv("SMTP_USER", "test-user")
	t.Setenv("SMTP_PASSWORD", "test-password")
	t.Setenv("SMTP_FROM", "test@example.test")
	t.Setenv("MINIO_ENDPOINT", "minio.example.test")
	t.Setenv("MINIO_ACCESS_KEY", "test-access")
	t.Setenv("MINIO_SECRET_KEY", "test-secret")
	t.Setenv("MINIO_BUCKET", "test-bucket")

	got := Load()
	if got.AppEnv != "test" || got.Port != "9000" || got.DatabaseURL != "postgres://test" ||
		got.RedisURL != "redis://test" || got.JWTSecret != "test-only-secret" {
		t.Fatal("Load did not read application, database, Redis, and JWT overrides")
	}
	if got.JWTAccessTTL != 3*time.Minute || got.JWTRefreshTTL != 48*time.Hour {
		t.Fatalf("JWT TTL overrides = (%v, %v)", got.JWTAccessTTL, got.JWTRefreshTTL)
	}
	if got.FrontendURL != "https://example.test" || got.SMTPPort != "2525" ||
		got.SMTPHost != "smtp.example.test" || got.SMTPUser != "test-user" ||
		got.SMTPPassword != "test-password" || got.SMTPFrom != "test@example.test" {
		t.Fatal("Load did not read frontend and SMTP overrides")
	}
	if got.MinIOEndpoint != "minio.example.test" || got.MinIOAccessKey != "test-access" ||
		got.MinIOSecretKey != "test-secret" || got.MinIOBucket != "test-bucket" {
		t.Fatal("Load did not read MinIO overrides")
	}
}

func TestGetDurationUsesFallbackForInvalidValue(t *testing.T) {
	t.Setenv("TEST_DURATION", "not-a-duration")
	if got := getDuration("TEST_DURATION", time.Minute); got != time.Minute {
		t.Fatalf("getDuration() = %v, want fallback %v", got, time.Minute)
	}
}
