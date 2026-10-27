
# 🎫 BAGIAN 2: Tickets untuk 2 Developer

**Total endpoint:** 54 (setelah exclude 9 yang sudah done + 15 yang ditunda)

| Dev | Fokus | Endpoints | Est |
|---|---|---|---|
| **Dev A** | Struktur & Akses | 31 | ~10 hari |
| **Dev B** | Person Lifecycle | 23 | ~9 hari |

**Fase:** Fase 8 → (Fase 9A ∥ Fase 9B) → Fase 10

---

## 📦 FASE 8 — Foundation (Dev A, BLOCKING)

**⚠️ Fase ini HARUS selesai sebelum Dev B bisa mulai.** Dev A kerjakan duluan (~2 hari).

### T-801: Permission Middleware
**Owner:** Dev A | **Est:** 4 jam | **Depends:** tabel `permission`, `hak_akses_*`

**File baru:** `internal/middleware/permission.go`

```go
// Fungsi: PermissionMiddleware(rdb, userRepo, kodePermission string) fiber.Handler
// Cek: user yang login (dari auth middleware) punya permission `kodePermission`?
// Kalau tidak → 403
```

**Cara cek permission (gabungan 4 jalur):**
1. Via jabatan aktif → `hak_akses_jabatan`
2. Via jenis anggota → `jenis_anggota_permission`
3. Via pengelola → `hak_akses_pengelola`
4. Via exception → `hak_user_istimewa` (dengan filter tanggal)

**Query:**
```sql
SELECT EXISTS (
    -- Jalur 1: jabatan
    SELECT 1 FROM jabatan_anggota ja
    JOIN anggota a ON a.id_anggota = ja.id_anggota
    JOIN users u ON u.id_individu = a.id_individu
    JOIN hak_akses_jabatan haj ON haj.id_jabatan = ja.id_jabatan
    WHERE u.id_user = $1
      AND haj.kode_permission = $2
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

**Test:**
- [ ] Admin (Ketua) bisa akses endpoint dengan `struktural.manage` → 200
- [ ] Anggota biasa akses endpoint dengan `struktural.manage` → 403
- [ ] Tanpa auth → 401

---

### T-802: Audit Log Helper
**Owner:** Dev A | **Est:** 3 jam | **Depends:** tabel `audit_log`

**File baru:** `internal/services/audit_service.go`

```go
type AuditLogInput struct {
    UserID    *int
    Aksi      string      // CREATE, UPDATE, DELETE, LOGIN, LOGOUT, APPROVE, GRANT, REVOKE
    Entitas   string      // nama tabel
    IDEntitas string
    DataLama  any         // JSON
    DataBaru  any         // JSON
    IP        string
    UserAgent string
    Status    string      // 'Sukses' atau 'Gagal'
    Keterangan string
}

func (s *AuditService) Log(ctx context.Context, in AuditLogInput) error
```

**Wajib dipanggil untuk aksi:**
- Register, login, logout
- Semua CREATE/UPDATE/DELETE pada tabel master
- Approve/reject pendaftaran
- Assign/cabut jabatan
- Assign/cabut hak akses
- Upload/verify dokumen

**Test:**
- [ ] Login tercatat di `audit_log`
- [ ] Update profil tercatat dengan `data_lama` & `data_baru`

---

### T-803: Keputusan Helper
**Owner:** Dev A | **Est:** 2 jam | **Depends:** tabel `keputusan`

**File baru:** `internal/services/keputusan_service.go`

```go
type KeputusanInput struct {
    Entitas    string    // 'anggota', 'jabatan_anggota', 'pendaftaran_anggota'
    IDEntitas  int
    Jenis      string    // 'angkat', 'copot', 'approve', 'keluarkan', 'ubah_jenis'
    Dasar      string    // 'bootstrap', 'pengurus', 'rapat'
    IDPengurus *int
    IDRapat    *int      // NULL dulu (modul rapat belum ada)
    Status     string    // 'sementara', 'ratified', 'rejected'
    Catatan    string
}

