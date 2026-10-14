# 📚 Study Guide — `docs/11-study-guide.md`

Simpan ini. Baca pas senggang. Saya tulis dengan bahasa manusia, bukan bahasa dokumentasi.

---

## Bagian 1: Gambaran Besar

### Alur Request dari Client ke Database

```
Client (curl/browser)
   │
   │ HTTP Request
   ▼
Nginx (port 80)
   │
   │ rewrite /api/xxx → /xxx
   ▼
Fiber (Go, port 8000)
   │
   ├─► Middleware (recover → logger → cors → auth)
   │
   ▼
Route (routes.go)
   │
   │ panggil handler
   ▼
Handler (auth_handler.go)
   │
   │ parse body, validasi, panggil service
   ▼
Service (auth_service.go)
   │
   │ logika bisnis, panggil repository
   ▼
Repository (user_repo.go)
   │
   │ SQL query
   ▼
PostgreSQL / Redis
   │
   │ hasil
   ▼
(kembali ke atas, response JSON)
```

**Kunci:** Setiap layer punya **tugas sendiri**.
- **Handler** — terima HTTP, kirim HTTP
- **Service** — logika bisnis
- **Repository** — akses database

Handler **tidak boleh** nulis SQL. Service **tidak boleh** tahu HTTP. Repository **tidak boleh** tahu bisnis.

---

## Bagian 2: Penjelasan Tiap Layer

### Layer 1: Route (`routes.go`)

**Tugas:** Petakan URL ke handler.

```go
auth.Post("/register", authHandler.Register)
```

**Artinya:** Kalau ada `POST /auth/register`, panggil `authHandler.Register`.

**Kenapa dipisah dari handler?** Biar kalau mau ubah URL (misal `/auth/register` → `/v2/auth/register`), cukup ubah di satu tempat.

---

### Layer 2: Handler (`auth_handler.go`)

**Tugas:** Terima HTTP request, kirim HTTP response.

```go
func (h *AuthHandler) Register(c fiber.Ctx) error {
    // 1. Parse body
    var req RegisterRequest
    if err := c.Bind().Body(&req); err != nil {
        return response.Fail(c, 400, "INVALID_BODY", "...")
    }

    // 2. Validasi
    if req.Email == "" || req.Password == "" {
        return response.Fail(c, 400, "MISSING_FIELD", "...")
    }

    // 3. Panggil service
    user, err := h.svc.Register(c.Context(), services.RegisterInput{...})
    if err != nil {
        // 4. Mapping error → HTTP status
        if errors.Is(err, services.ErrEmailTaken) {
            return response.Fail(c, 409, "EMAIL_TAKEN", "...")
        }
        return response.Fail(c, 500, "INTERNAL_ERROR", "...")
    }

    // 5. Response
    return response.Created(c, fiber.Map{...})
}
```

**Yang perlu dipahami:**
- Handler **tidak tahu** SQL, Redis, atau hash
- Handler cuma: parse → validasi → panggil → response
- Error dari service **di-map** ke HTTP status di sini

**Kenapa?** Biar handler tipis & gampang dites.

---

### Layer 3: Service (`auth_service.go`)

**Tugas:** Logika bisnis.

```go
func (s *AuthService) Register(ctx context.Context, in RegisterInput) (*models.User, error) {
    // 1. Cek email duplikat
    exists, _ := s.userRepo.ExistsByEmail(ctx, in.Email)
    if exists {
        return nil, ErrEmailTaken
    }

    // 2. Hash password
    hashed, _ := hash.HashPassword(in.Password)

    // 3. Insert user
    u := &models.User{Email: &in.Email, Password: &hashed, Status: "Pending"}
    s.userRepo.Create(ctx, u)

    // 4. Generate token
    rawToken, _ := generateRawToken()

    // 5. Simpan hash token
    t := &models.Token{IDUser: u.ID, TokenHash: hashToken(rawToken), ...}
    s.tokenRepo.Create(ctx, t)

    // 6. Kirim email (stub)
    s.mailer.SendVerificationEmail(in.Email, rawToken, s.cfg.FrontendURL)

    return u, nil
}
```

**Yang perlu dipahami:**
- Service **tahu** logika: "email harus unik, password harus di-hash, token harus dikirim"
- Service **tidak tahu** HTTP — tidak ada `fiber.Ctx` di sini
- Service **tidak tahu** SQL — panggil repository

**Kenapa dipisah dari handler?** Kalau nanti ada cron job yang mau register user, tinggal panggil service yang sama, tanpa HTTP.

---

### Layer 4: Repository (`user_repo.go`)

**Tugas:** Akses database.

