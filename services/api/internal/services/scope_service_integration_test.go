package services

import (
	"context"
	"errors"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/repositories"
)

// Harness integrasi cakupan kewenangan (ScopeService).
//
// Yang dibuktikan di sini hanya bisa dibuktikan terhadap Postgres sungguhan:
// kewenangan diturunkan dari sesi + database (bukan dari path), dan pemegang
// jabatan/pengelola di koperasi A tidak pernah lolos untuk koperasi B
// (isolasi tenant).
const scopeTestDBEnv = "SCOPE_TEST_DATABASE_URL"

func scopeTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv(scopeTestDBEnv)
	if dsn == "" {
		dsn = os.Getenv(notifikasiTestDBEnv)
	}
	if dsn == "" {
		t.Skipf("%s tidak diset; uji integrasi scope dilewati", scopeTestDBEnv)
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

// Jabatan struktural bersifat global (UNIQUE nama_jabatan) dan sudah di-seed
// scripts/02, jadi uji memakai id yang ada alih-alih membuat baris baru.
const (
	scopeJabatanKetua         = 1
	scopeJabatanKetuaPengawas = 4
)

// scopeTestTenant — dua koperasi dengan aktor berbeda untuk uji isolasi.
type scopeTestTenant struct {
	KoperasiA, KoperasiB int
	UnitA, UnitB         int
	PengurusA            int // user ketua koperasi A
	PengawasA            int // user pengawas koperasi A
	AnggotaBiasaA        int // user anggota tanpa jabatan
	UnitScopedA          int // user pengelola unit A
	KaryawanA            int
	IndividuIDs          []int
	JenisA               int
}

func seedScopeTenant(t *testing.T, pool *pgxpool.Pool) (scopeTestTenant, func()) {
	t.Helper()
	ctx := context.Background()

	base := time.Now().UnixNano() % 700_000
	tenant := scopeTestTenant{
		KoperasiA:     int(710_000 + base*2),
		KoperasiB:     int(710_000 + base*2 + 1),
		UnitA:         int(750_000 + base*2),
		UnitB:         int(750_000 + base*2 + 1),
		PengurusA:     int(720_000 + base*4),
		PengawasA:     int(720_000 + base*4 + 1),
		AnggotaBiasaA: int(720_000 + base*4 + 2),
		UnitScopedA:   int(720_000 + base*4 + 3),
		KaryawanA:     int(770_000 + base),
		IndividuIDs: []int{
			int(730_000 + base*4),
			int(730_000 + base*4 + 1),
			int(730_000 + base*4 + 2),
			int(730_000 + base*4 + 3),
		},
		JenisA: int(740_000 + base),
	}

	cleanup := func() { cleanupScopeTenant(pool, tenant) }
	cleanup()

	for _, id := range []int{tenant.KoperasiA, tenant.KoperasiB} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO koperasi (id_koperasi, nama_koperasi, bentuk, jenis,
				nomor_induk_koperasi, no_badan_hukum, npwp, tanggal_pendirian,
				kota, kecamatan, desa, rt_rw, nomor_telpon, email, status)
			VALUES ($1::int, 'Koperasi Scope ' || $1::text, 'Primer', 'Serba Usaha',
				'NIK-SCOPE-' || $1::text, 'AHU-SCOPE-' || $1::text, 'NPWP-SCOPE-' || $1::text,
				'2020-01-01', 'Kota Uji', 'Kec Uji', 'Desa Uji', '000/000',
				'0000000000', 'scope-' || $1::text || '@example.test', 'Aktif')
		`, id); err != nil {
			t.Fatalf("seed koperasi %d: %v", id, err)
		}
	}

	for i, row := range []struct {
		idUser int
		label  string
	}{
		{tenant.PengurusA, "ketua"},
		{tenant.PengawasA, "pengawas"},
		{tenant.AnggotaBiasaA, "anggota"},
		{tenant.UnitScopedA, "pengelola"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO individu (id_individu, nama_depan, nik, tempat_lahir,
				tanggal_lahir, jenis_kelamin, kota)
			VALUES ($1::int, 'Scope', lpad($1::text, 16, '7'),
				'Kota Uji', '1990-01-01', 'L', 'Kota Uji')
		`, tenant.IndividuIDs[i]); err != nil {
			t.Fatalf("seed individu %d: %v", tenant.IndividuIDs[i], err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO users (id_user, id_individu, email, password,
				email_terverifikasi, status)
			VALUES ($1::int, $2::int, $3, 'x', TRUE, 'Aktif')
		`, row.idUser, tenant.IndividuIDs[i],
			fmt.Sprintf("%s-%d@example.test", row.label, base)); err != nil {
			t.Fatalf("seed user %d: %v", row.idUser, err)
		}
	}

	for _, unit := range []struct {
		id, koperasi int
		nama         string
	}{
		{tenant.UnitA, tenant.KoperasiA, "Unit Scope A"},
		{tenant.UnitB, tenant.KoperasiB, "Unit Scope B"},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO unit_kerja (id_unit_kerja, id_koperasi, nama_unit, jenis, status)
			VALUES ($1::int, $2::int, $3, 'Toko', 'Aktif')
		`, unit.id, unit.koperasi, unit.nama); err != nil {
			t.Fatalf("seed unit %d: %v", unit.id, err)
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO jenis_anggota (id_jenis_anggota, id_koperasi, nama_jenis, urutan, status)
		VALUES ($1::int, $2::int, 'Anggota Scope', 1, 'Aktif')
	`, tenant.JenisA, tenant.KoperasiA); err != nil {
		t.Fatalf("seed jenis anggota: %v", err)
	}

	// Struktural: koperasi A punya Ketua + Ketua Pengawas, koperasi B punya
	// Ketua. id_jabatan bersifat global sehingga bisa dipakai ulang.
	for _, s := range []struct {
		koperasi, jabatan int
	}{
		{tenant.KoperasiA, scopeJabatanKetua},
		{tenant.KoperasiA, scopeJabatanKetuaPengawas},
		{tenant.KoperasiB, scopeJabatanKetua},
	} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO struktural (id_koperasi, id_jabatan, urutan, status)
			VALUES ($1::int, $2::int, $3::int, 'Aktif')
		`, s.koperasi, s.jabatan, s.jabatan); err != nil {
			t.Fatalf("seed struktural (%d,%d): %v", s.koperasi, s.jabatan, err)
		}
	}

	anggotaA := []struct {
		individu int
		no       string
	}{
		{tenant.IndividuIDs[0], "SC-A1"},
		{tenant.IndividuIDs[1], "SC-A2"},
		{tenant.IndividuIDs[2], "SC-A3"},
	}
	anggotaIDs := make([]int, 0, len(anggotaA))
	for _, row := range anggotaA {
		var idAnggota int
		if err := pool.QueryRow(ctx, `
			INSERT INTO anggota (id_koperasi, id_individu, id_jenis_anggota,
				no_anggota, tanggal_masuk, status_keanggotaan)
			VALUES ($1::int, $2::int, $3::int, $4, CURRENT_DATE, 'Aktif')
			RETURNING id_anggota
		`, tenant.KoperasiA, row.individu, tenant.JenisA, row.no).Scan(&idAnggota); err != nil {
			t.Fatalf("seed anggota %s: %v", row.no, err)
		}
		anggotaIDs = append(anggotaIDs, idAnggota)
	}

	for i, jabatanID := range []int{scopeJabatanKetua, scopeJabatanKetuaPengawas} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO jabatan_anggota (id_anggota, id_jabatan, periode_mulai,
				periode_selesai, no_sk, tanggal_sk, status)
			VALUES ($1::int, $2::int, CURRENT_DATE - 30, NULL, $3, CURRENT_DATE - 30, 'Aktif')
		`, anggotaIDs[i], jabatanID, fmt.Sprintf("SK-SCOPE-%d-%d", tenant.KoperasiA, jabatanID)); err != nil {
			t.Fatalf("seed jabatan_anggota %d: %v", jabatanID, err)
		}
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO pengelola (id_karyawan, id_koperasi, id_individu, id_unit_kerja,
			nip, posisi_fungsional, tanggal_masuk_kerja, status)
		VALUES ($1::int, $2::int, $3::int, $4::int, $5, 'Kasir', CURRENT_DATE, 'Aktif')
	`, tenant.KaryawanA, tenant.KoperasiA, tenant.IndividuIDs[3], tenant.UnitA,
		fmt.Sprintf("NIP-SCOPE-%d", tenant.KaryawanA)); err != nil {
		t.Fatalf("seed pengelola: %v", err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO hak_akses_pengelola (id_karyawan, kode_permission,
			ditetapkan_oleh, tanggal_ditetapkan)
		VALUES ($1::int, 'simpanan.record', $2::int, CURRENT_DATE)
	`, tenant.KaryawanA, tenant.PengurusA); err != nil {
		t.Fatalf("seed hak akses pengelola: %v", err)
	}

	// Permission koperasi-wide hanya untuk jabatan Ketua (bukan Pengawas).
	if _, err := pool.Exec(ctx, `
		INSERT INTO hak_akses_jabatan (id_koperasi, id_jabatan, kode_permission,
			ditetapkan_oleh, tanggal_ditetapkan)
		VALUES ($1::int, $2::int, 'anggota.manage', $3::int, CURRENT_DATE)
	`, tenant.KoperasiA, scopeJabatanKetua, tenant.PengurusA); err != nil {
		t.Fatalf("seed hak akses jabatan: %v", err)
	}

	return tenant, cleanup
}

func cleanupScopeTenant(pool *pgxpool.Pool, tenant scopeTestTenant) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	koperasiIDs := []int{tenant.KoperasiA, tenant.KoperasiB}
	userIDs := []int{tenant.PengurusA, tenant.PengawasA, tenant.AnggotaBiasaA, tenant.UnitScopedA}

	// Trigger scripts/06 dan scripts/08 membuat ketentuan + konfigurasi
	// default saat koperasi di-insert, sehingga semuanya harus dibersihkan
	// sebelum baris koperasi bisa dihapus.
	queries := []string{
		fmt.Sprintf(`DELETE FROM hak_user_istimewa WHERE id_user IN (%d, %d, %d, %d) OR id_penerima IN (%d, %d, %d, %d) OR id_pemberi IN (%d, %d, %d, %d)`,
			userIDs[0], userIDs[1], userIDs[2], userIDs[3],
			userIDs[0], userIDs[1], userIDs[2], userIDs[3],
			userIDs[0], userIDs[1], userIDs[2], userIDs[3]),
		fmt.Sprintf(`DELETE FROM jenis_anggota_permission WHERE id_jenis_anggota = %d`, tenant.JenisA),
		fmt.Sprintf(`DELETE FROM hak_akses_pengelola WHERE id_karyawan = %d`, tenant.KaryawanA),
		fmt.Sprintf(`DELETE FROM pengelola WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM hak_akses_jabatan WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM access_template_permission WHERE id_template LIKE 'TPL-SCOPE-%d%%'`, koperasiIDs[0]),
		fmt.Sprintf(`DELETE FROM access_template WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM jabatan_anggota WHERE id_anggota IN (SELECT id_anggota FROM anggota WHERE id_koperasi IN (%d, %d))`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM anggota WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM struktural WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM unit_kerja WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM jenis_anggota WHERE id_jenis_anggota = %d`, tenant.JenisA),
		fmt.Sprintf(`DELETE FROM notifikasi WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM notification_outbox WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM ketentuan_pengunduran_diri WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM konfigurasi_simpanan WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM syarat_berkas_pendaftaran WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM konfigurasi_pendaftaran WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM nominal_simpanan_periode WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM riwayat_konfigurasi_simpanan WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
		fmt.Sprintf(`DELETE FROM peran WHERE id_koperasi IN (%d, %d)`, koperasiIDs[0], koperasiIDs[1]),
	}
	for _, q := range queries {
		_, _ = pool.Exec(ctx, q)
	}

	for _, id := range userIDs {
		_, _ = pool.Exec(ctx, fmt.Sprintf(`DELETE FROM users WHERE id_user = %d`, id))
	}
	for _, id := range tenant.IndividuIDs {
		_, _ = pool.Exec(ctx, fmt.Sprintf(`DELETE FROM individu WHERE id_individu = %d`, id))
	}
	_, _ = pool.Exec(ctx, fmt.Sprintf(`DELETE FROM koperasi WHERE id_koperasi IN (%d, %d)`,
		koperasiIDs[0], koperasiIDs[1]))
}

func mustResolve(t *testing.T, scope *ScopeService, userID, koperasiID int) Actor {
	t.Helper()
	actor, err := scope.Resolve(context.Background(), userID, koperasiID)
	if err != nil {
		t.Fatalf("resolve aktor (%d,%d): %v", userID, koperasiID, err)
	}
	return actor
}

// TestScopeResolvesActorFromDatabase: kewenangan diturunkan dari database, dan
// setiap peran (pengurus, pengawas, anggota, pengelola unit) terbedakan.
func TestScopeResolvesActorFromDatabase(t *testing.T) {
	pool := scopeTestPool(t)
	tenant, cleanup := seedScopeTenant(t, pool)
	defer cleanup()

	scope := NewScopeService(pool)
	ctx := context.Background()

	ketua, err := scope.Resolve(ctx, tenant.PengurusA, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("resolve ketua: %v", err)
	}
	if !ketua.Pengurus || ketua.Pengawas {
		t.Fatalf("ketua harus pengurus dan bukan pengawas: %+v", ketua)
	}
	if ketua.IDAnggota == nil {
		t.Fatal("ketua harus dikenali sebagai anggota aktif")
	}
	if ketua.IsPengelola() {
		t.Fatal("ketua bukan pengelola")
	}

	pengawas, err := scope.Resolve(ctx, tenant.PengawasA, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("resolve pengawas: %v", err)
	}
	if pengawas.Pengurus {
		t.Fatal("pengawas tidak boleh dianggap pengurus")
	}
	if !pengawas.Pengawas {
		t.Fatal("pengawas harus dikenali dari nama jabatan aktif")
	}
	if err := pengawas.RequirePengurus(); !errors.Is(err, ErrScopeForbidden) {
		t.Fatalf("RequirePengurus(pengawas) = %v, want ErrScopeForbidden", err)
	}

	anggotaBiasa, err := scope.Resolve(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("resolve anggota: %v", err)
	}
	if anggotaBiasa.Pengurus || anggotaBiasa.Pengawas || anggotaBiasa.IsPengelola() {
		t.Fatalf("anggota biasa tidak boleh punya peran struktural: %+v", anggotaBiasa)
	}
	if anggotaBiasa.IDAnggota == nil {
		t.Fatal("anggota biasa harus punya IDAnggota")
	}

	pengelola, err := scope.Resolve(ctx, tenant.UnitScopedA, tenant.KoperasiA)
	if err != nil {
		t.Fatalf("resolve pengelola: %v", err)
	}
	if !pengelola.IsPengelola() {
		t.Fatal("pengelola harus dikenali dari baris pengelola Aktif")
	}
	if len(pengelola.UnitIDs) != 1 || pengelola.UnitIDs[0] != tenant.UnitA {
		t.Fatalf("unit pengelola = %v, want [%d]", pengelola.UnitIDs, tenant.UnitA)
	}
	if !pengelola.UnitAllowed(tenant.UnitA) {
		t.Fatal("pengelola harus boleh unit yang ditetapkan")
	}
	if pengelola.UnitAllowed(tenant.UnitB) {
		t.Fatal("pengelola tidak boleh unit lain")
	}
	// Pengurus boleh semua unit walau tanpa penetapan.
	if !ketua.UnitAllowed(tenant.UnitB) {
		t.Fatal("pengurus harus boleh seluruh unit koperasinya")
	}
}

// TestScopeDeniesCrossTenantAccess: user koperasi A tidak pernah memperoleh
// kewenangan apa pun pada koperasi B hanya karena path/parameter menyebut B.
func TestScopeDeniesCrossTenantAccess(t *testing.T) {
	pool := scopeTestPool(t)
	tenant, cleanup := seedScopeTenant(t, pool)
	defer cleanup()

	scope := NewScopeService(pool)
	ctx := context.Background()

	aktorDiB, err := scope.Resolve(ctx, tenant.PengurusA, tenant.KoperasiB)
	if err != nil {
		t.Fatalf("resolve lintas tenant: %v", err)
	}
	if aktorDiB.Pengurus || aktorDiB.Pengawas || aktorDiB.IsPengelola() || aktorDiB.IDAnggota != nil {
		t.Fatalf("ketua A tidak boleh punya peran di koperasi B: %+v", aktorDiB)
	}
	if mayRead, err := scope.UserMayReadKoperasi(ctx, tenant.PengurusA, tenant.KoperasiB); err != nil {
		t.Fatalf("UserMayReadKoperasi: %v", err)
	} else if mayRead {
		t.Fatal("ketua A tidak boleh membaca koperasi B")
	}

	if ok, err := scope.UserHasKoperasiPermission(ctx, tenant.PengurusA, tenant.KoperasiA,
		"anggota.manage"); err != nil {
		t.Fatalf("permission di A: %v", err)
	} else if !ok {
		t.Fatal("ketua A harus punya anggota.manage di koperasi A")
	}
	if ok, err := scope.UserHasKoperasiPermission(ctx, tenant.PengurusA, tenant.KoperasiB,
		"anggota.manage"); err != nil {
		t.Fatalf("permission di B: %v", err)
	} else if ok {
		t.Fatal("ketua A tidak boleh punya permission di koperasi B")
	}

	// Pengawas tidak mewarisi permission ketua meski satu koperasi.
	if err := scope.RequirePermission(ctx, mustResolve(t, scope, tenant.PengawasA, tenant.KoperasiA),
		"anggota.manage"); !errors.Is(err, ErrScopeForbidden) {
		t.Fatalf("pengawas tidak boleh punya anggota.manage: %v", err)
	}

	// Unit milik koperasi B tidak boleh diakses aktor A meski ID-nya ditebak.
	ketuaA := mustResolve(t, scope, tenant.PengurusA, tenant.KoperasiA)
	if err := scope.RequireUnit(ctx, ketuaA, tenant.UnitB); !errors.Is(err, ErrScopeNotFound) {
		t.Fatalf("RequireUnit(unit B) oleh pengurus A = %v, want ErrScopeNotFound", err)
	}
	if err := scope.RequireUnit(ctx, ketuaA, tenant.UnitA); err != nil {
		t.Fatalf("RequireUnit(unit A) oleh pengurus A = %v, want nil", err)
	}

	pengelolaA := mustResolve(t, scope, tenant.UnitScopedA, tenant.KoperasiA)
	if err := scope.RequireUnit(ctx, pengelolaA, tenant.UnitB); !errors.Is(err, ErrScopeNotFound) {
		t.Fatalf("RequireUnit(unit B) oleh pengelola A = %v, want ErrScopeNotFound", err)
	}
	// Unit tidak dikenal = NotFound, bukan Forbidden (tidak membocorkan keberadaan).
	if err := scope.RequireUnit(ctx, ketuaA, 0); !errors.Is(err, ErrScopeNotFound) {
		t.Fatalf("RequireUnit(0) = %v, want ErrScopeNotFound", err)
	}

	// Koperasi tidak dikenal = NotFound; user tidak dikenal = Forbidden.
	if _, err := scope.Resolve(ctx, tenant.PengurusA, 999_999_999); !errors.Is(err, ErrScopeNotFound) {
		t.Fatalf("Resolve(koperasi tidak ada) = %v, want ErrScopeNotFound", err)
	}
	if _, err := scope.Resolve(ctx, 999_999_999, tenant.KoperasiA); !errors.Is(err, ErrScopeForbidden) {
		t.Fatalf("Resolve(user tidak ada) = %v, want ErrScopeForbidden", err)
	}
}

// TestScopePermissionSourcesUnion: permission diakui dari hak akses jabatan,
// hak akses pengelola, maupun access template (gabungan sumber).
func TestScopePermissionSourcesUnion(t *testing.T) {
	pool := scopeTestPool(t)
	tenant, cleanup := seedScopeTenant(t, pool)
	defer cleanup()

	scope := NewScopeService(pool)
	ctx := context.Background()

	pengelolaA := mustResolve(t, scope, tenant.UnitScopedA, tenant.KoperasiA)
	if err := scope.RequirePermission(ctx, pengelolaA, "simpanan.record"); err != nil {
		t.Fatalf("hak_akses_pengelola harus diakui: %v", err)
	}
	if err := scope.RequirePermission(ctx, pengelolaA, "anggota.manage"); !errors.Is(err, ErrScopeForbidden) {
		t.Fatalf("permission yang tidak dimiliki harus ditolak: %v", err)
	}

	templateID := fmt.Sprintf("TPL-SCOPE-%d", tenant.KoperasiA)
	if _, err := pool.Exec(ctx, `
		INSERT INTO access_template (id_template, id_koperasi, code, name, source)
		VALUES ($1, $2::int, $1, 'Template Scope', 'CUSTOM')
	`, templateID, tenant.KoperasiA); err != nil {
		t.Fatalf("seed access_template: %v", err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO access_template_permission (id_template, kode_permission)
		VALUES ($1, 'shu.view')
	`, templateID); err != nil {
		t.Fatalf("seed access_template_permission: %v", err)
	}
	if _, err := pool.Exec(ctx, `
		UPDATE pengelola SET id_template = $1 WHERE id_karyawan = $2::int
	`, templateID, tenant.KaryawanA); err != nil {
		t.Fatalf("ikat template: %v", err)
	}

	if err := scope.RequirePermission(ctx, pengelolaA, "shu.view"); err != nil {
		t.Fatalf("permission dari access template harus diakui: %v", err)
	}
}

