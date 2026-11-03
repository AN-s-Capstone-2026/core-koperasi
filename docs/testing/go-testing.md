# Panduan Test Go API

Dokumen ini menjelaskan test yang berjalan lokal, apa yang diverifikasi, cara menjalankannya,
dan area yang masih memerlukan layanan integrasi.

## Perintah standar

Jalankan dari folder module Go `services/api`:

```powershell
Set-Location services\api
go test ./...
```

`./...` berarti semua package dalam module, termasuk package di `internal` dan `pkg`.
Jangan menjalankan `go test ./...` dari root repository karena `go.mod` berada di `services/api`.
Jangan menggunakan `go test ../...` untuk maksud yang sama; pola itu menunjuk ke direktori di luar
module. Hasil `[no test files]` berarti package tersebut berhasil dikompilasi, tetapi belum memiliki
test perilaku.

Perintah tambahan:

```powershell
# Abaikan cache agar semua test dijalankan ulang
go test -count=1 ./...

# Laporkan cakupan per package
go test -cover ./...

# Simpan profil untuk melihat cakupan per fungsi
go test -coverprofile=coverage.out ./...
go tool cover -func=coverage.out
```

`coverage.out` adalah hasil sementara lokal dan tidak perlu di-commit. Test unit yang dibuat di sini
tidak membaca `.env`; test seharusnya tetap dapat dijalankan tanpa kredensial developer.

## Cakupan test otomatis lokal

| Package | Yang diperiksa |
|---|---|
| `internal/config` | Default konfigurasi, override environment, parsing duration, fallback saat duration tidak valid |
| `internal/handlers` | Pagination/status/ID, validasi nomor telepon, klasifikasi jenis dokumen, patch anggota, masking data audit |
| `internal/middleware` | Header autentikasi kosong/salah format, request permission tanpa user, ekstraksi identitas rate-limit |
| `internal/models` | Field internal/token/storage tidak bocor saat model di-JSON-kan |
| `internal/repositories` | Pemetaan kode error unique constraint PostgreSQL |
| `internal/services` | Status anggota/pengelola, data pribadi termasking, profil pendaftar, validasi metadata dokumen dan pemetaan unique error |
| `pkg/hash` | Hash Argon2id, password benar/salah, salt acak, format/version/parameter/data rusak |
| `pkg/jwt` | Token access/refresh, claims, secret salah, token malformed/expired, algoritma non-HMAC ditolak |
| `pkg/mail` | Mode stub dan format link email verifikasi/reset/invite tanpa koneksi SMTP |
| `pkg/response` | Status HTTP dan bentuk JSON untuk response sukses/error |

Sebagian helper/service yang sudah memiliki test sebelumnya juga tetap dijalankan oleh command
`go test ./...`.

## Snapshot coverage saat test ditambahkan

Perintah `go test -cover ./...` terakhir menunjukkan:

| Package | Statement coverage |
|---|---:|
| `internal/config` | 100.0% |
| `internal/handlers` | 6.9% |
| `internal/middleware` | 35.1% |
| `internal/repositories` | 0.2% |
| `internal/services` | 8.0% |
| `pkg/hash` | 92.9% |
| `pkg/jwt` | 91.3% |
| `pkg/mail` | 68.4% |
| `pkg/response` | 100.0% |

Angka ini dapat berubah saat kode/test bertambah. Artinya suite lokal saat ini sudah menguji
berbagai helper, format response, dan validasi, tetapi **belum komprehensif untuk alur bisnis utama**.
Coverage rendah pada handler/service/repository berasal dari alur yang membutuhkan database,
transaksi, storage, atau kolaborator konkret. Test yang sekadar memanggil fungsi tanpa memverifikasi
hasil tidak ditambahkan hanya demi menaikkan persentase.

## Area yang belum dibuktikan oleh unit test

Test lokal tidak membuktikan query SQL, transaksi, migrasi, integrasi middleware dengan Redis,
interaksi MinIO, maupun pengiriman SMTP. Package berikut masih membutuhkan test integrasi atau
test dengan dependency yang dapat diinjeksi:

- `internal/database`: membuat koneksi PostgreSQL/Redis, error koneksi dan perilaku runtime.
- `internal/repositories`: query, scan row, locking, transaksi, mapping hasil database.
- `internal/services`: alur bisnis yang melakukan transaksi atau menggunakan repository/storage.
- `internal/handlers` dan `internal/routes`: endpoint sukses, izin, audit, serta kontrak end-to-end.
- `internal/middleware`: operasi rate-limit dengan Redis dan validasi JWT end-to-end.
- `internal/storage`: upload, download, delete dan kegagalan MinIO.
- `cmd/api`: startup dan shutdown dengan dependency tersedia.

Skenario bisnis prioritas untuk suite berikutnya adalah:

1. Auth: registrasi, verifikasi email, login, refresh/revoke token, reset dan ganti password.
2. Dokumen: upload dengan MIME/ukuran valid dan invalid, ownership, akses reviewer, verifikasi,
   penghapusan, batas jumlah aktif, serta cleanup objek ketika transaksi gagal.
3. Pendaftaran: draft sampai submit/review/approve/reject/revision, pembatasan pemilik/reviewer,
   syarat profil/dokumen, pembuatan anggota, serta rollback transaksi saat langkah gagal.
4. Anggota dan pengelola: list/detail/update/keluar/resign, validasi unit/jenis, audit, invalidasi
   permission cache, dan revoke token yang relevan.
5. Permission dan routing: role/permission allow-deny untuk setiap kelompok route, cache hit/miss,
   invalidasi cache, dan rate-limit saat Redis sukses maupun gagal.
6. Repository/migrasi: constraint, locking, paging, soft-delete, pembacaan hasil/null, dan migrasi
   database kosong maupun upgrade database existing.

Untuk cakupan tersebut, siapkan database/Redis/MinIO khusus testing (jangan memakai data
development/production), jalankan migrasi, lalu tambahkan test integrasi bertanda build/environment
agar tidak berjalan tanpa sengaja pada `go test ./...`. SMTP dapat diuji dengan server SMTP lokal
khusus test. Jangan menaruh credential nyata dalam test, dokumentasi, atau output CI.

## Catatan interpretasi hasil

- `ok koperasi-api/...` artinya test dalam package itu lulus.
- `? koperasi-api/... [no test files]` artinya package berhasil dikompilasi, belum ada test untuknya.
- `go test ./...` yang sukses adalah pemeriksaan unit/package-level, bukan sertifikasi seluruh
  alur aplikasi.
- Untuk menilai hasil ukur coverage, lihat fungsi yang rendah/tidak tercakup dan tambahkan test
  berdasarkan risiko serta alur bisnis; jangan mengejar angka coverage dengan test yang hanya
  memeriksa fixture atau implementation detail.
