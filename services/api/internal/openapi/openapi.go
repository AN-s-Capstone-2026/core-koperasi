// Package openapi memelihara `openapi.yaml` dari inventaris route yang benar-
// benar terdaftar.
//
// Dokumen ini tidak ditulis tangan seluruhnya: operasi yang sudah punya detail
// manual dipertahankan apa adanya, sedangkan setiap operasi yang terdaftar di
// kode tetapi belum ada di dokumen ditambahkan sebagai entri inventaris.
// `cmd/openapi-gen` memakainya untuk menulis file, dan uji drift di paket
// routes memakainya untuk menolak dokumen yang tertinggal.
package openapi

import (
	"fmt"
	"sort"
	"strings"

	"go.yaml.in/yaml/v3"
)

// Operation adalah satu method+path yang harus ada di dokumen.
type Operation struct {
	Method string
	Path   string
}

// Doc adalah dokumen OpenAPI yang sudah di-parse sebagai pohon node, supaya
// urutan kunci dan komentar tidak hilang saat ditulis ulang.
type Doc struct {
	root *yaml.Node
}

// Paths mengembalikan seluruh path yang sudah ada di dokumen, dalam bentuk
// ternormalisasi (`/a/{b}` menjadi `/a/:b`) agar bisa dibandingkan dengan path
// Fiber.
func (d *Doc) Paths() []string {
	paths := d.pathsNode()
	if paths == nil {
		return nil
	}
	result := make([]string, 0, len(paths.Content)/2)
	for i := 0; i+1 < len(paths.Content); i += 2 {
		result = append(result, CanonicalPath(paths.Content[i].Value))
	}
	return result
}

// Operations mengembalikan seluruh operasi (method+path) yang sudah ada.
func (d *Doc) Operations() []Operation {
	paths := d.pathsNode()
	if paths == nil {
		return nil
	}
	result := make([]Operation, 0, len(paths.Content)/2)
	for i := 0; i+1 < len(paths.Content); i += 2 {
		path := CanonicalPath(paths.Content[i].Value)
		item := paths.Content[i+1]
		if item.Kind != yaml.MappingNode {
			continue
		}
		for j := 0; j+1 < len(item.Content); j += 2 {
			method := strings.ToUpper(item.Content[j].Value)
			if !isHTTPMethod(method) {
				continue
			}
			result = append(result, Operation{Method: method, Path: path})
		}
	}
	return result
}

// Missing mengembalikan operasi terdaftar yang belum terdokumentasi, terurut.
func (d *Doc) Missing(inventory []Operation) []Operation {
	documented := make(map[Operation]bool)
	for _, op := range d.Operations() {
		documented[Operation{Method: op.Method, Path: CanonicalPath(op.Path)}] = true
	}

	seen := make(map[Operation]bool, len(inventory))
	missing := make([]Operation, 0)
	for _, op := range inventory {
		key := Operation{Method: strings.ToUpper(op.Method), Path: CanonicalPath(op.Path)}
		if documented[key] || seen[key] {
			continue
		}
		seen[key] = true
		missing = append(missing, key)
	}
	sortOperations(missing)
	return missing
}

// Extra mengembalikan operasi yang ada di dokumen tetapi tidak terdaftar di
// kode. Ini tidak otomatis dihapus: dokumentasi bisa sengaja memuat route yang
// didaftarkan di luar `Register`/`RegisterModules` (mis. `/health`).
func (d *Doc) Extra(inventory []Operation) []Operation {
	registered := make(map[Operation]bool, len(inventory))
	for _, op := range inventory {
		registered[Operation{Method: strings.ToUpper(op.Method), Path: CanonicalPath(op.Path)}] = true
	}
	extra := make([]Operation, 0)
	for _, op := range d.Operations() {
		key := Operation{Method: op.Method, Path: CanonicalPath(op.Path)}
		if !registered[key] {
			extra = append(extra, key)
		}
	}
	sortOperations(extra)
	return extra
}

// Add menambahkan entri inventaris untuk setiap operasi yang belum ada.
// Mengembalikan jumlah operasi yang ditambahkan.
//
// Path baru ditambahkan di akhir mapping `paths`, bukan disisipkan menurut
// urutan abjad. Dua alasan:
//
//   - Diff tetap kecil dan bisa ditinjau: path yang sudah ditulis tangan tidak
//     berpindah tempat, sehingga tidak tampak seperti detail yang hilang.
//   - Generator tetap idempoten: setelah satu kali jalan, semua operasi sudah
//     ada sehingga jalan berikutnya tidak menulis apa pun.
func (d *Doc) Add(inventory []Operation) int {
	paths := d.pathsNode()
	if paths == nil {
		return 0
	}

	// Kelompokkan operasi baru per path agar satu mapping path dibuat sekali.
	byPath := make(map[string][]Operation)
	missing := d.Missing(inventory)
	for _, op := range missing {
		byPath[op.Path] = append(byPath[op.Path], op)
	}
	if len(byPath) == 0 {
		return 0
	}

	newPaths := make([]string, 0, len(byPath))
	for path := range byPath {
		newPaths = append(newPaths, path)
	}
	sort.Strings(newPaths)

	added := 0
	for _, path := range newPaths {
		pathNode := d.findPathNode(path)
		if pathNode == nil {
			pathNode = &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
			paths.Content = append(paths.Content,
				&yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: DocumentPath(path)},
				pathNode)
		}
		ops := byPath[path]
		sortOperations(ops)
		for _, op := range ops {
			pathNode.Content = append(pathNode.Content,
				&yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: strings.ToLower(op.Method)},
				d.operationNode(op))
			added++
		}
	}
	return added
}