// TestScopeDelegationAndRepoConsistency: delegasi hak_user_istimewa dan
// jenis_anggota_permission diakui konsisten oleh ScopeService, SimpananRepository,
// PengurusRepository, PengurusService, dan PermissionRepository tanpa bocor lintas tenant.
func TestScopeDelegationAndRepoConsistency(t *testing.T) {
	pool := scopeTestPool(t)
	tenant, cleanup := seedScopeTenant(t, pool)
	defer cleanup()

	ctx := context.Background()
	today := time.Now().In(time.FixedZone("Asia/Jakarta", 7*3600))
	todayStr := today.Format("2006-01-02")

	scope := NewScopeService(pool)
	simpananRepo := repositories.NewSimpananRepository(pool)
	pengurusRepo := repositories.NewPengurusRepository(pool)
	permRepo := repositories.NewPermissionRepository(pool)
	pengurusSvc := NewPengurusService(pool, pengurusRepo, NewPermissionService(permRepo, nil), NewAuditService(pool))

	// Sebelum delegasi: anggota biasa A ditolak pada seluruh jalur.
	if ok, err := scope.UserHasKoperasiPermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, "simpanan.config"); err != nil || ok {
		t.Fatalf("sebelum delegasi ScopeService(simpanan.config) = (%v, %v), want (false, nil)", ok, err)
	}
	if ok, err := simpananRepo.HasCooperativePermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, "simpanan.config", today); err != nil || ok {
		t.Fatalf("sebelum delegasi SimpananRepo(simpanan.config) = (%v, %v), want (false, nil)", ok, err)
	}
	if ok, err := pengurusRepo.HasKoperasiPermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, "anggota.update", todayStr); err != nil || ok {
		t.Fatalf("sebelum delegasi PengurusRepo(anggota.update) = (%v, %v), want (false, nil)", ok, err)
	}

	// Beri delegasi aktif `simpanan.config` dan `anggota.update` ke AnggotaBiasaA.
	for _, kode := range []string{"simpanan.config", "anggota.update"} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO hak_user_istimewa
				(id_user, kode_permission, tanggal_mulai, tanggal_selesai, jenis, alasan, id_penerima, id_pemberi, status)
			VALUES ($1::int, $2, CURRENT_DATE - 1, CURRENT_DATE + 7, 'delegasi', 'Delegasi operasional sementara', $1::int, $3::int, 'Aktif')
		`, tenant.AnggotaBiasaA, kode, tenant.PengurusA); err != nil {
			t.Fatalf("seed hak_user_istimewa %s: %v", kode, err)
		}
	}

	if ok, err := scope.UserHasKoperasiPermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, "simpanan.config"); err != nil || !ok {
		t.Fatalf("delegasi aktif ScopeService(simpanan.config) = (%v, %v), want (true, nil)", ok, err)
	}
	if ok, err := simpananRepo.HasCooperativePermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, "simpanan.config", today); err != nil || !ok {
		t.Fatalf("delegasi aktif SimpananRepo(simpanan.config) = (%v, %v), want (true, nil)", ok, err)
	}
	if ok, err := pengurusRepo.HasKoperasiPermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, "anggota.update", todayStr); err != nil || !ok {
		t.Fatalf("delegasi aktif PengurusRepo(anggota.update) = (%v, %v), want (true, nil)", ok, err)
	}
	if ok, err := permRepo.UserHasPermission(ctx, tenant.AnggotaBiasaA, "simpanan.config"); err != nil || !ok {
		t.Fatalf("delegasi aktif PermRepo(simpanan.config) = (%v, %v), want (true, nil)", ok, err)
	}
	if _, err := pengurusSvc.JenisAnggotaOptions(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA); err != nil {
		t.Fatalf("delegasi aktif JenisAnggotaOptions harus diizinkan: %v", err)
	}

	// Isolasi lintas tenant: delegasi di KoperasiA TIDAK boleh berlaku di KoperasiB.
	if ok, err := scope.UserHasKoperasiPermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiB, "simpanan.config"); err != nil || ok {
		t.Fatalf("lintas tenant ScopeService = (%v, %v), want (false, nil)", ok, err)
	}
	if ok, err := simpananRepo.HasCooperativePermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiB, "simpanan.config", today); err != nil || ok {
		t.Fatalf("lintas tenant SimpananRepo = (%v, %v), want (false, nil)", ok, err)
	}
	if ok, err := pengurusRepo.HasKoperasiPermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiB, "anggota.update", todayStr); err != nil || ok {
		t.Fatalf("lintas tenant PengurusRepo = (%v, %v), want (false, nil)", ok, err)
	}
	if _, err := pengurusSvc.JenisAnggotaOptions(ctx, tenant.AnggotaBiasaA, tenant.KoperasiB); !errors.Is(err, ErrPengurusNoActiveRole) {
		t.Fatalf("lintas tenant JenisAnggotaOptions = %v, want ErrPengurusNoActiveRole", err)
	}

	// Cabut salah satu & kadaluarsakan yang lain -> akses harus hilang.
	if _, err := pool.Exec(ctx, `
		UPDATE hak_user_istimewa SET status = 'Dicabut'
		WHERE id_user = $1::int AND kode_permission = 'simpanan.config'
	`, tenant.AnggotaBiasaA); err != nil {
		t.Fatalf("cabut hak_user_istimewa: %v", err)
	}
	if _, err := pool.Exec(ctx, `
		UPDATE hak_user_istimewa SET tanggal_selesai = CURRENT_DATE - 1
		WHERE id_user = $1::int AND kode_permission = 'anggota.update'
	`, tenant.AnggotaBiasaA); err != nil {
		t.Fatalf("kadaluarsakan hak_user_istimewa: %v", err)
	}

	if ok, err := scope.UserHasKoperasiPermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, "simpanan.config"); err != nil || ok {
		t.Fatalf("setelah dicabut ScopeService = (%v, %v), want (false, nil)", ok, err)
	}
	if ok, err := simpananRepo.HasCooperativePermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, "simpanan.config", today); err != nil || ok {
		t.Fatalf("setelah dicabut SimpananRepo = (%v, %v), want (false, nil)", ok, err)
	}
	if ok, err := pengurusRepo.HasKoperasiPermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, "anggota.update", todayStr); err != nil || ok {
		t.Fatalf("setelah kadaluarsa PengurusRepo = (%v, %v), want (false, nil)", ok, err)
	}

	// jenis_anggota_permission berlaku untuk anggota aktif di koperasi pemiliknya.
	if _, err := pool.Exec(ctx, `
		INSERT INTO jenis_anggota_permission (id_jenis_anggota, kode_permission, ditetapkan_oleh, tanggal_ditetapkan)
		VALUES ($1::int, 'shu.view', $2::int, CURRENT_DATE)
	`, tenant.JenisA, tenant.PengurusA); err != nil {
		t.Fatalf("seed jenis_anggota_permission: %v", err)
	}
	if ok, err := scope.UserHasKoperasiPermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiA, "shu.view"); err != nil || !ok {
		t.Fatalf("jenis_anggota_permission di KoperasiA = (%v, %v), want (true, nil)", ok, err)
	}
	if ok, err := scope.UserHasKoperasiPermission(ctx, tenant.AnggotaBiasaA, tenant.KoperasiB, "shu.view"); err != nil || ok {
		t.Fatalf("jenis_anggota_permission lintas tenant = (%v, %v), want (false, nil)", ok, err)
	}
}
