# Panduan Pelan-Pelan Dev B — Fase 9B Backend

Dokumen ini adalah panduan kerja untuk Dev B berdasarkan versi terbaru
[`docs/api/05-user-management-ticket.md`](docs/api/05-user-management-ticket.md)
(FINAL v2, 27 Oktober 2026). Bacalah bertahap; tidak perlu memahami semua istilah
backend sebelum mulai.

## Gambaran besarnya

Kamu membuat bagian backend yang mengurus perjalanan seseorang menjadi anggota
koperasi, dari mengirim dokumen sampai tercatat sebagai anggota, lalu mengurus
data pengelola/karyawan.

```text
User membuat profil
  → mengunggah KTP dan KK
  → mengajukan pendaftaran
  → pengurus memeriksa dan menyetujui/menolak
  → anggota tercatat
  → data anggota dan pengelola dapat dikelola
```

Kamu **tidak** sedang membuat tampilan frontend. Kamu membuat HTTP API yang
nantinya dipanggil frontend atau dicoba melalui Swagger UI.

## Peta pekerjaan Dev B

Kerjakan dari atas ke bawah. Kelompok berikut saling bergantung:

| Urutan | Kelompok | Ticket | Apa yang dibangun |
|---|---|---|---|
| 1 | Dokumen | T-932–T-936 | Upload, lihat, hapus, list, verifikasi dokumen |
| 2 | Pendaftaran | T-937–T-943 dan T-941A/B/C | Membuat, melihat, mengirim, memeriksa, menyetujui/menolak pendaftaran |
| 3 | Anggota | T-944–T-949 | Lihat profil keanggotaan, cari, ubah, keluarkan anggota |
| 4 | Pengelola | T-950–T-954 | Lihat, tambah, ubah, berhentikan pengelola |
| 5 | Integrasi bersama | T-958 | Menjalankan alur lengkap dengan Dev A |

Ticket versi terbaru menyebut **25 endpoint** di pembuka Fase 9B. Daftar
endpoint yang tertulis berjumlah 5 dokumen + 9 pendaftaran (T-937–T-940,
T-941A/B/C, T-942–T-943) + 6 anggota + 5 pengelola = 25. Namun, tabel
ringkasan di akhir ticket menyebut 10 endpoint pendaftaran dan 26 untuk total
Dev B. Ikuti endpoint yang benar-benar dijabarkan dan minta tim menyelaraskan
angka sebelum dipakai untuk estimasi/laporan.

---

## 1. Kenali istilah backend dengan perlahan

Satu request berjalan kira-kira seperti ini:

```text
Browser/Swagger
  → Nginx
  → route
  → middleware
  → handler
  → service
  → repository
  → PostgreSQL atau MinIO
```

- **API/endpoint**: alamat yang dipanggil, misalnya `POST /dokumen/upload`.
- **Route**: mendaftarkan alamat dan menentukan handler yang akan dipanggil.
- **Middleware**: pemeriksaan sebelum handler, misalnya token login atau izin.
- **Handler**: menerima HTTP request, membaca input, memanggil service, mengirim HTTP response.
- **Service**: tempat aturan bisnis, misalnya “hanya pendaftar yang memiliki formulir ini boleh mengubahnya”.
- **Repository**: tempat query ke PostgreSQL.
- **Model/DTO**: bentuk data di program atau JSON.
- **Transaksi database**: beberapa perubahan database yang disimpan bersama-sama atau dibatalkan bersama-sama.
- **Object storage/MinIO**: penyimpanan file; berbeda dari PostgreSQL yang menyimpan data terstruktur.
- **Audit log**: catatan siapa melakukan apa dan kapan.
- **Permission**: izin untuk suatu tindakan, berbeda dari status login.
- **Signed URL**: tautan sementara untuk mengakses file; siapa pun yang memilikinya dapat memakai tautan itu sampai kedaluwarsa.

Pola yang bisa dipelajari dari kode yang sudah ada:

- Route dan auth: `services/api/internal/routes/routes.go`
- Contoh handler: `services/api/internal/handlers/user_handler.go`
- Contoh service/transaksi: `services/api/internal/services/user_service.go`
- Repository dan `WithTx`: `services/api/internal/repositories/`
- Format response: `services/api/pkg/response/response.go`
- Middleware izin: `services/api/internal/middleware/permission.go`
- Cache izin: `services/api/internal/services/permission_service.go`
- Audit: `services/api/internal/services/audit_service.go`
- Keputusan: `services/api/internal/services/keputusan_service.go`

Gunakan response helper yang ada:

```go
response.OK(c, data)          // HTTP 200 + data
response.Created(c, data)     // HTTP 201 + data
response.Message(c, 200, msg) // HTTP 200 + message
response.Fail(c, status, code, message)
```

---

## 2. Apa yang sudah tersedia dari Fase 8?

Pemeriksaan repo menemukan source code berikut sudah tersedia:

- `middleware.RequirePermission(permSvc, "kode.permission")`
- `PermissionService.UserHasPermission(...)`
- `PermissionService.ListUserPermissions(...)`
- `PermissionService.InvalidateCache(ctx, idUser)`
- `AuditService.Log(ctx, AuditLogInput)` — tidak mengembalikan error; kegagalan dicatat ke log aplikasi.
- `KeputusanService.Record(ctx, KeputusanInput)`
- `KeputusanService.RecordTx(ctx, querier, KeputusanInput)` — gunakan ketika keputusan harus ikut transaksi DB.
- `handlers.maskNIK`, `handlers.maskPhone`, `handlers.maskEmail`, dan `handlers.maskIndividuForAudit`.

**Jangan membuat helper versi Dev B sendiri.** Panggil helper bersama melalui
constructor/service yang disepakati.

Sebelum mulai coding, lakukan kickoff singkat dengan Dev A untuk mengonfirmasi:

- [ ] Fase 8 sudah dianggap selesai oleh tim dan tes acceptance-nya telah dijalankan.
- [ ] Cara mendapatkan/memakai `permSvc`, `auditSvc`, `keputusanSvc`, `rdb`, dan koneksi DB dari handler/service Dev B.
- [ ] Siapa yang mengubah `main.go`, `routes.go`, dependency injection, config, dan `openapi.yaml`.
- [ ] Permission yang harus digunakan: `dokumen.verify`, `pendaftaran.review`,
  `anggota.view.all`, `anggota.manage`, `anggota.keluarkan`,
  `pengelola.view.all`, dan `pengelola.manage`.
