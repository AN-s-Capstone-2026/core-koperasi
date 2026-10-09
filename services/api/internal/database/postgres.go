package database

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// NewPostgres membuat connection pool ke PostgreSQL.
// Pool ini dipakai bareng-bareng di seluruh aplikasi — jangan bikin pool baru per request.
//
// Kenapa pakai pgxpool (bukan database/sql)?
// - pgx native untuk PostgreSQL, lebih cepat
// - Support tipe data Postgres langsung (JSONB, array, dll)
// - Pool management built-in
func NewPostgres(ctx context.Context, url string) (*pgxpool.Pool, error) {
	if url == "" {
		return nil, fmt.Errorf("DATABASE_URL is empty")
	}

	// Parse config dari URL
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, fmt.Errorf("parse database config: %w", err)
	}

	// Konfigurasi pool
	cfg.MaxConns = 20                      // Maksimal 20 koneksi bersamaan
	cfg.MinConns = 2                       // Minimal 2 koneksi standby
	cfg.MaxConnLifetime = time.Hour        // Koneksi di-recycle setelah 1 jam
	cfg.MaxConnIdleTime = 30 * time.Minute // Koneksi idle ditutup setelah 30 menit
	cfg.HealthCheckPeriod = time.Minute    // Cek koneksi sehat setiap menit

	// Buat pool
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create pool: %w", err)
	}

	// Test koneksi, fail fast kalau tidak bisa connect
	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	if err := pool.Ping(pingCtx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping database: %w", err)
	}

	return pool, nil
}