```go
func (r *UserRepository) Create(ctx context.Context, u *models.User) error {
    q := `INSERT INTO users (id_individu, username, email, password, ...)
          VALUES ($1, $2, $3, $4, ...)
          RETURNING id_user, created_at, updated_at`

    return r.db.QueryRow(ctx, q, u.IDIndividu, u.Username, u.Email, ...).
        Scan(&u.ID, &u.CreatedAt, &u.UpdatedAt)
}
```

**Yang perlu dipahami:**
- Repository **cuma** SQL. Tidak ada logika bisnis.
- `$1, $2, $3` = placeholder Postgres (bukan `?`)
- `QueryRow` = ambil 1 baris. `Exec` = tidak perlu hasil.
- `RETURNING` = Postgres bisa return hasil INSERT/UPDATE

**Kenapa dipisah?** Kalau nanti ganti DB (misal ke MySQL), cukup ubah repository. Service & handler tidak perlu tahu.

---

## Bagian 3: Konsep Penting

### JWT (JSON Web Token)

**Apa itu?** Token yang berisi data user, di-sign (bukan dienkripsi).

**Isi:**
```json
{
  "uid": 1,
  "typ": "access",
  "jti": "550e8400-...",
  "iat": 1728460800,
  "exp": 1728461700
}
```

**Kenapa JWT?** Stateless — server tidak perlu simpan session. Cukup verify signature.

**Kenapa ada `jti`?** Untuk revoke. JWT tidak bisa dihapus, tapi `jti`-nya bisa kita blacklist di Redis.

**Alur:**
```
Login → generate JWT + jti → simpan jti di Redis
Request → verify JWT → cek jti ada di Redis? → kalau tidak, tolak
Logout → hapus jti dari Redis → token invalid
```

---

### Argon2id

**Apa itu?** Algoritma hash password. Pemenang Password Hashing Competition.

**Kenapa bukan MD5/SHA?** MD5 & SHA **terlalu cepat**. Attacker bisa coba miliaran password per detik. Argon2id **lambat** (64 MB memory per hash) — attacker butuh waktu lama.

**Format hash:**
```
$argon2id$v=19$m=65536,t=2,p=1$<salt>$<hash>
```

Parameter (`m`, `t`, `p`) disimpan **di dalam string**. Jadi kalau nanti kita naikkan parameter, hash lama tetap valid.

**`ConstantTimeCompare`** — cegah timing attack. Bandingkan hash selalu dalam waktu sama, tidak peduli di byte ke berapa beda.

---

### Redis — Untuk Apa?

| Key | Isi | TTL |
|---|---|---|
| `active_jti:<jti>` | User ID | 15 menit |
| `refresh_jti:<jti>` | User ID | 7 hari |
| `revoked_jti:<jti>` | 1 | Sisa TTL |

**Kenapa Redis, bukan PostgreSQL?**
- Redis **in-memory** — super cepat
- TTL otomatis — data hilang setelah expired
- Cocok untuk data sementara (session, cache, rate limit)

**Bukan sumber kebenaran.** Kalau Redis restart, data hilang — tapi user cuma perlu login ulang.

---

## Bagian 4: Alur Fitur

### Register

```
Client → POST /auth/register {email, password}
   │
   ▼
Handler: parse, validasi (email & password tidak kosong, password >= 8)
   │
   ▼
Service:
   ├─ Cek email unik (userRepo.ExistsByEmail)
   ├─ Hash password (hash.HashPassword)
   ├─ Insert user (status='Pending', email_terverifikasi=false)
   ├─ Generate token 64 karakter
   ├─ Hash token (SHA-256)
   ├─ Simpan hash token (tokenRepo.Create)
   └─ Kirim email (stub → log)
   │
   ▼
Response: 201 {id_user, email, status}
```

### Verify Email

```
Client → POST /auth/verify-email {token}
   │
   ▼
Handler: parse, validasi (token tidak kosong)
   │
   ▼
Service:
   ├─ Hash token (SHA-256)
   ├─ Cari di DB (tokenRepo.FindValid) — status='Aktif', belum expired
   ├─ Update user (email_terverifikasi=true, status='Aktif')
   └─ Update token (status='Dipakai')
   │
   ▼
Response: 200 {message}
```

### Login

```
Client → POST /auth/login {identity, password}
   │
   ▼
Handler: parse, validasi
   │
   ▼
Service:
   ├─ Cari user by email/username (userRepo.FindByIdentity)
   ├─ Verify password (hash.VerifyPassword)
   ├─ Cek email_terverifikasi=true
   ├─ Cek status='Aktif'
   ├─ Generate access token (JWT)
   ├─ Generate refresh token (JWT)
   ├─ Simpan jti di Redis
   └─ Return token + user
   │
   ▼
Response: 200 {access_token, refresh_token, user}
```

### `/me` (Endpoint Terproteksi)

