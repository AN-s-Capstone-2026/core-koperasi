package routes

import (
	"os"
	"path/filepath"
	"testing"

	"koperasi-api/internal/openapi"
)

// openapiDocPath mengembalikan path `openapi.yaml` di root repo. Uji berjalan
// dari direktori paket ini (`services/api/internal/routes`), jadi naik tiga
// tingkat.
func openapiDocPath(t *testing.T) string {
	t.Helper()
	path := filepath.Join("..", "..", "..", "..", "openapi.yaml")
	if _, err := os.Stat(path); err != nil {
		t.Fatalf("openapi.yaml tidak ditemukan di %s: %v", path, err)
	}
	return path
}

// TestOpenAPIDocumentsEveryRegisteredRoute adalah gerbang AC7: setiap operasi
// yang benar-benar didaftarkan `Register` + `RegisterModules` wajib ada di
// `openapi.yaml`.
//
// Uji ini membaca inventaris dari kode (bukan dari dokumen) dan dokumen dari
// file, lalu membandingkan keduanya. Menambah route baru tanpa menjalankan
// `go run ./cmd/openapi-gen` akan menggagalkan uji ini.
func TestOpenAPIDocumentsEveryRegisteredRoute(t *testing.T) {
	data, err := os.ReadFile(openapiDocPath(t))
	if err != nil {
		t.Fatalf("baca openapi.yaml: %v", err)
	}
	doc, err := openapi.Load(data)
	if err != nil {
		t.Fatalf("parse openapi.yaml: %v", err)
	}

	inventory := make([]openapi.Operation, 0)
	for _, entry := range RouteInventory() {
		inventory = append(inventory, openapi.Operation{Method: entry.Method, Path: entry.Path})
	}
	if len(inventory) == 0 {
		t.Fatal("inventaris route kosong")
	}

	missing := doc.Missing(inventory)
	if len(missing) > 0 {
		t.Errorf("openapi.yaml belum memuat %d operasi terdaftar (jalankan: cd services/api && go run ./cmd/openapi-gen)", len(missing))
		for _, op := range missing {
			t.Errorf("  %s %s", op.Method, openapi.DocumentPath(op.Path))
		}
	}

	// Route ber-scope koperasi adalah inti AC7: dokumen lama tidak memuat satu
	// pun. Uji ini memastikan cakupannya benar-benar masuk, bukan hanya jumlah
	// path yang bertambah.
	scoped := 0
	for _, op := range doc.Operations() {
		if hasScopedPrefix(op.Path) {
			scoped++
		}
	}
	if scoped == 0 {
		t.Error("openapi.yaml tidak memuat satu pun operasi /koperasi/{idKoperasi}/...")
	}
	t.Logf("inventaris: %d operasi; dokumen: %d operasi; ber-scope koperasi: %d",
		len(inventory), len(doc.Operations()), scoped)
}

func hasScopedPrefix(path string) bool {
	const prefix = "/koperasi/:"
	return len(path) > len(prefix) && path[:len(prefix)] == prefix
}
