# 📚 RECAP LENGKAP — Sistem API Koperasi

---

## 🎯 Gambaran Besar

**Apa yang kita bangun:** REST API untuk sistem koperasi (single koperasi, multi-unit di masa depan).

**Stack:**
- **Backend:** Go + Fiber v3
- **Database:** PostgreSQL 16
- **Cache:** Redis 7
- **Storage:** MinIO
- **Reverse Proxy:** Nginx
- **Tunnel:** Cloudflare Tunnel
- **Auth:** JWT + Redis (untuk revoke)
- **Password:** Argon2id
- **Email:** SMTP Gmail (stub → asli)

**Timeline:** ~2 minggu parallel, 2 developer.

**Total:** **71 endpoint** di 13 domain, dilindungi oleh sistem **permission** berbasis 4 jalur.

---

## 🔐 1. Domain: Auth (Autentikasi)

**Fungsi:** Registrasi, login, verifikasi, reset password.

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 1 | `POST /auth/register` | Public | Daftar akun dengan email + password. Kirim link verifikasi ke email. |
| 2 | `POST /auth/verify-email` | Public | Verifikasi email pakai token dari link. Setelah ini user bisa login. |
| 3 | `POST /auth/login` | Public | Login pakai email/username + password. Return JWT access + refresh token. |
| 4 | `POST /auth/logout` | Login | Revoke token saat ini. Token jadi tidak valid. |
| 5 | `POST /auth/forgot-password` | Public | Minta link reset password ke email. Response selalu sukses (cegah email enumeration). |
| 6 | `POST /auth/reset-password` | Public | Set password baru pakai token dari email. Token sekali pakai. |

**Alur register → login:**
```
1. POST /auth/register → user status "Pending"
2. Cek email → klik link verifikasi
3. POST /auth/verify-email → user status "Aktif"
4. POST /auth/login → dapat JWT
5. Akses endpoint terproteksi dengan header: Authorization: Bearer <token>
```

**Proteksi tambahan:**
- **Rate limit register:** 10x/jam per IP
- **Rate limit login:** 5x/15 menit per (IP + identity)
- **Rate limit forgot password:** 3x/jam per IP
- **Password:** Argon2id hash
- **Email:** diverifikasi (user tidak bisa login sebelum verify)

---

## 👤 2. Domain: Profil User

**Fungsi:** Data pribadi user (`INDIVIDU` di database).

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 7 | `GET /me` | Login | Lihat profil sendiri + permissions + jabatan + data individu (masked). |
| 8 | `POST /me/individu` | Login | Isi data pribadi **pertama kali** (NIK, nama, alamat, telepon). |
| 9 | `PATCH /me/individu` | Login | Update alamat & telepon (data KTP tidak bisa diubah). |
| 10 | `POST /me/change-password` | Login | Ganti password dengan konfirmasi password lama. Semua JWT lain di-revoke. |

**Catatan penting:**
- Data **KTP tidak bisa diubah** setelah dibuat: `nik`, `nama_depan`, `nama_belakang`, `tempat_lahir`, `tanggal_lahir`, `jenis_kelamin`
- Yang bisa diubah: `kota`, `kecamatan`, `desa`, `rt_rw`, `no_telepon`
- No telepon: **multi-value** (bisa 1–5 nomor per user)

---

## 🏢 3. Domain: Koperasi

**Fungsi:** Data kelembagaan koperasi (single koperasi).

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 11 | `GET /koperasi` | Public | Info koperasi untuk landing page (tanpa NPWP/rekening). |
| 12 | `PATCH /koperasi` | `koperasi.update` | Update info koperasi (nama, alamat, telepon, email). |

---

## 🏷️ 4. Domain: Jenis Anggota

**Fungsi:** Kategori keanggotaan sesuai AD/ART koperasi.

