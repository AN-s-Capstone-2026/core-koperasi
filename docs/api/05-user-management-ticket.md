# 📄User Management Ticket Document — FINAL v2 (Replacement)

> **Versi:** 2.0 | **Tanggal:** 2026-10-27 | **Total endpoint:** 64 | **Tim:** 2 developer (Dev A + Dev B) | **Estimasi parallel:** ~2 minggu

**Dokumen ini menggantikan versi sebelumnya sepenuhnya.**

**Sumber revisi:** Dokumen BA `05-pengurus-endpoints` — tapi tetap menjaga prinsip arsitektur kita:
- **Single koperasi** → no prefix `/koperasi/:idKoperasi/...`
- **Pengurus = jabatan_anggota aktif** → tidak ada tabel baru
- **Naming tetap "dokumen"** → bukan "berkas"
- **`GET` idempoten** → perubahan state lewat `PATCH` eksplisit

---

# 📋 Daftar Isi

- [Konvensi Global](#konvensi-global)
- [Fase 8 — Foundation](#fase-8--foundation-dev-a-blocking)
- [Fase 9A — Dev A](#fase-9a--dev-a)
- [Fase 9B — Dev B](#fase-9b--dev-b)
- [Fase 10 — Integration](#fase-10--integration-both)
- [Ringkasan Beban Kerja](#ringkasan-beban-kerja)
- [Coordination Rules](#coordination-rules)

---

# 🌐 Konvensi Global

Berlaku untuk **semua endpoint**, tidak diulang di tiap ticket.

## Response Format

**Sukses dengan data:**
```json
{"success": true, "data": {...}}
```

**Sukses tanpa data (aksi):**
```json
{"success": true, "message": "..."}
```

**Error:**
```json
{"success": false, "error": {"code": "...", "message": "..."}}
```

## Autentikasi

- Header: `Authorization: Bearer <access_token>`
- `access_token` expired 15 menit
- Setelah logout/password change → token di-revoke (blacklist Redis)

## Masking

Wajib mask di **semua response** yang menampilkan data pribadi:

```go
// NIK: 3201234567890123 → 3201********0123
func maskNIK(nik string) string {
    if len(nik) < 8 { return "***" }
    return nik[:4] + "********" + nik[len(nik)-4:]
}

// Phone: +6281234567890 → +62812****7890
func maskPhone(phone string) string {
    if len(phone) < 8 { return "***" }
    return phone[:6] + "****" + phone[len(phone)-4:]
}

// Email (audit only): budi@example.com → bu***@example.com
func maskEmail(email string) string {
    parts := strings.SplitN(email, "@", 2)
    if len(parts) != 2 { return "***" }
    if len(parts[0]) <= 2 { return "***@" + parts[1] }
    return parts[0][:2] + "***@" + parts[1]
}
```

## Audit Log

**Wajib** dipanggil di setiap endpoint yang mengubah data via `AuditService.Log()`. Best-effort (tidak fail request).

Field yang dicatat: `id_user`, `aksi`, `entitas`, `id_entitas`, `data_lama`, `data_baru`, `ip_address`, `user_agent`, `status` (Sukses/Gagal), `keterangan`.

Aksi standar: `CREATE`, `UPDATE`, `DELETE`, `LOGIN`, `LOGOUT`, `APPROVE`, `GRANT`, `REVOKE`, `VIEW`.

## Keputusan Log

**Wajib** dipanggil untuk aksi organisasi via `KeputusanService.Record()`. Aksi yang butuh:
- Approve pendaftaran anggota
- Angkat/copot jabatan
- Keluarkan anggota
- Ubah jenis anggota
- Angkat/berhentikan pengelola

Semua tercatat dengan `status='sementara'` (menunggu ratifikasi Rapat Anggota).

## Pagination

Query param standar: `?page=1&limit=20` (default `page=1`, `limit=20`, max `limit=100`).

Response **wajib** ada `meta`:
```json
{"data": [...], "meta": {"page": 1, "limit": 20, "total": 148}}
```

## Permission Check

Middleware `RequirePermission(permSvc, "kode.permission")` setelah `AuthRequired`.

**Kode permission yang dipakai** (dari seed):
```
user.view.all, user.manage,
koperasi.update,
jenis_anggota.manage,
pendaftaran.review,
anggota.view.all, anggota.manage, anggota.keluarkan,
pengelola.view.all, pengelola.manage,
struktural.manage,
jabatan_anggota.assign,
hak_akses.view, hak_akses.manage,
audit_log.view,
dokumen.verify
```

---

# 📦 FASE 8 — Foundation (Dev A, BLOCKING)

**⚠️ Fase ini HARUS selesai sebelum Dev B bisa mulai.** Dev A kerjakan duluan.

**Total:** 6 ticket, ~2.5 hari, 4 endpoint (T-804, T-805, T-806 modify `/me` + login).

---

## T-801: Permission Middleware

**Owner:** Dev A | **Est:** 4 jam | **Endpoints:** 0 (middleware) | **Depends:** tabel `permission`, `hak_akses_*`

### Tujuan

Middleware untuk cek apakah user punya permission tertentu. Dipakai di semua endpoint terproteksi (kecuali auth & profil sendiri).

### File

- **Baru:** `internal/repositories/permission_repo.go`
- **Baru:** `internal/services/permission_service.go`
- **Baru:** `internal/middleware/permission.go`
- **Modif:** `cmd/api/main.go` (wire `permSvc`)
- **Modif:** `internal/routes/routes.go` (tambah signature + test)

### Interface

```go
// repositories/permission_repo.go
func (r *PermissionRepository) UserHasPermission(ctx, idUser int, kode string) (bool, error)
func (r *PermissionRepository) ListUserPermissions(ctx, idUser int) ([]string, error)

// services/permission_service.go
func (s *PermissionService) UserHasPermission(ctx, idUser int, kode string) (bool, error)  // with cache
func (s *PermissionService) ListUserPermissions(ctx, idUser int) ([]string, error)         // with cache
func (s *PermissionService) InvalidateCache(ctx, idUser int) error
func (s *PermissionService) InvalidateCacheAll(ctx) error

// middleware/permission.go
func RequirePermission(permSvc *services.PermissionService, kode string) fiber.Handler
```

### Logika Cek (4 Jalur UNION)

```sql
SELECT EXISTS (
    -- Jalur 1: jabatan struktural
    SELECT 1 FROM jabatan_anggota ja
    JOIN anggota a ON a.id_anggota = ja.id_anggota
    JOIN users u ON u.id_individu = a.id_individu
    JOIN hak_akses_jabatan haj ON haj.id_jabatan = ja.id_jabatan
    WHERE u.id_user = $1 AND haj.kode_permission = $2
      AND ja.status = 'Aktif'
      AND CURRENT_DATE BETWEEN ja.periode_mulai AND COALESCE(ja.periode_selesai, '9999-12-31')
    UNION
    -- Jalur 2: jenis anggota
    SELECT 1 FROM anggota a
    JOIN users u ON u.id_individu = a.id_individu
    JOIN jenis_anggota_permission jap ON jap.id_jenis_anggota = a.id_jenis_anggota
    WHERE u.id_user = $1 AND jap.kode_permission = $2
      AND a.status_keanggotaan = 'Aktif'
    UNION
    -- Jalur 3: pengelola
    SELECT 1 FROM pengelola p
    JOIN users u ON u.id_individu = p.id_individu
    JOIN hak_akses_pengelola hap ON hap.id_karyawan = p.id_karyawan
    WHERE u.id_user = $1 AND hap.kode_permission = $2
      AND p.status = 'Aktif'
    UNION
    -- Jalur 4: exception
    SELECT 1 FROM hak_user_istimewa hui
    WHERE hui.id_user = $1 AND hui.kode_permission = $2
      AND hui.status = 'Aktif'
      AND CURRENT_DATE BETWEEN hui.tanggal_mulai AND COALESCE(hui.tanggal_selesai, '9999-12-31')
)
```

### Cache

- Key: `perm:user:<id_user>`
- Value: JSON array `["user.view.all", ...]`
- TTL: 5 menit
- **Wajib di-invalidate** setelah: angkat jabatan, copot jabatan, ubah jenis anggota, assign/cabut permission

### Error Response

| Skenario | Response |
|---|---|
| Tanpa token | 401 `UNAUTHORIZED` |
| Tidak punya permission | 403 `FORBIDDEN` |
| Error internal | 500 `INTERNAL_ERROR` |

### Test Cases

- [ ] Admin (Ketua) akses endpoint `struktural.manage` → 200
- [ ] Anggota biasa akses endpoint `struktural.manage` → 403 `FORBIDDEN`
- [ ] Tanpa auth → 401 `UNAUTHORIZED`
- [ ] Cache works — query DB hanya 1x per 5 menit untuk user yang sama
- [ ] Setelah angkat jabatan → permission baru langsung berlaku (< 5 menit, setelah invalidate)

---

## T-802: Audit Log Helper

**Owner:** Dev A | **Est:** 3 jam | **Endpoints:** 0 (helper) | **Depends:** tabel `audit_log`

### Tujuan

Helper untuk mencatat semua aksi ke `audit_log`. Best-effort — tidak fail request kalau audit gagal.

### File

- **Baru:** `internal/services/audit_service.go`
- **Baru:** `internal/handlers/audit_helper.go` (masking helpers)
- **Modif:** `cmd/api/main.go` (wire `auditSvc`)
- **Modif:** `internal/handlers/auth_handler.go` (integrasi di 6 endpoint)
- **Modif:** `internal/handlers/user_handler.go` (integrasi di 2 endpoint)

### Interface

```go
type AuditLogInput struct {
    UserID     *int
    Aksi       string  // CREATE, UPDATE, DELETE, LOGIN, LOGOUT, APPROVE, GRANT, REVOKE, VIEW
    Entitas    string  // nama tabel
    IDEntitas  string  // PK baris yang disentuh
    DataLama   any     // state sebelum (nil untuk CREATE)
    DataBaru   any     // state sesudah (nil untuk DELETE)
    IP         string
    UserAgent  string
    Status     string  // "Sukses" | "Gagal"
    Keterangan string
}

func (s *AuditService) Log(ctx context.Context, in AuditLogInput)
// Best-effort. Kalau gagal, log ke stderr sebagai fallback.
```

### Integration Wajib (T-802 ini)

Endpoint yang **sudah ada** dan wajib diintegrasikan:

| Endpoint | Aksi | Entitas | Kapan |
|---|---|---|---|
| `POST /auth/register` (sukses) | CREATE | users | Setelah user dibuat |
| `POST /auth/register` (gagal) | CREATE | users | Status='Gagal', keterangan error |
| `POST /auth/verify-email` (sukses) | UPDATE | users | Setelah email verified |
| `POST /auth/verify-email` (gagal) | UPDATE | users | Status='Gagal' |
| `POST /auth/login` (sukses) | LOGIN | users | Setelah JWT generate |
| `POST /auth/login` (gagal) | LOGIN | users | Status='Gagal', keterangan reason |
| `POST /auth/logout` | LOGOUT | users | Setelah token revoke |
| `POST /auth/forgot-password` | UPDATE | users | Keterangan = email masked |
| `POST /auth/reset-password` (sukses) | UPDATE | users | Keterangan = "password reset" |
| `POST /auth/reset-password` (gagal) | UPDATE | users | Status='Gagal' |
| `POST /me/individu` | CREATE | individu | DataBaru = {nik: masked, nama, kota} |
| `PATCH /me/individu` | UPDATE | individu | DataLama & DataBaru lengkap |

### Test Cases

- [ ] Login sukses → 1 baris `audit_log` dengan `aksi='LOGIN'`, `status='Sukses'`
- [ ] Login gagal → 1 baris `audit_log` dengan `status='Gagal'`
- [ ] Register sukses → 1 baris `CREATE users Sukses`
- [ ] PATCH /me/individu → `data_lama` & `data_baru` terisi JSON
- [ ] IP address & user-agent tercatat

---

## T-803: Keputusan Helper

**Owner:** Dev A | **Est:** 2 jam | **Endpoints:** 0 (helper) | **Depends:** tabel `keputusan`

### Tujuan

Helper untuk mencatat keputusan organisasi (angkat, copot, approve, keluarkan). Wajib untuk aksi yang secara hukum butuh Rapat Anggota.

### File

- **Baru:** `internal/services/keputusan_service.go`
- **Modif:** `cmd/api/main.go` (wire `keputusanSvc`)

### Interface

```go
type KeputusanInput struct {
    Entitas    string  // 'anggota', 'jabatan_anggota', 'pendaftaran_anggota', 'pengelola'
    IDEntitas  int
    Jenis      string  // 'angkat', 'copot', 'approve', 'keluarkan', 'ubah_jenis', 'berhentikan'
    Dasar      string  // 'bootstrap', 'pengurus', 'rapat'
    IDPengurus *int    // user yang memutuskan
    IDRapat    *int    // NULL dulu (modul rapat belum ada)
    Status     string  // 'sementara', 'ratified', 'rejected'
    Catatan    string
}

func (s *KeputusanService) Record(ctx context.Context, in KeputusanInput)
func (s *KeputusanService) Ratify(ctx context.Context, idKeputusan, idRapat int) error
func (s *KeputusanService) Reject(ctx context.Context, idKeputusan, idRapat int, catatan string) error
```

### Kapan Wajib Dipanggil

- T-908 (angkat jabatan)
- T-910 (copot jabatan)
- T-941B (approve pendaftaran)
- T-947 (ubah jenis anggota)
- T-948 (keluarkan anggota)
- T-952 (angkat pengelola)
- T-954 (berhentikan pengelola)

### Test Cases

- [ ] Setelah T-941B selesai → 1 baris `keputusan` dengan `entitas='anggota'`, `dasar='pengurus'`, `status='sementara'`
- [ ] `Ratify()` update status jadi `ratified` + link `id_rapat`

---

## T-804: GET /koperasi

**Owner:** Dev A | **Est:** 1 jam | **Endpoint:** `GET /api/koperasi` | **Auth:** Public

### Tujuan

Info koperasi untuk landing page & header. Sensitif (`npwp`, rekening) **tidak** dikirim.

### File

- **Baru:** `internal/repositories/koperasi_repo.go`
- **Baru:** `internal/services/koperasi_service.go`
- **Baru:** `internal/handlers/koperasi_handler.go`
- **Modif:** `internal/routes/routes.go`

### Request

Tidak ada.

### Response 200

```json
{
  "success": true,
  "data": {
    "id_koperasi": 1,
    "nama_koperasi": "Koperasi Sejahtera",
    "bentuk": "Primer",
    "jenis": "Serba Usaha",
    "nomor_induk_koperasi": "NIK-0000001",
    "no_badan_hukum": "AHU-0000001.AH.01.26",
    "tanggal_pendirian": "2020-01-01",
    "kota": "Jakarta",
    "kecamatan": "Kebayoran Baru",
    "desa": "Senayan",
    "rt_rw": "001/002",
    "nomor_telpon": "02112345678",
    "email": "koperasi@example.com",
    "status": "Aktif"
  }
}
```

### Tidak Return

`npwp`, `nomor_rekening`, `nama_bank` — sensitif.

### Error

| Code | HTTP | When |
|---|---|---|
| `KOPERASI_NOT_FOUND` | 404 | Tabel kosong |
| `INTERNAL_ERROR` | 500 | DB error |

### Test Cases

- [ ] GET tanpa auth → 200
- [ ] Field sensitif tidak muncul
- [ ] Kalau tabel kosong → 404

---

## T-805: POST /me/change-password

**Owner:** Dev A | **Est:** 2 jam | **Endpoint:** `POST /api/me/change-password` | **Auth:** Required

### Tujuan

Ganti password dengan konfirmasi password lama. Setelah sukses, **revoke semua JWT** user.

### File

- **Modif:** `internal/services/user_service.go` (tambah `ChangePassword`)
- **Modif:** `internal/handlers/user_handler.go` (tambah handler)
- **Modif:** `internal/routes/routes.go`

### Request

```json
{
  "old_password": "rahasia123",
  "new_password": "baru12345"
}
```

| Field | Type | Req | Validasi |
|---|---|---|---|
| `old_password` | string | ✅ | Min 1 karakter |
| `new_password` | string | ✅ | Min 8 karakter, beda dari `old_password` |

### Response 200

```json
{"success": true, "message": "password berhasil diubah, silakan login ulang"}
```

### Aksi

1. Verify `old_password` dengan hash di DB
2. Hash `new_password` (Argon2id)
3. UPDATE `users.password`
4. **Revoke semua JWT user** — hapus `active_jti:*` & `refresh_jti:*` untuk user ini dari Redis
5. Audit log: `UPDATE users`

### Error

| Code | HTTP | When |
|---|---|---|
| `MISSING_FIELD` | 400 | Field kosong |
| `WEAK_PASSWORD` | 400 | `new_password` < 8 |
| `SAME_PASSWORD` | 400 | `new_password == old_password` |
| `INVALID_OLD_PASSWORD` | 401 | `old_password` salah |
| `UNAUTHORIZED` | 401 | No token |

### Test Cases

- [ ] Change password sukses → 200, login lama → 401 (token revoked)
- [ ] Old password salah → 401
- [ ] New password < 8 → 400
- [ ] New == old → 400
- [ ] Setelah change, semua token lama invalid (test dengan 2 device)

---

## T-806: Enhanced `/me` & Login Response

**Owner:** Dev A | **Est:** 3 jam | **Endpoint:** `GET /api/me` + `POST /api/auth/login` (modify) | **Auth:** Required (login: public)

### Tujuan

Tambah field pengurus & permissions ke response `/me` & login. Agar frontend tidak perlu panggil `/me` terpisah setelah login.

### File

- **Modif:** `internal/services/user_service.go` (tambah `GetMeDetail`)
- **Modif:** `internal/handlers/user_handler.go` (update `Me`)
- **Modif:** `internal/handlers/auth_handler.go` (update `Login` response)
- **Modif:** `internal/repositories/user_repo.go` (query join individu + jabatan)

### Response `GET /me` 200

```json
{
  "success": true,
  "data": {
    "id_user": 1,
    "email": "admin@koperasi.local",
    "username": null,
    "nama": "Admin Pertama",
    "status": "Aktif",
    "email_terverifikasi": true,
    "is_pengurus": true,
    "permissions": [
      "user.view.all",
      "user.manage",
      "struktural.manage",
      "audit_log.view"
    ],
    "jabatan": [
      {
        "id_jabatan": 1,
        "nama_jabatan": "Ketua",
        "periode_mulai": "2026-01-01",
        "periode_selesai": "2028-12-31",
        "status": "Aktif"
      }
    ],
    "individu": {
      "id_individu": 1,
      "nama_depan": "Admin",
      "nama_belakang": "Pertama",
      "nik": "3201**********01",
      "tempat_lahir": "Jakarta",
      "tanggal_lahir": "1990-01-01",
      "jenis_kelamin": "L",
      "kota": "Jakarta",
      "kecamatan": "Kebayoran Baru",
      "desa": "Senayan",
      "rt_rw": "001/001",
      "no_telepon": ["+62812****1234"]
    }
  }
}
```

### Logika Field Baru

| Field | Cara Dapat |
|---|---|
| `nama` | `individu.nama_depan + " " + COALESCE(nama_belakang, "")` |
| `is_pengurus` | `EXISTS(jabatan_anggota aktif)` |
| `jabatan[]` | `SELECT jabatan_anggota WHERE CURRENT_DATE dalam periode AND status='Aktif'` |
| `permissions[]` | `PermissionService.ListUserPermissions(userID)` |
| `individu.nik` | **di-mask** |
| `individu.no_telepon[]` | **di-mask** |

### Response `POST /auth/login` 200 (Modify)

Field `user` di response login ditambah field yang sama:

```json
{
  "success": true,
  "data": {
    "access_token": "...",
    "refresh_token": "...",
    "user": {
      "id_user": 1,
      "email": "admin@koperasi.local",
      "nama": "Admin Pertama",
      "status": "Aktif",
      "is_pengurus": true,
      "jabatan": [...],
      "permissions": [...]
    }
  }
}
```

### Test Cases

- [ ] Admin Ketua → `nama="Admin Pertama"`, `is_pengurus=true`, `jabatan` berisi Ketua, `permissions` = 16 codes
- [ ] User baru (belum isi profil) → `nama=null`, `individu=null`, `is_pengurus=false`, `jabatan=[]`, `permissions=[]`
- [ ] Anggota biasa (bukan pengurus) → `nama` terisi, `is_pengurus=false`, `jabatan=[]`
- [ ] Login response punya field sama
- [ ] NIK di-mask di response

---

# 📦 FASE 9A — Dev A

**Parallel dengan Fase 9B (Dev B).** Mulai setelah Fase 8 selesai.

**Total:** 32 endpoint, ~9 hari.

---

## Group 1: Jabatan & Struktural (10 endpoint)

**Depends:** T-801, T-802, T-803, tabel `jabatan`, `struktural`, `jabatan_anggota`, `anggota`.

**File baru:** `internal/repositories/jabatan_repo.go`, `internal/services/jabatan_service.go`, `internal/handlers/jabatan_handler.go`.

---

### T-901: GET /jabatan

**Owner:** Dev A | **Est:** 30 menit | **Auth:** Public

**Tujuan:** Katalog jabatan struktural (read-only).

**Response 200:**
```json
{
  "success": true,
  "data": [
    {"id_jabatan": 1, "nama_jabatan": "Ketua", "tingkat": 1, "deskripsi": null},
    {"id_jabatan": 2, "nama_jabatan": "Sekretaris", "tingkat": 2, "deskripsi": null}
  ]
}
```

**Test:**
- [ ] Return 5 jabatan dari seed
- [ ] Urut by `tingkat` asc

---

### T-902: GET /struktural

**Owner:** Dev A | **Est:** 30 menit | **Auth:** Public

**Tujuan:** Jabatan yang diaktifkan di koperasi.

**Response 200:**
```json
{
  "success": true,
  "data": [
    {"id_jabatan": 1, "nama_jabatan": "Ketua", "urutan": 1, "status": "Aktif"}
  ]
}
```

**Test:**
- [ ] Return semua struktural (Aktif + Nonaktif)
- [ ] Field `nama_jabatan` dari join `jabatan`

---

### T-903: POST /struktural

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `struktural.manage`

**Request:**
```json
{"id_jabatan": 6, "urutan": 6}
```

| Field | Type | Req | Validasi |
|---|---|---|---|
| `id_jabatan` | int | ✅ | Harus ada di `jabatan` |
| `urutan` | int | ❌ | Default 0 |

**Aksi:** INSERT `struktural` (status='Aktif') + audit log.

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id_jabatan": 6,
    "nama_jabatan": "...",
    "urutan": 6,
    "status": "Aktif"
  }
}
```

**Error:**
| Code | HTTP |
|---|---|
| `JABATAN_NOT_FOUND` | 404 |
| `STRUKTURAL_EXISTS` | 409 |

**Test:**
- [ ] Insert baru → 201
- [ ] Duplikat → 409
- [ ] `id_jabatan` tidak ada → 404

---

### T-904: PATCH /struktural/:id_jabatan

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `struktural.manage`

**Request (partial):**
```json
{"urutan": 3, "status": "Nonaktif"}
```

**Aksi:** UPDATE `struktural` + audit log.

**Rule:** Nonaktifkan struktural **tidak boleh** kalau masih ada `jabatan_anggota` aktif dengan jabatan itu → return `HAS_ACTIVE_MEMBERS` 409.

**Response 200:** data updated

**Error:**
| Code | HTTP |
|---|---|
| `STRUKTURAL_NOT_FOUND` | 404 |
| `HAS_ACTIVE_MEMBERS` | 409 |

**Test:**
- [ ] Update urutan → 200
- [ ] Nonaktifkan padahal ada pemegang aktif → 409
- [ ] Nonaktifkan kalau tidak ada pemegang → 200

---

### T-905: DELETE /struktural/:id_jabatan

**Owner:** Dev A | **Est:** 30 menit | **Auth:** `struktural.manage`

**Aksi:** Hapus dari `struktural`. **Rule sama dengan T-904** — tolak kalau masih ada pemegang aktif.

**Response 200:**
```json
{"success": true, "message": "jabatan dinonaktifkan dari struktur"}
```

**Test:**
- [ ] Hapus kalau tidak ada pemegang → 200
- [ ] Hapus kalau ada pemegang aktif → 409

---

### T-906: GET /jabatan-anggota

**Owner:** Dev A | **Est:** 1 jam | **Auth:** Public

**Tujuan:** List semua jabatan yang sedang/sudah dijabat.

**Query params:**
- `?status=Aktif` — Aktif/Selesai/Dibatalkan (opsional)
- `?id_jabatan=1` (opsional)
- `?page=1&limit=20`

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id_anggota": 1,
      "id_jabatan": 1,
      "nama_jabatan": "Ketua",
      "nama_lengkap": "Admin Pertama",
      "periode_mulai": "2026-01-01",
      "periode_selesai": "2028-12-31",
      "no_sk": "SK-001/2026",
      "status": "Aktif",
      "status_ratifikasi": "sementara"
    }
  ],
  "meta": {"page": 1, "limit": 20, "total": 5}
}
```

**Logika:**
- `nama_lengkap` = join `individu`
- `status_ratifikasi` = LEFT JOIN `keputusan` (entitas='jabatan_anggota', id_entitas=id_anggota)
- `nik` **tidak** ditampilkan (public endpoint)

**Test:**
- [ ] Default return semua
- [ ] Filter `?status=Aktif` works
- [ ] `status_ratifikasi` terisi dari tabel keputusan

---

### T-907: GET /jabatan-anggota/:id_anggota/:id_jabatan

**Owner:** Dev A | **Est:** 30 menit | **Auth:** Public

**Response 200:** single object (sama struktur dengan T-906)

**Error:**
| Code | HTTP |
|---|---|
| `NOT_FOUND` | 404 |

---

### T-908: POST /jabatan-anggota

**Owner:** Dev A | **Est:** 3 jam | **Auth:** `jabatan_anggota.assign`

**Tujuan:** Angkat anggota ke jabatan. **Catat keputusan** (angkat).

**Request:**
```json
{
  "id_anggota": 2,
  "id_jabatan": 2,
  "periode_mulai": "2026-01-01",
  "periode_selesai": "2028-12-31",
  "no_sk": "SK-002/2026",
  "tanggal_sk": "2026-01-01"
}
```

| Field | Type | Req |
|---|---|---|
| `id_anggota` | int | ✅ |
| `id_jabatan` | int | ✅ |
| `periode_mulai` | date | ✅ |
| `periode_selesai` | date | ❌ (null = masih menjabat) |
| `no_sk` | string | ✅ |
| `tanggal_sk` | date | ✅ |

**Validasi:**

| Rule | Error |
|---|---|
| `id_anggota` ada & `status_keanggotaan='Aktif'` | `ANGGOTA_NOT_ACTIVE` 400 |
| `id_jabatan` aktif di `struktural` | `STRUKTURAL_NOT_ACTIVE` 400 |
| Anggota belum menjabat jabatan yang sama (periode_selesai=NULL) | `JABATAN_ALREADY_HELD` 409 |
| `periode_mulai <= periode_selesai` | `INVALID_PERIODE` 400 |

**Aksi (transaksional):**
1. INSERT `jabatan_anggota` (status='Aktif' kalau periode_selesai=NULL, else 'Selesai')
2. INSERT `keputusan` (entitas='jabatan_anggota', jenis='angkat', dasar='pengurus', status='sementara', id_pengurus=user ybs)
3. **Invalidate permission cache** user ybs
4. Audit log

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id_anggota": 2,
    "id_jabatan": 2,
    "nama_jabatan": "Sekretaris",
    "status": "Aktif",
    "status_ratifikasi": "sementara",
    "catatan": "menunggu ratifikasi Rapat Anggota"
  }
}
```

**Error:**
| Code | HTTP |
|---|---|
| `ANGGOTA_NOT_ACTIVE` | 400 |
| `STRUKTURAL_NOT_ACTIVE` | 400 |
| `INVALID_PERIODE` | 400 |
| `JABATAN_ALREADY_HELD` | 409 |

**Test:**
- [ ] Angkat berhasil → `keputusan` tercatat
- [ ] Anggota bukan aktif → 400
- [ ] Jabatan tidak ada di struktural → 400
- [ ] Anggota sudah pegang jabatan sama → 409
- [ ] Setelah angkat, permission user berubah (cache invalidated)

---

### T-909: PATCH /jabatan-anggota/:id_anggota/:id_jabatan

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `jabatan_anggota.assign`

**Request (partial):**
```json
{"periode_selesai": "2030-12-31", "status": "Selesai"}
```

**Aksi:**
1. UPDATE `jabatan_anggota`
2. Kalau status='Selesai' atau 'Dibatalkan' → catat `keputusan` (jenis='copot' atau tetap 'angkat' kalau cuma extend)
3. **Invalidate permission cache**
4. Audit log

**Response 200:** data updated

**Test:**
- [ ] Extend periode → 200
- [ ] Set status='Selesai' → keputusan tercatat
- [ ] Cache invalidated

---

### T-910: DELETE /jabatan-anggota/:id_anggota/:id_jabatan

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `jabatan_anggota.assign`

**Aksi (soft delete):**
1. UPDATE `jabatan_anggota` set `status='Dibatalkan'`, `periode_selesai=CURRENT_DATE`
2. INSERT `keputusan` (entitas='jabatan_anggota', jenis='copot', dasar='pengurus', status='sementara')
3. **Invalidate permission cache**
4. Audit log

**Response 200:**
```json
{"success": true, "message": "jabatan dicopot, menunggu ratifikasi rapat"}
```

**Test:**
- [ ] Copot jabatan → status='Dibatalkan'
- [ ] `keputusan` tercatat
- [ ] Permission user hilang setelah copot (cache invalidated)

---

## Group 2: Jenis Anggota + Unit Kerja (9 endpoint)

**Depends:** T-801, T-802, tabel `jenis_anggota`, `jenis_anggota_permission`, `unit_kerja`.

**File baru:** `internal/repositories/jenis_anggota_repo.go`, `internal/repositories/unit_kerja_repo.go`, `internal/handlers/jenis_anggota_handler.go`, `internal/handlers/unit_kerja_handler.go`.

---

### T-911: GET /jenis-anggota

**Owner:** Dev A | **Est:** 30 menit | **Auth:** Public

**Response 200:**
```json
{
  "success": true,
  "data": [
    {"id_jenis_anggota": 1, "nama_jenis": "Anggota Penuh", "urutan": 1, "status": "Aktif"}
  ]
}
```

**Filter:** Hanya `status='Aktif'`, urut `urutan` asc.

---

### T-911A: GET /unit-kerja (NEW — Read-Only)

**Owner:** Dev A | **Est:** 1 jam | **Auth:** Required

**Tujuan:** Dropdown "pilih unit kerja" saat tambah anggota. **Read-only** — tidak sentuh modul transaksi unit usaha.

**Response 200:**
```json
{
  "success": true,
  "data": [
    {"id_unit_kerja": 1, "nama_unit": "Kantor Pusat", "jenis": "Kantor Pusat"}
  ]
}
```

**Filter:** Hanya `unit_kerja.status='Aktif'`.

**⚠️ Scope:** Tidak ada endpoint CRUD unit. Tidak ada transaksi. Tidak ada SHU. Hanya baca untuk dropdown.

**Test:**
- [ ] Return unit aktif
- [ ] Unit nonaktif tidak muncul
- [ ] Tanpa auth → 401

---

### T-912: GET /jenis-anggota/:id

**Owner:** Dev A | **Est:** 30 menit | **Auth:** Public

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id_jenis_anggota": 1,
    "nama_jenis": "Anggota Penuh",
    "deskripsi": null,
    "urutan": 1,
    "status": "Aktif",
    "jumlah_anggota": 5
  }
}
```

**Error:** `NOT_FOUND` 404

---

### T-913: POST /jenis-anggota

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `jenis_anggota.manage`

**Request:**
```json
{"nama_jenis": "Anggota Kehormatan", "urutan": 4, "deskripsi": "..."}
```

**Validasi:** `nama_jenis` unik per koperasi, `urutan` >= 1.

**Aksi:** INSERT `jenis_anggota` (status='Aktif') + audit.

**Response 201**

**Error:**
| Code | HTTP |
|---|---|
| `MISSING_FIELD` | 400 |
| `JENIS_EXISTS` | 409 |

---

### T-914: PATCH /jenis-anggota/:id

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `jenis_anggota.manage`

**Request (partial):**
```json
{"nama_jenis": "...", "urutan": 3, "status": "Nonaktif"}
```

**Rule:** Nonaktifkan jenis → tolak kalau masih ada anggota aktif dengan jenis ini (`HAS_ACTIVE_ANGGOTA` 409).

**Response 200**

---

### T-915: DELETE /jenis-anggota/:id

**Owner:** Dev A | **Est:** 30 menit | **Auth:** `jenis_anggota.manage`

**Aksi:** Soft delete (status='Nonaktif').

**Rule:** Sama dengan T-914.

**Response 200**

---

### T-916: GET /jenis-anggota/:id/permissions

**Owner:** Dev A | **Est:** 30 menit | **Auth:** `hak_akses.view`

**Response 200:**
```json
{
  "success": true,
  "data": [
    {"kode_permission": "pendaftaran.review", "modul": "pendaftaran", "aksi": "review"}
  ]
}
```

---

### T-917: POST /jenis-anggota/:id/permissions

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `jenis_anggota.manage`

**Request:**
```json
{"kode_permission": "pendaftaran.review"}
```

**Validasi:** `kode_permission` harus ada di `permission`.

**Aksi:** INSERT `jenis_anggota_permission` + audit.

**Error:**
| Code | HTTP |
|---|---|
| `PERMISSION_NOT_FOUND` | 404 |
| `ALREADY_ASSIGNED` | 409 |

---

### T-918: DELETE /jenis-anggota/:id/permissions/:kode_permission

**Owner:** Dev A | **Est:** 30 menit | **Auth:** `jenis_anggota.manage`

**Aksi:** DELETE + audit.

**Error:** `NOT_ASSIGNED` 404

---

## Group 3: Hak Akses (7 endpoint)

**Depends:** T-801, Group 1, Group 2.

**File baru:** `internal/repositories/hak_akses_repo.go`, `internal/services/hak_akses_service.go`, `internal/handlers/hak_akses_handler.go`.

---

### T-919: GET /permissions

**Owner:** Dev A | **Est:** 30 menit | **Auth:** `hak_akses.view`

**Response 200:**
```json
{
  "success": true,
  "data": [
    {"kode_permission": "user.view.all", "modul": "user", "aksi": "view", "deskripsi": "..."}
  ]
}
```

**Test:** Return 16 permission dari seed.

---

### T-920: GET /hak-akses/jabatan

**Owner:** Dev A | **Est:** 30 menit | **Auth:** `hak_akses.view`

**Query:** `?id_jabatan=1`

**Response 200:** list mapping jabatan → permission.

---

### T-921: POST /hak-akses/jabatan

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `hak_akses.manage`

**Request:**
```json
{"id_jabatan": 2, "kode_permission": "anggota.view.all"}
```

**Aksi:**
1. Cek `struktural` aktif untuk `id_jabatan`
2. INSERT `hak_akses_jabatan` (id_unit_kerja=NULL)
3. **Invalidate permission cache** semua user dengan jabatan ini
4. Audit

**Error:**
| Code | HTTP |
|---|---|
| `STRUKTURAL_NOT_ACTIVE` | 400 |
| `ALREADY_ASSIGNED` | 409 |

---

### T-922: DELETE /hak-akses/jabatan/:id_jabatan/:kode_permission

**Owner:** Dev A | **Est:** 30 menit | **Auth:** `hak_akses.manage`

**Aksi:** DELETE + invalidate cache + audit.

---

### T-923: GET /hak-akses/user-istimewa

**Owner:** Dev A | **Est:** 30 menit | **Auth:** `hak_akses.view`

**Query:** `?id_user=5` (opsional)

**Response 200:** list exception grants.

---

### T-924: POST /hak-akses/user-istimewa

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `hak_akses.manage`

**Request:**
```json
{
  "id_user": 5,
  "kode_permission": "pendaftaran.review",
  "tanggal_mulai": "2026-10-15",
  "tanggal_selesai": "2026-10-20",
  "jenis": "delegasi",
  "alasan": "Ketua cuti"
}
```

**Validasi:**
- `id_user` ada & aktif
- `kode_permission` ada
- `tanggal_selesai >= tanggal_mulai` atau NULL (untuk `jenis='system'`)
- `jenis` ∈ {delegasi, override, exception, system}

**Aksi:** INSERT + invalidate cache + audit.

**Error:**
| Code | HTTP |
|---|---|
| `USER_NOT_FOUND` | 404 |
| `INVALID_DATES` | 400 |

---

### T-925: DELETE /hak-akses/user-istimewa/:id_hak

**Owner:** Dev A | **Est:** 30 menit | **Auth:** `hak_akses.manage`

**Aksi:** Soft delete (status='Dicabut') + invalidate cache + audit.

---

## Group 4: Admin & Audit (6 endpoint)

**Depends:** Group 1-3.

**File baru:** `internal/repositories/admin_user_repo.go`, `internal/handlers/admin_user_handler.go`, `internal/handlers/audit_handler.go`.

---

### T-926: GET /users

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `user.view.all`

**Query:** `?status=Aktif&search=budi&page=1&limit=20`

**Response 200:**
```json
{
  "success": true,
  "data": [
    {"id_user": 1, "email": "admin@koperasi.local", "status": "Aktif", "nama_lengkap": "Admin Pertama"}
  ],
  "meta": {"page": 1, "limit": 20, "total": 20}
}
```

**Test:**
- [ ] Pagination works
- [ ] Search works

---

### T-927: GET /users/:id

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `user.view.all`

**Response 200:** detail user + individu + jabatan + roles.

---

### T-928: PATCH /users/:id

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `user.manage`

**Request:**
```json
{"status": "Locked"}
```

**Validasi:** `status` ∈ {Aktif, Nonaktif, Locked, Pending}.

**Rule:**
- Tidak bisa ubah status self
- Kalau jadi `Nonaktif`/`Locked` → revoke semua JWT user

**Response 200**

**Error:** `CANNOT_MODIFY_SELF` 400

---

### T-929: PATCH /koperasi

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `koperasi.update`

**Request (partial):**
```json
{"nama_koperasi": "...", "kota": "...", "nomor_telpon": "...", "email": "..."}
```

**Rule:** Field sensitif (`npwp`, `no_badan_hukum`, `nomor_rekening`) **tidak bisa** diubah via endpoint ini.

**Aksi:** UPDATE + audit (data_lama & data_baru).

**Response 200**

---

### T-930: GET /audit-log

**Owner:** Dev A | **Est:** 1.5 jam | **Auth:** `audit_log.view`

**Query:** `?id_user=1&entitas=anggota&aksi=UPDATE&tanggal_dari=2026-10-01&tanggal_sampai=2026-10-15&page=1&limit=50`

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id_log": 100,
      "id_user": 1,
      "aksi": "UPDATE",
      "entitas": "anggota",
      "id_entitas": "5",
      "status": "Sukses",
      "ip_address": "192.168.1.1",
      "timestamp": "2026-10-15T10:00:00Z"
    }
  ],
  "meta": {"page": 1, "limit": 50, "total": 1234}
}
```

**Test:**
- [ ] Filter tanggal works
- [ ] Pagination works

---

### T-931: GET /audit-log/:id

**Owner:** Dev A | **Est:** 30 menit | **Auth:** `audit_log.view`

**Response 200:** detail dengan `data_lama` & `data_baru` lengkap.

**Error:** `NOT_FOUND` 404

---

# 📦 FASE 9B — Dev B

**Parallel dengan Fase 9A.** Mulai setelah Fase 8 selesai.

**Total:** 25 endpoint, ~10 hari.

---

## Group 5: Dokumen (5 endpoint)

**Depends:** T-801, T-802, tabel `dokumen`, MinIO client.

**Setup MinIO:**
- **File baru:** `internal/storage/minio.go`
- Bucket: `koperasi-docs`
- Folder: `dokumen/<id_individu>/<tahun>/<bulan>/`
- Signed URL expired: 1 jam

**File baru:** `internal/repositories/dokumen_repo.go`, `internal/services/dokumen_service.go`, `internal/handlers/dokumen_handler.go`.

---

### T-932: POST /dokumen/upload

**Owner:** Dev B | **Est:** 4 jam | **Auth:** Required

**Tujuan:** Upload dokumen (KTP, KK, dll) ke MinIO.

**Request:** `multipart/form-data`

| Field | Type | Req | Validasi |
|---|---|---|---|
| `file` | binary | ✅ | Max 5MB; jpg/jpeg/png/pdf |
| `jenis` | string | ✅ | KTP, KK, Pas_Foto, Surat_Kerja, Slip_Gaji, NPWP, Lainnya |
| `tujuan` | string | ✅ | pendaftaran, akses_layanan, profil |
| `id_pendaftaran` | int | ❌ | Wajib kalau `tujuan='pendaftaran'` |

**Aksi:**
1. Cek user punya `id_individu`
2. Cek max 5 dokumen aktif per individu
3. Upload ke MinIO → dapat `path_minio`
4. Hitung SHA-256 file
5. INSERT `dokumen` (status='Pending', status_aktif=TRUE)
6. Kalau ada dokumen `jenis` sama + aktif → set lama `status_aktif=FALSE`
7. Audit log

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id_dokumen": 1,
    "jenis": "KTP",
    "status": "Pending",
    "url_preview": "https://minio.../signed?expires=1h"
  }
}
```

