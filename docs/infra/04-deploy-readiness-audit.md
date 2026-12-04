# Laporan Kesiapan Deploy — core-koperasi

**Verdict: ❌ BELUM LAYAK untuk production. Layak untuk demo/staging dengan catatan.**

| Item | Nilai |
|---|---|
| Repo | `core-koperasi` |
| Branch | `feat/integrasi-endpoint-api` |
| Commit (HEAD) | `54a1ff5` — `feat(web): redesain kartu anggota` (2026-11-30) |
| Tanggal audit | 2026-12-04T01:56Z |
| Metode | Eksekusi nyata: build, test, lint, audit, `docker compose build`, probe runtime |
| Tier bukti graph | Verify (Tier 2) → Auditor pada jalur deploy |
| Graph index | generation `2026-12-04T00:44:31Z`, 9.134 node / 31.497 edge, `status: ready` |

> **Catatan penting:** selama audit berlangsung, repo ini **diubah secara paralel oleh sesi/agent lain**
> (terbukti: `scripts/03-bootstrap-admin.sql` berstatus `D` deleted, `compose.yaml` bergeser +2 baris,
> file Go bertambah 162 → 165, `cmd/bootstrap-admin/` baru muncul). Semua temuan di bawah
> **sudah diverifikasi ulang terhadap kondisi terkini** pada 2026-12-04T01:56Z.
>
> **Penting untuk deployment:** perbaikan admin-bootstrap (§K6) ada di **working tree dan BELUM di-commit**.
> Commit HEAD `54a1ff5` **masih berisi kredensial default**. Selalu bangun build dari commit yang sudah
> berisi perbaikan, bukan dari working tree yang belum di-commit.

---

## 1. Ringkasan Eksekutif

Sistem ini secara fungsional **sudah matang**: build bersih, 97 test frontend lulus, seluruh test Go lulus,
lint bersih, dan kedua image Docker berhasil dibangun. Namun terdapat **2 blocker teknis** yang membuat
hasil build tidak dapat direproduksi, **1 kelas risiko keamanan serius**, dan **kesiapan operasional yang kosong**
(tanpa CI, tanpa observability, tanpa backup, tanpa migration runner).

Jika dideploy ke production hari ini, risiko utamanya bukan "aplikasi error", melainkan:
**kerentanan RCE/SQLi yang belum ditambal, Redis tanpa autentikasi, tanpa TLS, dan tidak ada cara memulihkan data jika rusak.**

---

## 2. Yang Sudah Benar ✅

| Pemeriksaan | Perintah | Hasil |
|---|---|---|
| Go build | `go build ./...` | **PASS** (exit 0) |
| Go vet | `go vet ./...` | **PASS** (exit 0) |
| Go unit test | `go test ./...` | **PASS** (semua paket `ok`, 36 file test) |
| Frontend lint | `pnpm lint` | **PASS** (0 error) |
| Frontend unit test | `pnpm test` | **PASS — 97/97** (22 file `*.test.mjs`) |
| Frontend typecheck | `pnpm exec tsc --noEmit` | **PASS** |
| Frontend build | `pnpm build` | **PASS** |
| API image build | `docker compose build api` | **PASS** |
| Frontend image build | `docker compose build frontend` | **PASS** (setelah cache dibersihkan — lihat §3) |
| Compose validation | `docker compose config` | **PASS** |
| `.env` tidak ter-commit | `git ls-files .env` | **AMAN** — di-gitignore, tidak pernah ada di history |
| Rate limiting | `internal/routes/routes.go:68,81,94,100,113` | **ADA** — login/register/verify/forgot/reset |
| Healthcheck | `compose.yaml` semua service | **ADA** |
| Frontend container non-root | `clients/web/Dockerfile` | **ADA** (`USER nextjs`) |

**Skala kode:** 165 file Go (49.018 LOC) + 273 file TS/TSX (47.437 LOC). Arsitektur berlapis yang rapi:
`handlers → services → repositories`, dengan middleware terpisah (`auth`, `permission`, `scope`, `ratelimit`).

---

## 3. Blocker Teknis

### 🔴 B1 — Build frontend TIDAK reproducible

**Bukti (dijalankan dua kali, source identik):**

```
docker compose build frontend        → GAGAL exit 1
docker compose build --no-cache frontend → PASS exit 0
```