- [ ] Cara mendapatkan ID user login dari middleware (saat ini pola yang ada
  memakai `c.Locals("user_id")`).
- [ ] Cara membuat tes dengan PostgreSQL, Redis, dan MinIO tanpa memakai data nyata.

Catatan penting: source helper tersedia, tetapi source saja belum membuktikan
bahwa seluruh acceptance Fase 8 telah lulus. Contohnya, periksa apakah route
Dev A yang sedang dikerjakan sudah terdaftar dan tesnya berhasil. Minta Dev A
mengonfirmasi status tes, bukan menyalin atau mengubah implementasinya.

Catatan historis: pada snapshot repo saat panduan ini pertama ditulis,
`routes.go` belum menampilkan route kelompok Dev B. Status aktual implementasi
Kelompok B pada sesi pengerjaan terakhir dicatat di bagian
"Catatan pengerjaan Kelompok B" di akhir dokumen ini. Route Fase 8 lain yang
disebut ticket tetap perlu diverifikasi langsung sebelum menganggap seluruh
Fase 8 sudah terintegrasi; konfirmasi ini bukan tugas untuk membuat ulang
helper Dev A.

### Kesepakatan file agar tidak bentrok

Ticket membagi handler Dev B ke:

```text
handlers/dokumen_handler.go
handlers/pendaftaran_handler.go
handlers/anggota_handler.go
handlers/pengelola_handler.go
```

Dev B juga membuat repository/service yang disebut dalam kelompok masing-masing.
Namun, route, `main.go`, OpenAPI, config, migration, dan dependency sering
dibutuhkan bersama oleh Dev A dan Dev B. Sepakati siapa mengubahnya sebelum
edit. Hindari mengubah handler Dev A atau shared service milik Dev A tanpa
koordinasi dan review.

---

## 3. Persiapan sebelum coding

### 3.1 Buka project dan cek perubahan lokal

Buka PowerShell di root repository:

```powershell
git status --short
git branch --show-current
```

Periksa output `git status` terlebih dahulu. Jangan menghapus, menimpa, atau
memasukkan perubahan orang lain ke commit. Buat/pilih branch sesuai kebiasaan
tim; contoh bila branch belum ada:

```powershell
git switch -c feat/dev-b-fase-9b
```

Jangan jalankan perintah `git switch -c` jika branch tersebut sudah ada.
`git pull` hanya dilakukan setelah memastikan perubahan lokal aman dan branch
yang dipakai benar.

### 3.2 Jalankan dependency lokal

Dari root project:

```powershell
docker compose up -d
docker compose ps
```

API, PostgreSQL, dan Redis harus berjalan. MinIO harus benar-benar dapat
menerima operasi object storage untuk mulai menguji kelompok dokumen.

Tes kode Go dari folder API:

```powershell
Set-Location services/api
go test ./...
```

Setelah mengubah API, jalankan lagi `go test ./...`. Untuk menguji melalui
Docker:

```powershell
Set-Location ../..
docker compose build api
docker compose up -d api
docker compose logs --tail 100 api
```

Jangan gunakan `docker compose down -v` untuk “reset” saat belajar: `-v`
menghapus volume database dan data lokal.

### 3.3 Pastikan MinIO siap

T-932 sampai T-935 bergantung pada MinIO. Sebelum menulis logika upload, minta
tim memastikan:

- Image di `compose.yaml` benar-benar menyediakan API S3/MinIO yang diharapkan.
- API dapat menjangkau object storage dari network Docker.
- Bucket `koperasi-docs` sudah dibuat atau ada cara aman untuk membuatnya.
- Access key/secret key tersedia lewat `.env` lokal, tidak ditulis di kode.
- Tes upload, download/signed URL, dan delete benar-benar berhasil.

Repo memiliki konfigurasi MinIO di `internal/config/config.go`, tetapi
konfigurasi saja belum membuktikan bahwa client/storage package sudah ada atau
MinIO bisa dipakai. Bila service atau bucket gagal, catat sebagai blocker dan
koordinasikan dengan Dev A/infra; jangan membuat endpoint seolah-olah sukses
dengan menyimpan metadata tanpa file.

### 3.4 Data dan rahasia

- Pakai email, NIK, nomor telepon, dan file palsu untuk tes.
- Jangan menampilkan atau mengirim isi `.env`.
- Jangan simpan `.env`, password, JWT, SMTP token, MinIO credential, KTP/KK, atau data pribadi ke Git.
- Jangan mencetak token atau isi file ke log.
- NIK dan nomor telepon yang ditampilkan response wajib dimasking sesuai konvensi ticket.

---

## 4. Cara mengerjakan satu ticket

Ikuti langkah berulang ini; anggap setiap endpoint sebagai tugas kecil sendiri:

1. **Baca ticket spesifik.** Tulis method, path, siapa yang boleh, request,
   response, status code, aturan validasi, dan efek sampingnya.
2. **Lihat tabel DB.** Buka `scripts/init-db.sql` dan perubahan schema terbaru.
   Cocokkan nama kolom dan constraint, jangan menebak.
3. **Tentukan pemilik data.** Untuk aksi milik user, ambil user ID dari JWT,
   lalu cari hubungan ke data. Jangan percaya `user_id` dari body request.
4. **Rancang query/repository.** Gunakan query parameter (`$1`, `$2`, ...),
   bukan menggabungkan input ke SQL.
5. **Tulis service.** Letakkan aturan bisnis dan transaksi di service.
6. **Tulis handler.** Parse request, validasi bentuk input, panggil service,
   petakan error bisnis ke response.
7. **Pasang route.** Urutkan `AuthRequired` dahulu, lalu
   `RequirePermission(...)` bila diperlukan, kemudian handler.
8. **Catat audit/keputusan.** Gunakan helper Fase 8 yang sudah ada.
9. **Tambahkan endpoint di OpenAPI.** Supaya perilaku API terdokumentasi dan
   bisa dicoba di Swagger UI.
10. **Tulis tes.** Ticket mewajibkan setidaknya 3 skenario: happy path dan
    minimal dua error path relevan.
11. **Jalankan tes.** `go test ./...`, tes manual yang aman, dan periksa
    PostgreSQL/MinIO/audit/keputusan.
12. **Review perubahan.** Pastikan tidak ada rahasia, data pribadi, perubahan
    Dev A, atau file yang tidak terkait.

Jangan menyembunyikan error. Handler boleh mengirim pesan umum seperti
`INTERNAL_ERROR` kepada client, tetapi error teknis tetap perlu tercatat agar
bisa didiagnosis.

