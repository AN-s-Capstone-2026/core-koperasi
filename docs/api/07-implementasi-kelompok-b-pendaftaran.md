# Implementasi Kelompok B - Pendaftaran Anggota (T-937-T-943)

Implementasi ini menyediakan alur dari pembuatan draft pendaftaran sampai
review, keputusan pengurus, penghapusan, dan pembacaan audit trail. Yang
dimaksud tiket pecahan adalah T-941A/B/C (bukan T-914).

## Alur sederhananya

```text
Profil lengkap + KTP/KK diterima
  -> user membuat Draft dengan jenis anggota yang diajukan
  -> user mengirim (Submitted)
  -> pengurus mulai review (In_Review)
  -> pengurus menetapkan jenis anggota final saat menyetujui
  -> anggota dibuat (Approved)
     atau menolak (Rejected)
```

Detail GET tidak mengubah status. Perubahan status hanya dilakukan melalui
route aksi yang sesuai.

## Endpoint

| Ticket | Method dan path | Akses |
|---|---|---|
| T-937 | `POST /pendaftaran-anggota` | Login |
| T-938 | `GET /pendaftaran-anggota` | Login; reviewer melihat semua |
| T-939 | `GET /pendaftaran-anggota/:id` | Pemilik atau `pendaftaran.review` |
| T-940 | `POST /pendaftaran-anggota/:id/submit` | Pemilik |
| T-941A | `PATCH /pendaftaran-anggota/:id/status` | `pendaftaran.review` |
| T-941B | `POST /pendaftaran-anggota/:id/setujui` | `pendaftaran.review` |
| T-941C | `POST /pendaftaran-anggota/:id/tolak` | `pendaftaran.review` |
| T-942 | `DELETE /pendaftaran-anggota/:id` | Pemilik, status tertentu |
| T-943 | `GET /pendaftaran-anggota/:id/riwayat` | `pendaftaran.review` |

T-938 menerima filter `status`, `page` (default 1), dan `limit` (default 20,
maksimal 100). Response berisi `data` dan `meta` (`page`, `limit`, `total`).
T-939 memasking NIK dan nomor telepon utama serta menghasilkan signed URL
dokumen.

## Validasi dan transaksi

- T-937 mensyaratkan profil individu lengkap, setidaknya satu nomor telepon,
  jenis anggota yang diajukan berstatus aktif, tidak ada pendaftaran aktif
  lain, serta dokumen KTP dan KK aktif dengan status `Diterima`. Jenis yang
  diajukan adalah preferensi pemohon, bukan keputusan final.
- Nomor pendaftaran menggunakan format `REG-YYYYMMDD-NNNNN`.
- T-940 menerima status `Draft` atau `Revision` dan memastikan KTP/KK masih
  diterima sebelum mengubah status menjadi `Submitted`.
- T-941A hanya menerima body `{"status":"In_Review"}` dan transisi
  `Submitted -> In_Review`.
- T-941B wajib menerima body
  `{"id_jenis_anggota_final": 2}`. Hanya pengurus dengan permission
  `pendaftaran.review` yang dapat menetapkan jenis final ini. Backend
  memvalidasi jenis final masih aktif, lalu dalam satu transaksi membuat
  anggota dengan jenis final, menghubungkan anggota ke pendaftaran melalui
  `id_anggota`, mengubah status menjadi `Approved`, dan mencatat keputusan
  `sementara`. Jenis yang diajukan tetap di
  `pendaftaran_anggota.id_jenis_anggota`; jenis final dibaca dari
  `anggota.id_jenis_anggota` melalui `pendaftaran_anggota.id_anggota`.
  Dengan begitu, tidak perlu kolom atau migrasi database tambahan.
  Baris koperasi dikunci saat membuat nomor anggota berurutan agar dua
  persetujuan bersamaan tidak mendapatkan nomor yang sama. Email hanya dicoba
  jika SMTP dikonfigurasi.
- T-941C mewajibkan alasan dan hanya menerima pendaftaran berstatus
  `In_Review`.
- T-942 hanya menghapus `Draft`, `Submitted`, atau `Revision` milik user.
  Object MinIO yang terkait pendaftaran juga dihapus; bila perubahan database
  gagal setelah file dihapus, aplikasi mencoba memulihkan object dan mencatat
  kegagalan pemulihan ke log.
- T-943 hanya mengembalikan audit trail untuk ID pendaftaran tersebut, terbaru
  lebih dahulu.
- Aksi yang mengubah data menulis audit setelah transaksi utamanya berhasil.

## Perubahan file

- `services/api/internal/models/pendaftaran.go` — DTO list, detail, dokumen,
  approval, dan audit.
- `services/api/internal/repositories/pendaftaran_repo.go` — query profil,
  jenis anggota, dokumen wajib, pendaftaran, anggota, dan audit log.