Error saat gagal:

```
lib/pengunduran-diri.ts(1408,29): error TS2322: Type 'HasilAksiPengurusKeServer'
  is not assignable to type 'PengajuanPengunduranDiri'.
  Type '{ status: "server"; data: PengajuanPengunduranDiri; }' is missing the
  following properties: id_pengajuan, id_anggota, no_anggota, nama_anggota, and 5 more.
lib/pengunduran-diri.ts(1462,34): error TS2345
lib/pengunduran-diri.ts(1463,29): error TS2322
Failed to type check.
```

**Akar masalah:** `clients/web/tsconfig.tsbuildinfo` (205 KB) ikut masuk ke build context karena
**tidak terdaftar di `clients/web/.dockerignore`**.

Isi `.dockerignore` saat ini (tidak ada `tsbuildinfo`):

```
node_modules
.next
.git
.env*.local
*.log
.DS_Store
```

File ini **ter-gitignore** (`clients/web/.gitignore:40: *.tsbuildinfo`) sehingga tidak ada di repo,
tetapi **ada di mesin lokal** → terkirim ke Docker. Cache incremental TypeScript ini men-desync hasil
type-check, sehingga hasil build bergantung pada state lokal, bukan pada source.

> **Ini "works on my machine" versi paling berbahaya**: lokal hijau, CI/server bersih bisa merah — atau
> sebaliknya, seperti yang terjadi di sini (Docker merah dulu, lalu hijau setelah cache terhapus).

**Perbaikan:**
```dockerignore
# clients/web/.dockerignore
tsconfig.tsbuildinfo
.next
out
```

---

### 🔴 B2 — `go test -cover` GAGAL build (coverage tidak terukur)

**Bukti:**

```
$ go test ./...                      → ok  (semua paket PASS)
$ go test -cover ./internal/handlers/ → FAIL
  internal\handlers\simpanan_handler.go:1:1: invalid BOM in the middle of the file
  FAIL koperasi-api/internal/handlers [build failed]
```

**8 dari 165 file `.go` memiliki UTF-8 BOM (bytes `EF BB BF`) di byte 0** — semuanya modul `simpanan`
(keuangan inti):

```
internal/handlers/simpanan_handler.go
internal/models/simpanan.go
internal/repositories/simpanan_repo.go
internal/repositories/simpanan_transaksi_repo.go
internal/services/simpanan_preview_service.go
internal/services/simpanan_service.go
internal/services/simpanan_service_test.go
internal/services/simpanan_transaksi_service.go
```

**Dampak:** setiap pipeline CI yang memakai `-cover` (termasuk `go test -coverprofile`) akan **merah**.
Coverage modul keuangan paling kritis justru **tidak bisa diukur sama sekali**.

**Perbaikan:** hapus BOM dari 8 file tersebut (simpan sebagai UTF-8 tanpa BOM).

---

### 🟡 B3 — `gofmt` menandai 104 file (perlu verifikasi, bukan vonis)

`gofmt -l .` menandai 104 file. Sangat mungkin ini **artefak CRLF Windows**, bukan formatting buruk —
Git memperingatkan `LF will be replaced by CRLF`. **Harus diverifikasi di Linux** sebelum dijadikan temuan.
Jika setelah normalisasi line-ending masih ditandai, baru itu masalah nyata.

---

## 4. Risiko Keamanan

### 🔴 K1 — Redis berjalan TANPA autentikasi

`infra/redis/redis.conf` **0 byte dan ter-commit kosong** (dikonfirmasi via `git cat-file -s HEAD:infra/redis/redis.conf` → `0`).

**Dibuktikan dengan probe runtime** (image `redis:7-alpine`, mount conf asli):

```
--- committed redis.conf size ---        0
--- healthcheck cmd: redis-cli -a <pw> ping ---   PONG        ← healthcheck LOLOS
--- does server have requirepass? ---    requirepass (kosong)
AUTH failed: ERR AUTH <password> called without any password configured
             for the default user.
```

**Tiga masalah sekaligus:**

1. Server **tidak punya `requirepass`** → siapa pun di jaringan Docker bisa baca/tulis Redis.
2. **Healthcheck tetap hijau** (`redis-cli -a` mengembalikan `PONG`) → misconfig ini **tersembunyi**,
   tidak akan pernah muncul sebagai container unhealthy.