func (s *KeputusanService) Record(ctx context.Context, in KeputusanInput) error
```

**Wajib dipanggil untuk:**
- Approve pendaftaran anggota
- Angkat jabatan anggota
- Copot jabatan anggota
- Keluarkan anggota
- Ubah jenis anggota

**Test:**
- [ ] Approve pendaftaran → 1 baris `keputusan` dengan `status='sementara'`

---

### T-804: GET /koperasi (Public)
**Owner:** Dev A | **Est:** 1 jam | **Depends:** tabel `koperasi`, seed data

**Endpoint:** `GET /api/koperasi` — **Public** (tanpa auth)

**Request:** Tidak ada.

**Response 200:**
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

**⚠️ Jangan return:** `npwp`, `nomor_rekening`, `nama_bank` (sensitif).

**Errors:**
| Code | HTTP | When |
|---|---|---|
| `KOPERASI_NOT_FOUND` | 404 | Tabel kosong |
| `INTERNAL_ERROR` | 500 | DB error |

**Test:**
- [ ] GET tanpa auth → 200
- [ ] Field sensitif tidak muncul

---

### T-805: POST /me/change-password
**Owner:** Dev A | **Est:** 2 jam | **Depends:** endpoint auth (done)

**Endpoint:** `POST /api/me/change-password` — **Auth required**

**Request:**
```json
{
  "old_password": "rahasia123",
  "new_password": "baru12345"
}
```
| Field | Type | Req | Validasi |
|---|---|---|---|
| `old_password` | string | ✅ | Minimal 1 |
| `new_password` | string | ✅ | Minimal 8, beda dari old |

**Response 200:**
```json
{"success": true, "message": "password berhasil diubah, silakan login ulang"}
```

**⚠️ Setelah ubah password:** semua JWT user ini di-revoke (blacklist semua `active_jti` & `refresh_jti`).

**Errors:**
| Code | HTTP | When |
|---|---|---|
| `MISSING_FIELD` | 400 | Field kosong |
| `WEAK_PASSWORD` | 400 | new < 8 |
| `SAME_PASSWORD` | 400 | new == old |
| `INVALID_OLD_PASSWORD` | 401 | old salah |
| `UNAUTHORIZED` | 401 | No token |

**Test:**
- [ ] Ubah password → 200, login lama 401
- [ ] Old password salah → 401
- [ ] Setelah ubah, semua token lama invalid

---

### T-806: Add `Permission` ke JWT Response (Modify Existing)
**Owner:** Dev A | **Est:** 2 jam | **Depends:** T-801

**Ubah endpoint `POST /auth/login` dan `GET /me`:** tambah field `permissions` di response.

**Response baru `GET /me`:**
```json
{
  "success": true,
  "data": {
    "id_user": 1,
    "email": "admin@koperasi.local",
    "status": "Aktif",
    "email_terverifikasi": true,
    "permissions": [
      "user.view.all",
      "user.manage",
      "jenis_anggota.manage",
      "..."
    ],
    "jabatan": [
      {"id_jabatan": 1, "nama_jabatan": "Ketua", "periode_mulai": "2026-01-01", "periode_selesai": "2028-12-31"}
    ]
  }
}
```

**Query permission:** Sama seperti T-801 tapi return semua (bukan EXISTS).

**Test:**
- [ ] Admin login → `permissions` = 16 codes
- [ ] Anggota biasa login → `permissions` = []

---

## 📦 FASE 9A — Dev A (Parallel dengan 9B)

### Group 1: Jabatan & Struktural (10 endpoint, ~3 hari)

**Depends:** T-801, T-802, T-803, tabel `jabatan`, `struktural`, `jabatan_anggota`, `anggota`

---

#### T-901: GET /jabatan
**Public** — katalog jabatan (read-only)

**Response 200:**
```json
{
  "success": true,
  "data": [
    {"id_jabatan": 1, "nama_jabatan": "Ketua", "tingkat": 1, "deskripsi": null}
  ]
}
```

---

#### T-902: GET /struktural
**Public** — jabatan yang diaktifkan

**Response 200:**
```json
{
  "success": true,
  "data": [
    {"id_jabatan": 1, "nama_jabatan": "Ketua", "urutan": 1, "status": "Aktif"}
  ]
}
```

---

#### T-903: POST /struktural
**Auth + `struktural.manage`**

**Request:** `{"id_jabatan": 6, "urutan": 6}`
- `id_jabatan` harus ada di `jabatan`
- Belum ada di `struktural`

**Response 201:** data struktural baru
**Errors:** `JABATAN_NOT_FOUND` 404, `STRUKTURAL_EXISTS` 409

---

#### T-904: PATCH /struktural/:id_jabatan
**Auth + `struktural.manage`**

**Request:** `{"urutan": 3, "status": "Nonaktif"}`
**Response 200:** data updated
**Errors:** `STRUKTURAL_NOT_FOUND` 404

**Rule:** Nonaktifkan struktural **tidak boleh** kalau masih ada `jabatan_anggota` aktif dengan jabatan itu → return `HAS_ACTIVE_MEMBERS` 409.

---

#### T-905: DELETE /struktural/:id_jabatan
**Auth + `struktural.manage`**

**Rule:** Sama — tolak kalau masih ada pemegang aktif.
**Response 200:** `{"success": true, "message": "..."}`

---

#### T-906: GET /jabatan-anggota
**Public** — list semua jabatan yang sedang/sudah dijabat

**Query params:**
- `?status=Aktif` (opsional): Aktif/Selesai/Dibatalkan
- `?id_jabatan=1` (opsional)
- `?id_koperasi=1` (default: 1 — single koperasi)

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
  ]
}
```