**Error:**
| Code | HTTP | When |
|---|---|---|
| `PROFILE_INCOMPLETE` | 400 | User belum punya `id_individu` |
| `FILE_TOO_LARGE` | 400 | > 5MB |
| `INVALID_FORMAT` | 400 | bukan jpg/jpeg/png/pdf |
| `MAX_DOKUMEN_EXCEEDED` | 409 | sudah 5 dokumen aktif |
| `PENDAFTARAN_NOT_FOUND` | 404 | `id_pendaftaran` tidak valid |

**Test:**
- [ ] Upload KTP sukses → 201
- [ ] File > 5MB → 400
- [ ] Format .exe → 400
- [ ] Dokumen ke-6 → 409
- [ ] Upload jenis sama → lama jadi `status_aktif=FALSE`

---

### T-933: GET /dokumen/:id

**Owner:** Dev B | **Est:** 1 jam | **Auth:** Required

**Rule akses:** pemilik atau pengurus dengan `dokumen.verify`.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id_dokumen": 1,
    "jenis": "KTP",
    "status": "Diterima",
    "status_aktif": true,
    "url_preview": "https://minio.../signed?expires=1h",
    "catatan_verifikasi": null,
    "tanggal_verifikasi": "2026-10-15T10:00:00Z"
  }
}
```

**Error:** `NOT_FOUND` 404, `FORBIDDEN` 403

---

### T-934: DELETE /dokumen/:id

**Owner:** Dev B | **Est:** 1 jam | **Auth:** Required

**Rule:** Hanya pemilik, hanya kalau `status='Pending'`.

**Aksi:** Delete file di MinIO + DELETE row + audit.

**Error:**
| Code | HTTP |
|---|---|
| `FORBIDDEN` | 403 |
| `CANNOT_DELETE_VERIFIED` | 400 |

---

### T-935: GET /dokumen

**Owner:** Dev B | **Est:** 1 jam | **Auth:** Required

**Tujuan:** List dokumen milik sendiri.

**Query:** `?jenis=KTP&status_aktif=true`

**Response 200:** list dokumen dengan `url_preview` signed.

---

### T-936: POST /dokumen/:id/verify

**Owner:** Dev B | **Est:** 1.5 jam | **Auth:** `dokumen.verify`

**Request:**
```json
{"status": "Diterima", "catatan": "OK"}
```

| Field | Type | Req |
|---|---|---|
| `status` | string | ✅ (Diterima/Ditolak) |
| `catatan` | string | ✅ kalau status='Ditolak' |

**Aksi:** UPDATE `dokumen` (status, catatan, diverifikasi_oleh, tanggal_verifikasi) + audit.

**Error:**
| Code | HTTP |
|---|---|
| `ALREADY_VERIFIED` | 400 |
| `CATATAN_REQUIRED` | 400 |

---

## Group 6: Pendaftaran Anggota (10 endpoint — termasuk 3 split)

**Depends:** T-801, T-802, T-803, Group 5 (dokumen), tabel `pendaftaran_anggota`.

**File baru:** `internal/repositories/pendaftaran_repo.go`, `internal/services/pendaftaran_service.go`, `internal/handlers/pendaftaran_handler.go`.

**State machine:**
```
Draft → Submitted → In_Review → Approved
                              → Rejected
                              → Revision → (user edit) → Submitted