---

## 5. Fase 9B langkah demi langkah

### Kelompok A — Dokumen (T-932–T-936)

**Tujuan:** user mengunggah dokumen, pengurus memeriksa dokumen tersebut, dan
file tetap bisa diakses dengan aman.

Ticket menyarankan file baru:

```text
internal/storage/minio.go
internal/repositories/dokumen_repo.go
internal/services/dokumen_service.go
internal/handlers/dokumen_handler.go
```

#### Langkah A1 — Siapkan storage client dan bucket

- Buat/integrasikan MinIO client sesuai pola project.
- Pastikan bucket `koperasi-docs` siap.
- Buat key file unik di struktur folder ticket:
  `dokumen/<id_individu>/<tahun>/<bulan>/`.
- Simpan hanya key/path object di database; jangan simpan file biner ke DB.
- Buat tes koneksi storage sebelum melanjutkan.

#### Langkah A2 — T-932 `POST /dokumen/upload`

Endpoint menerima `multipart/form-data`:

| Field | Keterangan |
|---|---|
| `file` | Wajib; maksimal 5 MB; jpg/jpeg/png/pdf |
| `jenis` | Wajib; KTP, KK, Pas_Foto, Surat_Kerja, Slip_Gaji, NPWP, Lainnya |
| `tujuan` | Wajib; pendaftaran, akses_layanan, profil |
| `id_pendaftaran` | Wajib ketika `tujuan=pendaftaran` |

Tahapan logika:

1. Pastikan token login valid dan user memiliki `id_individu`.
2. Baca file dengan batas ukuran; jangan membaca file tanpa batas ke memori.
3. Validasi format dari isi/MIME, bukan hanya nama file.
4. Bila terkait pendaftaran, pastikan pendaftaran ada dan milik user.
5. Cek batas maksimal 5 dokumen aktif.
6. Hitung SHA-256 file.
7. Upload file ke MinIO.
8. Dalam database, nonaktifkan dokumen aktif berjenis sama bila aturan ticket
   mengharuskan penggantian, lalu simpan metadata baru dengan status `Pending`.
9. Buat signed URL berlaku 1 jam.
10. Panggil `AuditService.Log(...)` dan kembalikan HTTP 201.

Error penting: `PROFILE_INCOMPLETE` 400, `FILE_TOO_LARGE` 400,
`INVALID_FORMAT` 400, `MAX_DOKUMEN_EXCEEDED` 409,
`PENDAFTARAN_NOT_FOUND` 404.

**Jangan lupa konsistensi dua sistem:** MinIO dan PostgreSQL tidak berbagi
transaksi. Jika upload berhasil tetapi insert DB gagal, hapus object yang baru
di-upload atau tangani orphan file dengan strategi yang disepakati.

#### Langkah A3 — T-933 `GET /dokumen/:id`

- Login wajib.
- Pemilik dokumen boleh melihatnya.
- User lain hanya boleh jika memiliki `dokumen.verify`.
- Resource tidak ada → 404; tidak berhak → 403.
- Buat signed URL baru saat dibutuhkan; jangan mengembalikan secret/path
  internal storage.

#### Langkah A4 — T-934 `DELETE /dokumen/:id`

- Hanya pemilik.
- Hanya status `Pending` yang boleh dihapus.
- Hapus file dari MinIO dan row metadata; tangani kegagalan supaya file dan
  database tidak diam-diam berbeda.
- Catat audit.

#### Langkah A5 — T-935 `GET /dokumen`

- Auth wajib.
- Hanya daftar milik user yang login.
- Dukung filter `jenis` dan `status_aktif`.
- Sertakan signed URL sesuai ticket.

#### Langkah A6 — T-936 `POST /dokumen/:id/verify`

- Auth + permission `dokumen.verify`.
- Status hanya `Diterima` atau `Ditolak`.
- Jika `Ditolak`, `catatan` wajib.
- Simpan status, catatan, `diverifikasi_oleh`, waktu verifikasi.
- Catat audit; tolak verifikasi ulang jika aturan/domain menyebut sudah
  diverifikasi.

**Tes/checkpoint Kelompok A**

- File PDF/JPG valid berhasil diupload.
- File lebih dari 5 MB dan file `.exe` ditolak.
- Dokumen aktif ke-6 ditolak.
- Upload jenis yang sama menonaktifkan yang lama sesuai ticket.
- User lain tidak bisa membaca/menghapus dokumen pemilik.
- User tanpa permission tidak bisa verifikasi.
- Signed URL dapat dipakai sebelum kedaluwarsa, dan file hilang setelah delete.

Jangan lanjut ke alur pendaftaran sampai KTP/KK tes dapat di-upload, dilihat,
dan diverifikasi.

---

### Kelompok B — Pendaftaran anggota (T-937–T-943, termasuk T-941A/B/C)

**Tujuan:** mengubah data profil dan dokumen menjadi permohonan anggota dengan
alur status yang sah.

```text
Draft → Submitted → In_Review → Approved
                              → Rejected
```

Status `Revision` dapat dikirim kembali setelah user memperbaiki pendaftaran
sesuai bagian terkait di ticket. Tiga endpoint T-941 memisahkan perubahan
status, persetujuan, dan penolakan. Ini penting: `GET` detail hanya membaca
data dan **tidak boleh mengubah status**.

Ticket menyarankan:

```text
internal/repositories/pendaftaran_repo.go
internal/services/pendaftaran_service.go
internal/handlers/pendaftaran_handler.go
```

#### Langkah B1 — T-937 `POST /pendaftaran-anggota`

Request: `{"id_jenis_anggota": 1}`.

Validasi sebelum membuat draft:

- User mempunyai `id_individu`.
- Profil lengkap: NIK, tempat/tanggal lahir, jenis kelamin, kota, kecamatan,
  desa, RT/RW, dan minimal satu nomor telepon.
- Jenis anggota ada dan aktif.
- User belum punya pendaftaran aktif (`Draft`, `Submitted`, `In_Review`,
  `Revision`).
- Dokumen KTP dan KK aktif sudah berstatus `Diterima`.

Jika lolos, buat nomor `REG-YYYYMMDD-NNNNN`, status `Draft`, audit log, lalu
kembalikan 201.

#### Langkah B2 — T-938 `GET /pendaftaran-anggota`