`status_ratifikasi` diambil dari tabel `keputusan` (join by entitas='jabatan_anggota').

---

#### T-907: GET /jabatan-anggota/:id_anggota/:id_jabatan
**Public** — detail 1 pemegang jabatan

**Response 200:** sama seperti di atas tapi single.
**Errors:** `NOT_FOUND` 404

---

#### T-908: POST /jabatan-anggota
**Auth + `jabatan_anggota.assign`** ⚠️ Butuh `struktural` aktif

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

**Validasi:**
| Rule | Error |
|---|---|
| `id_anggota` ada & `status_keanggotaan='Aktif'` | `ANGGOTA_NOT_ACTIVE` 400 |
| `id_jabatan` aktif di `struktural` | `STRUKTURAL_NOT_ACTIVE` 400 |
| Anggota belum menjabat posisi yang sama | `JABATAN_ALREADY_HELD` 409 |
| `periode_mulai <= periode_selesai` | `INVALID_PERIODE` 400 |
| Ketua/Pengawas: minimal 1 pemegang aktif | (boleh multiple untuk Pengawas) |

**Aksi:**
1. INSERT `jabatan_anggota` (status='Aktif')
2. INSERT `keputusan` (entitas='jabatan_anggota', jenis='angkat', dasar='pengurus', status='sementara')
3. Log ke `audit_log`

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id_anggota": 2,
    "id_jabatan": 2,
    "status": "Aktif",
    "status_ratifikasi": "sementara",
    "catatan": "menunggu ratifikasi Rapat Anggota"
  }
}
```

---

#### T-909: PATCH /jabatan-anggota/:id_anggota/:id_jabatan
**Auth + `jabatan_anggota.assign`**

**Request:** `{"periode_selesai": "2030-12-31", "status": "Selesai"}`

**Rule:**
- Bisa ubah periode/status
- Kalau status='Selesai' atau 'Dibatalkan', catat ke `keputusan`

**Response 200**

---

#### T-910: DELETE /jabatan-anggota/:id_anggota/:id_jabatan
**Auth + `jabatan_anggota.assign`** — Soft delete (status='Dibatalkan')

**Aksi:**
1. UPDATE `jabatan_anggota` set `status='Dibatalkan'`, `periode_selesai=CURRENT_DATE`
2. INSERT `keputusan` (jenis='copot', status='sementara')
3. Log audit

**Response 200:** `{"success": true, "message": "jabatan dicopot, menunggu ratifikasi rapat"}`

---

### Group 2: Jenis Anggota (8 endpoint, ~2 hari)

**Depends:** T-801, T-802, tabel `jenis_anggota`, `jenis_anggota_permission`

---

#### T-911: GET /jenis-anggota
**Public** — list jenis anggota aktif

**Response 200:**
```json
{
  "success": true,
  "data": [
    {"id_jenis_anggota": 1, "nama_jenis": "Anggota Penuh", "urutan": 1, "status": "Aktif"}
  ]
}
```

---

#### T-912: GET /jenis-anggota/:id
**Public**

**Response 200:** detail + jumlah anggota dengan jenis ini
```json
{
  "success": true,
  "data": {
    "id_jenis_anggota": 1,
    "nama_jenis": "Anggota Penuh",
    "jumlah_anggota": 5
  }
}
```

---

#### T-913: POST /jenis-anggota
**Auth + `jenis_anggota.manage`**

**Request:** `{"nama_jenis": "Anggota Kehormatan", "urutan": 4, "deskripsi": "..."}`
**Validasi:** nama_jenis unik per koperasi
**Response 201**
**Errors:** `JENIS_EXISTS` 409, `MISSING_FIELD` 400

---

#### T-914: PATCH /jenis-anggota/:id
**Auth + `jenis_anggota.manage`**

**Request:** `{"nama_jenis": "...", "urutan": 3, "status": "Nonaktif"}` (semua opsional)
**Rule:** Nonaktifkan jenis → hanya bisa kalau tidak ada anggota aktif dengan jenis ini
**Errors:** `HAS_ACTIVE_ANGGOTA` 409

---

#### T-915: DELETE /jenis-anggota/:id
**Auth + `jenis_anggota.manage`** — Soft delete (status='Nonaktif')

**Rule:** Sama seperti T-914

---

#### T-916: GET /jenis-anggota/:id/permissions
**Auth + `hak_akses.view`**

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

#### T-917: POST /jenis-anggota/:id/permissions
**Auth + `jenis_anggota.manage`**

**Request:** `{"kode_permission": "pendaftaran.review"}`
**Validasi:** permission harus ada di tabel `permission`
**Aksi:** INSERT `jenis_anggota_permission` + audit log
**Errors:** `PERMISSION_NOT_FOUND` 404, `ALREADY_ASSIGNED` 409

---

#### T-918: DELETE /jenis-anggota/:id/permissions/:kode_permission
**Auth + `jenis_anggota.manage`**
**Aksi:** DELETE dari `jenis_anggota_permission` + audit
**Errors:** `NOT_ASSIGNED` 404

---

### Group 3: Hak Akses (7 endpoint, ~2 hari)

**Depends:** T-801, Group 1 (jabatan), Group 2 (jenis anggota)

---

#### T-919: GET /permissions
**Auth + `hak_akses.view`** — list katalog permission

**Response 200:** list semua permission

---

#### T-920: GET /hak-akses/jabatan
**Auth + `hak_akses.view`**

**Query:** `?id_jabatan=1`

**Response 200:** list mapping jabatan → permission

---

#### T-921: POST /hak-akses/jabatan
**Auth + `hak_akses.manage`**

**Request:** `{"id_jabatan": 2, "kode_permission": "anggota.view.all"}`

**Aksi:**
1. Cek `struktural` aktif untuk (id_koperasi, id_jabatan)
2. INSERT `hak_akses_jabatan` (id_unit_kerja=NULL)
3. Audit log

**Errors:** `STRUKTURAL_NOT_ACTIVE` 400, `ALREADY_ASSIGNED` 409

---

#### T-922: DELETE /hak-akses/jabatan/:id_jabatan/:kode_permission
**Auth + `hak_akses.manage`**
**Aksi:** DELETE + audit

---

#### T-923: GET /hak-user-istimewa
**Auth + `hak_akses.view`**

**Query:** `?id_user=5` (opsional)

**Response 200:** list exception grants

---

#### T-924: POST /hak-user-istimewa
**Auth + `hak_akses.manage`**

**Request:**
```json
{
  "id_user": 5,
  "kode_permission": "pendaftaran.review",
  "tanggal_mulai": "2026-10-15",
  "tanggal_selesai": "2026-10-20",
  "jenis": "delegasi",
  "alasan": "Ketua cuti, Sekretaris delegasi"
}
```

**Validasi:**
- `id_user` ada & aktif
- `kode_permission` ada
- `tanggal_selesai >= tanggal_mulai` atau NULL (permanen untuk `jenis='system'`)
- `jenis` ∈ {delegasi, override, exception, system}

**Aksi:** INSERT + audit

**Errors:** `USER_NOT_FOUND` 404, `INVALID_DATES` 400

---

#### T-925: DELETE /hak-user-istimewa/:id_hak
**Auth + `hak_akses.manage`** — Soft delete (status='Dicabut')

---

### Group 4: Admin & Audit (6 endpoint, ~1.5 hari)

---

#### T-926: GET /users
**Auth + `user.view.all`**

**Query:** `?status=Aktif&search=budi`

**Response 200:** list user dengan pagination
```json
{
  "success": true,
  "data": {
    "items": [{"id_user": 1, "email": "...", "status": "Aktif", "nama_lengkap": "..."}],
    "total": 20,
    "page": 1,
    "limit": 20
  }
}
```

**Default:** `page=1`, `limit=20`, max `limit=100`

---

#### T-927: GET /users/:id
**Auth + `user.view.all`**

**Response 200:** detail user + individu + jabatan + roles

---

#### T-928: PATCH /users/:id
**Auth + `user.manage`**

**Request:** `{"status": "Locked"}` (hanya status)
**Validasi:** status ∈ {Aktif, Nonaktif, Locked, Pending}

**Rule:**
- Tidak bisa ubah status self
- Kalau status jadi 'Nonaktif' → revoke semua JWT user

**Response 200**
**Errors:** `CANNOT_MODIFY_SELF` 400

---

#### T-929: PATCH /koperasi
**Auth + `koperasi.update`**

**Request (semua opsional):**
```json
{
  "nama_koperasi": "...",
  "alamat": "...",
  "nomor_telpon": "...",
  "email": "..."
}
```

**Rule:** Field sensitif (`npwp`, `no_badan_hukum`, `nomor_rekening`) **tidak bisa diubah** via endpoint ini (butuh proses lain).

**Response 200**

---

#### T-930: GET /audit-log
**Auth + `audit_log.view`**

**Query:** `?id_user=1&entitas=anggota&tanggal_dari=2026-10-01&tanggal_sampai=2026-10-15&page=1&limit=50`

**Response 200:** paginated list

---

#### T-931: GET /audit-log/:id
**Auth + `audit_log.view`**

**Response 200:** detail 1 log dengan `data_lama` & `data_baru`

---

## 📦 FASE 9B — Dev B (Parallel dengan 9A)

### Group 5: Dokumen Upload (5 endpoint, ~3 hari)

**Depends:** T-801, T-802, tabel `dokumen`, MinIO client

**Setup MinIO client:**
- Package: `internal/storage/minio.go`
- Bucket: `koperasi-docs`
- Folder: `dokumen/<id_individu>/<tahun>/<bulan>/`

---

#### T-932: POST /dokumen/upload
**Auth required** (semua user login)

**Request:** `multipart/form-data`
| Field | Type | Req | Validasi |
|---|---|---|---|
| `file` | binary | ✅ | Max 5MB; format: jpg, jpeg, png, pdf |
| `jenis` | string | ✅ | KTP, KK, Pas_Foto, Surat_Kerja, Slip_Gaji, NPWP, Lainnya |
| `tujuan` | string | ✅ | pendaftaran, akses_layanan, profil |
| `id_pendaftaran` | int | ❌ | Wajib kalau `tujuan='pendaftaran'` |

**Aksi:**
1. User harus punya `id_individu` (sudah isi profil)
2. Upload ke MinIO → dapat `path_minio`
3. Hitung `hash_file` (SHA-256)
4. INSERT `dokumen` (status='Pending', status_aktif=TRUE)
5. Audit log

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id_dokumen": 1,
    "jenis": "KTP",
    "status": "Pending",
    "url_preview": "https://minio.../dokumen/...?X-Amz-Signature=..."  // signed URL, expired 1 jam
  }
}
```

