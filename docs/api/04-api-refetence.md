# API Reference — Koperasi

Dokumentasi endpoint API untuk sistem koperasi.

**Base URL:**
- Development: `http://localhost/api`
- Production: `https://api.koperasi.id` (nanti)

**Update terakhir:** 2026-10-15

---

## Daftar Isi

- [Response Format](#response-format)
- [Autentikasi](#autentikasi)
- [Error Codes](#error-codes)
- [Rate Limit](#rate-limit)
- [Endpoint](#endpoint)
  - [Health](#health)
  - [Auth](#auth)
  - [User](#user)

---

## Response Format

Semua endpoint punya format response **konsisten**.

### Success

```json
{
  "success": true,
  "data": { ... }
}
```

Atau tanpa data (misal logout):

```json
{
  "success": true,
  "message": "berhasil logout"
}
```

### Error

```json
{
  "success": false,
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "email/username atau password salah"
  }
}
```

---

## Autentikasi

Endpoint yang butuh login pakai **JWT** di header:

```
Authorization: Bearer <access_token>
```

**Cara dapat token:**

1. `POST /auth/register` — daftar
2. Verifikasi email (lewat link di email)
3. `POST /auth/login` — dapat `access_token` & `refresh_token`

**Umur token:**
- `access_token`: 15 menit
- `refresh_token`: 7 hari

**Revoke token:** `POST /auth/logout`

---

## Error Codes

| Code | HTTP | Arti |
|---|---|---|
| `INVALID_BODY` | 400 | Format JSON tidak valid |
| `MISSING_FIELD` | 400 | Field wajib tidak diisi |
| `INVALID_NIK` | 400 | NIK bukan 16 digit |
| `INVALID_GENDER` | 400 | Jenis kelamin bukan L/P |
| `INVALID_DATE` | 400 | Format tanggal salah |
| `INVALID_TELEPON` | 400 | No telepon tidak valid |
| `WEAK_PASSWORD` | 400 | Password < 8 karakter |
| `INVALID_TOKEN` | 400 | Token expired / sudah dipakai |
| `NO_FIELD` | 400 | Tidak ada field yang diubah |
| `EMPTY_KOTA` | 400 | Kota tidak boleh kosong |
| `UNAUTHORIZED` | 401 | Header Authorization tidak ada |
| `INVALID_CREDENTIALS` | 401 | Email/password salah |
| `EMAIL_NOT_VERIFIED` | 403 | Email belum diverifikasi |
| `USER_INACTIVE` | 403 | Akun tidak aktif |
| `USER_NOT_FOUND` | 404 | User tidak ditemukan |
| `INDIVIDU_NOT_FOUND` | 404 | Profil individu belum ada |
| `EMAIL_TAKEN` | 409 | Email sudah terdaftar |
| `NIK_TAKEN` | 409 | NIK sudah terdaftar |
| `INDIVIDU_EXISTS` | 409 | Profil sudah ada |
| `RATE_LIMIT_EXCEEDED` | 429 | Terlalu banyak percobaan |
| `INTERNAL_ERROR` | 500 | Error server |

---

## Rate Limit

| Endpoint | Limit | Key |
|---|---|---|
| `POST /auth/register` | 10x/jam | IP |
| `POST /auth/verify-email` | 10x/jam | IP |
| `POST /auth/login` | 5x/15 menit | IP + identity |
| `POST /auth/forgot-password` | 3x/jam | IP |
| `POST /auth/reset-password` | 10x/jam | IP |

**Response saat kena limit (429):**

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "terlalu banyak percobaan. Coba lagi dalam 899 detik"
  }
}
```

---

## Endpoint

### Health

---

#### `GET /health`

Cek status API. **Tidak butuh auth.**

**Response 200:**
```json
{
  "status": "ok",
  "app": "development",
  "smtp": "configured"
}
```

| Field | Nilai | Arti |
|---|---|---|
| `status` | `ok` | API hidup |
| `app` | `development` / `production` | Environment |
| `smtp` | `stub` / `configured` | Status SMTP |

---

### Auth

---

#### `POST /auth/register`

Daftar akun baru. **Tidak butuh auth.**

**Request:**
```json
{
  "email": "budi@example.com",
  "password": "rahasia123"
}
```

| Field | Tipe | Wajib | Catatan |
|---|---|---|---|
| `email` | string | ✅ | Format email valid, unik |
| `password` | string | ✅ | Minimal 8 karakter |

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id_user": 1,
    "email": "budi@example.com",
    "status": "Pending"
  }
}
```

**Catatan:**
- User berstatus `Pending` — **belum bisa login**
- Email verifikasi dikirim ke inbox
- Klik link di email untuk verifikasi

**Error:**
- `400` — Field kosong, format email salah, password < 8
- `409` — Email sudah terdaftar
- `429` — Rate limit

---

#### `POST /auth/verify-email`

Verifikasi email pakai token dari link. **Tidak butuh auth.**

**Request:**
```json
{
  "token": "a1b2c3d4e5f6..."
}
```

Token diambil dari link di email (bagian setelah `token=`).

**Response 200:**
```json
{
  "success": true,
  "message": "email berhasil diverifikasi"
}
```

**Catatan:**
- Setelah verifikasi, status user jadi `Aktif` dan bisa login
- Token **sekali pakai** — setelah dipakai, tidak valid lagi
- Token expired setelah **24 jam**

**Error:**
- `400` — Token tidak valid / kadaluarsa
- `429` — Rate limit

---

#### `POST /auth/login`

Login. **Tidak butuh auth.**

**Request:**
```json
{
  "identity": "budi@example.com",
  "password": "rahasia123"
}
```

| Field | Tipe | Wajib | Catatan |
|---|---|---|---|
| `identity` | string | ✅ | Email **atau** username |
| `password` | string | ✅ | — |

**Response 200:**
```json
{
  "success": true,
  "data": {
    "access_token": "eyJhbGci...",
    "refresh_token": "eyJhbGci...",
    "user": {
      "id_user": 1,
      "email": "budi@example.com",
      "status": "Aktif"
    }
  }
}
```

**Catatan:**
- `access_token` dipakai di header `Authorization`
- `access_token` expired 15 menit
- `refresh_token` untuk minta token baru (belum diimplementasi)

**Error:**
- `400` — Field kosong
- `401` — Email/password salah
- `403` — Email belum diverifikasi **atau** akun tidak aktif
- `429` — Rate limit (5x/15 menit)

---

#### `POST /auth/logout`

Revoke access token. **Butuh auth.**

**Request:** Tidak ada body.

**Header:**
```
Authorization: Bearer <access_token>
```

**Response 200:**
```json
{
  "success": true,
  "message": "berhasil logout"
}
```

**Catatan:**
- Setelah logout, token tidak bisa dipakai lagi
- Harus login ulang untuk dapat token baru

**Error:**
- `401` — Token tidak valid / sudah logout

---

#### `POST /auth/forgot-password`

Minta link reset password. **Tidak butuh auth.**

**Request:**
```json
{
  "email": "budi@example.com"
}
```

**Response 200:**
```json
{
  "success": true,
  "message": "Jika email terdaftar, link reset telah dikirim"
}
```

**Catatan:**
- Response **selalu sama**, baik email terdaftar maupun tidak
- Ini cegah **email enumeration** (attacker tidak bisa cek email mana yang terdaftar)
- Cek inbox (dan spam folder) untuk link reset
- Link berlaku **30 menit**

**Error:**
- `400` — Field kosong
- `429` — Rate limit (3x/jam)

---

#### `POST /auth/reset-password`

Set password baru pakai token dari email. **Tidak butuh auth.**

**Request:**
```json
{
  "token": "a1b2c3d4e5f6...",
  "new_password": "passwordbaru123"
}
```

| Field | Tipe | Wajib | Catatan |
|---|---|---|---|
| `token` | string | ✅ | Dari link di email |
| `new_password` | string | ✅ | Minimal 8 karakter |

**Response 200:**
```json
{
  "success": true,
  "message": "password berhasil direset, silakan login"
}
```

**Catatan:**
- Token **sekali pakai**
- Setelah reset, login pakai password baru

**Error:**
- `400` — Token tidak valid, password < 8
- `429` — Rate limit

---

### User

---

#### `GET /me`

Lihat profil user + data individu. **Butuh auth.**

**Header:**
```
Authorization: Bearer <access_token>
```

**Response 200 (belum punya individu):**
```json
{
  "success": true,
  "data": {
    "id_user": 1,
    "email": "budi@example.com",
    "username": null,
    "status": "Aktif",
    "email_terverifikasi": true
  }
}
```

**Response 200 (sudah punya individu):**
```json
{
  "success": true,
  "data": {
    "id_user": 1,
    "email": "budi@example.com",
    "status": "Aktif",
    "email_terverifikasi": true,
    "individu": {
      "id_individu": 1,
      "nama_depan": "Budi",
      "nama_belakang": "Santoso",
      "nik": "3201234567890123",
      "kota": "Jakarta",
      "kecamatan": "Kebayoran Baru",
      "desa": "Senayan",
      "rt_rw": "001/002",
      "no_telepon": ["081234567890", "08999888777"]
    }
  }
}
```

**Catatan:**
- Field `individu` **tidak ada** kalau user belum isi profil
- Frontend cek `data.individu` untuk tentukan UI (form isi vs form edit)

**Error:**
- `401` — Token invalid
- `404` — User tidak ditemukan

---

#### `POST /me/individu`

Isi profil individu **pertama kali**. **Butuh auth.**

**Header:**
```
Authorization: Bearer <access_token>
```

**Request:**
```json
{
  "nama_depan": "Budi",
  "nama_belakang": "Santoso",
  "nik": "3201234567890123",
  "tempat_lahir": "Jakarta",
  "tanggal_lahir": "1990-05-15",
  "jenis_kelamin": "L",
  "kota": "Jakarta Selatan",
  "kecamatan": "Kebayoran Baru",
  "desa": "Senayan",
  "rt_rw": "001/002",
  "no_telepon": ["081234567890", "08999888777"]
}
```

| Field | Tipe | Wajib | Catatan |
|---|---|---|---|
| `nama_depan` | string | ✅ | Maks 50 |
| `nama_belakang` | string | ❌ | Maks 50, nullable |
| `nik` | string | ✅ | **16 digit**, unik |
| `tempat_lahir` | string | ❌ | — |
| `tanggal_lahir` | string | ✅ | Format `YYYY-MM-DD` |
| `jenis_kelamin` | string | ✅ | `L` atau `P` |
| `kota` | string | ✅ | — |
| `kecamatan` | string | ❌ | — |
| `desa` | string | ❌ | — |
| `rt_rw` | string | ❌ | Format `001/002` |
| `no_telepon` | array | ❌ | Minimal 1, maks 5. Duplikat dibuang otomatis |

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id_individu": 1,
    "nama_depan": "Budi",
    "nama_belakang": "Santoso",
    "nik": "3201234567890123",
    "kota": "Jakarta Selatan",
    "no_telepon": ["081234567890", "08999888777"]
  }
}
```

**Catatan:**
- **Field KTP tidak bisa diubah** setelah dibuat: `nik`, `nama_depan`, `nama_belakang`, `tempat_lahir`, `tanggal_lahir`, `jenis_kelamin`
- Kalau salah input, harus hubungi admin (nanti ada endpoint khusus)

**Error:**
- `400` — Field kosong, NIK bukan 16 digit, tanggal salah
- `401` — Token invalid
- `409` — **Sudah punya profil** (`INDIVIDU_EXISTS`) atau **NIK duplikat** (`NIK_TAKEN`)

---

#### `PATCH /me/individu`

Update **sebagian** field individu. **Butuh auth.**

**Header:**
```
Authorization: Bearer <access_token>
```

**Request (semua field opsional):**
```json
{
  "kota": "Bandung",
  "no_telepon": ["08555000000", "08555000001"]
}
```

| Field | Tipe | Catatan |
|---|---|---|
| `kota` | string | Tidak boleh kosong kalau dikirim |
| `kecamatan` | string | Tidak boleh kosong kalau dikirim |
| `desa` | string | Tidak boleh kosong kalau dikirim |
| `rt_rw` | string | Tidak boleh kosong kalau dikirim |
| `no_telepon` | array | **Replace all** — kirim array lengkap |

**Field yang TIDAK BISA diubah:** `nik`, `nama_depan`, `nama_belakang`, `tempat_lahir`, `tanggal_lahir`, `jenis_kelamin`.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id_individu": 1,
    "kota": "Bandung",
    "kecamatan": "Kebayoran Baru",
    "desa": "Senayan",
    "rt_rw": "001/002",
    "no_telepon": ["08555000000", "08555000001"]
  }
}
```

**Perilaku `no_telepon`:**

| Body | Aksi |
|---|---|
| Field tidak ada | Tidak diubah |
| `"no_telepon": []` | ❌ Tolak 400 |
| `"no_telepon": ["08123"]` | Ganti dengan 1 nomor |
| `"no_telepon": ["08123", "08999"]` | Ganti dengan 2 nomor |

**Error:**
- `400` — Tidak ada field, field kosong, no telepon invalid
- `401` — Token invalid
- `404` — **Profil belum ada** — gunakan `POST` dulu

---

## Contoh Alur Lengkap

### Register → Verify → Login

```bash
# 1. Register
curl -X POST http://localhost/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"budi@example.com","password":"rahasia123"}'

# 2. Cek inbox email, klik link verifikasi
# Atau copy token dari log:
docker compose logs api | grep -oP 'token=\K[a-f0-9]+' | tail -1

# 3. Verify (via API)
curl -X POST http://localhost/api/auth/verify-email \
  -H "Content-Type: application/json" \
  -d '{"token":"PASTE_TOKEN"}'

# 4. Login
curl -X POST http://localhost/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"identity":"budi@example.com","password":"rahasia123"}'
# Copy access_token dari response
```

### Isi Profil → Update

```bash
# 1. Isi profil (POST)
curl -X POST http://localhost/api/me/individu \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "nama_depan":"Budi",
    "nik":"3201234567890123",
    "jenis_kelamin":"L",
    "tanggal_lahir":"1990-05-15",
    "kota":"Jakarta",
    "no_telepon":["081234567890"]
  }'

# 2. Update kota (PATCH)
curl -X PATCH http://localhost/api/me/individu \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"kota":"Bandung"}'
```

---

## Catatan untuk Frontend

1. **Token disimpan di httpOnly cookie** — jangan di localStorage (cegah XSS)
2. **Refresh token** — belum diimplementasi, sementara pakai access token 15 menit
3. **Error handling** — selalu cek `success` field, bukan HTTP status saja
4. **`GET /me`** — pakai untuk cek status user (sudah login? sudah punya profil?)
5. **Link email** — untuk sementara tidak bisa diklik (frontend belum ada), copy token manual