// Encode menulis dokumen sebagai YAML dengan indentasi 4 spasi, sama seperti
// file yang dipelihara selama ini.
func (d *Doc) Encode() ([]byte, error) {
	var buf strings.Builder
	encoder := yaml.NewEncoder(&buf)
	encoder.SetIndent(4)
	if err := encoder.Encode(d.root); err != nil {
		return nil, fmt.Errorf("encode openapi: %w", err)
	}
	if err := encoder.Close(); err != nil {
		return nil, fmt.Errorf("tutup encoder openapi: %w", err)
	}
	return []byte(buf.String()), nil
}

// Load mem-parse dokumen OpenAPI dari byte YAML.
func Load(data []byte) (*Doc, error) {
	var root yaml.Node
	if err := yaml.Unmarshal(data, &root); err != nil {
		return nil, fmt.Errorf("parse openapi: %w", err)
	}
	if root.Kind != yaml.DocumentNode || len(root.Content) == 0 {
		return nil, fmt.Errorf("openapi: dokumen kosong")
	}
	return &Doc{root: &root}, nil
}

func (d *Doc) pathsNode() *yaml.Node {
	doc := d.root.Content[0]
	if doc.Kind != yaml.MappingNode {
		return nil
	}
	for i := 0; i+1 < len(doc.Content); i += 2 {
		if doc.Content[i].Value == "paths" {
			return doc.Content[i+1]
		}
	}
	return nil
}

func (d *Doc) findPathNode(path string) *yaml.Node {
	paths := d.pathsNode()
	if paths == nil {
		return nil
	}
	for i := 0; i+1 < len(paths.Content); i += 2 {
		if CanonicalPath(paths.Content[i].Value) == path {
			return paths.Content[i+1]
		}
	}
	return nil
}

// operationNode membuat entri inventaris minimal dan jujur untuk operasi yang
// belum punya detail manual.
//
// Entri ini sengaja tidak mengarang kode status atau skema body per operasi.
// Yang dinyatakan hanya dua hal yang memang invarian untuk seluruh API ini:
// parameter path dan header Authorization, serta envelope respons
// `{success,data}` / `{success,error}`. Detail request/response per modul
// tinggal di `docs/api/*.md` yang dirujuk pada deskripsi.
func (d *Doc) operationNode(op Operation) *yaml.Node {
	mapping := &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
	appendMap(mapping, "tags", sequenceNode(tagForPath(op.Path)))
	appendMap(mapping, "operationId", scalarNode(operationID(op)))
	appendMap(mapping, "summary", scalarNode(summaryForPath(op.Path)))
	appendMap(mapping, "description", scalarNode(
		"Inventaris dari registrasi route. Skema request/response rinci ada di docs/api/."))
	appendMap(mapping, "parameters", d.parameterNodes(op.Path))
	appendMap(mapping, "responses", d.responseNodes())
	return mapping
}

func (d *Doc) parameterNodes(path string) *yaml.Node {
	sequence := &yaml.Node{Kind: yaml.SequenceNode, Tag: "!!seq"}
	for _, name := range pathParams(path) {
		param := &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
		appendMap(param, "name", scalarNode(name))
		appendMap(param, "in", scalarNode("path"))
		appendMap(param, "required", boolNode(true))
		schema := &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
		if isStringParam(name) {
			appendMap(schema, "type", scalarNode("string"))
		} else {
			appendMap(schema, "type", scalarNode("integer"))
			appendMap(schema, "format", scalarNode("int64"))
		}
		appendMap(param, "schema", schema)
		sequence.Content = append(sequence.Content, param)
	}

	// Seluruh route terautentikasi memakai header Authorization, sama seperti
	// entri manual yang sudah ada di dokumen.
	auth := &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
	appendMap(auth, "name", scalarNode("Authorization"))
	appendMap(auth, "in", scalarNode("header"))
	appendMap(auth, "required", boolNode(false))
	authSchema := &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
	appendMap(authSchema, "type", scalarNode("string"))
	appendMap(auth, "schema", authSchema)
	sequence.Content = append(sequence.Content, auth)

	return sequence
}

func (d *Doc) responseNodes() *yaml.Node {
	responses := &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}

	ok := &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
	appendMap(ok, "description", scalarNode("Success"))
	appendMap(ok, "content", jsonContentNode("successBody"))
	appendMap(responses, "200", ok)

	fallback := &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
	appendMap(fallback, "description", scalarNode(
		"Error mengikuti envelope standar {success:false,error:{code,message,details?}}"))
	appendMap(fallback, "content", jsonContentNode("errorBody"))
	appendMap(responses, "default", fallback)

	return responses
}