- Login wajib.
- User biasa hanya melihat pendaftarannya sendiri.
- User dengan `pendaftaran.review` dapat melihat semua.
- Filter `status` dan pagination `page`/`limit`.
- Gunakan nilai default ticket (page 1, limit 20) dan batas maksimal global
  (limit 100).
- Response menyertakan `meta` pagination: `page`, `limit`, `total`.

#### Langkah B3 — T-939 `GET /pendaftaran-anggota/:id`

- Pemilik atau pengurus dengan `pendaftaran.review` yang boleh membaca.
- Endpoint GET hanya membaca; jangan set status menjadi `In_Review` di sini.
- Masking NIK dan nomor telepon **wajib**.
- Kembalikan informasi pendaftar, status, catatan, dokumen, dan signed URL
  seperti response ticket.
- User biasa yang membaca pendaftaran orang lain mendapat 403.

#### Langkah B4 — T-940 `POST /pendaftaran-anggota/:id/submit`

- Hanya pemilik.
- Status awal harus `Draft` atau `Revision`.
- KTP dan KK harus `Diterima`.
- Ubah status ke `Submitted`, isi `tanggal_submit`, tulis audit.
- Status tidak valid → `INVALID_STATUS` 400; dokumen belum lengkap →
  `DOKUMEN_INCOMPLETE` 400.

#### Langkah B5 — T-941A `PATCH /pendaftaran-anggota/:id/status`

Ini endpoint untuk pengurus yang mulai memeriksa pendaftaran:

- Auth + permission `pendaftaran.review`.
- Body hanya menerima `{"status":"In_Review"}`.
- Status saat ini harus `Submitted`.
- Ubah status dan catat ID pengurus yang memeriksa.
- Catat audit.
- Status body salah → 400 `INVALID_STATUS`; transisi salah → 409
  `INVALID_STATUS_TRANSITION`.

#### Langkah B6 — T-941B `POST /pendaftaran-anggota/:id/setujui`

Ini endpoint **approve**. Ticket meminta perubahan DB sebagai satu transaksi:

1. Pastikan status saat ini `In_Review`.
2. Pastikan KTP dan KK aktif sudah `Diterima`.
3. Pastikan individu belum menjadi anggota koperasi.
4. Buat nomor anggota `A-XXXX` yang unik.
5. Insert row anggota berstatus `Aktif`.
6. Update pendaftaran menjadi `Approved`, isi `id_anggota`, waktu dan pengurus
   pemeriksa.
7. Simpan transaksi.
8. Sesudah commit, catat keputusan sementara dan audit menggunakan helper
   Fase 8 sesuai kontrak tim; kirim email bila SMTP tersedia.

Jangan melakukan insert anggota lalu gagal mengubah pendaftaran tanpa
rollback. Request approve yang diulang tidak boleh menciptakan anggota kedua.

Error utama: status salah → 409; dokumen kurang → 400; sudah menjadi anggota →
409.

#### Langkah B7 — T-941C `POST /pendaftaran-anggota/:id/tolak`

- Auth + `pendaftaran.review`.
- Body wajib berisi `{"alasan":"..."}` dengan minimal satu karakter.
- Status saat ini wajib `In_Review`.
- Ubah status menjadi `Rejected`, simpan alasan, ID pengurus dan waktu.
- Catat audit; notifikasi email opsional.
- Alasan kosong → 400; transisi salah → 409.

#### Langkah B8 — T-942 `DELETE /pendaftaran-anggota/:id`

- Hanya pemilik.
- Hanya status `Draft`, `Submitted`, atau `Revision` yang dapat dihapus.
- Status `Approved` tidak boleh dihapus; kembalikan 400
  `CANNOT_DELETE`.
- Hapus row dan cascade dokumen terkait sesuai schema; tulis audit.
- Karena object MinIO tidak otomatis ikut cascade PostgreSQL, hapus juga file
  terkait atau koordinasikan strategi cleanup agar file tidak tertinggal.

#### Langkah B9 — T-943 `GET /pendaftaran-anggota/:id/riwayat`

- Auth + `pendaftaran.review`.
- Kembalikan audit trail untuk pendaftaran tersebut, urut terbaru dahulu.
- Batasi query ke ID pendaftaran itu.

**Tes/checkpoint Kelompok B**

- Profil tidak lengkap, jenis tidak aktif, dokumen kurang, dan pendaftaran
  ganda menghasilkan error yang sesuai.
- Daftar user biasa tidak pernah membocorkan pendaftaran orang lain.
- GET detail tidak mengubah database; NIK/telepon tersamarkan.
- Hanya transisi status yang valid diterima.
- Approve membuat tepat satu row anggota dan satu keputusan yang diharapkan.
- Tolak tanpa alasan ditolak.
- Audit tercatat untuk aksi yang mengubah data.

Lakukan uji alur penuh dengan data tes: buat draft → submit → pengurus tandai
`In_Review` → setujui. Uji jalur tolak terpisah.

---

### Kelompok C — Anggota (T-944–T-949)

**Tujuan:** user dapat melihat status keanggotaannya; pengurus yang memiliki
permission dapat mencari dan mengelola anggota.

Ticket menyebut `dapat_mengubah` pada detail. Field tersebut adalah petunjuk
UI berdasarkan permission; tetap pasang middleware di endpoint perubahan,
jangan hanya mengandalkan nilai boolean dari response.

#### Langkah C1 — T-944 `GET /me/anggota`

- Login wajib.
- Cari anggota berdasarkan user yang login.
- Jika belum menjadi anggota, response sukses dengan `data: null`.
- Jika anggota, kembalikan nomor, jenis, status, tanggal masuk, dan status
  ratifikasi.

#### Langkah C2 — T-945 `GET /anggota`

- Auth + `anggota.view.all`.
- Filter `q`, `status`, `id_jenis_anggota`, dan pagination.
- Response `data` berupa array; pagination berada di `meta`.
- Mask NIK.
- Anggota berstatus `Keluar` tetap dapat muncul bila tidak difilter.

#### Langkah C3 — T-946 `GET /anggota/:id`

- Auth + `anggota.view.all`.
- Kembalikan detail anggota, individu, jabatan, dokumen, status ratifikasi,
  unit bila ada, dan `dapat_mengubah`.
- Mask semua NIK dan nomor telepon.
- Array `jabatan` atau `dokumen` boleh kosong.

#### Langkah C4 — T-947 `PATCH /anggota/:id`

- Auth + `anggota.manage`.
- Hanya terima field yang ticket izinkan; semua opsional (partial update).
- Validasi nomor anggota unik, jenis anggota aktif, enum status, tanggal,
  tanggal keluar saat status `Keluar`, dan unit kerja aktif/null.