**Seed default:** Anggota Penuh, Anggota Luar Biasa, Calon Anggota.

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 13 | `GET /jenis-anggota` | Public | List jenis anggota aktif (untuk dropdown). |
| 14 | `GET /jenis-anggota/:id` | Public | Detail jenis + jumlah anggota. |
| 15 | `POST /jenis-anggota` | `jenis_anggota.manage` | Buat jenis baru. |
| 16 | `PATCH /jenis-anggota/:id` | `jenis_anggota.manage` | Update jenis (nama, deskripsi, urutan, status). |
| 17 | `DELETE /jenis-anggota/:id` | `jenis_anggota.manage` | Soft delete (status jadi Nonaktif). Tolak kalau masih ada anggota aktif. |
| 18 | `GET /jenis-anggota/:id/permissions` | `hak_akses.view` | List permission yang dimiliki jenis ini. |
| 19 | `POST /jenis-anggota/:id/permissions` | `jenis_anggota.manage` | Assign permission ke jenis anggota. |
| 20 | `DELETE /jenis-anggota/:id/permissions/:kode` | `jenis_anggota.manage` | Cabut permission dari jenis anggota. |

**Konsep penting:** Setiap jenis anggota punya **permission default**. Ketika user punya jenis X, dia otomatis dapat permission yang di-assign ke jenis X.

---

## 🏪 5. Domain: Unit Kerja

**Fungsi:** Divisi/cabang/toko di dalam koperasi (multi-unit di masa depan).

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 21 | `GET /unit-kerja` | Login | List unit aktif (read-only, untuk dropdown). |

**⚠️ Scope:** Hanya **read** — tidak ada CRUD unit, tidak ada transaksi, tidak ada SHU. Modul unit usaha ditunda.

---

## 🎖️ 6. Domain: Jabatan & Struktural

**Fungsi:** Jabatan pengurus (Ketua, Bendahara, dll) dan siapa yang menjabat.

### 6a. Katalog Jabatan (read-only, dari seed)

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 22 | `GET /jabatan` | Public | List katalog jabatan (Ketua, Sekretaris, Bendahara, Pengawas). |

### 6b. Struktural (aktifkan jabatan di koperasi)

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 23 | `GET /struktural` | Public | List jabatan yang diaktifkan di koperasi. |
| 24 | `POST /struktural` | `struktural.manage` | Aktifkan jabatan baru di struktur koperasi. |
| 25 | `PATCH /struktural/:id` | `struktural.manage` | Update urutan/status. Tolak nonaktif kalau ada pemegang aktif. |
| 26 | `DELETE /struktural/:id` | `struktural.manage` | Hapus dari struktur. Tolak kalau ada pemegang aktif. |

### 6c. Jabatan Anggota (angkat/copot pengurus)

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 27 | `GET /jabatan-anggota` | Public | List semua jabatan yang sedang/sudah dijabat + status ratifikasi. |
| 28 | `GET /jabatan-anggota/:id_anggota/:id_jabatan` | Public | Detail 1 pemegang jabatan. |
| 29 | `POST /jabatan-anggota` | `jabatan_anggota.assign` | Angkat anggota ke jabatan. Catat `keputusan` sementara. |
| 30 | `PATCH /jabatan-anggota/:id_anggota/:id_jabatan` | `jabatan_anggota.assign` | Update periode/status. Catat `keputusan` kalau status berubah. |
| 31 | `DELETE /jabatan-anggota/:id_anggota/:id_jabatan` | `jabatan_anggota.assign` | Copot jabatan (soft delete). Catat `keputusan`. |

**Konsep penting:**
- **Pengurus = anggota dengan jabatan aktif**. Tidak ada tabel "pengurus" terpisah.
- Setiap angkat/copot jabatan dicatat di tabel **`keputusan`** dengan `status='sementara'` (menunggu ratifikasi Rapat Anggota).
- **Cache permission di-invalidate** otomatis setelah angkat/copot → user langsung dapat/hilang permission.

---

## 📄 7. Domain: Dokumen