3. Padahal `compose.yaml:101` mengirim `REDIS_URL=redis://:${REDIS_PASSWORD}@redis:6379` dengan
   `REDIS_PASSWORD` 48 karakter di `.env` → **password dikonfigurasi tapi tidak pernah berlaku di server**.

Klien Go toleran: `Ping` tetap sukses, API tetap start. Jadi sistem **jalan normal sambil diam-diam tanpa auth**.

**Yang bergantung pada Redis:** rate limiting, idempotency, dan cache permission.

**Perbaikan:**
```conf
# infra/redis/redis.conf
requirepass ${REDIS_PASSWORD}
bind 0.0.0.0
protected-mode yes
maxmemory-policy noeviction
```
Atau, jika Redis hanya internal, hapus `REDIS_PASSWORD` dari konfigurasi agar tidak menyesatkan.

---

### 🔴 K2 — 19 kerentanan npm: 3 critical, 4 high

`pnpm audit --prod` → **19 vulnerabilities** (3 critical, 4 high, 11 moderate, 1 low).

| Severity | Paket | Rentan | Fixed | Judul |
|---|---|---|---|---|
| **CRITICAL** | `next` | `>=16.0.0 <=16.4.0` | ≥16.4.1 | Unauthenticated RCE di Image Optimization API (SVG) |
| **CRITICAL** | `next` | `>=16.0.0 <=16.4.0` | ≥16.4.1 | Unauthenticated RCE di `use cache` (typed arrays) |
| **CRITICAL** | `next` | `>=16.2.0 <16.3.6` | ≥16.3.6 | RCE di `next/og` ImageResponse |
| HIGH | `next` | `>=16.0.0 <16.3.8` | ≥16.3.8 | SSRF di Image Optimization |
| HIGH | `next` | `>=16.0.0 <=16.4.0` | ≥16.4.1 | DoS App Router via Server Actions |
| HIGH | `sharp` | `<0.35.5` | ≥0.35.5 | CVE-2026-96889 (librsvg) |
| HIGH | `source-map-js` | `>=1.0.0 <1.2.2` | ≥1.2.2 | Event-loop DoS |

Versi terpasang: **`next@16.3.5`** (`clients/web/package.json`).

**Perbaikan:** `pnpm up next@^16.4.5` → menutup seluruh 3 critical + 4 high sekaligus
(16.4.5 adalah versi patched tertinggi yang disyaratkan advisory). Lalu `pnpm audit --prod` harus bersih.

---

### 🔴 K3 — 22 kerentanan Go yang BENAR-BENAR TERPANGGIL

`govulncheck ./...` → **exit 3**, "Your code is affected by 22 vulnerabilities from 5 modules and the Go standard library."

Ini bukan sekadar dependency ter-import — trace-nya **reachable**:

| Modul | Versi | Isu | Fixed | Trace |
|---|---|---|---|---|
| `jackc/pgx/v5` | 5.7.1 | **SQL Injection** via placeholder confusion (GO-2026-5004) | **5.9.2** | `internal/services/scope_service.go:72,78,90` → `Pool.Query` → `sanitize.SanitizeSQL` |
| `golang-jwt/jwt/v5` | 5.2.1 | Excessive memory allocation saat parsing header (GO-2025-3553) | 5.2.2 | `pkg/jwt/jwt.go:84` → `ParseWithClaims` |
| `redis/go-redis/v9` | 9.7.0 | Out-of-order response saat `CLIENT SETINFO` timeout (GO-2025-3540) | 9.7.3 | `internal/services/auth_service.go:225` → `Pipeline.Exec` |
| stdlib `net/http` | go1.26.4 | — | go1.26.6 | `internal/storage/minio.go:108` → `PresignedGetObject` → `http.Client.Do` |

**Prioritas tertinggi: SQL injection di `pgx` pada `ScopeService.Resolve`** — ini jalur otorisasi
tenant/koperasi di sistem simpanan. `ScopeService` menentukan batas kewenangan user; injeksi di sini
berpotensi melewati isolasi data antar-koperasi.