- Bila jenis anggota berubah, catat keputusan `ubah_jenis`, invalidate
  permission cache anggota, dan catat audit data lama/baru.
- Jika status menjadi `Keluar`, terapkan juga aturan khusus ticket seperti
  keputusan/revoke token. Pertimbangkan apakah `DELETE /anggota/:id` lebih
  sesuai.

#### Langkah C5 — T-948 `DELETE /anggota/:id`

DELETE di sini berarti **soft delete**, bukan menghapus row.

- Auth + `anggota.keluarkan`.
- Tolak jika masih memegang jabatan aktif (409).
- Tolak jika pengurus mencoba mengeluarkan dirinya sendiri (400).
- Dalam satu transaksi, ubah status `Keluar`, set tanggal, dan simpan
  keputusan melalui helper transaksi sesuai kesepakatan.
- Sesudah perubahan, cabut token user tersebut dan panggil
  `PermissionService.InvalidateCache(ctx, idUser)`.
- Catat audit.

#### Langkah C6 — T-949 `GET /anggota/:id/riwayat`

- Auth + `anggota.view.all`.
- Kembalikan audit dan keputusan yang terhubung ke anggota, urut terbaru
  dahulu.

**Tes/checkpoint Kelompok C**

- User yang belum menjadi anggota mendapat `data: null`.
- Permission yang kurang menghasilkan 403.
- Pencarian/filter/pagination benar dan NIK/telepon dimask.
- Partial PATCH hanya mengubah field yang dikirim.
- Anggota dengan jabatan aktif tidak dapat dikeluarkan.
- Pengeluaran anggota adalah soft delete, keputusan tercatat, token dicabut,
  dan permission cache dihapus.

---

### Kelompok D — Pengelola (T-950–T-954)

**Tujuan:** mengelola staf/karyawan koperasi. “Pengelola” di sini bukan
pengurus yang menduduki jabatan struktural.

Ticket menyarankan:

```text
internal/repositories/pengelola_repo.go
internal/services/pengelola_service.go
internal/handlers/pengelola_handler.go
```

#### Langkah D1 — T-950 `GET /pengelola`

- Auth + `pengelola.view.all`.
- Dukung filter `status`, `id_unit_kerja`, dan pagination.
- Response menyertakan `meta`.

#### Langkah D2 — T-951 `GET /pengelola/:id`

- Auth + `pengelola.view.all`.
- Kembalikan detail dan individu/posisi sesuai ticket.
- ID tidak ditemukan → 404.

#### Langkah D3 — T-952 `POST /pengelola`

- Auth + `pengelola.manage`.
- Validasi individu ada, belum jadi pengelola pada koperasi ini, NIP unik,
  dan unit (jika dikirim) ada serta aktif.
- Buat status `Aktif`.
- Catat keputusan pengangkatan (`sementara`) dan audit.
- Kembalikan 201.

#### Langkah D4 — T-953 `PATCH /pengelola/:id`

- Auth + `pengelola.manage`.
- Hanya ubah field yang dikirim dan diizinkan, misalnya posisi, unit, status.
- Validasi data dan catat audit data lama/baru.
- Jika perubahan memengaruhi permission, invalidasi cache sesuai user pemilik
  pengelola.

#### Langkah D5 — T-954 `DELETE /pengelola/:id`

DELETE di sini juga berarti **soft delete**:

1. Ubah status menjadi `Resign`, isi tanggal keluar.
2. Cabut seluruh `hak_akses_pengelola` terkait.
3. Catat keputusan `berhentikan` dan audit.
4. Invalidate permission cache user.
5. Revoke JWT jika aturan ticket berlaku (mis. user bukan anggota aktif).

**Tes/checkpoint Kelompok D**

- Buat pengelola sukses; NIP duplikat/individu tidak ada/unit tidak aktif
  ditolak.
- List filter dan pagination berjalan.
- PATCH hanya mengubah field yang dipilih.
- DELETE mengubah status ke `Resign`, tidak menghapus row, mencabut izin, dan
  mencatat keputusan/audit.

---

## 6. Aturan teknis yang jangan dilewati

### Autentikasi, izin, dan kepemilikan

Ketiganya berbeda:

- **Auth**: apakah request punya user login yang valid?
- **Permission**: apakah user boleh melakukan jenis operasi ini?
- **Ownership**: apakah resource ini milik user tersebut?

Contoh: user login belum tentu punya `dokumen.verify`. User juga tidak boleh
mengubah ID pemilik di JSON untuk mengambil alih dokumen orang lain.

Daftarkan route dengan pola seperti:

```go
app.Post("/contoh",
    middleware.AuthRequired(authSvc),
    middleware.RequirePermission(permSvc, "contoh.manage"),
    handler.Contoh,
)
```

Sintaks group route mengikuti pola Fiber yang sudah digunakan di project.
Pastikan Auth dipasang sebelum permission karena permission membaca
`user_id` dari context.

### Audit dan keputusan

Untuk aksi yang mengubah data, gunakan `AuditService.Log(...)` dengan field
minimal yang relevan: user ID, aksi, entitas, ID entitas, data lama/baru,
IP, user-agent, status, dan keterangan. Ticket menyatakan audit best-effort;
ikuti helper Fase 8, jangan membuat insert audit manual di setiap handler.

Untuk aksi organisasi (approve, perubahan jenis, keluarkan anggota, angkat/
berhentikan pengelola), gunakan `KeputusanService`. Jika keputusan harus
berhasil atau rollback bersama perubahan utama, koordinasikan pemakaian
`RecordTx(...)` di dalam transaksi. Jangan mengganti kegagalan transaksi
penting dengan log best-effort setelahnya tanpa persetujuan.

Contoh pemakaian aktual helper ada di:

- `internal/services/audit_service.go`
- `internal/services/keputusan_service.go`

### Masking dan pagination

- Mask NIK dan nomor telepon pada **setiap response** yang menampilkan data
  pribadi, khususnya GET detail pendaftaran dan anggota.
- Gunakan helper masking yang tersedia di package `handlers` atau sepakati
  cara aksesnya; helper lowercase tidak dapat dipanggil dari package lain.
- Pagination global: default `page=1`, `limit=20`, maksimum `limit=100`.
- Untuk list, sertakan `meta: {page, limit, total}` sesuai ticket.
- Gunakan `ORDER BY` konsisten, terutama untuk audit trail.