```

---

### T-937: POST /pendaftaran-anggota

**Owner:** Dev B | **Est:** 3 jam | **Auth:** Required

**Request:**
```json
{"id_jenis_anggota": 1}
```

**Validasi (KETAT):**
| Rule | Error |
|---|---|
| User punya `id_individu` | `PROFILE_INCOMPLETE` 400 |
| Profil lengkap: nik, tempat_lahir, tanggal_lahir, jenis_kelamin, kota, kecamatan, desa, rt_rw | `PROFILE_INCOMPLETE` 400 |
| Min 1 no telepon | `NO_TELEPON` 400 |
| `id_jenis_anggota` ada & aktif | `JENIS_NOT_FOUND` 404 |
| Belum ada pendaftaran aktif (Draft/Submitted/In_Review/Revision) | `PENDAFTARAN_EXISTS` 409 |
| Dokumen KTP `Diterima` & `status_aktif=TRUE` | `DOKUMEN_KTP_REQUIRED` 400 |
| Dokumen KK `Diterima` & `status_aktif=TRUE` | `DOKUMEN_KK_REQUIRED` 400 |

**Aksi:**
1. Generate `no_pendaftaran` (format `REG-YYYYMMDD-NNNNN` — 5 digit random)
2. INSERT `pendaftaran_anggota` (status='Draft')
3. Audit log

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id_pendaftaran": 1,
    "no_pendaftaran": "REG-20261015-00001",
    "status": "Draft",
    "id_jenis_anggota": 1
  }
}
```

