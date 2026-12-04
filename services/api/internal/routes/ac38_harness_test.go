package routes

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"os"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/handlers"
	"koperasi-api/internal/services"
)

// Harness AC38/AC39 — pembuktian bahwa permission modul baru benar-benar
// ditegakkan oleh middleware pada route yang terdaftar, dan bahwa koperasi lain
// ditolak sebelum handler berjalan.
//
// Uji ini tidak memanggil service/handler domain. Ia membaca rantai middleware
// yang sungguh dihasilkan RegisterModules (app.GetRoutes), mengganti dua hal
// saja: AuthRequired diganti penyuntik `user_id` (uji tidak memakai JWT/Redis)
// dan handler terminal diganti stub 204. Middleware peran + permission tetap
// middleware produksi yang sama dan berjalan terhadap Postgres sungguhan.
// Karena itu, mencabut middleware permission dari sebuah route membuat route
// tersebut menjawab 204 dan uji ini gagal.
const ac38DBEnv = "SCOPE_TEST_DATABASE_URL"

func ac38Pool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv(ac38DBEnv)
	if dsn == "" {
		dsn = os.Getenv("NOTIFIKASI_TEST_DATABASE_URL")
	}
	if dsn == "" {
		t.Skipf("%s tidak diset; uji integrasi route permission dilewati", ac38DBEnv)
	}
	pool, err := pgxpool.New(context.Background(), dsn)
	if err != nil {
		t.Fatalf("buka pool: %v", err)
	}
	t.Cleanup(pool.Close)

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := pool.Ping(ctx); err != nil {
		t.Fatalf("ping test db: %v", err)
	}
	return pool
}

// Jabatan bersifat global (UNIQUE nama_jabatan) dan sudah di-seed scripts/02.
const (
	ac38JabatanKetua         = 1
	ac38JabatanKetuaPengawas = 4
)

// ac38Tenant — dua koperasi: A untuk aktor uji, B untuk uji isolasi tenant.
type ac38Tenant struct {
	KoperasiA, KoperasiB int
	UnitA                int
	KetuaA               int // memegang seluruh permission modul baru
	PengawasA            int // hanya buku_kas.view / rat.view / rat.audit.view
	AnggotaA             int // anggota aktif tanpa jabatan
	KetuaB               int // tidak dipakai sebagai aktor; koperasi tujuan
	AnggotaIDs           []int
	IndividuIDs          []int
	Jenis                int
}

