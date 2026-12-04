package main

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/pkg/hash"
)

// BOOTSTRAP_TEST_DATABASE_URL must point to an isolated disposable Postgres.
// Each test creates and removes only its own uniquely named schema.
func TestBootstrapOnFreshSeedAndConcurrentRefusal(t *testing.T) {
	url := os.Getenv("BOOTSTRAP_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set BOOTSTRAP_TEST_DATABASE_URL to a disposable PostgreSQL instance")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	adminPool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(adminPool.Close)
	schema := fmt.Sprintf("bootstrap_test_%d", time.Now().UnixNano())
	if _, err := adminPool.Exec(ctx, `CREATE SCHEMA "`+schema+`"`); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		dropCtx, dropCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer dropCancel()
		_, err := adminPool.Exec(dropCtx, `DROP SCHEMA "`+schema+`" CASCADE`)
		if err != nil {
			t.Errorf("cleanup schema: %v", err)
		}
	})
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.ConnConfig.RuntimeParams["search_path"] = schema
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	scripts, err := filepath.Glob(filepath.Join("..", "..", "..", "..", "scripts", "*.sql"))
	if err != nil || len(scripts) < 2 {
		t.Fatalf("SQL init scripts unavailable: %v", err)
	}
	for _, name := range scripts {
		data, err := os.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		conn, err := pool.Acquire(ctx)
		if err != nil {
			t.Fatal(err)
		}
		_, err = conn.Conn().PgConn().Exec(ctx, string(data)).ReadAll()
		conn.Release()
		if err != nil {
			t.Fatalf("apply %s: %v", name, err)
		}
	}
	// Existing identities / non-default sequences must not be overwritten or
	// assumed to be id 1.
	_, err = pool.Exec(ctx, `INSERT INTO individu (nama_depan, nik) VALUES ('existing', '3201234567899999')`)
	if err != nil {
		t.Fatal(err)
	}
	for _, sequence := range []string{"users_id_user_seq", "anggota_id_anggota_seq"} {
		if _, err := pool.Exec(ctx, `SELECT setval('`+schema+`.`+sequence+`', 42)`); err != nil {
			t.Fatal(err)
		}
	}
	in := bootstrapInput{
		Name: "Ketua Test", NIK: "3201234567890002", Email: "ketua-test@example.org",
		MemberNumber: "TEST-001", SK: "SK-TEST", Password: "Unique-private-test-passphrase-2026",
	}
	other := in
	other.NIK = "3201234567890003"
	other.Email = "ketua-other@example.org"
	other.MemberNumber = "TEST-002"
	var wg sync.WaitGroup
	results := make(chan error, 2)
	for _, candidate := range []bootstrapInput{in, other} {
		wg.Add(1)
		go func(candidate bootstrapInput) {
			defer wg.Done()
			results <- bootstrap(ctx, pool, candidate)
		}(candidate)
	}
	wg.Wait()
	close(results)
	success, rejected := 0, 0
	for err := range results {
		if err == nil {
			success++
		} else if strings.Contains(err.Error(), "database sudah memiliki user") {
			rejected++
		} else {
			t.Errorf("unexpected bootstrap error: %v", err)
		}
	}
	if success != 1 || rejected != 1 {
		t.Fatalf("success=%d rejected=%d, want 1 each", success, rejected)
	}
	var userCount, memberCount, roleCount, decisionCount, granted, totalPermissions int
	var encoded string
	var id int
	if err = pool.QueryRow(ctx, `SELECT count(*), min(id_user), min(password) FROM users`).Scan(&userCount, &id, &encoded); err != nil {
		t.Fatal(err)
	}
	if userCount != 1 || id != 43 {
		t.Fatalf("users=%d id=%d, want one user with non-default ID 43", userCount, id)
	}
	ok, err := hash.VerifyPassword(in.Password, encoded)
	otherOK, otherErr := hash.VerifyPassword(other.Password, encoded)
	if err != nil || otherErr != nil || (!ok && !otherOK) {
		t.Fatal("stored password must be a valid Argon2id hash of the winning input")
	}
	if err = pool.QueryRow(ctx, "SELECT count(*) FROM anggota").Scan(&memberCount); err != nil {
		t.Fatal(err)
	}
	if err = pool.QueryRow(ctx, "SELECT count(*) FROM jabatan_anggota WHERE status = 'Aktif'").Scan(&roleCount); err != nil {
		t.Fatal(err)
	}
	if err = pool.QueryRow(ctx, "SELECT count(*) FROM keputusan WHERE dasar = 'bootstrap'").Scan(&decisionCount); err != nil {
		t.Fatal(err)
	}
	if err = pool.QueryRow(ctx, "SELECT count(*) FROM hak_akses_jabatan").Scan(&granted); err != nil {
		t.Fatal(err)
	}
	if err = pool.QueryRow(ctx, "SELECT count(*) FROM permission").Scan(&totalPermissions); err != nil {
		t.Fatal(err)
	}
	if memberCount != 1 || roleCount != 1 || decisionCount != 1 || granted != totalPermissions {
		t.Fatalf("member=%d role=%d decision=%d granted=%d permissions=%d",
			memberCount, roleCount, decisionCount, granted, totalPermissions)
	}
	if err := bootstrap(ctx, pool, in); err == nil || !strings.Contains(err.Error(), "database sudah memiliki user") {
		t.Fatalf("repeat bootstrap should refuse: %v", err)
	}
}