**Error:**
| Code | HTTP |
|---|---|
| `PROFILE_INCOMPLETE` | 400 |
| `NO_TELEPON` | 400 |
| `DOKUMEN_KTP_REQUIRED` | 400 |
| `DOKUMEN_KK_REQUIRED` | 400 |
| `JENIS_NOT_FOUND` | 404 |
| `PENDAFTARAN_EXISTS` | 409 |

---

### T-938: GET /pendaftaran-anggota

**Owner:** Dev B | **Est:** 2 jam | **Auth:** Required

**Rule akses:**
- User biasa → hanya milik sendiri
- Pengurus (`pendaftaran.review`) → semua

**Query:** `?status=Submitted&page=1&limit=20`

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id_pendaftaran": 41,
      "no_pendaftaran": "REG-20261015-00041",
      "nama_pendaftar": "Siti Aminah",
      "email": "siti@example.com",
      "id_jenis_anggota": 1,
      "nama_jenis": "Anggota Penuh",
      "tanggal_submit": "2026-10-17T09:12:00Z",
      "status": "Submitted"
    }
  ],
  "meta": {"page": 1, "limit": 20, "total": 148}
}
```

**Test:**
- [ ] User biasa → hanya milik sendiri
- [ ] Pengurus → semua
- [ ] Filter status works
- [ ] Pagination works

---

### T-939: GET /pendaftaran-anggota/:id

**Owner:** Dev B | **Est:** 2 jam | **Auth:** Required

**Rule akses:** pemilik atau pengurus (`pendaftaran.review`)

**⚠️ PENTING: Endpoint ini TIDAK boleh ubah state. Harus idempoten & cacheable.**

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id_pendaftaran": 41,
    "no_pendaftaran": "REG-20261015-00041",
    "status": "Submitted",
    "id_jenis_anggota": 1,
    "nama_jenis": "Anggota Penuh",
    "nama_pendaftar": "Siti Aminah",
    "email": "siti@example.com",
    "nik": "3201**********12",
    "tempat_lahir": "Bandung",
    "tanggal_lahir": "1995-04-12",
    "jenis_kelamin": "P",
    "kota": "Bandung",
    "kecamatan": "Coblong",
    "desa": "Dago",
    "rt_rw": "003/007",
    "no_telepon": "+62812****1234",
    "tanggal_submit": "2026-10-17T09:12:00Z",
    "tanggal_verifikasi": null,
    "catatan_pengurus": null,
    "diverifikasi_oleh": null,
    "dokumen": [
      {
        "id_dokumen": 88,
        "jenis": "KTP",
        "nama_file": "ktp.pdf",
        "ukuran_byte": 812345,
        "mime_type": "application/pdf",
        "status": "Diterima",
        "url_preview": "https://minio.../signed?expires=1h"
      }
    ]
  }
}
```