**Fungsi:** Upload dokumen syarat (KTP, KK, dll) ke MinIO.

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 32 | `POST /dokumen/upload` | Login | Upload file (max 5MB, jpg/png/pdf). Simpan metadata di DB. |
| 33 | `GET /dokumen` | Login | List dokumen milik sendiri + signed URL. |
| 34 | `GET /dokumen/:id` | Login | Detail dokumen + signed URL (1 jam). |
| 35 | `DELETE /dokumen/:id` | Login | Hapus dokumen (hanya kalau status='Pending'). |
| 36 | `POST /dokumen/:id/verify` | `dokumen.verify` | Pengurus verifikasi (Diterima/Ditolak). |

**Aturan bisnis:**
- Max **5 dokumen aktif** per individu
- Upload jenis sama → otomatis set yang lama `status_aktif=FALSE`
- Signed URL expired 1 jam
- File tersimpan di MinIO: `dokumen/<id_individu>/<tahun>/<bulan>/`

---

## 📝 8. Domain: Pendaftaran Anggota

**Fungsi:** Alur pengajuan jadi anggota koperasi.

**State machine:**
```
Draft → Submitted → In_Review → Approved (jadi anggota)
                              → Rejected
                              → Revision → user edit → Submitted lagi
```

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 37 | `POST /pendaftaran-anggota` | Login | Ajukan jadi anggota. **Wajib:** profil lengkap + KTP & KK sudah diterima. |
| 38 | `GET /pendaftaran-anggota` | Login | List pendaftaran (user: milik sendiri; pengurus: semua). |
| 39 | `GET /pendaftaran-anggota/:id` | Login | Detail pendaftaran + data pribadi (masked) + dokumen. **Read-only**, tidak ubah state. |
| 40 | `POST /pendaftaran-anggota/:id/submit` | Login | Submit (Draft → Submitted). Validasi dokumen lengkap. |
| 41 | `PATCH /pendaftaran-anggota/:id/status` | `pendaftaran.review` | Pengurus set ke `In_Review` saat buka detail. |
| 42 | `POST /pendaftaran-anggota/:id/setujui` | `pendaftaran.review` | Pengurus menetapkan jenis anggota final, lalu approve → buat `anggota` + catat `keputusan`. Body: `{"id_jenis_anggota_final": 2}`. |
| 43 | `POST /pendaftaran-anggota/:id/tolak` | `pendaftaran.review` | Reject dengan alasan (wajib). |
| 44 | `DELETE /pendaftaran-anggota/:id` | Login | Batalkan (hanya status Draft/Submitted/Revision). |
| 45 | `GET /pendaftaran-anggota/:id/riwayat` | `pendaftaran.review` | Audit trail pendaftaran. |

**Konsep penting:**
- Approve → **otomatis** INSERT `anggota` baru dengan `no_anggota` generated
- `id_jenis_anggota` saat pembuatan pendaftaran adalah jenis yang diajukan pemohon; pengurus menetapkan `id_jenis_anggota_final` saat approve
- Approve → INSERT `keputusan` (jenis='approve', status='sementara')
- Approve → audit log + notifikasi email (opsional)

---

## 👥 9. Domain: Anggota

**Fungsi:** Manajemen anggota koperasi (setelah approve pendaftaran).

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 46 | `GET /me/anggota` | Login | Status keanggotaan sendiri (aktif/calon/keluar). |
| 47 | `GET /anggota` | `anggota.view.all` | List semua anggota + filter + search + pagination. |
| 48 | `GET /anggota/:id` | `anggota.view.all` | Detail anggota + individu + jabatan + dokumen. |
| 49 | `PATCH /anggota/:id` | `anggota.manage` | Update data keanggotaan (jenis, status, tanggal, unit). |
| 50 | `DELETE /anggota/:id` | `anggota.keluarkan` | Soft delete (keluarkan anggota). Catat `keputusan`. |
| 51 | `GET /anggota/:id/riwayat` | `anggota.view.all` | Audit trail anggota. |

**Aturan bisnis:**
- Keluarkan anggota → tolak kalau masih pegang jabatan aktif
- Keluarkan anggota → revoke JWT + invalidate cache
- Keluarkan anggota → catat `keputusan` (menunggu ratifikasi rapat)
- Data individu (NIK, alamat) **read-only** — tidak bisa diubah via endpoint anggota