**Perbaikan:**
```bash
cd services/api
go get github.com/jackc/pgx/v5@v5.9.2
go get github.com/golang-jwt/jwt/v5@v5.2.2
go get github.com/redis/go-redis/v9@v9.7.3
go mod tidy
```
Plus upgrade toolchain Go ke **1.26.6** (di `go.mod`, `Dockerfile` `golang:1.26-alpine`, dan CI).

---

### 🟠 K4 — Tanpa TLS, CORS wildcard, token di localStorage

| Isu | Bukti |
|---|---|
| Tidak ada TLS | `infra/nginx/default.conf:2` hanya `listen 80;` — tidak ada `listen 443`, `ssl_certificate`, atau `Strict-Transport-Security` |
| Port 443 dipublish tapi kosong | `compose.yaml:71` → `"443:443"` |
| Mount certs ke direktori tidak ada | `compose.yaml:72` → `./infra/nginx/certs` — **direktori tidak ada** (`Test-Path` → False) |
| CORS wildcard | `services/api/cmd/api/main.go:152` → `app.Use(cors.New())` = default Fiber `AllowOrigins: "*"` |
| Tidak ada security header | Tidak ada helmet/CSP/X-Frame-Options/X-Content-Type-Options di seluruh `*.go` |
| Token JWT di `localStorage` | 15+ lokasi, mis. `app/(auth)/login/page.tsx:72,73` |

**Kombinasi berbahaya:** token di `localStorage` + tanpa CSP = satu XSS cukup untuk mencuri sesi.
Ditambah CORS `*` dan tanpa TLS, token juga rentan di jalur jaringan.

**Perbaikan:**
1. TLS di nginx (sertifikat asli) **atau** serahkan TLS termination ke Cloudflare Tunnel.
2. `cors.New(cors.Config{AllowOrigins: cfg.FrontendURL, AllowCredentials: true})`.
3. Tambah security header (CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy).
4. Pertimbangkan pindah token ke **httpOnly + Secure + SameSite cookie**.

---

### 🟠 K5 — Ekspos publik yang tidak disengaja

| Service | Baris | Masalah |
|---|---|---|
| `quick-tunnel` | `compose.yaml:158` → `tunnel --url http://nginx:80` | **Otomatis mempublikasikan aplikasi ke internet** tanpa kontrol |
| `tunnel` | `compose.yaml:150` → `run --token` | **Rusak** — `--token` tanpa nilai, tanpa wiring env `TUNNEL_TOKEN` |
| `minio` | `compose.yaml:50,51` → `"9001:9001"`, `"9000:9000"` | Console & S3 API terekspos ke host |
| `swagger-ui` | `compose.yaml:167` → `"8080:8080"` | Dokumentasi API internal terbuka |

**Perbaikan:** hapus `quick-tunnel` dari compose produksi; perbaiki `tunnel` dengan
`command: tunnel --no-autoupdate run` + `environment: [TUNNEL_TOKEN=${CLOUDFLARE_TUNNEL_TOKEN}]`;
bind MinIO & Swagger ke `127.0.0.1:` saja atau hapus dari compose produksi.

---

### 🔴 K6 — Kredensial admin default TER-COMMIT di HEAD (fix belum di-commit)

**Kondisi di commit HEAD `54a1ff5` — inilah yang akan terdeploy jika build dari HEAD:**

`scripts/03-bootstrap-admin.sql` (1.805 byte) berisi hash argon2id asli untuk `admin@koperasi.local`:

```
'admin@koperasi.local',
'$argon2id$v=19$m=65536,t=2,p=1$XUAB...<diredaksi>$HUiC...<diredaksi>',
```

> Kredensial sengaja **diredaksi** di laporan ini. Nilai lengkapnya ada di
> `git show 54a1ff5:scripts/03-bootstrap-admin.sql`. Jangan menyalinnya ke dokumen/tiket lain.

Dan `docs/database/03-database-updates-01.md` **menuliskan password-nya secara eksplisit**
(3 lokasi, sengaja tidak direproduksi di sini):

```
134: -- Password hash di bawah = hasil hash "<password>" dengan Argon2id
147: -- 2. Insert user (email admin@koperasi.local, password: <password>)
197: h, _ := hash.HashPassword("<password>")
```

Password-nya adalah kata umum diikuti angka (`rahasia` + `123`) — lemah dan mudah ditebak,
terlebih karena hash-nya ikut ter-commit sehingga bisa diuji offline.