**Errors:**
| Code | HTTP | When |
|---|---|---|
| `PROFILE_INCOMPLETE` | 400 | User belum punya `id_individu` |
| `FILE_TOO_LARGE` | 400 | > 5MB |
| `INVALID_FORMAT` | 400 | bukan jpg/jpeg/png/pdf |
| `MAX_DOKUMEN_EXCEEDED` | 409 | sudah 5 dokumen aktif per individu |
| `PENDAFTARAN_NOT_FOUND` | 404 | `id_pendaftaran` tidak ada / bukan milik user |

**Rule tambahan:**
- 1 individu max 5 dokumen `status_aktif=TRUE` (bisa hapus dulu)
- Kalau ada dokumen dengan `jenis` sama + `status_aktif=TRUE`, upload baru otomatis set yang lama `status_aktif=FALSE`

---

#### T-933: GET /dokumen/:id
**Auth required** — hanya pemilik atau pengurus dengan `dokumen.verify`

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id_dokumen": 1,
    "jenis": "KTP",
    "status": "Diterima",
    "status_aktif": true,
    "url_preview": "https://...", // signed URL 1 jam
    "catatan_verifikasi": null,
    "tanggal_verifikasi": "2026-10-15T10:00:00Z"
  }
}
```

**Errors:** `NOT_FOUND` 404, `FORBIDDEN` 403 (bukan pemilik & bukan pengurus)

---

#### T-934: DELETE /dokumen/:id
**Auth required** — hanya pemilik, hanya kalau `status='Pending'`

**Rule:** Kalau status sudah `Diterima`/`Ditolak`, tidak bisa hapus (harus upload baru)

**Aksi:** Delete file di MinIO + DELETE row
**Response 200**

**Errors:** `CANNOT_DELETE_VERIFIED` 400, `FORBIDDEN` 403

---

#### T-935: GET /dokumen
**Auth required** — list dokumen milik sendiri

**Query:** `?jenis=KTP&status_aktif=true`

**Response 200:** list dokumen milik user (dengan signed URL)

---

#### T-936: POST /dokumen/:id/verify
**Auth + `dokumen.verify`**

**Request:** `{"status": "Diterima", "catatan": "..."}`
- `status` ∈ {Diterima, Ditolak}
- `catatan` **wajib** kalau `status='Ditolak'`

**Aksi:**
1. UPDATE `dokumen` (status, catatan, diverifikasi_oleh, tanggal_verifikasi)
2. Audit log

**Response 200**

**Errors:** `ALREADY_VERIFIED` 400, `CATATAN_REQUIRED` 400

---

### Group 6: Pendaftaran Anggota (7 endpoint, ~3 hari)

**Depends:** T-801, T-802, T-803, Group 5 (dokumen), tabel `pendaftaran_anggota`

**State machine:**
```
Draft → Submitted → In_Review → Approved
                              → Rejected
                              → Revision → (user edit) → Submitted
