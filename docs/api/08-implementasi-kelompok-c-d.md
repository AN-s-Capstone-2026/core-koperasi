# Implementasi Kelompok C dan D

Dokumen ini mencatat implementasi tiket anggota T-944–T-949, pengelola
T-950–T-954, dan integrasi hak akses pengelola T-955–T-957 yang dibutuhkan
untuk acceptance. Perubahan ini melengkapi endpoint Kelompok A (dokumen) dan
Kelompok B (pendaftaran), tetapi belum membuktikan acceptance end-to-end T-958.

## Kelompok C — Anggota

| Ticket | Method dan path | Permission |
|---|---|---|
| T-944 | `GET /me/anggota` | Login |
| T-945 | `GET /anggota` | `anggota.view.all` |
| T-946 | `GET /anggota/:id` | `anggota.view.all` |
| T-947 | `PATCH /anggota/:id` | `anggota.manage` |
| T-948 | `DELETE /anggota/:id` | `anggota.keluarkan` |
| T-949 | `GET /anggota/:id/riwayat` | `anggota.view.all` |

List anggota mendukung pencarian nama/nomor anggota/NIK, filter status dan
jenis, serta pagination default 1/20 (maksimal 100). NIK dimasking. Detail
menyertakan individu, nomor telepon yang dimasking, jabatan, dokumen dari
pendaftaran dengan signed URL, unit kerja dan status ratifikasi keputusan.
Field `dapat_mengubah` dihitung dari permission dan tidak menggantikan
middleware pada endpoint perubahan.

PATCH hanya memperbarui field yang dikirim, memeriksa jenis/unit aktif dan
tanggal, serta mencatat perubahan jenis anggota sebagai keputusan di transaksi.
`id_unit_kerja: null` dapat menghapus asosiasi unit. Perubahan status ke
`Keluar` memerlukan `tanggal_keluar` dan mengikuti perlindungan T-948
(penolakan jika masih memiliki jabatan aktif atau mencoba mengeluarkan diri
sendiri), lalu membuat keputusan dan mencabut token setelah transaksi.

DELETE T-948 adalah soft delete: status menjadi `Keluar`, tanggal keluar hari
ini, keputusan `keluarkan` dicatat secara transaksional, cache permission
dibersihkan, dan token user dicabut. Riwayat menggabungkan audit langsung
anggota dengan keputusan anggota secara kronologis terbaru.

## Kelompok D — Pengelola

| Ticket | Method dan path | Permission |
|---|---|---|
| T-950 | `GET /pengelola` | `pengelola.view.all` |
| T-951 | `GET /pengelola/:id` | `pengelola.view.all` |
| T-952 | `POST /pengelola` | `pengelola.manage` |
| T-953 | `PATCH /pengelola/:id` | `pengelola.manage` |
| T-954 | `DELETE /pengelola/:id` | `pengelola.manage` |
| T-955 | `GET /hak-akses/pengelola` | `hak_akses.view` |
| T-956 | `POST /hak-akses/pengelola` | `hak_akses.manage` |
| T-957 | `DELETE /hak-akses/pengelola/:id_karyawan/:kode_permission` | `hak_akses.manage` |

List menyediakan filter status/unit kerja dan pagination default 1/20,
maksimal 100. Create memvalidasi individu, duplikasi NIP/individu, unit aktif,
dan tanggal; pembuatan pengelola serta keputusan pengangkatan berada dalam
satu transaksi. PATCH bersifat parsial untuk posisi, unit, dan status.
Perubahan yang berpengaruh pada permission menginvalidasi cache user terkait.
DELETE tidak menghapus row: mengubah status ke `Resign`, menghapus permission
khusus pengelola, dan merekam keputusan `berhentikan` dalam satu transaksi.
Token dicabut setelah resign apabila user tidak memiliki keanggotaan aktif.
NIK tidak ditampilkan penuh pada response atau audit.

T-955–T-957 menyediakan pembacaan, pemberian, dan pencabutan permission
pengelola. Perubahan assignment dicatat ke audit dan menginvalidasi cache
permission user terkait agar perubahan hak akses berlaku segera.

Koperasi dipilih dari koperasi berstatus aktif pertama karena kontrak auth
saat ini belum menyediakan tenant koperasi pada context. Jika aplikasi
mendukung lebih dari satu koperasi, pemilihan ini harus diganti dengan tenant
ID yang terverifikasi dari konteks request.

## Perubahan schema dan wiring

- `anggota.id_unit_kerja` ditambahkan untuk mendukung filter/detail/PATCH.
- Schema baru memuat kolom tersebut; database existing perlu menjalankan
  `scripts/05-anggota-unit-kerja.sql`. Jangan hapus volume database.
- Route memakai auth middleware lalu permission middleware yang sesuai.
- T-955–T-957 melengkapi pemeliharaan mapping `hak_akses_pengelola` yang
  digunakan oleh jalur permission pengelola.
- `AuthService.RevokeAllUserTokens` menghapus access/refresh JTI user dari
  Redis dan menandai access JTI sebagai revoked.
- OpenAPI diperbarui untuk endpoint kedua kelompok.

## Verifikasi

Tes unit memeriksa validasi request PATCH anggota (termasuk `null`), tanggal
keluar wajib, validasi status pengelola, dan batas pagination sebelum akses
database. `go test ./...`, `go vet ./...`, serta pemeriksaan YAML/reference
OpenAPI harus tetap dijalankan dari folder `services/api` atau root project
sesuai command yang tercatat pada panduan.

Tes unit tidak menjalankan query terhadap PostgreSQL dan tidak membuktikan
transaksi, permission Redis, MinIO signed URL, cache invalidation, atau revoke
JWT berhasil saat runtime. T-958 juga belum diuji end-to-end: skenario register
sampai assignment jabatan dan pemeriksaan minimum 15 audit event memerlukan
PostgreSQL, Redis, MinIO, data uji, serta konfigurasi Dev A yang berjalan.