- `services/api/internal/services/pendaftaran_service.go` — aturan bisnis,
  transisi status, transaksi persetujuan, nomor anggota, dan cleanup MinIO.
- `services/api/internal/handlers/pendaftaran_handler.go` — parsing request,
  pemeriksaan akses, pemetaan error, audit, serta response API.
- `services/api/internal/routes/routes.go` dan
  `services/api/cmd/api/main.go` — pendaftaran dependency dan route.
- `openapi.yaml` — spesifikasi endpoint dan response Kelompok B.
- `scripts/01-init-db.sql` — membatasi hanya satu aplikasi aktif per individu
  menggunakan struktur pendaftaran yang sudah ada.
- `scripts/04-pendaftaran-aktif-index.sql` — migrasi constraint database yang
  sudah ada.

## Pengelola yang mengajukan menjadi anggota

Pengelola yang sudah memiliki akun dan profil tidak perlu mendaftar akun atau
membuat identitas baru. Ia mengunggah dokumen menggunakan akun yang sama,
menunggu dokumen diverifikasi, lalu mengikuti alur pendaftaran di atas.
Pendaftaran merujuk ke `id_individu` yang sama; saat disetujui, backend
membuat relasi anggota untuk individu tersebut dengan jenis final yang
ditentukan pengurus. Relasi/status pengelola tidak dihapus atau diubah oleh
persetujuan anggota. Backend menolak pembuatan jika individu tersebut sudah
menjadi anggota koperasi.

## Catatan database

Skema awal memiliki `UNIQUE (id_individu)` tanpa melihat status, sehingga
individu tidak dapat mendaftar ulang setelah aplikasi ditolak. Skema baru
mengganti batas tersebut dengan unique partial index untuk status aktif:
`Draft`, `Submitted`, `In_Review`, dan `Revision`.

Perubahan penetapan jenis final dalam implementasi ini memakai kolom dan relasi
yang sudah ada. Tidak memerlukan perubahan skema atau migrasi database. Migrasi
`04-pendaftaran-aktif-index.sql` di bawah adalah migrasi lama yang hanya
diperlukan jika database masih menggunakan constraint pendaftaran lama:

```powershell
docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /docker-entrypoint-initdb.d/04-pendaftaran-aktif-index.sql'
```

Jika variable shell belum disetel, jalankan `psql` dengan user/database dari
`.env` tanpa menampilkan atau membagikan isi `.env`. Jangan menghapus volume
database untuk menjalankan ulang init script; itu akan menghapus data lokal.

## Urutan uji manual

Untuk memenuhi prasyarat T-937 yang mensyaratkan KTP/KK sudah diterima sebelum
draft dibuat, unggah kedua dokumen dengan `tujuan=profil`, lalu verifikasi
keduanya. Setelah draft dibuat, dokumen tambahan dapat diunggah dengan
`tujuan=pendaftaran` dan `id_pendaftaran`.

1. Pastikan migrasi sudah diterapkan, API dapat terhubung ke PostgreSQL/Redis/
   MinIO, dan jenis anggota aktif tersedia.
2. Dengan user pemilik, buat draft. Uji juga profil tidak lengkap, nomor
   telepon kosong, jenis nonaktif, KTP/KK belum diterima, dan draft aktif
   ganda.
3. Ambil list dengan user biasa dan reviewer; uji filter status dan pagination.
4. Ambil detail sebagai pemilik, reviewer, dan user lain. Pastikan GET tidak
   mengubah status dan data pribadi sudah dimasking.
5. Submit draft; pastikan jalur status salah atau dokumen kurang ditolak.
6. Sebagai reviewer, jalankan `Submitted -> In_Review`, lalu setujui dengan
   `{"id_jenis_anggota_final": 2}`. Coba jenis final nonaktif dan pastikan
   request ditolak tanpa membuat anggota. Periksa jenis yang diajukan dan
   jenis final, satu row anggota, status pendaftaran, dan keputusan `sementara`.
7. Ulangi alur dengan profil pengelola non-anggota. Pastikan ID individu tetap
   sama, relasi pengelola tetap ada, dan anggota dibuat dengan jenis final
   pilihan pengurus.
8. Uji jalur penolakan terpisah, termasuk alasan kosong dan transisi salah.
9. Uji hapus pendaftaran yang boleh dihapus dan pastikan object dokumen
   terkait dibersihkan. Pastikan riwayat hanya menampilkan event ID tersebut.

## Hasil pemeriksaan

Tes unit untuk validasi kelengkapan profil, format nomor pendaftaran, dan
masking ditambahkan. Jalankan dari `services/api`:

```powershell
go test ./...
```

Tes tersebut belum menggantikan integration test. Query PostgreSQL, transaksi,
signed URL MinIO, izin, audit, serta alur end-to-end masih perlu diuji dengan
layanan lokal yang berjalan dan data uji palsu.
