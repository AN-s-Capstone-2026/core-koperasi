package middleware

import "github.com/gofiber/fiber/v3"

// DeprecatedRoute menyatakan satu route lama yang sudah digantikan dan
// successor yang harus dipakai klien baru.
//
// Method boleh kosong untuk mencakup semua method pada path tersebut.
// Path memakai sintaks Fiber (`:param`), bukan `{param}`.
type DeprecatedRoute struct {
	Method    string
	Path      string
	Successor string
}

// DeprecatedRoutes menandai route lama tanpa menghapusnya, supaya klien yang
// belum bermigrasi tetap berjalan sambil mendapat sinyal yang bisa dibaca mesin.
//
// Header yang dipasang pada setiap respons yang cocok:
//   - `Deprecation: true` (draft-ietf-httpapi-deprecation-header)
//   - `Link: <successor>; rel="successor-version"` (RFC 8288)
//
// Middleware ini dipasang sekali di depan seluruh route, bukan per handler,
// dengan dua alasan:
//
//  1. Sinyal harus ikut terkirim juga pada respons 401/403/429. Middleware
//     per-route berjalan setelah middleware grup (AuthRequired,
//     RequirePermission), sehingga penolakan otorisasi akan keluar tanpa
//     header tersebut.
//  2. Satu tabel menjadi satu-satunya sumber kebenaran inventaris, sehingga
//     rute yang ditambahkan kemudian tidak bisa "lupa" ditandai atau ditandai
//     dua kali.
//
// Pencocokan dilakukan per segmen: segmen `:nama` cocok dengan satu segmen
// non-kosong apa pun. Karena itu `/koperasi/1/anggota` tidak pernah cocok
// dengan pola legacy `/anggota`.
func DeprecatedRoutes(table []DeprecatedRoute) fiber.Handler {
	return func(c fiber.Ctx) error {
		method := c.Method()
		path := normalizeDeprecatedPath(c.Path())
		for _, entry := range table {
			if entry.Method != "" && entry.Method != method {
				continue
			}
			if !matchDeprecatedPath(entry.Path, path) {
				continue
			}
			c.Set("Deprecation", "true")
			c.Set("Link", "<"+entry.Successor+`>; rel="successor-version"`)
			break
		}
		return c.Next()
	}
}

// normalizeDeprecatedPath membuang query dan garis miring akhir supaya
// `/anggota/` dan `/anggota` dianggap sama.
func normalizeDeprecatedPath(path string) string {
	for i, ch := range path {
		if ch == '?' || ch == '#' {
			path = path[:i]
			break
		}
	}
	for len(path) > 1 && path[len(path)-1] == '/' {
		path = path[:len(path)-1]
	}
	return path
}

// matchDeprecatedPath mencocokkan pola route Fiber dengan path permintaan.
func matchDeprecatedPath(pattern, path string) bool {
	if pattern == path {
		return true
	}
	want := splitDeprecatedPath(pattern)
	got := splitDeprecatedPath(path)
	if len(want) != len(got) {
		return false
	}
	for i := range want {
		if len(want[i]) > 0 && want[i][0] == ':' {
			if got[i] == "" {
				return false
			}
			continue
		}
		if want[i] != got[i] {
			return false
		}
	}
	return true
}

func splitDeprecatedPath(path string) []string {
	if len(path) > 1 && path[0] == '/' {
		path = path[1:]
	}
	if path == "" {
		return nil
	}
	parts := make([]string, 0, 6)
	start := 0
	for i := 0; i < len(path); i++ {
		if path[i] == '/' {
			parts = append(parts, path[start:i])
			start = i + 1
		}
	}
	return append(parts, path[start:])
}