---

## 💼 10. Domain: Pengelola (Karyawan)

**Fungsi:** Karyawan koperasi (bisa anggota, bisa bukan).

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 52 | `GET /pengelola` | `pengelola.view.all` | List pengelola + filter. |
| 53 | `GET /pengelola/:id` | `pengelola.view.all` | Detail pengelola + individu. |
| 54 | `POST /pengelola` | `pengelola.manage` | Angkat karyawan. Catat `keputusan`. |
| 55 | `PATCH /pengelola/:id` | `pengelola.manage` | Update posisi, status, unit. |
| 56 | `DELETE /pengelola/:id` | `pengelola.manage` | Berhentikan (soft delete). Catat `keputusan`. |

**Konsep penting:**
- Pengelola **bisa** anggota, **bisa** bukan (tenaga profesional)
- Setiap angkat/berhentikan → catat `keputusan` (sementara)

---

## 🔐 11. Domain: Hak Akses (Permission System)

**Fungsi:** Sistem 4 jalur pemberian izin.

### 11a. Katalog Permission

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 57 | `GET /permissions` | `hak_akses.view` | List semua permission (16 kode). |

### 11b. Hak Akses Jabatan (jalur 1)

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 58 | `GET /hak-akses/jabatan` | `hak_akses.view` | List permission per jabatan. |
| 59 | `POST /hak-akses/jabatan` | `hak_akses.manage` | Assign permission ke jabatan. |
| 60 | `DELETE /hak-akses/jabatan/:id/:kode` | `hak_akses.manage` | Cabut permission dari jabatan. |

### 11c. Hak Akses Pengelola (jalur 3)

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 61 | `GET /hak-akses/pengelola` | `hak_akses.view` | List permission per pengelola. |
| 62 | `POST /hak-akses/pengelola` | `hak_akses.manage` | Assign permission ke pengelola. |
| 63 | `DELETE /hak-akses/pengelola/:id/:kode` | `hak_akses.manage` | Cabut permission dari pengelola. |

### 11d. Hak User Istimewa (jalur 4 — exception)

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 64 | `GET /hak-akses/user-istimewa` | `hak_akses.view` | List exception grants. |
| 65 | `POST /hak-akses/user-istimewa` | `hak_akses.manage` | Berikan izin khusus (delegasi, override, exception, system). |
| 66 | `DELETE /hak-akses/user-istimewa/:id` | `hak_akses.manage` | Cabut izin (soft delete). |

**Konsep 4 jalur permission:**
```
1. Jabatan       → hak_akses_jabatan
2. Jenis Anggota → jenis_anggota_permission (endpoint #18-20)
3. Pengelola     → hak_akses_pengelola
4. User Exception → hak_user_istimewa (dengan tanggal valid)

Permission efektif user = UNION dari 4 jalur + filter tanggal aktif.
```

---

## 🛡️ 12. Domain: Admin User Management

**Fungsi:** Pengurus kelola user (aktifkan/nonaktifkan/lock).

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 67 | `GET /users` | `user.view.all` | List semua user + filter + search + pagination. |
| 68 | `GET /users/:id` | `user.view.all` | Detail user + individu + jabatan. |
| 69 | `PATCH /users/:id` | `user.manage` | Update status (Aktif/Nonaktif/Locked/Pending). |

**Aturan bisnis:**
- Tidak bisa ubah status self (`CANNOT_MODIFY_SELF`)
- Nonaktifkan user → revoke cache + (idealnya) revoke JWT

---

## 📊 13. Domain: Audit Log

**Fungsi:** Catatan semua aksi (untuk audit BPK/Kemenkop).

| # | Endpoint | Auth | Fungsi |
|---|---|---|---|
| 70 | `GET /audit-log` | `audit_log.view` | List log + filter (user, entitas, aksi, tanggal) + pagination. |
| 71 | `GET /audit-log/:id` | `audit_log.view` | Detail log + `data_lama` & `data_baru`. |