```

---

#### T-937: POST /pendaftaran-anggota
**Auth required**

**Request:**
```json
{
  "id_jenis_anggota": 1
}
```

**Validasi (KETAT):**
| Rule | Error |
|---|---|
| User sudah punya `id_individu` | `PROFILE_INCOMPLETE` 400 |
| Profil lengkap: nik, tempat_lahir, tanggal_lahir, jenis_kelamin, kota, kecamatan, desa, rt_rw semua terisi | `PROFILE_INCOMPLETE` 400 |
| Minimal 1 no telepon | `NO_TELEPON` 400 |
| `id_jenis_anggota` ada & aktif | `JENIS_NOT_FOUND` 404 |
| Belum ada pendaftaran aktif (status ∈ {Draft, Submitted, In_Review, Revision}) untuk user ini | `PENDAFTARAN_EXISTS` 409 |
| Sudah punya dokumen KTP `status='Diterima'` & `status_aktif=TRUE` | `DOKUMEN_KTP_REQUIRED` 400 |
| Sudah punya dokumen KK `status='Diterima'` & `status_aktif=TRUE` | `DOKUMEN_KK_REQUIRED` 400 |

**Aksi:**
1. Generate `no_pendaftaran` (format: `REG-<YYYYMMDD>-<5digit random>`)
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

---

#### T-938: GET /pendaftaran-anggota
**Auth required**

**Rule:**
- **User biasa:** hanya lihat milik sendiri
- **Pengurus (`pendaftaran.review`):** lihat semua

**Query:** `?status=Submitted&page=1&limit=20`

**Response 200:** paginated list

---

#### T-939: GET /pendaftaran-anggota/:id
**Auth required**

**Rule:** pemilik atau pengurus

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id_pendaftaran": 1,
    "no_pendaftaran": "REG-...",
    "status": "Submitted",
    "id_jenis_anggota": 1,
    "nama_jenis": "Anggota Penuh",
    "tanggal_submit": "2026-10-15T10:00:00Z",
    "catatan_pengurus": null,
    "dokumen": [
      {"id_dokumen": 1, "jenis": "KTP", "status": "Diterima", "url_preview": "..."}
    ]
  }
}
```

