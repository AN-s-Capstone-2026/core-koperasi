package openapi

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"go.yaml.in/yaml/v3"
)

func testDoc(t *testing.T) *Doc {
	t.Helper()
	data, err := os.ReadFile(filepath.Join("..", "..", "..", "..", "openapi.yaml"))
	if err != nil {
		t.Fatalf("baca openapi.yaml: %v", err)
	}
	doc, err := Load(data)
	if err != nil {
		t.Fatalf("parse openapi.yaml: %v", err)
	}
	return doc
}

// TestAddIsIdempotent memastikan generator tidak menulis ulang apa pun pada
// dokumen yang sudah lengkap. Tanpa ini, setiap jalan bisa menggeser urutan
// atau menggandakan operasi.
func TestAddIsIdempotent(t *testing.T) {
	doc := testDoc(t)
	before := mustEncode(t, doc)

	inventory := doc.Operations()
	if added := doc.Add(inventory); added != 0 {
		t.Fatalf("Add menambahkan %d operasi padahal dokumen sudah memuat semuanya", added)
	}

	after := mustEncode(t, doc)
	if before != after {
		t.Error("encode tidak stabil: dokumen berubah padahal tidak ada operasi baru")
	}
}

// TestAddPreservesExistingDetail memastikan operasi yang sudah ditulis tangan
// tidak diganti versi inventaris. Ini syarat AC7: detail manual dipertahankan.
func TestAddPreservesExistingDetail(t *testing.T) {
	doc := testDoc(t)
	before := blockForPath(t, mustEncode(t, doc), "/koperasi")

	doc.Add([]Operation{
		{Method: "GET", Path: "/koperasi"},
		{Method: "POST", Path: "/koperasi/baru"},
	})
	after := mustEncode(t, doc)

	if !strings.Contains(after, "\n    /koperasi/baru:\n") {
		t.Fatal("path baru /koperasi/baru tidak ditambahkan")
	}
	if got := blockForPath(t, after, "/koperasi"); got != before {
		t.Error("operasi yang sudah terdokumentasi ikut berubah saat Add dijalankan")
	}
}

func mustEncode(t *testing.T, doc *Doc) string {
	t.Helper()
	data, err := doc.Encode()
	if err != nil {
		t.Fatalf("encode: %v", err)
	}
	return string(data)
}

// blockForPath mengembalikan potongan YAML satu path, untuk dibandingkan.
func blockForPath(t *testing.T, doc, path string) string {
	t.Helper()
	marker := "\n    " + path + ":\n"
	start := strings.Index(doc, marker)
	if start < 0 {
		t.Fatalf("path %s tidak ada di dokumen", path)
	}
	rest := doc[start+len(marker):]
	if end := strings.Index(rest, "\n    /"); end >= 0 {
		rest = rest[:end]
	}
	return marker + rest
}

func TestCanonicalPathEquatesFiberAndDocumentForms(t *testing.T) {
	cases := [][3]string{
		{"/anggota/:id", "/anggota/{id}", "/anggota/:id"},
		{"/koperasi/:idKoperasi/rat", "/koperasi/{idKoperasi}/rat", "/koperasi/:idKoperasi/rat"},
		{"/anggota/", "/anggota", "/anggota"},
		{"/", "/", "/"},
	}
	for _, tc := range cases {
		if got := CanonicalPath(tc[0]); got != tc[2] {
			t.Errorf("CanonicalPath(%q) = %q, want %q", tc[0], got, tc[2])
		}
		if CanonicalPath(tc[0]) != CanonicalPath(tc[1]) {
			t.Errorf("%q dan %q harus dianggap sama", tc[0], tc[1])
		}
	}
}

func TestDocumentPathUsesBraceParameters(t *testing.T) {
	cases := map[string]string{
		"/anggota/:id":                            "/anggota/{id}",
		"/koperasi/:idKoperasi/anggota/:idAnggota": "/koperasi/{idKoperasi}/anggota/{idAnggota}",
		"/health":                                  "/health",
	}
	for input, want := range cases {
		if got := DocumentPath(input); got != want {
			t.Errorf("DocumentPath(%q) = %q, want %q", input, got, want)
		}
	}
}