**⚠️ Masking:** `nik` & `no_telepon` **wajib di-mask**.

**Test:**
- [ ] Tidak ada perubahan state (bandingkan sebelum/sesudah GET)
- [ ] NIK & phone di-mask
- [ ] User biasa akses milik orang lain → 403
- [ ] Pengurus akses semua → 200

---

### T-940: POST /pendaftaran-anggota/:id/submit

**Owner:** Dev B | **Est:** 1 jam | **Auth:** Required (pemilik)

**Rule:** Hanya pemilik, status harus `Draft` atau `Revision`.

**Aksi:**
1. Validasi semua dokumen wajib `Diterima`
2. UPDATE status → `Submitted` + set `tanggal_submit`
3. Audit log

**Response 200:** `{"success": true, "message": "pendaftaran disubmit"}`

**Error:**
| Code | HTTP |
|---|---|
| `INVALID_STATUS` | 400 |
| `DOKUMEN_INCOMPLETE` | 400 |

---

### 🆕 T-941A: PATCH /pendaftaran-anggota/:id/status (NEW — Split dari T-941)

**Owner:** Dev B | **Est:** 1 jam | **Auth:** `pendaftaran.review`

**Tujuan:** Ubah status ke `In_Review` (dipanggil frontend saat pengurus **membuka** detail formulir). Dipisah dari `GET` agar `GET` idempoten.