---

#### T-940: POST /pendaftaran-anggota/:id/submit
**Auth required** — pemilik, status='Draft' atau 'Revision'

**Aksi:**
1. Validasi dokumen wajib sudah lengkap (KTP & KK `Diterima`)
2. UPDATE status → 'Submitted', set `tanggal_submit`
3. Audit log

**Response 200**

**Errors:** `INVALID_STATUS` 400, `DOKUMEN_INCOMPLETE` 400

---

#### T-941: PATCH /pendaftaran-anggota/:id
**Auth + `pendaftaran.review`** (kecuali Draft & Revision)

**Request (pengurus):**
```json
{
  "status": "Approved",  // atau Rejected / Revision
  "catatan_pengurus": "Dokumen kurang jelas"
}
```

**Validasi per transisi:**

| Dari | Ke | Rule |
|---|---|---|
| Submitted | In_Review | (otomatis saat pengurus buka detail, atau via endpoint ini) |
| In_Review | Approved | Semua dokumen wajib `Diterima`; `catatan_pengurus` optional |
| In_Review | Rejected | `catatan_pengurus` **wajib** (min 10 char) |
| In_Review | Revision | `catatan_pengurus` **wajib** (min 10 char) |

**Aksi APPROVED:**
1. UPDATE status → 'Approved'
2. Generate `no_anggota` (format: `A-<4digit>`, cek max)
3. INSERT `anggota` (id_jenis_anggota dari pendaftaran, status='Aktif', tanggal_masuk=NOW)
4. UPDATE `pendaftaran_anggota.id_anggota` = new id
5. INSERT `keputusan` (entitas='anggota', jenis='approve', dasar='pengurus', status='sementara')
6. Audit log