### Transaksi dan kegagalan

- Approve pendaftaran dan aksi lain yang mengubah beberapa tabel DB perlu
  transaksi PostgreSQL.
- Semua SQL memakai parameter.
- MinIO tidak ikut dalam transaksi PostgreSQL; rencanakan pembersihan file
  jika operasi DB gagal sesudah upload.
- Jangan melaporkan sukses jika sebagian operasi penting gagal.
- Jangan mengirim detail stack trace atau credential ke response.

---

## 7. Cara tes untuk pemula

### 7.1 Tes otomatis Go

Dari PowerShell:

```powershell
Set-Location "C:\Raditya\Raditya Stuff\Capstone Project\Koperasi\core-koperasi\services\api"
go test ./...
```

`go test` menjalankan tes Go. Tes unit sebaiknya tidak memerlukan Docker.
Tes integrasi yang memerlukan PostgreSQL/Redis/MinIO harus menjelaskan
prasyaratnya dan tidak boleh gagal diam-diam karena bergantung pada service
yang tidak disebutkan.

Repo sebelumnya tidak memiliki banyak file `*_test.go`; tambahkan tes untuk
fitur baru. Buat minimal 3 skenario per ticket sesuai Coordination Rules:

1. **Happy path**: request valid berhasil.
2. **Error input/state**: misalnya file terlalu besar atau status salah.
3. **Error akses**: tanpa auth, tanpa permission, atau bukan pemilik.

Tambahkan pula tes tambahan untuk transaksi, masking, cache invalidation,
audit/keputusan, dan efek file jika relevan.

### 7.2 Tes manual melalui Swagger

Swagger UI lokal: `http://localhost:8080`. Base URL API lokal:
`http://localhost/api`.

1. Jalankan service dengan `docker compose up -d`.
2. Periksa `docker compose ps`; API, PostgreSQL, Redis sehat.
3. Pastikan MinIO benar-benar sehat sebelum tes upload.
4. Buka Swagger UI. Dev B harus menambahkan endpoint ke `openapi.yaml` atau
   minta pemilik file OpenAPI memasukkannya.
5. Register/login user tes, klik **Authorize**, masukkan access token sesuai
   instruksi Swagger.
6. Coba request dengan user biasa, pengurus yang memiliki permission, dan
   tanpa token.
7. Gunakan hanya data/fail tes yang boleh dihapus.
8. Periksa status HTTP dan body response.
9. Periksa log API, isi database yang relevan, object MinIO, audit, dan
   keputusan.

Command untuk melihat log:

```powershell
docker compose logs -f api
```

Tekan `Ctrl+C` untuk berhenti mengikuti log; itu tidak mematikan container.

---

## 8. Urutan kerja harian yang disarankan

### Hari/Bagian 1 — Setup & peta data

- Konfirmasi helper Fase 8 dan kerja bersama Dev A.
- Jalankan test baseline.
- Baca tabel `dokumen`, `pendaftaran_anggota`, `anggota`, `pengelola` dan
  foreign key/constraint-nya.
- Konfirmasi MinIO image, bucket, dan credentials.
- Buat daftar kecil endpoint + kasus tes; jangan mulai dari semua endpoint.

### Bagian 2 — Selesaikan Dokumen

- Implementasikan T-932 dulu.
- Tes storage/limit/format/kepemilikan.
- Implementasikan T-933 sampai T-936.
- Tambahkan OpenAPI dan review.
- Minta Dev A/reviewer mengecek sebelum lanjut.

### Bagian 3 — Selesaikan Pendaftaran

- Implementasikan T-937 sampai T-940.
- Pisahkan GET detail dari perubahan status.
- Implementasikan T-941A, T-941B, T-941C sebagai tiga route terpisah.
- Implementasikan delete dan riwayat.
- Tes transisi status, ownership, masking, transaksi, keputusan, dan audit.

### Bagian 4 — Selesaikan Anggota

- Implementasikan T-944–T-949.
- Gunakan data anggota yang dibuat dari approval pendaftaran.
- Tes filter, pagination, masking, soft delete, token revoke, dan invalidasi
  cache permission.

### Bagian 5 — Selesaikan Pengelola

- Implementasikan T-950–T-954.
- Tes duplikasi NIP/individu, unit kerja, status resignation, permission dan
  keputusan.

### Bagian 6 — Integrasi bersama

- Jalankan `go test ./...`, build API, dan tes manual dari awal.
- Bekerja dengan Dev A untuk T-958.
- Laporkan endpoint yang lulus, gagal, belum diuji, migration yang dibutuhkan,
  dan blocker di PR.

Estimasi waktu pada ticket adalah perkiraan. Lebih baik satu endpoint kecil
selesai dan teruji daripada banyak route terdaftar tetapi aturan akses atau
transaksinya belum benar.

---

## 9. Definition of Done Dev B

Fase 9B belum selesai hanya karena endpoint dapat mengembalikan 200. Sebelum
menutup pekerjaan, cek:

- [ ] Semua ticket Dev B T-932–T-954 (termasuk T-941A/B/C) terimplementasi.
- [ ] Route memakai auth, permission, dan ownership sesuai ticket.
- [ ] Response, error code, validasi, masking, dan pagination mengikuti FINAL v2.
- [ ] Perubahan data tercatat melalui AuditService.
- [ ] Aksi organisasi tercatat melalui KeputusanService.
- [ ] Permission cache dan JWT diinvalidasi/dicabut pada aksi yang diwajibkan.
- [ ] Operasi multi-row aman dalam transaksi dan request berulang tidak
  menggandakan anggota.
- [ ] File MinIO dan metadata konsisten; signed URL hanya berlaku 1 jam.
- [ ] Tiap ticket memiliki minimal 3 test case.
- [ ] `go test ./...` lulus dan Docker build/API berjalan.
- [ ] Alur dokumen → pendaftaran → anggota → pengelola telah dites.
- [ ] OpenAPI diperbarui dan PR direview minimal satu orang.
- [ ] Tidak ada `.env`, secret, file dokumen pribadi, atau perubahan Dev A
  yang tak sengaja ikut di-commit.

## 10. Uji akhir Fase 10 bersama Dev A (T-958)

Ikuti skenario terbaru di ticket:

1. Register user baru, verifikasi email, login.
2. Isi profil lengkap.
3. Upload KTP dan KK.
4. Admin/pengurus login dan verifikasi kedua dokumen.
5. User membuat pendaftaran lalu submit.
6. Pengurus mengubah status ke `In_Review` lewat T-941A.
7. Pengurus menyetujui lewat T-941B.
8. User melihat `GET /me/anggota`.
9. Admin mengangkat user ke jabatan melalui endpoint Dev A.
10. User login ulang dan cek `/me`, jabatan, dan permission.

Checklist acceptance T-958 termasuk audit (minimal 15 entri), keputusan untuk
approval dan pengangkatan jabatan, masking, pagination, dokumen, serta
permission yang berubah setelah cache di-invalidasi.

## Kalau tersendat

Jangan menebak aturan atau melewati auth/audit/permission. Tulis blocker dengan
format singkat:

```text
Ticket:
Yang sudah dicoba:
Hasil/error:
File/endpoint terkait:
Keputusan atau bantuan yang dibutuhkan:
```

Contoh: “T-932 — API dapat dijangkau tetapi bucket tidak ada; belum menemukan
cara membuat bucket dalam Compose. Butuh keputusan infra tentang image/bucket
MinIO yang dipakai.” Dengan begitu Dev A atau reviewer bisa membantu tanpa
harus mengulang semua langkahmu.

---

## 11. Catatan pengerjaan Kelompok B

Bagian ini mencatat perubahan yang sudah dikerjakan pada sesi implementasi
terakhir. Cakupannya adalah **Kelompok B — Pendaftaran anggota (T-937–T-943,
termasuk T-941A/B/C)**, bukan seluruh Fase 9B. Khusus penyebutan "T-914/b/c"
sebelumnya, implementasi mengikuti T-941A/B/C karena itulah tiket pecahan
review dan keputusan pendaftaran pada dokumen proyek.

### Yang sudah diimplementasikan

- Membuat model/DTO, repository, service, dan handler pendaftaran.
- Menambahkan route dan dependency injection untuk endpoint pendaftaran:
  membuat draft, list, detail, submit, mulai review, setujui, tolak, hapus,
  dan baca riwayat.
- Menerapkan validasi profil, jenis anggota aktif, KTP/KK yang diterima,
  kepemilikan data, batas transisi status, masking NIK/telepon, pagination,
  serta signed URL dokumen pada detail.
- Menjalankan approval dengan transaksi PostgreSQL untuk membuat anggota,
  mengubah status pendaftaran, dan merekam keputusan. Nomor anggota dibuat
  sambil mengunci baris koperasi untuk mencegah bentrok ketika approval
  bersamaan.
- Menambahkan audit untuk aksi perubahan, dukungan email opsional bila SMTP
  dikonfigurasi, serta cleanup object MinIO terkait saat pendaftaran dihapus.
- Memperbarui OpenAPI dan menambahkan tes unit untuk validasi profil,
  generator nomor pendaftaran, serta masking.
- Mengubah schema dan menambahkan migrasi untuk mengizinkan pendaftaran baru
  setelah pendaftaran sebelumnya berstatus terminal, dengan tetap membatasi
  satu pendaftaran aktif per individu.

Rincian kontrak endpoint dan langkah uji manual ada di
[`docs/api/07-implementasi-kelompok-b-pendaftaran.md`](docs/api/07-implementasi-kelompok-b-pendaftaran.md).

### File utama yang berubah

- `services/api/internal/models/pendaftaran.go`
- `services/api/internal/repositories/pendaftaran_repo.go`
- `services/api/internal/services/pendaftaran_service.go`
- `services/api/internal/handlers/pendaftaran_handler.go`
- `services/api/internal/services/pendaftaran_service_test.go`
- `services/api/internal/routes/routes.go`
- `services/api/cmd/api/main.go`
- `openapi.yaml`
- `scripts/01-init-db.sql`
- `scripts/04-pendaftaran-aktif-index.sql`
- `docs/api/07-implementasi-kelompok-b-pendaftaran.md`

### Validasi dan batas pengujian

Pemeriksaan terakhir menunjukkan `go test ./...`, `go vet ./...`,
`git diff --check`, parsing YAML OpenAPI, dan pemeriksaan referensi `$ref`
lokal berhasil. Tes unit layanan yang tersedia lulus; output `[no test files]`
pada package lain hanya menunjukkan package tersebut dikompilasi tanpa tes.

Belum dilakukan tes integrasi/e2e dengan PostgreSQL, MinIO, maupun SMTP yang
berjalan. Karena itu, keberhasilan build dan tes unit **belum membuktikan**
seluruh query, permission, audit, signed URL, transaksi, atau alur endpoint
berhasil saat runtime. Migrasi `scripts/04-pendaftaran-aktif-index.sql` harus
diterapkan pada database existing sebelum menguji pendaftaran ulang; volume
database tidak perlu dihapus.

Kelompok A–D sekarang telah memiliki implementasi endpoint dan dokumentasi.
Integrasi akhir T-958 tetap belum dijalankan: acceptance tersebut memerlukan
service lokal yang berjalan dan koordinasi dengan Dev A. Karena itu, jangan
menandai seluruh Definition of Done Dev B selesai sebelum migrasi, tes runtime,
dan acceptance T-958 selesai.

## 12. Catatan pengerjaan Kelompok C dan D

Implementasi lanjutan pada sesi berikutnya mencakup T-944–T-949 (anggota),
T-950–T-954 (pengelola), dan T-955–T-957 (assignment permission pengelola).
Rincian route, aturan yang diterapkan, migrasi, validasi, serta batas
pengujiannya ada di
[`docs/api/08-implementasi-kelompok-c-d.md`](docs/api/08-implementasi-kelompok-c-d.md).

Perubahan utama meliputi repository/service/handler kedua kelompok, route
berbasis permission, OpenAPI, pencatatan audit dan keputusan, invalidasi cache
permission, serta pencabutan JTI access/refresh lewat Redis pada tindakan
pengeluaran/berhenti sesuai aturan ticket. T-955–T-957 ditambahkan pada
repository/handler hak akses yang sudah ada agar assignment permission
pengelola dapat digunakan dan diuji. Kolom `anggota.id_unit_kerja`
ditambahkan untuk menyimpan assignment unit; database existing perlu
menjalankan `scripts/05-anggota-unit-kerja.sql`.

Pemeriksaan unit dan kompilasi bukan pengganti tes runtime. T-958 (register,
profil, dokumen, approval, anggota, pengangkatan jabatan, pemeriksaan hak
akses, dan audit minimal 15 event) belum dijalankan dengan PostgreSQL, Redis,
MinIO, data uji, dan konfigurasi lengkap Dev A. Jalankan migrasi yang berlaku
pada database lokal dan ikuti uji manual di dokumentasi masing-masing sebelum
menyatakan fase ini selesai.