**Request:**
```json
{"status": "In_Review"}
```

**Validasi:**
| Rule | Error |
|---|---|
| `status` harus `In_Review` | `INVALID_STATUS` 400 |
| Status saat ini harus `Submitted` | `INVALID_STATUS_TRANSITION` 409 |

**Aksi:**
1. UPDATE `pendaftaran_anggota` set `status='In_Review'`, `diverifikasi_oleh=<pengurus_id>`
2. Audit log

**Response 200:** `{"success": true, "message": "status diubah ke In_Review"}`

**Test:**
- [ ] `Submitted → In_Review` → 200
- [ ] `Draft → In_Review` → 409
- [ ] `In_Review → In_Review` → 409

---

### 🆕 T-941B: POST /pendaftaran-anggota/:id/setujui (NEW — Split dari T-941)

**Owner:** Dev B | **Est:** 3 jam | **Auth:** `pendaftaran.review`

**Tujuan:** Approve pendaftaran → buat `anggota` baru + catat keputusan.

**Request:** Body kosong `{}`.

**Validasi:**
| Rule | Error |
|---|---|
| Status saat ini = `In_Review` | `INVALID_STATUS_TRANSITION` 409 |
| Semua dokumen `Diterima` & `status_aktif=TRUE` | `DOKUMEN_INCOMPLETE` 400 |
| Individu belum jadi anggota di koperasi ini | `ALREADY_MEMBER` 409 |

**Aksi (transaksional):**
```sql
BEGIN;

-- 1. Generate no_anggota
SELECT COALESCE(MAX(CAST(SUBSTRING(no_anggota FROM 3) AS INT)), 0) + 1
FROM anggota WHERE id_koperasi = 1;
-- → A-0002

-- 2. INSERT anggota
INSERT INTO anggota (
    id_koperasi, id_individu, id_jenis_anggota, no_anggota,
    tanggal_masuk, status_keanggotaan
) VALUES (1, <id_individu>, <id_jenis_anggota>, 'A-0002', CURRENT_DATE, 'Aktif')
RETURNING id_anggota;

-- 3. UPDATE pendaftaran
UPDATE pendaftaran_anggota
SET status='Approved', id_anggota=<new_id>,
    tanggal_verifikasi=NOW(), diverifikasi_oleh=<pengurus_id>
WHERE id_pendaftaran=<id>;

COMMIT;
```

**Setelah commit (best-effort):**
1. `KeputusanService.Record()` — entitas='anggota', id_entitas=<new_id>, jenis='approve', dasar='pengurus', status='sementara'
2. Audit log: `APPROVE pendaftaran_anggota`
3. Kirim notifikasi email ke user (kalau `SMTP_HOST` aktif)

**Response 200:**
```json
{
  "success": true,
  "message": "Pendaftaran disetujui",
  "data": {
    "id_anggota": 5,
    "no_anggota": "A-0002",
    "status_ratifikasi": "sementara",
    "catatan": "menunggu ratifikasi Rapat Anggota"
  }
}
```

**Error:**
| Code | HTTP |
|---|---|
| `INVALID_STATUS_TRANSITION` | 409 |
| `DOKUMEN_INCOMPLETE` | 400 |
| `ALREADY_MEMBER` | 409 |

**Test:**
- [ ] Approve sukses → anggota baru dibuat + keputusan tercatat
- [ ] Approve kalau status bukan In_Review → 409
- [ ] Approve kalau dokumen belum lengkap → 400
- [ ] Approve kalau sudah anggota → 409
- [ ] Setelah approve, user bisa login & lihat `/me/anggota`

---

### 🆕 T-941C: POST /pendaftaran-anggota/:id/tolak (NEW — Split dari T-941)

**Owner:** Dev B | **Est:** 1.5 jam | **Auth:** `pendaftaran.review`

**Tujuan:** Reject pendaftaran dengan alasan.

**Request:**
```json
{"alasan": "Berkas KTP tidak terbaca"}
```

**Validasi:**
| Rule | Error |
|---|---|
| `alasan` wajib, min 1 karakter | `MISSING_FIELD` 400 |
| Status saat ini = `In_Review` | `INVALID_STATUS_TRANSITION` 409 |

**Aksi:**
1. UPDATE `pendaftaran_anggota` set `status='Rejected'`, `catatan_pengurus=<alasan>`, `diverifikasi_oleh`, `tanggal_verifikasi=NOW()`
2. Audit log: `APPROVE pendaftaran_anggota` (keterangan = rejected)
3. Kirim notifikasi ke user (opsional)

**Response 200:** `{"success": true, "message": "Pendaftaran ditolak"}`

**Test:**
- [ ] Reject dengan alasan → 200
- [ ] Reject tanpa alasan → 400
- [ ] Reject kalau status bukan In_Review → 409

---

### T-942: DELETE /pendaftaran-anggota/:id

**Owner:** Dev B | **Est:** 1 jam | **Auth:** Required (pemilik)

**Rule:** Hanya pemilik, status ∈ {Draft, Submitted, Revision}.

**Aksi:** DELETE row + cascade hapus dokumen terkait. Audit log.

**Error:** `CANNOT_DELETE` 400 (kalau sudah Approved)

---

### T-943: GET /pendaftaran-anggota/:id/riwayat

**Owner:** Dev B | **Est:** 1 jam | **Auth:** `pendaftaran.review`

**Tujuan:** Audit trail pendaftaran.

**Response 200:** list `audit_log` yang terkait pendaftaran ini.

**Test:**
- [ ] Return semua event (create, submit, review, approve)
- [ ] Urut by timestamp desc

---

## Group 7: Anggota Management (6 endpoint)