**Aksi REJECTED/REVISION:**
1. UPDATE status + catatan + diverifikasi_oleh + tanggal_verifikasi
2. Audit log

**Response 200**

**Errors:** `INVALID_TRANSITION` 400, `CATATAN_REQUIRED` 400, `DOKUMEN_INCOMPLETE` 400

---

#### T-942: DELETE /pendaftaran-anggota/:id
**Auth required** — pemilik, status ∈ {Draft, Submitted, Revision}

**Rule:** Tidak bisa hapus kalau sudah Approved
**Aksi:** DELETE row (cascade hapus dokumen terkait)

---

#### T-943: GET /pendaftaran-anggota/:id/riwayat
**Auth + `pendaftaran.review`** — audit trail pendaftaran

**Response 200:** list `audit_log` yang terkait pendaftaran ini

---

### Group 7: Anggota Management (6 endpoint, ~2 hari)

---

#### T-944: GET /me/anggota
**Auth required** — status keanggotaan sendiri

**Response 200:**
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

Kalau belum jadi anggota → `{"success": true, "data": null}`

---

#### T-945: GET /anggota
**Auth + `anggota.view.all`**

**Query:** `?status=Aktif&id_jenis_anggota=1&search=budi&page=1&limit=20`

**Response 200:** paginated list + jumlah per jenis
```json
{
  "success": true,
  "data": {
    "items": [...],
    "total": 50,
    "page": 1,
    "limit": 20,
    "ringkasan": {"Anggota Penuh": 40, "Anggota Luar Biasa": 10}
  }
}
```

---

#### T-946: GET /anggota/:id
**Auth + `anggota.view.all`**

**Response 200:** detail lengkap + individu + jabatan + riwayat status

---

#### T-947: PATCH /anggota/:id
**Auth + `anggota.manage`**

**Request:** `{"id_jenis_anggota": 2}` (hanya ubah jenis, status via endpoint lain)

**Rule:**
- Ubah jenis → catat `keputusan` (jenis='ubah_jenis')
- Log audit

**Response 200**

---

#### T-948: DELETE /anggota/:id
**Auth + `anggota.keluarkan`** — Soft delete (status='Keluar')

**Validasi:**
- Tidak bisa keluarkan kalau masih pegang jabatan aktif → `HAS_ACTIVE_JABATAN` 409
- Tidak bisa keluarkan diri sendiri → `CANNOT_REMOVE_SELF` 400

**Aksi:**
1. UPDATE `anggota` set `status_keanggotaan='Keluar'`, `tanggal_keluar=CURRENT_DATE`
2. INSERT `keputusan` (jenis='keluarkan', dasar='pengurus', status='sementara', catatan='menunggu ratifikasi rapat')
3. Revoke semua JWT user ini
4. Audit log

**Response 200:** `{"success": true, "message": "anggota dikeluarkan, menunggu ratifikasi rapat"}`

---

#### T-949: GET /anggota/:id/riwayat
**Auth + `anggota.view.all`** — audit trail anggota

---

### Group 8: Pengelola (5 endpoint, ~1.5 hari)

---

#### T-950: GET /pengelola
**Auth + `pengelola.view.all`**

**Query:** `?status=Aktif&id_unit_kerja=1&page=1&limit=20`

**Response 200:** paginated

---

#### T-951: GET /pengelola/:id
**Auth + `pengelola.view.all`**

**Response 200:** detail + individu + posisi

---

#### T-952: POST /pengelola
**Auth + `pengelola.manage`**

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
- Belum jadi pengelola di koperasi ini (`UNIQUE (id_individu, id_koperasi)`)
- `nip` unik per koperasi
- `id_unit_kerja` (kalau diisi) ada & aktif

**Aksi:**
1. INSERT `pengelola` (status='Aktif')
2. INSERT `keputusan` (entitas='pengelola', jenis='angkat', dasar='pengurus', status='sementara')
3. Audit log

**Response 201**

---

#### T-953: PATCH /pengelola/:id
**Auth + `pengelola.manage`**

