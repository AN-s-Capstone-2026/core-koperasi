# Environment Variables & Secrets

Semua konfigurasi sensitif disimpan di file `.env` di root project.
File ini **TIDAK BOLEH** di-commit ke Git.

## File `.env`

Buat file `.env` di root (sejajar dengan `docker-compose.yml`):

```env
# ===== APP =====
APP_ENV=development          # development | staging | production

# ===== POSTGRES =====
POSTGRES_USER=koperasi
POSTGRES_PASSWORD=<strong-password>
POSTGRES_DB=koperasi
POSTGRES_HOST=postgres
POSTGRES_PORT=5432

# ===== REDIS =====
REDIS_PASSWORD=<strong-password>
REDIS_HOST=redis
REDIS_PORT=6379

# ===== MINIO =====
MINIO_ROOT_USER=minioadmin
MINIO_ROOT_PASSWORD=<strong-password>
MINIO_ACCESS_KEY=<access-key>
MINIO_SECRET_KEY=<secret-key>
MINIO_BUCKET=koperasi-docs

# ===== JWT =====
JWT_SECRET=<random-32-bytes-base64>
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=168h

# ===== CLOUDFLARE TUNNEL =====
CLOUDFLARE_TUNNEL_TOKEN=<token-dari-cloudflare>

# ===== EMAIL (untuk verifikasi & reset password) =====
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=<email>
SMTP_PASSWORD=<app-password>
SMTP_FROM=noreply@koperasi.local
```

## Daftar Variabel

### Aplikasi

| Variabel | Wajib | Default | Deskripsi |
|---|---|---|---|
| `APP_ENV` | ✅ | development | Environment: development, staging, production |

### PostgreSQL

| Variabel | Wajib | Default | Deskripsi |
|---|---|---|---|
| `POSTGRES_USER` | ✅ | — | Username DB |
| `POSTGRES_PASSWORD` | ✅ | — | Password DB (min 16 karakter) |
| `POSTGRES_DB` | ✅ | — | Nama database |
| `POSTGRES_HOST` | ✅ | postgres | Hostname (nama service) |
| `POSTGRES_PORT` | ✅ | 5432 | Port |

### Redis

| Variabel | Wajib | Default | Deskripsi |
|---|---|---|---|
| `REDIS_PASSWORD` | ✅ | — | Password Redis |
| `REDIS_HOST` | ✅ | redis | Hostname |
| `REDIS_PORT` | ✅ | 6379 | Port |

### MinIO

| Variabel | Wajib | Default | Deskripsi |
|---|---|---|---|
| `MINIO_ROOT_USER` | ✅ | — | User admin MinIO |
| `MINIO_ROOT_PASSWORD` | ✅ | — | Password admin MinIO |
| `MINIO_ACCESS_KEY` | ✅ | — | Access key untuk API |
| `MINIO_SECRET_KEY` | ✅ | — | Secret key untuk API |
| `MINIO_BUCKET` | ✅ | — | Nama bucket default |

### JWT

| Variabel | Wajib | Default | Deskripsi |
|---|---|---|---|
| `JWT_SECRET` | ✅ | — | Secret untuk sign JWT (min 32 byte random) |
| `JWT_ACCESS_TTL` | ⚠️ | 15m | Umur access token |
| `JWT_REFRESH_TTL` | ⚠️ | 168h | Umur refresh token (7 hari) |

### Cloudflare Tunnel

| Variabel | Wajib | Default | Deskripsi |
|---|---|---|---|
| `CLOUDFLARE_TUNNEL_TOKEN` | ⚠️ | — | Token dari Cloudflare Zero Trust dashboard. Wajib untuk production, tidak perlu untuk quick-tunnel. |

### Email (SMTP)

| Variabel | Wajib | Default | Deskripsi |
|---|---|---|---|
| `SMTP_HOST` | ⚠️ | — | SMTP server |
| `SMTP_PORT` | ⚠️ | 587 | Port SMTP |
| `SMTP_USER` | ⚠️ | — | Username SMTP |
| `SMTP_PASSWORD` | ⚠️ | — | Password SMTP (app password untuk Gmail) |
| `SMTP_FROM` | ⚠️ | — | Alamat pengirim |

## Cara Generate Secret

### JWT Secret

```bash
openssl rand -base64 32
```

### Password DB / Redis

```bash
openssl rand -base64 24
```

### MinIO Keys

```bash
# Access key
openssl rand -hex 16

# Secret key
openssl rand -hex 32
```

## Aturan Keamanan

1. **Jangan commit `.env`** — tambahkan ke `.gitignore`.
2. **Gunakan `.env.example`** sebagai template (tanpa nilai asli).
3. **Password minimal 16 karakter**, kombinasi huruf, angka, simbol.
4. **JWT_SECRET minimal 32 byte** — jangan pakai password pendek.
5. **Rotasi secret berkala** (setiap 6–12 bulan).
6. **Jangan share `.env`** lewat chat/email — pakai password manager.
7. **Backup `.env`** di tempat aman (kalau hilang, harus reset semua password).

## `.env.example` (Commit ke Git)

```env
APP_ENV=development

POSTGRES_USER=koperasi
POSTGRES_PASSWORD=change-me
POSTGRES_DB=koperasi
POSTGRES_HOST=postgres
POSTGRES_PORT=5432

REDIS_PASSWORD=change-me
REDIS_HOST=redis
REDIS_PORT=6379

MINIO_ROOT_USER=minioadmin
MINIO_ROOT_PASSWORD=change-me
MINIO_ACCESS_KEY=change-me
MINIO_SECRET_KEY=change-me
MINIO_BUCKET=koperasi-docs

JWT_SECRET=change-me-generate-with-openssl-rand-base64-32
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=168h

CLOUDFLARE_TUNNEL_TOKEN=
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM=
```

## `.gitignore`

Tambahkan:

```
.env
.env.*
!.env.example
```

## Per-environment

| Env | `.env` | Cloudflare Tunnel | TLS |
|---|---|---|---|
| development | `.env.local` | `quick-tunnel` | Tidak perlu |
| staging | `.env.staging` | `tunnel` (domain staging) | Ya |
| production | `.env.production` | `tunnel` (domain utama) | Ya |