func ac38Seed(t *testing.T, pool *pgxpool.Pool) (ac38Tenant, func()) {
	t.Helper()
	ctx := context.Background()

	base := time.Now().UnixNano() % 100_000
	tenant := ac38Tenant{
		KoperasiA:   int(780_000 + base),
		KoperasiB:   int(781_000 + base),
		UnitA:       int(782_000 + base),
		KetuaA:      int(783_000 + base*5),
		PengawasA:   int(783_000 + base*5 + 1),
		AnggotaA:    int(783_000 + base*5 + 2),
		KetuaB:      int(783_000 + base*5 + 3),
		IndividuIDs: []int{int(784_000 + base*5), int(784_000 + base*5 + 1), int(784_000 + base*5 + 2), int(784_000 + base*5 + 3)},
		Jenis:       int(785_000 + base),
	}

	cleanup := func() { ac38Cleanup(pool, tenant) }
	cleanup()

	for _, id := range []int{tenant.KoperasiA, tenant.KoperasiB} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO koperasi (id_koperasi, nama_koperasi, bentuk, jenis,
				nomor_induk_koperasi, no_badan_hukum, npwp, tanggal_pendirian,
				kota, kecamatan, desa, rt_rw, nomor_telpon, email, status)
			VALUES ($1::int, 'Koperasi Route ' || $1::text, 'Primer', 'Serba Usaha',
				'NI-RT-' || $1::text, 'AHU-RT-' || $1::text, 'NPWP-RT-' || $1::text,
				'2020-01-01', 'Kota Uji', 'Kec Uji', 'Desa Uji', '000/000',
				'0000000000', 'route-' || $1::text || '@example.test', 'Aktif')
		`, id); err != nil {
			t.Fatalf("seed koperasi %d: %v", id, err)
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO unit_kerja (id_unit_kerja, id_koperasi, nama_unit, jenis, status)
		VALUES ($1::int, $2::int, 'Unit Route', 'Toko', 'Aktif')
	`, tenant.UnitA, tenant.KoperasiA); err != nil {
		t.Fatalf("seed unit kerja: %v", err)
	}

	rows := []struct {
		idUser   int
		koperasi int
		label    string
	}{
		{tenant.KetuaA, tenant.KoperasiA, "ketua-a"},
		{tenant.PengawasA, tenant.KoperasiA, "pengawas-a"},
		{tenant.AnggotaA, tenant.KoperasiA, "anggota-a"},
		{tenant.KetuaB, tenant.KoperasiB, "ketua-b"},
	}
	for i, row := range rows {
		if _, err := pool.Exec(ctx, `
			INSERT INTO individu (id_individu, nama_depan, nik, tempat_lahir,
				tanggal_lahir, jenis_kelamin, kota)
			VALUES ($1::int, $2, lpad($1::text, 16, '8'), 'Kota Uji', '1990-01-01', 'L', 'Kota Uji')
		`, tenant.IndividuIDs[i], row.label); err != nil {
			t.Fatalf("seed individu %s: %v", row.label, err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO users (id_user, id_individu, email, password, email_terverifikasi, status)
			VALUES ($1::int, $2::int, $3, 'x', TRUE, 'Aktif')
		`, row.idUser, tenant.IndividuIDs[i],
			fmt.Sprintf("route-%s-%d@example.test", row.label, base)); err != nil {
			t.Fatalf("seed user %s: %v", row.label, err)
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO jenis_anggota (id_jenis_anggota, id_koperasi, nama_jenis, urutan, status)
		VALUES ($1::int, $2::int, 'Anggota Route', 1, 'Aktif')
	`, tenant.Jenis, tenant.KoperasiA); err != nil {
		t.Fatalf("seed jenis anggota: %v", err)
	}

	// Struktural: koperasi A punya Ketua + Ketua Pengawas, koperasi B punya Ketua.
	for _, s := range []struct{ koperasi, jabatan int }{
		{tenant.KoperasiA, ac38JabatanKetua},
		{tenant.KoperasiA, ac38JabatanKetuaPengawas},
		{tenant.KoperasiB, ac38JabatanKetua},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO struktural (id_koperasi, id_jabatan, urutan, status)
			VALUES ($1::int, $2::int, $3::int, 'Aktif')
		`, s.koperasi, s.jabatan, s.jabatan); err != nil {
			t.Fatalf("seed struktural (%d,%d): %v", s.koperasi, s.jabatan, err)
		}
	}

	anggotaIndividu := []struct {
		koperasi int
		individu int
		jabatan  int // 0 = tanpa jabatan
		no       string
	}{
		{tenant.KoperasiA, tenant.IndividuIDs[0], ac38JabatanKetua, "RT-A1"},
		{tenant.KoperasiA, tenant.IndividuIDs[1], ac38JabatanKetuaPengawas, "RT-A2"},
		{tenant.KoperasiA, tenant.IndividuIDs[2], 0, "RT-A3"},
		{tenant.KoperasiB, tenant.IndividuIDs[3], ac38JabatanKetua, "RT-B1"},
	}
	for _, row := range anggotaIndividu {
		var idAnggota int
		if err := pool.QueryRow(ctx, `
			INSERT INTO anggota (id_koperasi, id_individu, id_jenis_anggota,
				no_anggota, tanggal_masuk, status_keanggotaan)
			VALUES ($1::int, $2::int, $3::int, $4, CURRENT_DATE, 'Aktif')
			RETURNING id_anggota
		`, row.koperasi, row.individu, tenant.Jenis, row.no).Scan(&idAnggota); err != nil {
			t.Fatalf("seed anggota %s: %v", row.no, err)
		}
		tenant.AnggotaIDs = append(tenant.AnggotaIDs, idAnggota)
		if row.jabatan == 0 {
			continue
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO jabatan_anggota (id_anggota, id_jabatan, periode_mulai,
				periode_selesai, no_sk, tanggal_sk, status)
			VALUES ($1::int, $2::int, CURRENT_DATE - 30, NULL, $3, CURRENT_DATE - 30, 'Aktif')
		`, idAnggota, row.jabatan, fmt.Sprintf("SK-RT-%d-%d", row.koperasi, row.jabatan)); err != nil {
			t.Fatalf("seed jabatan anggota %d: %v", idAnggota, err)
		}
	}

	// Ketua A memegang seluruh permission yang dinyatakan kontrak pada modul
	// baru — setara seed `scripts/04` untuk jabatan Ketua pada koperasi nyata.
	ketuaPermissions := ac38GrantedPermissions()
	for _, code := range ketuaPermissions {
		if _, err := pool.Exec(ctx, `
			INSERT INTO hak_akses_jabatan (id_koperasi, id_jabatan, kode_permission,
				ditetapkan_oleh, tanggal_ditetapkan)
			VALUES ($1::int, $2::int, $3, $4::int, CURRENT_DATE)
			ON CONFLICT DO NOTHING
		`, tenant.KoperasiA, ac38JabatanKetua, code, tenant.KetuaA); err != nil {
			t.Fatalf("seed hak akses jabatan %s: %v", code, err)
		}
	}
	// Pengawas hanya memegang modul pengawasan: buku kas + RAT (baca/audit).
	for _, code := range []string{"buku_kas.view", "rat.view", "rat.audit.view"} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO hak_akses_jabatan (id_koperasi, id_jabatan, kode_permission,
				ditetapkan_oleh, tanggal_ditetapkan)
			VALUES ($1::int, $2::int, $3, $4::int, CURRENT_DATE)
			ON CONFLICT DO NOTHING
		`, tenant.KoperasiA, ac38JabatanKetuaPengawas, code, tenant.KetuaA); err != nil {
			t.Fatalf("seed hak akses pengawas %s: %v", code, err)
		}
	}

	return tenant, cleanup
}

func ac38Cleanup(pool *pgxpool.Pool, tenant ac38Tenant) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	// Trigger scripts/06 dan scripts/08 membuat baris default saat koperasi
	// di-insert; semuanya dibersihkan sebelum baris koperasi bisa dihapus.
	steps := []struct {
		query string
		args  []any
	}{
		{`DELETE FROM hak_akses_pengelola WHERE id_karyawan IN
			(SELECT id_karyawan FROM pengelola WHERE id_koperasi = ANY($1::int[]))`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM pengelola WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM hak_akses_jabatan WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM access_template_permission WHERE id_template IN
			(SELECT id_template FROM access_template WHERE id_koperasi = ANY($1::int[]))`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM access_template WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM jabatan_anggota WHERE id_anggota IN
			(SELECT id_anggota FROM anggota WHERE id_koperasi = ANY($1::int[]))`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM anggota WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM struktural WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM unit_kerja WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM unit_usaha WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM jenis_unit_usaha WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM jenis_anggota WHERE id_jenis_anggota = $1::int`, []any{tenant.Jenis}},
		{`DELETE FROM notifikasi WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM notification_outbox WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM rat WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM ketentuan_pengunduran_diri WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM konfigurasi_simpanan WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM syarat_berkas_pendaftaran WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM konfigurasi_pendaftaran WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM nominal_simpanan_periode WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM riwayat_konfigurasi_simpanan WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
		{`DELETE FROM peran WHERE id_koperasi = ANY($1::int[])`,
			[]any{[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)}}},
	}
	for _, step := range steps {
		if _, err := pool.Exec(ctx, step.query, step.args...); err != nil {
			// Cleanup bersifat best-effort; kegagalan dilaporkan lewat
			// pemeriksaan baseline di akhir, bukan menggagalkan uji.
			_ = err
		}
	}

	userIDs := []int32{int32(tenant.KetuaA), int32(tenant.PengawasA), int32(tenant.AnggotaA), int32(tenant.KetuaB)}
	_, _ = pool.Exec(ctx, `DELETE FROM users WHERE id_user = ANY($1::int[])`, userIDs)
	individuIDs := make([]int32, 0, len(tenant.IndividuIDs))
	for _, id := range tenant.IndividuIDs {
		individuIDs = append(individuIDs, int32(id))
	}
	_, _ = pool.Exec(ctx, `DELETE FROM individu WHERE id_individu = ANY($1::int[])`, individuIDs)
	_, _ = pool.Exec(ctx, `DELETE FROM koperasi WHERE id_koperasi = ANY($1::int[])`,
		[]int32{int32(tenant.KoperasiA), int32(tenant.KoperasiB)})
}

// ac38ModuleApp merakit aplikasi dengan route modul baru yang sesungguhnya.
// Handler produksi dipasang apa adanya (tanpa dependency); uji ini hanya
// menjalankan rantai middleware karena handler terminal selalu diganti stub.
func ac38ModuleApp(pool *pgxpool.Pool) *fiber.App {
	scopeSvc := services.NewScopeService(pool)
	app := fiber.New()
	RegisterModules(app, ModuleDeps{
		ScopeSvc:   scopeSvc,
		Scope:      scopeSvc,
		Pengurus:   &handlers.PengurusHandler{},
		Berkas:     &handlers.BerkasHandler{},
		Simpanan:   &handlers.SimpananHandler{},
		UnitUsaha:  &handlers.UnitUsahaHandler{},
		Retail:     &handlers.RetailHandler{},
		BukuKas:    &handlers.BukuKasHandler{},
		Pengelola:  &handlers.PengelolaUnitHandler{},
		Access:     &handlers.PengelolaAccessHandler{},
		Shu:        &handlers.ShuHandler{},
		Rat:        &handlers.RatHandler{},
		Notifikasi: &handlers.NotifikasiHandler{},
	})
	return app
}

// ac38Injector meniru AuthRequired: menyuntikkan identitas user ke Locals tanpa
// memeriksa JWT/Redis.
func ac38Injector(userID int) fiber.Handler {
	return func(c fiber.Ctx) error {
		c.Locals("user_id", userID)
		return c.Next()
	}
}

// ac38PathCoveredBy melaporkan apakah pola grup `prefix` mencakup pola route
// `path` (fiber mencocokkan middleware grup sebagai prefiks path).
func ac38PathCoveredBy(prefix, path string) bool {
	return path == prefix || strings.HasPrefix(path, prefix+"/")
}

// ac38HandlersAsAny mengubah []fiber.Handler menjadi argumen variadik `any`
// yang diterima fiber Router.Add.
func ac38HandlersAsAny(chain []fiber.Handler) []any {
	out := make([]any, 0, len(chain))
	for _, handler := range chain {
		out = append(out, handler)
	}
	return out
}

// fillPath mengganti segmen `:nama` dengan nilai konkret.
func fillPath(path string, params map[string]string) string {
	segments := strings.Split(path, "/")
	for i, segment := range segments {
		if !strings.HasPrefix(segment, ":") {
			continue
		}
		if value, ok := params[segment[1:]]; ok {
			segments[i] = value
		}
	}
	return strings.Join(segments, "/")
}

// ac38RouteStatus menjalankan rantai middleware route METHOD+path sebagai
// `userID` dan mengembalikan status akhir beserta kode error.
func ac38RouteStatus(
	t *testing.T, app *fiber.App, method, path string,
	userID int, params map[string]string,
) (int, string) {
	t.Helper()

	all := app.GetRoutes()

	// Middleware grup terdaftar sebagai route USE berprefiks; fiber menyalinnya
	// ke setiap metode permintaan, termasuk metode yang tidak pernah dipakai
	// route eksplisit. Itu penanda yang dipakai di sini.
	useOnlyMethods := map[string]bool{"CONNECT": true, "TRACE": true, "QUERY": true}
	usePaths := map[string]bool{}
	for _, r := range all {
		if useOnlyMethods[r.Method] {
			usePaths[r.Path] = true
		}
	}

	var routeChain []fiber.Handler
	found := false
	for _, r := range all {
		if r.Method != method || r.Path != path || usePaths[r.Path] {
			continue
		}
		found = true
		// Handlers terakhir adalah handler produksi; sisanya middleware route.
		routeChain = append(routeChain, r.Handlers[:len(r.Handlers)-1]...)
		break
	}
	if !found {
		t.Fatalf("route %s %s tidak terdaftar", method, path)
	}

	// Middleware grup (mis. RequireKoperasiRole) terdaftar sebagai route USE
	// berprefiks, bukan bagian dari Handlers route. Setiap grup didaftarkan
	// dengan AuthRequired sebagai handler pertama, lalu middleware peran;
	// AuthRequired dibuang dan diganti penyuntik identitas.
	groupChain := map[string][]fiber.Handler{}
	prefixes := make([]string, 0, 2)
	for _, r := range all {
		if !usePaths[r.Path] || !ac38PathCoveredBy(r.Path, path) {
			continue
		}
		if _, seen := groupChain[r.Path]; seen {
			continue
		}
		kept := make([]fiber.Handler, 0, len(r.Handlers))
		for i, handler := range r.Handlers {
			if i == 0 || handler == nil {
				continue
			}
			kept = append(kept, handler)
		}
		groupChain[r.Path] = kept
		prefixes = append(prefixes, r.Path)
	}
	// Grup induk harus berjalan sebelum grup anak.
	sort.Slice(prefixes, func(i, j int) bool { return len(prefixes[i]) < len(prefixes[j]) })

	// Harness harus benar-benar menyertakan gerbang peran grup. Tanpa
	// pemeriksaan ini, perubahan struktur registrasi fiber bisa membuat uji
	// lolos secara diam-diam karena middleware tidak pernah dijalankan.
	if !strings.Contains(path, "/koperasi/:idKoperasi") {
		t.Fatalf("route %s %s di luar cakupan harness", method, path)
	}
	if len(prefixes) == 0 {
		t.Fatalf("%s %s: tidak ada middleware grup yang terdeteksi", method, path)
	}
	roleMiddlewareCount := 0
	for _, prefix := range prefixes {
		roleMiddlewareCount += len(groupChain[prefix])
	}
	if roleMiddlewareCount == 0 {
		t.Fatalf("%s %s: rantai grup tidak memuat middleware peran", method, path)
	}

	chain := make([]fiber.Handler, 0, len(routeChain)+1)
	chain = append(chain, ac38Injector(userID))
	for _, prefix := range prefixes {
		chain = append(chain, groupChain[prefix]...)
	}
	chain = append(chain, routeChain...)
	chain = append(chain, func(c fiber.Ctx) error {
		return c.SendStatus(fiber.StatusNoContent)
	})

	probe := fiber.New()
	probe.Add([]string{method}, path, chain[0], ac38HandlersAsAny(chain[1:])...)

	recorder, err := probe.Test(httptest.NewRequest(method, fillPath(path, params), nil))
	if err != nil {
		t.Fatalf("%s %s: %v", method, path, err)
	}
	defer recorder.Body.Close()

	var body struct {
		Error struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	_ = json.NewDecoder(recorder.Body).Decode(&body)
	return recorder.StatusCode, body.Error.Code
}