**Request:** `{"posisi_fungsional": "Supervisor", "id_unit_kerja": 2, "status": "Cuti"}` (semua opsional)

**Response 200**

---

#### T-954: DELETE /pengelola/:id
**Auth + `pengelola.manage`** — Soft delete

**Aksi:**
1. UPDATE `pengelola` set `status='Resign'`, `tanggal_keluar_kerja=CURRENT_DATE`
2. Hapus semua `hak_akses_pengelola` untuk pengelola ini
3. INSERT `keputusan` (jenis='berhentikan')
4. Revoke JWT user ini
5. Audit log

**Response 200**

---

## 📦 FASE 10 — Integration (Both, ~2 hari)

### T-955: GET /hak-akses/pengelola (Dev A, after Dev B's T-950)
**Depends:** T-952 (pengelola ada)

**Auth + `hak_akses.view`**
**Query:** `?id_karyawan=5`
**Response 200:** list mapping pengelola → permission

---

### T-956: POST /hak-akses/pengelola (Dev A)
**Auth + `hak_akses.manage`**

**Request:** `{"id_karyawan": 5, "kode_permission": "dokumen.verify"}`
**Aksi:** INSERT `hak_akses_pengelola` + audit

---

### T-957: DELETE /hak-akses/pengelola/:id_karyawan/:kode_permission (Dev A)
**Auth + `hak_akses.manage`**

---

### T-958: End-to-End Test (Both)

**Skenario lengkap:**
1. Register user baru (email)
2. Verify email
3. Login
4. Isi profil lengkap (POST /me/individu)
5. Upload KTP + KK (POST /dokumen/upload)
6. Pengurus (admin) verify dokumen
7. User ajukan pendaftaran (POST /pendaftaran-anggota)
8. Submit pendaftaran
9. Pengurus approve → user jadi anggota
10. User cek `GET /me/anggota` → status='Aktif', ratifikasi='sementara'
11. Admin angkat user jadi Bendahara
12. User login ulang → cek `GET /me` → jabatan='Bendahara', permissions sesuai

**Acceptance:**
- [ ] Semua step 200/201
- [ ] `audit_log` punya entry untuk setiap aksi
- [ ] `keputusan` punya entry untuk approve & angkat jabatan
- [ ] `access_layanan` (kalau ada) default kosong

---

# 📊 Ringkasan Beban Kerja

| Fase | Owner | Endpoints | Estimasi |
|---|---|---|---|
| Fase 8 | Dev A | 4 (+3 modify) | 2 hari |
| Fase 9A — Jabatan | Dev A | 10 | 3 hari |
| Fase 9A — Jenis Anggota | Dev A | 8 | 2 hari |
| Fase 9A — Hak Akses | Dev A | 7 | 2 hari |
| Fase 9A — Admin & Audit | Dev A | 6 | 1.5 hari |
| **Dev A Total** | | **35** | **~10.5 hari** |
| Fase 9B — Dokumen | Dev B | 5 | 3 hari |
| Fase 9B — Pendaftaran | Dev B | 7 | 3 hari |
| Fase 9B — Anggota | Dev B | 6 | 2 hari |
| Fase 9B — Pengelola | Dev B | 5 | 1.5 hari |
| **Dev B Total** | | **23** | **~9.5 hari** |
| Fase 10 | Both | 3 | 2 hari |
| **Grand Total** | | **61** | **~2 minggu (parallel)** |

---

# 🎯 Coordination Rules

1. **Dev A blocking** — Fase 8 harus selesai sebelum Dev B bisa mulai. Dev A kerjakan Fase 8 dulu, baru Dev B mulai.

2. **Tidak boleh cross-edit file:**
   - Dev A: `handlers/{auth,user,koperasi,jabatan,jenis_anggota,hak_akses,audit,admin_user}_handler.go`
   - Dev B: `handlers/{dokumen,pendaftaran,anggota,pengelola}_handler.go`
   - Shared: `services/{audit,keputusan}_service.go` (Dev A buat, keduanya pakai)

3. **Response format** — semua pakai `pkg/response` (sudah ada).

4. **Audit log** — setiap aksi WAJIB log via helper T-802. Jangan manual.

5. **Keputusan log** — setiap aksi organisasi (angkat, copot, approve, keluarkan) WAJIB catat via helper T-803.

6. **Test cases** — setiap ticket punya test case minimal 3 (happy path, error 1, error 2).

7. **Daily sync** — 15 menit pagi hari untuk cek progress & blocker.

---