**Depends:** T-801, T-802, T-803, Group 6.

**File baru:** `internal/repositories/anggota_repo.go`, `internal/services/anggota_service.go`, `internal/handlers/anggota_handler.go`.

---

### T-944: GET /me/anggota

**Owner:** Dev B | **Est:** 30 menit | **Auth:** Required

**Tujuan:** Status keanggotaan user sendiri.

**Response 200 (sudah anggota):**
```json
{
  "success": true,
  "data": {
    "id_anggota": 1,
    "no_anggota": "A-0001",
    "nama_jenis": "Anggota Penuh",
    "tanggal_masuk": "2026-10-15",
    "status_keanggotaan": "Aktif",
    "status_ratifikasi": "sementara"
  }
}
```

**Response 200 (belum anggota):**
```json
{"success": true, "data": null}
```

---

### T-945: GET /anggota

**Owner:** Dev B | **Est:** 2 jam | **Auth:** `anggota.view.all`

**Query:**
- `?q=budi` — cari nama / no_anggota / NIK
- `?status=Aktif`
- `?id_jenis_anggota=1`
- `?page=1&limit=20`

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id_anggota": 7,
      "no_anggota": "A-0002",
      "nama": "Siti Aminah",
      "nik": "3201**********12",
      "nama_jenis": "Anggota Penuh",
      "nama_unit": "Kantor Pusat",
      "status_keanggotaan": "Aktif",
      "tanggal_masuk": "2026-03-01"
    }
  ],
  "meta": {"page": 1, "limit": 20, "total": 148}
}
```

**⚠️ Perubahan v2:**
- Format flat (`data: []`, bukan `data: {items, ringkasan}`)
- `meta` pagination wajib
- `nik` di-mask
- `nama_unit` boleh null

**Test:**
- [ ] Search `q` works
- [ ] Filter status works
- [ ] Pagination works
- [ ] Anggota `Keluar` tetap muncul

---

### T-946: GET /anggota/:id

**Owner:** Dev B | **Est:** 2 jam | **Auth:** `anggota.view.all`

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id_anggota": 7,
    "id_individu": 22,
    "no_anggota": "A-0002",
    "tanggal_masuk": "2026-03-01",
    "tanggal_keluar": null,
    "status_keanggotaan": "Aktif",
    "id_jenis_anggota": 1,
    "nama_jenis": "Anggota Penuh",
    "id_unit_kerja": 1,
    "nama_unit": "Kantor Pusat",
    "dapat_mengubah": true,
    "status_ratifikasi": "sementara",
    "individu": {
      "nama_depan": "Siti",
      "nama_belakang": "Aminah",
      "nik": "3201**********12",
      "tempat_lahir": "Bandung",
      "tanggal_lahir": "1994-06-12",
      "jenis_kelamin": "P",
      "status_hidup": "Hidup",
      "kota": "Bandung",
      "kecamatan": "Coblong",
      "desa": "Dago",
      "rt_rw": "003/007",
      "no_telepon": ["+62812****1234"]
    },
    "jabatan": [
      {
        "id_jabatan": 2,
        "nama_jabatan": "Sekretaris",
        "periode_mulai": "2026-04-01",
        "periode_selesai": null,
        "no_sk": "12/SK/KSP/2026",
        "tanggal_sk": "2026-03-28",
        "status": "Aktif"
      }
    ],
    "dokumen": [
      {
        "id_dokumen": 88,
        "jenis": "KTP",
        "nama_file": "ktp.pdf",
        "ukuran_byte": 812345,
        "mime_type": "application/pdf",
        "status": "Diterima",
        "url_preview": "https://minio.../signed?expires=1h"
      }
    ]
  }
}
```

**Field baru v2:**
- `dapat_mengubah` — boolean (user punya `anggota.manage`?)
- `dokumen[]` — dokumen dari pendaftaran
- `status_ratifikasi` — dari tabel `keputusan`

**⚠️ Masking:** NIK & phone di-mask.

**Test:**
- [ ] Admin dengan `anggota.manage` → `dapat_mengubah=true`
- [ ] Admin tanpa `anggota.manage` → `dapat_mengubah=false`
- [ ] Masked NIK & phone
- [ ] `jabatan[]` & `dokumen[]` boleh kosong

---

### T-947: PATCH /anggota/:id (EXPAND)

**Owner:** Dev B | **Est:** 2 jam | **Auth:** `anggota.manage`

**Request (partial update, semua opsional):**
```json
{
  "no_anggota": "A-0002",
  "id_jenis_anggota": 2,
  "status_keanggotaan": "Keluar",
  "tanggal_masuk": "2026-03-01",
  "tanggal_keluar": "2026-10-17",
  "id_unit_kerja": null
}
```

**Field boleh diubah:**

| Field | Validasi |
|---|---|
| `no_anggota` | Unik per koperasi |
| `id_jenis_anggota` | Harus ada & aktif |
| `status_keanggotaan` | Enum: Aktif/Tidak Aktif/Calon/Keluar |
| `tanggal_masuk` | Date, <= hari ini |
| `tanggal_keluar` | **Wajib** kalau status='Keluar'; tidak boleh < tanggal_masuk |
| `id_unit_kerja` | Boleh null; harus ada & aktif kalau diisi |

**Aksi:**
1. Update field yang dikirim
2. Kalau `id_jenis_anggota` berubah → `KeputusanService.Record()` jenis='ubah_jenis'
3. **Invalidate permission cache** user ybs (jenis anggota berubah → permission bisa berubah)
4. Audit log (data_lama & data_baru)

**⚠️ Rule:** Kalau `status_keanggotaan` diubah jadi `'Keluar'` via endpoint ini, **sarankan frontend pakai `DELETE /anggota/:id`** (T-948) yang lebih proper (revoke JWT, keputusan tercatat). Atau kalau tetap pakai endpoint ini, tetap lakukan hal yang sama.

**Response 200:** data bentuk T-946 (terbaru)

**Error:**
| Code | HTTP |
|---|---|
| `VALIDATION_ERROR` | 400 |
| `ANGGOTA_NOT_FOUND` | 404 |
| `NO_ANGGOTA_DUPLICATE` | 409 |

**Test:**
- [ ] Update 1 field → field lain tidak berubah
- [ ] Ubah jenis → `keputusan` dibuat
- [ ] Set status='Keluar' tanpa `tanggal_keluar` → 400
- [ ] `no_anggota` duplikat → 409
- [ ] Ubah jenis → permission user berubah (cache invalidated)

---

### T-948: DELETE /anggota/:id

**Owner:** Dev B | **Est:** 1.5 jam | **Auth:** `anggota.keluarkan`

**Tujuan:** Soft delete — keluarkan anggota (menunggu ratifikasi rapat).

**Validasi:**
| Rule | Error |
|---|---|
| Tidak bisa keluarkan kalau masih pegang jabatan aktif | `HAS_ACTIVE_JABATAN` 409 |
| Tidak bisa keluarkan diri sendiri | `CANNOT_REMOVE_SELF` 400 |

**Aksi (transaksional):**
1. UPDATE `anggota` set `status_keanggotaan='Keluar'`, `tanggal_keluar=CURRENT_DATE`
2. INSERT `keputusan` (entitas='anggota', jenis='keluarkan', dasar='pengurus', status='sementara', catatan='menunggu ratifikasi rapat')
3. **Revoke semua JWT** user ini (Redis)
4. **Invalidate permission cache**
5. Audit log

**Response 200:**
```json
{"success": true, "message": "anggota dikeluarkan, menunggu ratifikasi rapat"}
```

**Error:**
| Code | HTTP |
|---|---|
| `CANNOT_REMOVE_SELF` | 400 |
| `HAS_ACTIVE_JABATAN` | 409 |

**Test:**
- [ ] Keluarkan anggota tanpa jabatan → 200
- [ ] Keluarkan anggota dengan jabatan aktif → 409
- [ ] Keluarkan diri sendiri → 400
- [ ] Setelah keluar, JWT user invalid
- [ ] `keputusan` tercatat

---

### T-949: GET /anggota/:id/riwayat

**Owner:** Dev B | **Est:** 30 menit | **Auth:** `anggota.view.all`

**Tujuan:** Audit trail anggota.

**Response 200:** list `audit_log` terkait anggota ini + `keputusan` terkait.

**Test:**
- [ ] Return event create, update, approve, jabatan assign, dll
- [ ] Urut by timestamp desc

---

## Group 8: Pengelola (5 endpoint)

**Depends:** T-801, T-802, T-803, tabel `pengelola`.

**File baru:** `internal/repositories/pengelola_repo.go`, `internal/services/pengelola_service.go`, `internal/handlers/pengelola_handler.go`.

---

### T-950: GET /pengelola

**Owner:** Dev B | **Est:** 1 jam | **Auth:** `pengelola.view.all`