Script ini **auto-run** oleh Postgres via `docker-entrypoint-initdb.d` (`compose.yaml:16`)
saat volume DB pertama kali dibuat. Artinya: **setiap deployment bersih otomatis membuat akun
Ketua/Pengurus dengan password yang dipublikasikan di repo.**

**Status perbaikan (BELUM DI-COMMIT):** sesi paralel sudah memperbaiki di working tree —
`03-bootstrap-admin.sql` dihapus (`git status` → `D`), dokumentasi ditulis ulang, ditambahkan
`services/api/cmd/bootstrap-admin/` (CLI interaktif) dan `docs/deploy/bootstrap-admin.md`,
dengan komentar baru di `compose.yaml`:

> `# Only reference/schema SQL remains in scripts; administrator creation`
> `# is an explicit one-time CLI step, never a database init script.`

**Risiko:** karena perbaikan belum di-commit, **build dari HEAD masih rentan**. Ini harus
di-commit dan masuk ke rilis sebelum deploy.

**Yang masih harus dipastikan:** (a) perbaikan di-commit, (b) kredensial di environment yang
sudah terlanjur dibuat **di-rotasi** — menghapus script tidak membatalkan akun yang sudah terbuat,
(c) prosedur bootstrap admin terdokumentasi di runbook.

---

## 5. Kesiapan Operasional

| Area | Status | Bukti |
|---|---|---|
| **CI/CD** | ❌ **TIDAK ADA** | `.github/workflows/` hanya berisi `README.md` (39 byte) |
| **Observability** | ❌ **TIDAK ADA** | Tidak ada `prometheus`/`opentelemetry`/`sentry`/`/metrics` di seluruh `*.go` |
| **Structured logging** | ❌ **TIDAK ADA** | Tidak ada `slog`/`zerolog`/`zap`; hanya default logger Fiber |
| **Backup** | ❌ **TIDAK ADA** | Tidak ada `pg_dump`/restic/backup service di compose |
| **Migration runner** | ❌ **TIDAK ADA** | Tidak ada `goose`/`golang-migrate`. Schema hanya via `docker-entrypoint-initdb.d` (`compose.yaml:16`) |
| **API container non-root** | ❌ | `services/api/Dockerfile` tanpa `USER` → jalan sebagai **root** |
| **Image pinning** | ⚠️ | `pgsty/silo:latest`, `swaggerapi/swagger-ui` (tanpa tag) |
| **Dokumentasi** | ⚠️ | Kosong: `CHANGELOG.md`, `docs/database/01-erd.md`, `docs/infra/01-infrastucture.md`, `docs/api/09-tech-debt.md`, `docs/api/03-open-questions.md` |
| **Konfigurasi produksi** | ⚠️ | `.env` lokal `APP_ENV=development` |
| **Review** | ⚠️ | **91 file modified, 2 deleted, 106 untracked** — pekerjaan besar belum di-review |

**Konsekuensi migration runner yang tidak ada:** script `04`–`11` **tidak akan pernah jalan** pada
database yang volumenya sudah ada. Artinya **tidak ada jalur upgrade** — setiap perubahan schema
memerlukan intervensi manual yang tidak terdokumentasi. Untuk sistem yang menyimpan data simpanan
dan transaksi keuangan, ini risiko serius.

**Konsekuensi tanpa observability:** saat production bermasalah, tidak ada metrik, trace, atau
log terstruktur untuk mendiagnosis. Satu-satunya sumber adalah log mentah Fiber.

---

## 6. Rencana Perbaikan Berurutan

### Tahap 1 — Sebelum deploy apa pun (semua perubahan kecil, dampak besar)

| # | Aksi | Menutup |
|---|---|---|
| 1 | Isi `infra/redis/redis.conf` dengan `requirepass`, atau hapus `REDIS_PASSWORD` | K1 |
| 2 | Tambah `tsconfig.tsbuildinfo` ke `clients/web/.dockerignore` | B1 |
| 3 | Hapus BOM dari 8 file `simpanan*.go` | B2 |
| 4 | `pnpm up next@^16.4.5` | K2 |
| 5 | Upgrade `pgx@5.9.2`, `jwt@5.2.2`, `go-redis@9.7.3`, Go `1.26.6` | K3 |
| 6 | Commit perbaikan bootstrap admin + **rotasi kredensial** di environment yang sudah terbuat | K6 |

