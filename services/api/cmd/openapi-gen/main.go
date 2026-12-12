// Command openapi-gen memelihara `openapi.yaml` dari inventaris route yang
// benar-benar terdaftar.
//
// Pemakaian, dari `services/api`:
//
//	go run ./cmd/openapi-gen              # tulis ulang openapi.yaml
//	go run ./cmd/openapi-gen -check       # gagal bila dokumen tertinggal
//	go run ./cmd/openapi-gen -file lain.yaml
//
// Operasi yang sudah punya detail manual tidak diubah; hanya operasi terdaftar
// yang belum terdokumentasi yang ditambahkan. Karena itu menjalankannya
// berulang kali idempoten.
package main

import (
	"bytes"
	"flag"
	"fmt"
	"os"
	"path/filepath"

	"koperasi-api/internal/openapi"
	"koperasi-api/internal/routes"
)

func main() {
	file := flag.String("file", "", "path openapi.yaml (default: cari di root repo)")
	check := flag.Bool("check", false, "hanya periksa, jangan tulis")
	flag.Parse()

	path, err := resolveFile(*file)
	if err != nil {
		fail(err)
	}

	data, err := os.ReadFile(path)
	if err != nil {
		fail(fmt.Errorf("baca %s: %w", path, err))
	}
	doc, err := openapi.Load(data)
	if err != nil {
		fail(err)
	}

	inventory := toOperations(routes.RouteInventory())
	missing := doc.Missing(inventory)
	if len(missing) > 0 {
		fmt.Printf("%d operasi terdaftar belum terdokumentasi:\n", len(missing))
		for _, op := range missing {
			fmt.Printf("  %s %s\n", op.Method, openapi.DocumentPath(op.Path))
		}
	}
	if extra := doc.Extra(inventory); len(extra) > 0 {
		unexpected := make([]openapi.Operation, 0, len(extra))
		for _, op := range extra {
			if isDocumentedOutsideRoutes(op) {
				continue
			}
			unexpected = append(unexpected, op)
		}
		if len(unexpected) > 0 {
			fmt.Printf("%d operasi terdokumentasi tidak terdaftar di Register/RegisterModules:\n", len(unexpected))
			for _, op := range unexpected {
				fmt.Printf("  %s %s\n", op.Method, openapi.DocumentPath(op.Path))
			}
		}
	}

	if *check {
		if len(missing) > 0 {
			fail(fmt.Errorf("openapi.yaml tertinggal; jalankan: go run ./cmd/openapi-gen"))
		}
		fmt.Printf("%s sudah memuat seluruh %d operasi terdaftar\n", path, len(inventory))
		return
	}

	added := doc.Add(inventory)
	if added == 0 {
		fmt.Printf("%s sudah mutakhir (%d operasi terdaftar)\n", path, len(inventory))
		return
	}

	encoded, err := doc.Encode()
	if err != nil {
		fail(err)
	}
	// Pertahankan gaya akhir baris berkas: repo ini memakai CRLF di working
	// tree, dan mengubahnya menjadi LF akan membuat setiap baris tampak
	// berubah di diff.
	encoded = matchLineEndings(data, encoded)
	if err := os.WriteFile(path, encoded, 0o644); err != nil {
		fail(fmt.Errorf("tulis %s: %w", path, err))
	}
	fmt.Printf("%s diperbarui: %d operasi ditambahkan (%d total terdaftar)\n",
		path, added, len(inventory))
}

func toOperations(entries []routes.RouteEntry) []openapi.Operation {
	operations := make([]openapi.Operation, 0, len(entries))
	for _, entry := range entries {
		operations = append(operations, openapi.Operation{
			Method: entry.Method,
			Path:   entry.Path,
		})
	}
	return operations
}

// isDocumentedOutsideRoutes mengenali operasi yang memang didaftarkan di luar
// `Register`/`RegisterModules` (saat ini hanya `/health` di `cmd/api/main.go`).
// Operasi seperti ini sah ada di dokumen dan bukan tanda drift.
func isDocumentedOutsideRoutes(op openapi.Operation) bool {
	return op.Path == "/health"
}

// matchLineEndings menulis ulang `next` memakai gaya akhir baris `original`
// (CRLF bila mayoritas baris aslinya CRLF). Parser YAML melucuti `\r` saat
// membaca, sehingga perbandingan drift tetap tidak terpengaruh.
func matchLineEndings(original, next []byte) []byte {
	if !crlfDominant(original) {
		return next
	}
	if bytes.Contains(next, []byte("\r\n")) {
		return next // sudah CRLF
	}
	return bytes.ReplaceAll(next, []byte("\n"), []byte("\r\n"))
}

func crlfDominant(data []byte) bool {
	if len(data) == 0 {
		return false
	}
	lf, crlf := 0, 0
	for i := 0; i < len(data); i++ {
		if data[i] != '\n' {
			continue
		}
		lf++
		if i > 0 && data[i-1] == '\r' {
			crlf++
		}
	}
	bare := lf - crlf
	return crlf > bare
}

func resolveFile(explicit string) (string, error) {
	if explicit != "" {
		return explicit, nil
	}
	dir, err := os.Getwd()
	if err != nil {
		return "", fmt.Errorf("direktori kerja: %w", err)
	}
	for {
		candidate := filepath.Join(dir, "openapi.yaml")
		if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
			return candidate, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return "", fmt.Errorf("openapi.yaml tidak ditemukan di %s atau induknya", dir)
		}
		dir = parent
	}
}

func fail(err error) {
	fmt.Fprintln(os.Stderr, "openapi-gen:", err)
	os.Exit(1)
}