**Query:** `?status=Aktif&id_unit_kerja=1&page=1&limit=20`

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id_karyawan": 1,
      "nip": "K-0001",
      "nama": "Andi Wijaya",
      "posisi_fungsional": "Staf Keuangan",
      "nama_unit": "Kantor Pusat",
      "status": "Aktif",
      "tanggal_masuk_kerja": "2026-01-01"
    }
  ],
  "meta": {"page": 1, "limit": 20, "total": 15}
}
```

---

### T-951: GET /pengelola/:id

**Owner:** Dev B | **Est:** 30 menit | **Auth:** `pengelola.view.all`

**Response 200:** detail + individu + posisi.

**Error:** `NOT_FOUND` 404

---

### T-952: POST /pengelola

**Owner:** Dev B | **Est:** 2 jam | **Auth:** `pengelola.manage`

**Request:**
```json
{
  "id_individu": 3,
  "nip": "K-0001",
  "posisi_fungsional": "Staf Keuangan",
  "id_unit_kerja": 1,
  "tanggal_masuk_kerja": "2026-10-15"
}
```

**Validasi:**
- `id_individu` ada
- Belum jadi pengelola di koperasi ini (UNIQUE `id_individu, id_koperasi`)
- `nip` unik per koperasi
- `id_unit_kerja` (kalau diisi) ada & aktif

**Aksi:**
1. INSERT `pengelola` (status='Aktif')
2. INSERT `keputusan` (entitas='pengelola', jenis='angkat', dasar='pengurus', status='sementara')
3. Audit log

**Response 201**

**Error:**
| Code | HTTP |
|---|---|
| `INDIVIDU_NOT_FOUND` | 404 |
| `PENGELOLA_EXISTS` | 409 |
| `NIP_DUPLICATE` | 409 |
| `UNIT_NOT_FOUND` | 404 |

---

### T-953: PATCH /pengelola/:id

**Owner:** Dev B | **Est:** 1 jam | **Auth:** `pengelola.manage`

**Request (partial):**
```json
{"posisi_fungsional": "Supervisor", "id_unit_kerja": 2, "status": "Cuti"}
```

**Aksi:** UPDATE + audit.

**Response 200**

---

### T-954: DELETE /pengelola/:id

**Owner:** Dev B | **Est:** 1 jam | **Auth:** `pengelola.manage`

**Aksi (soft delete):**
1. UPDATE `pengelola` set `status='Resign'`, `tanggal_keluar_kerja=CURRENT_DATE`
2. DELETE semua `hak_akses_pengelola` untuk pengelola ini
3. INSERT `keputusan` (entitas='pengelola', jenis='berhentikan', dasar='pengurus', status='sementara')
4. **Revoke JWT** user ini (kalau dia bukan anggota aktif)
5. Audit log

**Response 200**

---

# 📦 FASE 10 — Integration (Both)

**Depends:** Fase 9A + 9B selesai.

**Total:** 3 endpoint + 1 test end-to-end, ~2 hari.

---

## T-955: GET /hak-akses/pengelola

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `hak_akses.view`

**Query:** `?id_karyawan=5`

**Response 200:** list mapping pengelola → permission.

**Depends:** T-952 (pengelola ada).

---

## T-956: POST /hak-akses/pengelola

**Owner:** Dev A | **Est:** 1 jam | **Auth:** `hak_akses.manage`

**Request:**
```json
{"id_karyawan": 5, "kode_permission": "dokumen.verify"}
```

**Aksi:** INSERT `hak_akses_pengelola` + invalidate cache + audit.

**Error:** `PENGELOLA_NOT_FOUND` 404, `ALREADY_ASSIGNED` 409

---

## T-957: DELETE /hak-akses/pengelola/:id_karyawan/:kode_permission

**Owner:** Dev A | **Est:** 30 menit | **Auth:** `hak_akses.manage`

**Aksi:** DELETE + invalidate cache + audit.

---

## T-958: End-to-End Test

**Owner:** Both | **Est:** 1 hari

### Skenario Lengkap

1. Register user baru (email) → `POST /auth/register`
2. Verify email → klik link di email (atau `POST /auth/verify-email`)
3. Login → dapat JWT
4. Isi profil lengkap → `POST /me/individu` (dengan no_telepon)
5. Upload KTP → `POST /dokumen/upload` (jenis=KTP)
6. Upload KK → `POST /dokumen/upload` (jenis=KK)
7. Admin login, verify dokumen → `POST /dokumen/:id/verify` (x2)
8. User ajukan pendaftaran → `POST /pendaftaran-anggota`
9. User submit → `POST /pendaftaran-anggota/:id/submit`
10. Admin buka detail → `PATCH /pendaftaran-anggota/:id/status` (In_Review)
11. Admin approve → `POST /pendaftaran-anggota/:id/setujui`
12. User cek `GET /me/anggota` → status='Aktif', ratifikasi='sementara'
13. Admin angkat user jadi Bendahara → `POST /jabatan-anggota`
14. User login ulang → `GET /me` → `jabatan` berisi Bendahara, `permissions` sesuai

### Acceptance Checklist

- [ ] Semua step return 200/201
- [ ] `audit_log` punya entry untuk setiap aksi (minimal 15 entries)
- [ ] `keputusan` punya entry untuk:
  - Approve pendaftaran (1 baris)
  - Angkat jabatan (1 baris)
- [ ] `GET /me` return field baru: `nama`, `is_pengurus`, `jabatan[]`, `permissions[]`
- [ ] `GET /anggota` return `meta` pagination
- [ ] `GET /anggota/:id` return `dapat_mengubah`, `dokumen[]`, masked NIK
- [ ] `GET /pendaftaran-anggota/:id` return data pribadi masked + dokumen
- [ ] NIK & phone di-mask di semua response yang menampilkan
- [ ] Setelah approve, `anggota` baru punya `no_anggota` valid (A-XXXX)
- [ ] Setelah angkat jabatan, permission user berubah (cache invalidated)

---

# 📊 Ringkasan Beban Kerja

| Fase | Owner | Endpoints | Estimasi |
|---|---|---|---|
| **Fase 8** | Dev A | 4 (+3 modify) | 2.5 hari |
| Fase 9A — Jabatan | Dev A | 10 | 3 hari |
| Fase 9A — Jenis Anggota + Unit | Dev A | 9 | 2.5 hari |
| Fase 9A — Hak Akses | Dev A | 7 | 2 hari |
| Fase 9A — Admin & Audit | Dev A | 6 | 1.5 hari |
| **Dev A Total** | | **36** | **~11.5 hari** |
| Fase 9B — Dokumen | Dev B | 5 | 3 hari |
| Fase 9B — Pendaftaran | Dev B | 10 | 5 hari |
| Fase 9B — Anggota | Dev B | 6 | 2.5 hari |
| Fase 9B — Pengelola | Dev B | 5 | 1.5 hari |
| **Dev B Total** | | **26** | **~12 hari** |
| **Fase 10** | Both | 3 + 1 test | 2 hari |
| **Grand Total** | | **65** | **~2 minggu (parallel)** |

**Catatan:** Total endpoint termasuk test end-to-end (T-958). Endpoint fungsional = **64**.

---

# 🎯 Coordination Rules

1. **Dev A blocking** — Fase 8 (T-801, T-802, T-803) selesai dulu sebelum Dev B mulai.

2. **Tidak boleh cross-edit file:**
   - **Dev A:** `handlers/{auth,user,koperasi,jabatan,jenis_anggota,hak_akses,audit,admin_user,unit_kerja}_handler.go`
   - **Dev B:** `handlers/{dokumen,pendaftaran,anggota,pengelola}_handler.go`
   - **Shared:** `services/{audit,keputusan}_service.go` (Dev A buat, keduanya pakai), `repositories/{user,individu,token}_repo.go`

3. **Response format** — semua pakai `pkg/response`.

4. **Audit log** — wajib via `AuditService.Log()`, jangan manual.

5. **Keputusan log** — wajib via `KeputusanService.Record()` untuk aksi organisasi (lihat T-803).

6. **Masking** — NIK & phone di response yang menampilkan data pribadi (lihat helper di Konvensi Global).

7. **Cache invalidation** — wajib panggil `PermissionService.InvalidateCache(idUser)` setelah:
   - Angkat/copot jabatan
   - Ubah jenis anggota
   - Assign/cabut permission (jabatan/jenis/pengelola/user)
   - Keluarkan anggota
   - Berhentikan pengelola

8. **Test cases** — minimal 3 per ticket (happy path, error 1, error 2).

9. **Daily sync** — 15 menit pagi untuk cek progress & blocker.

10. **Code review** — setiap PR minimal 1 reviewer (Dev A ↔ Dev B).

---

# 📋 Pertanyaan untuk BA (Paralel, non-blocking)

Kirim sambil Dev A & B mulai kerja:

1. **Path prefix** — BA pakai `/koperasi/:idKoperasi/...`. Kita single koperasi → `/anggota`, `/pendaftaran-anggota`, dll. **OK atau perlu alias?** (Kalau perlu alias, tambah ~15 menit per endpoint.)

2. **Endpoint user-facing** (register → isi profil → upload KTP → ajukan pendaftaran) — apakah sudah cover di dokumen BA lain, atau ini sudah cukup dari dokumen kita?

3. **Syarat pendaftaran statis** — kapan-kapan pengurus mau ubah syarat (misal tambah "Surat Keterangan Kerja")? Kalau iya, harus deploy ulang frontend? Atau ke depan mau dinamis (tabel `syarat_dokumen`)?

**Jawaban tidak block implementation.** Asumsi saat ini:
- No prefix URL
- Endpoint user-facing sudah ada di API kita
- Syarat pendaftaran statis (KTP wajib, tidak ada syarat dinamis)

---

# 📄 Versi Dokumen

| Versi | Tanggal | Perubahan |
|---|---|---|
| 1.0 | 2026-10-14 | Dokumen awal, 61 endpoint |
| 2.0 | 2026-10-27 | **Revisi BA:** T-806 enhanced, T-911A baru (unit-kerja read-only), T-938/939/945/946/947 revisi format + masking, T-941 dipisah jadi T-941A/B/C. **65 endpoint.** |