func jsonContentNode(schema string) *yaml.Node {
	content := &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
	media := &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
	schemaNode := &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
	ref := &yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: "#/components/schemas/" + schema}
	schemaNode.Content = append(schemaNode.Content,
		&yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: "$ref"}, ref)
	appendMap(media, "schema", schemaNode)
	appendMap(content, "application/json", media)
	return content
}

func appendMap(mapping *yaml.Node, key string, value *yaml.Node) {
	mapping.Content = append(mapping.Content,
		&yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: key}, value)
}

func scalarNode(value string) *yaml.Node {
	return &yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: value}
}

// boolNode membuat node boolean sungguhan. `required` di OpenAPI bertipe
// boolean, jadi menulisnya sebagai string `"false"` akan ditolak validator.
func boolNode(value bool) *yaml.Node {
	node := &yaml.Node{Kind: yaml.ScalarNode, Tag: "!!bool"}
	if value {
		node.Value = "true"
	} else {
		node.Value = "false"
	}
	return node
}

func sequenceNode(values ...string) *yaml.Node {
	sequence := &yaml.Node{Kind: yaml.SequenceNode, Tag: "!!seq"}
	for _, value := range values {
		sequence.Content = append(sequence.Content, scalarNode(value))
	}
	return sequence
}

func sortOperations(operations []Operation) {
	sort.Slice(operations, func(i, j int) bool {
		if operations[i].Path != operations[j].Path {
			return operations[i].Path < operations[j].Path
		}
		return operations[i].Method < operations[j].Method
	})
}

func isHTTPMethod(method string) bool {
	switch method {
	case "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "TRACE":
		return true
	}
	return false
}

// CanonicalPath menyamakan parameter Fiber (`:id`) dan parameter dokumen
// (`{id}`) menjadi satu bentuk agar bisa dibandingkan.
func CanonicalPath(path string) string {
	segments := strings.Split(path, "/")
	for i, segment := range segments {
		switch {
		case strings.HasPrefix(segment, ":"):
			segments[i] = ":" + segment[1:]
		case strings.HasPrefix(segment, "{") && strings.HasSuffix(segment, "}"):
			segments[i] = ":" + strings.TrimSuffix(strings.TrimPrefix(segment, "{"), "}")
		}
	}
	joined := strings.Join(segments, "/")
	if len(joined) > 1 {
		joined = strings.TrimRight(joined, "/")
	}
	return joined
}

// DocumentPath mengubah path Fiber menjadi bentuk dokumen OpenAPI
// (`/koperasi/:idKoperasi/anggota` menjadi `/koperasi/{idKoperasi}/anggota`).
func DocumentPath(path string) string {
	segments := strings.Split(CanonicalPath(path), "/")
	for i, segment := range segments {
		if strings.HasPrefix(segment, ":") {
			segments[i] = "{" + segment[1:] + "}"
		}
	}
	return strings.Join(segments, "/")
}

// pathParams mengembalikan nama parameter path sesuai urutan kemunculan.
func pathParams(path string) []string {
	names := make([]string, 0, 3)
	for _, segment := range strings.Split(CanonicalPath(path), "/") {
		if strings.HasPrefix(segment, ":") {
			names = append(names, segment[1:])
		}
	}
	return names
}

// stringParams adalah parameter path yang nilainya bukan id numerik.
//
// Daftar ini eksplisit, bukan pola nama: satu-satunya cara jujur menyatakan
// tipe sebuah parameter adalah melihat apa yang benar-benar dibaca handler-nya.
var stringParams = map[string]bool{
	"kode_permission": true, // kode izin, mis. `anggota.view.all`
	"periode":         true, // periode simpanan, format `YYYY-MM`
}

func isStringParam(name string) bool {
	return stringParams[name]
}

// tagForPath mengelompokkan operasi berdasarkan modulnya di Swagger UI.
//
// Route ber-scope memakai segmen sesudah `idKoperasi` (`/koperasi/:id/rat` ->
// `rat`); route lain memakai segmen pertamanya.
func tagForPath(path string) string {
	segments := strings.Split(strings.Trim(CanonicalPath(path), "/"), "/")
	if len(segments) == 0 {
		return "umum"
	}
	if segments[0] == "koperasi" {
		if len(segments) >= 3 {
			candidate := segments[2]
			if !strings.HasPrefix(candidate, ":") {
				return candidate
			}
		}
		return "koperasi"
	}
	if strings.HasPrefix(segments[0], ":") {
		return "umum"
	}
	return segments[0]
}

// summaryForPath memberi ringkasan singkat yang tidak mengarang perilaku.
func summaryForPath(path string) string {
	return "Operasi " + DocumentPath(path)
}

// operationID membuat id unik dan stabil dari method+path.
func operationID(op Operation) string {
	slug := strings.ToLower(DocumentPath(op.Path))
	replacer := strings.NewReplacer("/", "_", "{", "", "}", "", "-", "_")
	slug = strings.Trim(replacer.Replace(slug), "_")
	return strings.ToLower(op.Method) + "_" + slug
}