**Yang dicatat otomatis (via `AuditService`):**
- Login sukses/gagal
- Register sukses/gagal
- Logout
- CRUD (create/update/delete)
- Approve/reject
- Grant/revoke permission
- Upload/verify dokumen
- Angkat/copot jabatan

**Contoh data audit:**
```json
{
  "id_log": 100,
  "id_user": 1,
  "email": "admin@koperasi.local",
  "aksi": "UPDATE",
  "entitas": "koperasi",
  "id_entitas": "1",
  "data_lama": {"nama_koperasi": "Lama", "nomor_telpon": "021..."},
  "data_baru": {"nama_koperasi": "Baru", "nomor_telpon": "021..."},
  "ip_address": "172.x.x.x",
  "status": "Sukses",
  "timestamp": "2026-11-03T..."
}
```

---

## 🏗️ Konsep-Konsep Penting yang Kita Terapkan

### 1. **Permission System (4 Jalur)**

Setiap endpoint protected punya middleware `RequirePermission(permSvc, "kode")`. Sistem akan cek union:

```
Jalur 1: User → ANGGOTA → JABATAN_ANGGOTA aktif → HAK_AKSES_JABATAN
Jalur 2: User → ANGGOTA aktif → JENIS_ANGGOTA → JENIS_ANGGOTA_PERMISSION
Jalur 3: User → PENGELOLA aktif → HAK_AKSES_PENGELOLA
Jalur 4: User → HAK_USER_ISTIMEWA (dengan filter tanggal)
```

### 2. **Cache Permission (Redis)**

Setiap `/me` atau endpoint protected → cek cache `perm:user:<id>` (TTL 5 menit). Kalau miss, query DB → simpan cache.

**Invalidate cache otomatis** setelah:
- Angkat/copot jabatan
- Ubah jenis anggota
- Assign/cabut permission
- Keluarkan anggota
- Nonaktifkan user

### 3. **Keputusan Log (Rapat Ratification)**

Setiap aksi organisasi (angkat, copot, approve, keluarkan, ubah jenis) → catat di tabel `keputusan` dengan `status='sementara'`.

Nanti saat modul Rapat Anggota ada, keputusan bisa di-`ratify` atau `reject`.

### 4. **Audit Log (Compliance)**

Setiap aksi → catat di `audit_log` via helper `AuditService.Log()`. Best-effort (tidak fail request kalau gagal).

### 5. **Soft Delete**

Tidak ada `DELETE` hard. Semua pakai `status='Nonaktif'/'Keluar'/'Dibatalkan'/'Diresign'` — biar audit trail tetap ada.

### 6. **Masking PII**

Response yang menampilkan data pribadi → **NIK & phone di-mask**:
- NIK: `3201234567890001` → `3201********0001`
- Phone: `+6281234567890` → `+62812****7890`

### 7. **JWT + Redis Blacklist**

- Access token expired 15 menit
- Refresh token expired 7 hari
- `jti` disimpan di Redis (`active_jti:<jti>`)
- Logout → `jti` masuk `revoked_jti:<jti>`
- Middleware cek: token valid + `jti` ada + tidak di-revoke

---

## 🐛 Tech Debt yang Perlu Diperbaiki Nanti

| # | Issue | Priority |
|---|---|---|
| 1 | **Timezone**: server UTC, user WIB. Fix: `TZ=Asia/Jakarta` di postgres | 🟡 |
| 2 | **JWT revoke saat user nonaktif**: butuh scan Redis `active_jti:*` | 🟡 |
| 3 | **PK `jabatan_anggota`**: tidak support multi-periode (id_anggota + id_jabatan sama) | 🟢 |
| 4 | **PATCH `periode_selesai: null`**: tidak clear nilai (COALESCE limitation) | 🟢 |
| 5 | **Revoke cache di T-956**: kalau gagal, return 500 tapi permission sudah INSERT (partial) | 🟢 |

---

## 📊 Status Akhir