func TestTagForPathGroupsScopedModules(t *testing.T) {
	cases := map[string]string{
		"/koperasi/:idKoperasi/rat/:idRat": "rat",
		"/koperasi/:idKoperasi/anggota":    "anggota",
		"/koperasi/:idKoperasi":            "koperasi",
		"/me/pengurus":                     "me",
		"/auth/login":                      "auth",
		"/health":                          "health",
	}
	for path, want := range cases {
		if got := tagForPath(path); got != want {
			t.Errorf("tagForPath(%q) = %q, want %q", path, got, want)
		}
	}
}

// TestDocumentIsStructurallyValid memeriksa invarian OpenAPI yang akan membuat
// Swagger UI gagal memuat dokumen: field wajib di root, setiap path diawali
// `/`, setiap operasi punya `responses`, dan setiap `$ref` menunjuk schema yang
// benar-benar ada.
//
// Ini bukan validator OpenAPI penuh (tidak ada dependency baru untuk itu); yang
// diperiksa adalah kelas kesalahan yang bisa dihasilkan generator ini.
func TestDocumentIsStructurallyValid(t *testing.T) {
	doc := testDoc(t)
	root := doc.root.Content[0]

	if got := scalarField(root, "openapi"); !strings.HasPrefix(got, "3.") {
		t.Errorf("openapi = %q, want versi 3.x", got)
	}
	info := mappingField(root, "info")
	if info == nil {
		t.Fatal("root tanpa `info`")
	}
	if scalarField(info, "title") == "" {
		t.Error("info tanpa `title`")
	}
	if scalarField(info, "version") == "" {
		t.Error("info tanpa `version`")
	}

	paths := doc.pathsNode()
	if paths == nil || paths.Kind != yaml.MappingNode {
		t.Fatal("`paths` bukan mapping")
	}

	operations := 0
	for i := 0; i+1 < len(paths.Content); i += 2 {
		rawPath := paths.Content[i].Value
		if !strings.HasPrefix(rawPath, "/") {
			t.Errorf("path %q tidak diawali '/'", rawPath)
		}
		item := paths.Content[i+1]
		for j := 0; j+1 < len(item.Content); j += 2 {
			method := item.Content[j].Value
			if !isHTTPMethod(strings.ToUpper(method)) {
				continue
			}
			operations++
			operation := item.Content[j+1]
			if mappingField(operation, "responses") == nil {
				t.Errorf("%s %s: tanpa `responses`", strings.ToUpper(method), rawPath)
			}
		}
	}
	if operations == 0 {
		t.Fatal("tidak ada operasi di dokumen")
	}

	// Setiap $ref harus menunjuk schema yang ada di `components.schemas`.
	schemas := mappingField(mappingField(root, "components"), "schemas")
	if schemas == nil {
		t.Fatal("`components.schemas` tidak ada")
	}
	available := make(map[string]bool, len(schemas.Content)/2)
	for i := 0; i+1 < len(schemas.Content); i += 2 {
		available[schemas.Content[i].Value] = true
	}

	const prefix = "#/components/schemas/"
	broken := 0
	walkRefs(root, func(ref string) {
		if !strings.HasPrefix(ref, prefix) {
			return
		}
		if !available[strings.TrimPrefix(ref, prefix)] {
			t.Errorf("$ref rusak: %s", ref)
			broken++
		}
	})
	if broken == 0 {
		t.Logf("operasi: %d, schema: %d, seluruh $ref valid", operations, len(available))
	}
}

func scalarField(mapping *yaml.Node, key string) string {
	value := mappingField(mapping, key)
	if value == nil || value.Kind != yaml.ScalarNode {
		return ""
	}
	return value.Value
}

func mappingField(mapping *yaml.Node, key string) *yaml.Node {
	if mapping == nil || mapping.Kind != yaml.MappingNode {
		return nil
	}
	for i := 0; i+1 < len(mapping.Content); i += 2 {
		if mapping.Content[i].Value == key {
			return mapping.Content[i+1]
		}
	}
	return nil
}

func walkRefs(node *yaml.Node, visit func(ref string)) {
	if node == nil {
		return
	}
	if node.Kind == yaml.MappingNode {
		for i := 0; i+1 < len(node.Content); i += 2 {
			if node.Content[i].Value == "$ref" && node.Content[i+1].Kind == yaml.ScalarNode {
				visit(node.Content[i+1].Value)
				continue
			}
			walkRefs(node.Content[i+1], visit)
		}
		return
	}
	for _, child := range node.Content {
		walkRefs(child, visit)
	}
}