```
Client → GET /me
         Header: Authorization: Bearer <token>
   │
   ▼
Middleware:
   ├─ Cek header ada
   ├─ Parse "Bearer <token>"
   ├─ Verify JWT (signature + exp)
   ├─ Cek jti di Redis (active_jti:<jti>)
   ├─ Cek tidak di-revoke
   └─ Simpan user_id di c.Locals
   │
   ▼
Handler:
   ├─ Ambil user_id dari c.Locals
   ├─ FindByID di DB
   └─ Return user
   │
   ▼
Response: 200 {id_user, email, ...}
```

---

## Bagian 5: Debugging — Kalau Error

### 404 Not Found
- Route belum terdaftar di `routes.go`
- Atau `routes.Register` belum dipanggil di `main.go`
- Atau Docker pakai binary lama → `docker compose build --no-cache api`

### 500 Internal Server Error
- Cek log: `docker compose logs api | tail -50`
- Biasanya: tabel belum ada, kolom salah, atau error SQL
- Di handler, error asli tidak ditampilkan ke client (baik untuk keamanan)

### 401 Unauthorized
- Token tidak ada di header `Authorization`
- Format salah (harus `Bearer <token>`)
- Token expired
- jti tidak ada di Redis (sudah logout / belum login)

### 409 Conflict
- Email sudah dipakai

### Error "undefined: app" atau "declared but not used"
- Go strict. Cek import, variabel, dan urutan deklarasi.

---

## Bagian 6: Yang Perlu Ditingkatkan

### Keamanan
- [ ] Rate limit login (5x/15 menit)
- [ ] Rate limit register (3x/jam per IP)
- [ ] Lock akun setelah gagal login N kali
- [ ] HTTPS (wajib di production)
- [ ] CORS whitelist (sekarang `*`)

### Fitur
- [ ] Logout (revoke jti)
- [ ] Refresh token (rotate)
- [ ] Lupa password + reset password
- [ ] Ganti password
- [ ] Isi profil (INDIVIDU)
- [ ] Audit log

### Infrastruktur
- [ ] SMTP asli (sekarang stub)
- [ ] Backup database otomatis
- [ ] Monitoring (Prometheus/Grafana)
- [ ] Log aggregation

---

## Bagian 7: Cara Belajar Lanjutan

### 1. Baca Ulang Kode
Setiap file, baca baris per baris. Tanya: "kenapa begitu?"

### 2. Ubah & Lihat Efeknya
Misal: ubah `ReadTimeout` jadi 1 detik, lihat apa yang terjadi. Ubah `MaxConns` jadi 1, lihat.

### 3. Bikin Fitur Kecil
Coba bikin endpoint `GET /users` (list semua user). Ikuti pola:
- Route → Handler → Service → Repository

### 4. Baca Dokumentasi
- Fiber: https://docs.gofiber.io/
- pgx: https://github.com/jackc/pgx
- Redis: https://redis.uptrace.dev/

### 5. Kalau Stuck
- Baca error message **perlahan**
- Google error message (paste persis)
- Tanya saya

---

## Bagian 8: File Map (Ringkasan)

| File | Isi |
|---|---|
| `cmd/api/main.go` | Entry point — load config, connect DB, register route, listen |
| `internal/config/config.go` | Baca env |
| `internal/database/postgres.go` | Koneksi Postgres |
| `internal/database/redis.go` | Koneksi Redis |
| `internal/models/*.go` | Struct data |
| `internal/repositories/*.go` | Akses DB (SQL) |
| `internal/services/*.go` | Logika bisnis |
| `internal/handlers/*.go` | HTTP handler |
| `internal/middleware/auth.go` | Middleware JWT |
| `internal/routes/routes.go` | Daftar route |
| `pkg/hash/hash.go` | Hash password |
| `pkg/jwt/jwt.go` | Generate & verify JWT |
| `pkg/mail/mail.go` | Kirim email (stub) |
| `pkg/response/response.go` | Format JSON |

---

## Satu Kalimat Penutup

> **Baca study guide ini pelan-pelan.** Jangan langsung paham semua. Setiap hari baca 1 bagian. Setelah 1 minggu, Anda akan paham kenapa setiap file ada dan kenapa setiap baris ditulis begitu. **Kalau ada yang bingung, tanya kapan saja.**

---

## Rekomendasi Selanjutnya

**Malam ini:** Istirahat. Anda sudah capai target.

**Besok/lusa:**
1. Baca study guide bagian 1–3 (gambaran besar + layer)
2. Coba bikin 1 fitur kecil sendiri (misal `GET /users`)
3. Kalau stuck, tanya

**Minggu depan:**
1. Batch 5 (logout + isi profil)
2. Batch 6 (reset password)
3. Rate limiting
