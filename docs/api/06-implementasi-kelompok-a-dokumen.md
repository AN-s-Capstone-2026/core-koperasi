# Implementasi Kelompok A - Dokumen (T-932-T-936)

Dokumen ini mencatat implementasi endpoint dokumen di backend Core Koperasi,
file yang terlibat, aturan penting, serta cara menjalankan dan mengujinya.

## Ringkasan

Kelompok A menyediakan API untuk upload, lihat, hapus, list, dan verifikasi
dokumen. File disimpan di MinIO; PostgreSQL hanya menyimpan metadata dan key
object. Semua endpoint membutuhkan access token. Verifikasi dokumen juga
membutuhkan permission `dokumen.verify`.

| Ticket | Method dan path | Fungsi |
|---|---|---|
| T-932 | `POST /dokumen/upload` | Upload file dan simpan metadata |
| T-933 | `GET /dokumen/:id` | Lihat detail dokumen |
| T-934 | `DELETE /dokumen/:id` | Hapus dokumen yang masih `Pending` |
| T-935 | `GET /dokumen` | List dokumen milik user yang login |
| T-936 | `POST /dokumen/:id/verify` | Verifikasi sebagai `Diterima` atau `Ditolak` |

## Perubahan kode

- `services/api/internal/storage/minio.go` — inisialisasi client MinIO,
  memastikan bucket tersedia, upload/hapus/baca object, dan membuat signed URL.
- `services/api/internal/models/dokumen.go` — representasi metadata dokumen.
  Key MinIO dan ID individu tidak dikirim lewat JSON.
- `services/api/internal/repositories/dokumen_repo.go` — query PostgreSQL
  untuk kepemilikan, pendaftaran, dokumen aktif, list, hapus, dan verifikasi.
- `services/api/internal/services/dokumen_service.go` — aturan bisnis upload,
  batas dokumen aktif, penggantian jenis dokumen yang sama, URL preview,
  penghapusan, dan verifikasi.
- `services/api/internal/handlers/dokumen_handler.go` — parsing request,
  validasi input, pemeriksaan akses, audit, dan response API.
- `services/api/internal/routes/routes.go` — route dokumen dan middleware
  autentikasi/permission.
- `services/api/cmd/api/main.go` — dependency injection storage, repository,
  service, dan handler dokumen.
- `services/api/go.mod` dan `services/api/go.sum` — dependency MinIO SDK.
- `openapi.yaml` — spesifikasi kelima endpoint dan bentuk response.

## Aturan implementasi

### Upload (T-932)

- Request berupa `multipart/form-data` dengan field `file`, `jenis`, `tujuan`,
  dan `id_pendaftaran` bila `tujuan=pendaftaran`.
- File dibatasi maksimal 5 MiB. Pembacaan request dibatasi dan tipe konten
  dideteksi dari isi file; tipe yang diterima `image/jpeg`, `image/png`, dan
  `application/pdf`.
- Jenis yang diterima: `KTP`, `KK`, `Pas_Foto`, `Surat_Kerja`, `Slip_Gaji`,
  `NPWP`, dan `Lainnya`.
- Tujuan yang diterima: `pendaftaran`, `akses_layanan`, dan `profil`.
- User harus memiliki profil individu. Jika terkait pendaftaran, pendaftaran
  harus dimiliki individu yang sama.
- Maksimal lima dokumen aktif untuk jenis yang berbeda. Upload jenis yang sama
  menonaktifkan dokumen aktif sebelumnya dengan jenis tersebut, lalu membuat
  dokumen baru berstatus `Pending`.
- Key object menggunakan pola
  `dokumen/<id_individu>/<tahun>/<bulan>/<uuid>.<ekstensi>`.
- Metadata menyimpan nama file, ukuran, MIME, SHA-256, status, dan key MinIO.
  Kegagalan insert/commit database memicu upaya menghapus object yang baru
  di-upload.
- Response sukses adalah HTTP `201` berisi `id_dokumen`, `jenis`, `status`,
  dan `url_preview`.

### Detail, hapus, list, verifikasi (T-933-T-936)

- Detail dapat dilihat pemilik dokumen atau user dengan permission
  `dokumen.verify`. Signed URL baru dibuat ketika detail/list diminta.