### Tahap 2 — Sebelum production

| # | Aksi | Menutup |
|---|---|---|
| 7 | TLS di nginx (443 + sertifikat) atau via Cloudflare Tunnel | K4 |
| 8 | CORS ke origin spesifik + security header; pertimbangkan httpOnly cookie | K4 |
| 9 | Hapus `quick-tunnel`, perbaiki `tunnel`, bind MinIO/Swagger ke localhost | K5 |
| 10 | Buat `.github/workflows` yang menjalankan build + test + lint + audit | B1, B2, K2, K3 |
| 11 | Tambah migration runner (`goose`/`golang-migrate`) | Operasional |
| 12 | Job backup + **uji restore sekali** | Operasional |
| 13 | Metrics + structured logging + alerting | Operasional |
| 14 | `USER` non-root di `Dockerfile` API; pin semua image tag | Operasional |
| 15 | `gofmt` verifikasi di Linux; isi dokumen kosong | B3, Dokumentasi |
| 16 | Review & commit 91 modified + 106 untracked file | Proses |

### Definition of Done untuk deploy

```
[ ] redis.conf berisi requirepass dan terverifikasi AUTH berhasil
[ ] docker compose build (tanpa cache, bersih) → PASS
[ ] go test -cover ./... → PASS, coverage terukur
[ ] pnpm audit --prod → 0 critical, 0 high
[ ] govulncheck ./... → exit 0
[ ] CI pipeline hijau pada commit yang akan dideploy
[ ] TLS aktif, HTTP redirect ke HTTPS
[ ] Backup terjadwal + restore teruji
[ ] Rollback path terdokumentasi di runbook
```

---

## 7. Lampiran — Perintah Reproduksi

```bash
# ── Build & test
cd services/api && go build ./... && go vet ./... && go test ./...
cd services/api && go test -cover ./...          # ← GAGAL (B2)
cd clients/web && pnpm lint && pnpm exec tsc --noEmit && pnpm test && pnpm build

# ── Docker (bukti B1)
docker compose build frontend                     # gagal saat cache incremental ada
docker compose build --no-cache frontend          # pass

# ── Audit keamanan
cd clients/web && pnpm audit --prod
cd services/api && go run golang.org/x/vuln/cmd/govulncheck@latest ./...

# ── Probe Redis (bukti K1)
docker run --rm -v "$PWD/infra/redis/redis.conf:/usr/local/etc/redis/redis.conf:z" \
  redis:7-alpine sh -c 'redis-server /usr/local/etc/redis/redis.conf --daemonize yes; \
  sleep 1; redis-cli -a somepassword ping; redis-cli config get requirepass'

# ── Cek BOM (bukti B2)
# file diawali bytes EF BB BF
for f in $(git ls-files 'services/api/*.go'); do
  head -c3 "$f" | xxd -p | grep -qi efbbbf && echo "BOM: $f"
done
```

---

## 8. Batasan Audit

Transparansi atas apa yang **tidak** diverifikasi:

- **Tidak ada test runtime end-to-end.** Seluruh stack tidak dijalankan penuh (butuh DB terisi + seed).
  Klaim "API bisa start" berbasis pembacaan `main.go` dan build image, bukan smoke test HTTP nyata.
- **`gofmt` (B3) belum dipisahkan dari artefak CRLF Windows.** Perlu verifikasi di Linux.
- **Tidak ada pengujian beban/performance.** Tidak ada baseline latency atau throughput.
- **Tidak ada audit aksesibilitas WCAG** pada 273 file frontend.
- **Coverage tidak terukur** karena B2 — tidak bisa menyatakan angka coverage backend.
- **Index graph memiliki gap:** `infra/nginx/default.conf` ditandai `parse_unusable`; 19 file tidak
  ter-index di 4 direktori. Semua klaim tentang file tersebut **dibaca langsung dari source**, bukan dari graph.
- **Repo berubah paralel selama audit.** Angka file/LOC/baris mengacu kondisi 2026-12-04T01:56Z.

---

*Laporan dibuat tanpa mengubah source code. Artefak yang dihasilkan hanya build cache
(`.next/`, `tsconfig.tsbuildinfo`) dan Docker image lokal, keduanya ter-gitignore.*