## 13. Refresher: apa yang berubah dan bagaimana membacanya

Bagian ini adalah peta belajar, bukan klaim bahwa sistem sudah lulus tes
integrasi. Mulai dari alur satu request; kamu tidak perlu memahami semua file
Go sekaligus.

### Gambaran alur satu endpoint

Contoh: pengurus mengeluarkan anggota lewat `DELETE /anggota/7`.

```text
HTTP request
  → routes.go: cek login dan permission anggota.keluarkan
  → anggota_handler.go: baca ID 7 dan ubah hasil ke HTTP response
  → anggota_service.go: terapkan aturan bisnis dan urutan transaksi
  → anggota_repo.go: jalankan SQL PostgreSQL dengan parameter
  → PostgreSQL / Redis: simpan status, keputusan, cache dan token
```

- **Route** menentukan URL, method HTTP, middleware, dan fungsi handler.
- **Middleware** menghentikan request sebelum handler bila token atau
  permission tidak sesuai.
- **Handler** adalah perbatasan HTTP: membaca parameter/body, mengubah error
  menjadi status HTTP, dan membentuk response JSON.
- **Service** menentukan apa yang boleh dilakukan menurut aturan bisnis.
- **Repository** berbicara dengan database; nilai dari request dikirim sebagai
  parameter SQL, bukan ditempel ke teks query.
- **Model/DTO** menentukan bentuk data yang dikirim keluar sebagai JSON.
- **OpenAPI** menjelaskan kontrak endpoint untuk Swagger/pengguna API; file
  OpenAPI sendiri tidak menjalankan endpoint.

### Apa yang dikerjakan pada Kelompok C

- `GET /me/anggota` membaca anggota yang terkait dengan user login. Jika
  belum menjadi anggota, response-nya tetap sukses dengan `data: null`.
- `GET /anggota` mencari dan memfilter daftar; `page` dan `limit` membatasi
  jumlah hasil. NIK di response disamarkan.
- `GET /anggota/:id` menampilkan detail individu, jabatan, dan dokumen.
  URL dokumen dibuat sebagai signed URL sementara; NIK dan nomor telepon
  disamarkan.
- `PATCH /anggota/:id` hanya mengubah field yang dikirim. Nilai
  `id_unit_kerja: null` berarti hapus relasi unit, berbeda dengan field yang
  tidak dikirim (yang berarti jangan ubah).
- `DELETE /anggota/:id` adalah **soft delete**: row tidak dibuang, status
  menjadi `Keluar`. Sebelum itu, aturan menolak pengeluaran diri sendiri dan
  anggota yang masih memegang jabatan aktif.
- Riwayat menggabungkan catatan audit dan keputusan, bukan menghapus atau
  mengganti catatan lama.

### Apa yang dikerjakan pada Kelompok D

- `GET /pengelola` dan `GET /pengelola/:id` membaca data pengelola.
- `POST /pengelola` membuat record pengelola dan keputusan pengangkatan dalam
  satu transaksi database.
- `PATCH /pengelola/:id` mengubah posisi, unit, atau status tanpa mengubah
  field lain yang tidak dikirim.
- `DELETE /pengelola/:id` adalah soft delete: status menjadi `Resign`,
  permission khusus pengelola dicabut, dan keputusan pemberhentian disimpan.
- T-955–T-957 membaca, menetapkan, dan mencabut permission pengelola. Cache
  permission dihapus supaya perubahan izin tidak menunggu cache kedaluwarsa.

### Mengapa ada transaksi, audit, cache, dan revoke token?

- **Transaksi** mengelompokkan perubahan database yang harus berhasil
  bersama-sama. Misalnya status anggota menjadi Keluar dan keputusan
  pengeluaran harus tersimpan bersama; jika satu gagal sebelum commit,
  perubahan database dibatalkan.
- **Audit** menjawab “siapa melakukan apa dan kapan”. Audit bukan pengganti
  data utama, dan tidak otomatis membatalkan perubahan bila pencatatan audit
  gagal (helper audit saat ini best-effort).
- **Cache permission** mempercepat pemeriksaan hak akses. Setelah hak berubah,
  cache perlu dihapus agar pembacaan berikutnya menghitung ulang izin.
- **Revoke token** membuat token login yang masih berlaku ditolak. Ini berbeda
  dari mengubah status anggota di PostgreSQL: kedua tindakan perlu berhasil
  agar user yang dikeluarkan tidak terus memakai sesi lama.
- **MinIO signed URL** adalah tautan sementara ke file, bukan isi file dan
  bukan transaksi database.

### Cara belajar perubahan tanpa membaca semuanya sekaligus

1. Baca satu route di `services/api/internal/routes/routes.go`, lalu cari
   method handler yang disebut di route tersebut.
2. Ikuti method itu ke service, lalu repository. Fokus pada satu alur, misalnya
   `DELETE /anggota/:id`; abaikan endpoint lain dahulu.
3. Cocokkan body dan response dengan tabel endpoint di
   [`docs/api/08-implementasi-kelompok-c-d.md`](docs/api/08-implementasi-kelompok-c-d.md)
   dan `openapi.yaml`.
4. Baca tes `anggota_handler_test.go` atau `anggota_service_test.go`.
   Tes unit yang ada saat ini memeriksa beberapa parsing/validasi/masking;
   tes itu **belum** membuktikan query PostgreSQL, permission nyata, atau
   seluruh rangkaian endpoint.
5. Setelah memahami satu perubahan, baru lanjut ke endpoint pasangannya:
   misalnya lihat detail pengelola → ubah pengelola → berhentikan pengelola.

Perintah untuk memeriksa kompilasi dan tes unit tetap:

```powershell
Set-Location services/api
go test ./...
```

Output `[no test files]` berarti package itu berhasil dikompilasi tetapi tidak
memiliki tes otomatis. Untuk benar-benar menyatakan alur selesai, masih perlu
menerapkan migrasi `scripts/04-pendaftaran-aktif-index.sql` dan
`scripts/05-anggota-unit-kerja.sql` pada database existing, membangun ulang API,
lalu menguji T-958 dengan PostgreSQL, Redis, MinIO, akun uji, dan koordinasi
Dev A. Jangan memakai data anggota atau dokumen pribadi sungguhan untuk latihan.