- Pemilik dapat menghapus dokumen hanya jika statusnya `Pending`. Jika operasi
  database atau storage gagal, request dilaporkan gagal; penghapusan metadata
  dilakukan di dalam transaksi database.
- List hanya memuat dokumen milik user yang login. Filter opsional:
  `jenis` dan `status_aktif`.
- Verifikasi hanya menerima status `Diterima` atau `Ditolak`; penolakan
  mewajibkan `catatan` (maksimal 255 karakter). Hanya dokumen `Pending` yang
  dapat diverifikasi.
- Upload, hapus, dan verifikasi menulis audit melalui `AuditService`.

## Konfigurasi MinIO

API memerlukan environment variable berikut saat startup:

```env
MINIO_ENDPOINT=minio:9000
MINIO_ACCESS_KEY=<access-key>
MINIO_SECRET_KEY=<secret-key>
MINIO_BUCKET=koperasi-docs
```

Gunakan endpoint yang dapat dijangkau dari proses API. Untuk API yang berjalan
di dalam Docker Compose, hostname biasanya `minio:9000`; untuk API yang berjalan
langsung di komputer developer, biasanya `localhost:9000`. Sesuaikan protokol
`http`/`https` dengan konfigurasi storage. Jangan masukkan kredensial nyata ke
Git atau dokumentasi.

Saat API mulai, client memeriksa bucket dan mencoba membuatnya jika belum ada.
API gagal startup bila konfigurasi atau koneksi/bucket MinIO gagal. Karena itu,
pastikan image MinIO kompatibel dengan API S3 yang dipakai SDK sebelum menguji.

## Menjalankan dan menguji

Dari root repository:

```powershell
docker compose up -d
docker compose ps
```

Dari folder `services/api`, jalankan tes/build Go:

```powershell
go test ./...
```

Docker builder untuk API menggunakan Go 1.26 agar cocok dengan deklarasi
`go 1.26.0` di `services/api/go.mod`. Jika build menampilkan
`go.mod requires go >= 1.26.0` sementara builder berjalan dengan Go 1.25,
periksa versi `FROM golang:...` pada `services/api/Dockerfile`, lalu dari root
repository jalankan:

```powershell
docker compose build api
```

Tes tersebut telah dijalankan setelah implementasi; semua package berhasil
dikompilasi. Belum ada tes integrasi otomatis khusus yang menjalankan
PostgreSQL dan MinIO, jadi hasil compile tidak membuktikan koneksi storage atau
perilaku endpoint di lingkungan Docker.

Tes manual dapat dilakukan di Swagger UI atau Postman. Kirim header
`Authorization: Bearer <access-token>`. Untuk upload, pilih `multipart/form-data`
dan uji setidaknya:

1. JPG/PDF valid dan profil lengkap — diharapkan `201`.
2. File lebih dari 5 MiB atau format yang tidak didukung — diharapkan `400`.
3. Upload dokumen dari pendaftaran milik user lain — diharapkan `404`.
4. Lebih dari lima jenis dokumen aktif — diharapkan `409`.
5. Upload ulang jenis yang sama — dokumen sebelumnya menjadi tidak aktif.
6. User lain tanpa permission mencoba melihat/menghapus — akses ditolak.
7. Menghapus dokumen `Pending` milik sendiri — berhasil; dokumen terverifikasi
   tidak dapat dihapus.
8. Verifikasi tanpa permission, status invalid, penolakan tanpa catatan, dan
   verifikasi ulang — ditolak sesuai aturan.

Gunakan akun, file, dan data uji palsu. Jangan menggunakan atau memasukkan
dokumen identitas asli ke lingkungan pengembangan.

## Status verifikasi dan batasan yang diketahui

- `go test ./...` berhasil sebagai pemeriksaan kompilasi.
- Koneksi MinIO, pembuatan bucket, signed URL, operasi object, serta seluruh
  skenario API perlu diverifikasi langsung di lingkungan Docker lokal.
- Deteksi konten menggunakan MIME sniffing dari byte awal file; bukan
  pemeriksaan antivirus atau validasi penuh struktur setiap format file.
- Pagination belum diterapkan pada endpoint list dokumen karena belum
  ditentukan dalam kontrak tiket yang diimplementasikan.