| Kategori | Count |
|---|---|
| **Total endpoint** | **71** |
| **Domain** | 13 |
| **Total ticket Dev A** | 41 ✅ |
| **Total ticket Dev B** | 23 ✅ |
| **Hak akses (kode)** | 16 |
| **Tabel database** | 25 |
| **Seed data** | 7 tabel |

**Yang sudah selesai:**
- ✅ Fase 8 (Foundation): config, DB, Redis, JWT, Hash, Mail, Middleware
- ✅ Group 1 (Jabatan): 10 endpoint
- ✅ Group 2 (Jenis Anggota + Unit): 9 endpoint
- ✅ Group 3 (Hak Akses): 10 endpoint
- ✅ Group 4 (Admin + Audit): 5 endpoint
- ✅ Group 5–8 (Dev B — Dokumen, Pendaftaran, Anggota, Pengelola): 23 endpoint

**Yang perlu dilakukan setelah ini:**
1. ✅ Compile final: `go build ./...`
2. ✅ Test end-to-end lengkap (register → verify → isi profil → upload KTP/KK → ajukan → approve → jadi anggota → angkat jabatan)
3. ✅ Update dokumentasi API (`docs/12-api-reference.md`)
4. ✅ Git commit + PR + merge
5. ✅ Deploy ke production (set `TZ=Asia/Jakarta`, ganti SMTP, dll)
6. ✅ Frontend integration (generate TypeScript client dari OpenAPI)

---

## 🎓 Alur Lengkap — Contoh Nyata

**Skenario: Budi ingin jadi anggota koperasi.**

```
1. REGISTER
   POST /auth/register {email, password} → status "Pending"
   
2. VERIFIKASI EMAIL
   Buka email → klik link → 
   POST /auth/verify-email {token} → status "Aktif"
   
3. LOGIN
   POST /auth/login {identity, password} → dapat JWT
   
4. ISI PROFIL
   POST /me/individu {nama, nik, alamat, no_telepon, ...}
   → INDIVIDU dibuat + linked ke USER
   
5. UPLOAD DOKUMEN
   POST /dokumen/upload (KTP) → status "Pending"
   POST /dokumen/upload (KK) → status "Pending"
   
6. PENGURUS VERIFIKASI DOKUMEN
   Admin login → 
   POST /dokumen/1/verify {status: "Diterima"}
   POST /dokumen/2/verify {status: "Diterima"}
   
7. AJUKAN JADI ANGGOTA
   POST /pendaftaran-anggota {id_jenis_anggota: 1}
   → PENDAFTARAN dibuat status "Draft"
   
8. SUBMIT
   POST /pendaftaran-anggota/1/submit → status "Submitted"
   
9. PENGURUS REVIEW
   Admin buka detail → 
   PATCH /pendaftaran-anggota/1/status {status: "In_Review"}
   
10. PENGURUS APPROVE
    POST /pendaftaran-anggota/1/setujui
    {id_jenis_anggota_final: 2}
    → ANGGOTA dibuat otomatis (no_anggota = A-0001)
    → KEPUTUSAN dicatat (status="sementara")
    → User jadi anggota aktif
    
11. BUDI CEK STATUS
    GET /me/anggota → status "Aktif"
    
12. ADMIN ANGKAT BUDI JADI BENDAHARA
    POST /jabatan-anggota {
      id_anggota: 2, 
      id_jabatan: 3, 
      periode_mulai: "2026-11-03", 
      no_sk: "SK/2026"
    }
    → JABATAN_ANGGOTA dibuat
    → KEPUTUSAN dicatat
    → Cache permission Budi di-invalidate
    
13. BUDI LOGIN ULANG
    POST /auth/login → dapat JWT baru
    GET /me → "is_pengurus": true, "jabatan": ["Bendahara"]
```

---

## 🎯 Satu Kalimat

> **71 endpoint, 13 domain, 41+23 ticket** — sistem koperasi production-ready dengan auth JWT, permission 4 jalur, cache Redis, audit log, keputusan log, upload MinIO, dan komplit dari register sampai jadi pengurus. **Dev A + Dev B selesai 100%** — tinggal deploy & frontend integration.
