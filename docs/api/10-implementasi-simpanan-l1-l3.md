# Implementasi Simpanan & Tagihan L1–L3

Dokumen ini mencatat implementasi backend Simpanan & Tagihan tahap L1–L3, keputusan
bisnis yang diklarifikasi, batasan verifikasi, serta kegagalan test yang muncul selama
pengembangan. Spesifikasi endpoint tetap ada di
[`06-simpanan-endpoints.md`](./06-simpanan-endpoints.md) dan
[`simpanan-endpoints.md`](../../simpanan-endpoints.md).

## Cakupan

| Tahap | Endpoint | Fungsi |
|---|---|---|
| L1 | S1–S4 | Membaca dan mengatur konfigurasi simpanan serta override nominal per periode |
| L2 | S5, S6, S12 | Daftar tagihan, ringkasan tagihan, dan generator tagihan manual |
| L3 | S7 | Matriks tagihan anggota per bulan |

Implementasi juga menambahkan model, repository, service, handler, route, middleware
permission, skema OpenAPI, dan unit test logika bisnis. Endpoint di luar cakupan
tersebut—termasuk pencatatan/pembayaran transaksi—belum diimplementasikan.

## Perilaku dan keputusan bisnis

- S1 mengembalikan konfigurasi efektif untuk bulan berjalan berdasarkan konfigurasi
  terakhir dengan `berlaku_mulai` yang tidak melewati bulan berjalan (Asia/Jakarta),
  beserta riwayatnya.
- S2 menyimpan konfigurasi efektif bertanggal dan melaporkan dampak perubahan. Invoice
  baru atau yang perlu dihitung ulang dibatasi sampai bulan berjalan. Invoice lunas
  tidak dihitung ulang; perubahan yang membuat pembayaran melebihi nominal baru
  ditolak sebagai konflik.
- S3 dan S4 membaca serta mengatur override nominal untuk satu periode; override
  berlaku untuk semua anggota pada periode tersebut.
- S5 menyediakan daftar tagihan dengan filter dan pagination. Status invoice dihitung
  dari nominal, jumlah terbayar, serta tanggal jatuh tempo; status tidak disimpan
  sebagai kolom tersendiri.
- S6 menghitung sisa tagihan overdue lintas periode, jumlah anggota unik yang
  menunggak, jumlah invoice jatuh tempo pada periode query, dan pembayaran dari
  invoice dengan periode tersebut.
- S7 hanya menyertakan anggota yang memiliki invoice untuk tahun dan jenis simpanan
  yang dipilih; `meta.total` memakai kriteria yang sama.
- S12 dapat menjalankan generator secara manual. Simpanan Pokok hanya dibuat sekali
  per anggota, pada periode pertama anggota memenuhi syarat dengan nominal positif;
  Simpanan Wajib dibuat per periode.

## Perubahan database dan permission

`scripts/01-init-db.sql` mendapat tabel konfigurasi, riwayat konfigurasi, override
nominal, tagihan, index, konfigurasi default bagi koperasi baru, dan pengisian
konfigurasi awal bagi koperasi yang sudah ada saat script init dijalankan.
`scripts/02-seed.sql` mendapat permission `simpanan.view` dan `simpanan.config`.

**Tidak ada script SQL yang dijalankan terhadap database**, termasuk database
deployment. Perubahan skema baru tersedia di script init dan harus ditinjau serta
dijalankan secara terencana sebelum endpoint dipakai pada database yang sudah
berjalan. Test unit dan validasi OpenAPI tidak membuktikan DDL atau query berhasil
dijalankan terhadap PostgreSQL.

## Perubahan onboarding yang ditunda

Endpoint dan layanan untuk membuat data individu tanpa akun, mengunggah dokumen bagi
individu tersebut, membuat draft pendaftaran atas nama individu, dan mengirimkannya
untuk review oleh pengurus telah dihapus dari perubahan ini. Query pendaftaran juga
tetap memerlukan akun yang terkait dengan individu.

Tidak ada mekanisme pembuatan akun atau password sementara maupun aktivasi akun yang
ditambahkan. Perubahan alur persetujuan keanggotaan yang sudah ada—termasuk pemilihan
jenis anggota final oleh pengurus dan alasan untuk Anggota Luar Biasa—tetap
dipertahankan; pembersihan ini hanya membatalkan jalur onboarding yang belum diminta
untuk diteruskan.

## Kegagalan test selama pengembangan

Empat kegagalan implementasi sementara yang ditemukan dan diperbaiki:

1. **Compile middleware gagal.** Middleware `RequireCooperativePermission` sempat
   ditempatkan di dalam fungsi `RequirePermission`, sehingga struktur Go tidak valid.
   Middleware dipindahkan ke scope yang benar.
2. **Compile handler gagal.** `user_handler.go` memakai `log.Printf` tanpa import
   `log`. Import yang diperlukan ditambahkan.
3. **Test dokumen panic.** Test
   `TestDokumenUploadRejectsInvalidInputBeforeUsingDependencies` memberikan
   dependency repository nil dan mengharapkan input tidak valid ditolak sebelum
   dependency dipakai. Sebagian validasi sebelumnya berjalan setelah pencarian
   individu, sehingga test panic. Validasi input dipastikan berjalan lebih dahulu.
4. **Build gagal setelah jalur onboarding ditunda.** Route `POST /anggota/individu`
   masih menunjuk ke handler yang sudah dihapus saat pembersihan onboarding.
   Route tersebut juga dihapus, lalu test dan vet dijalankan kembali.

Kegagalan tersebut berasal dari implementasi sementara selama pengerjaan, bukan
kegagalan yang masih tersisa pada verifikasi akhir. Setelah perbaikan, `go test
./...`, `go vet ./...`, validasi parse OpenAPI, dan `git diff --check` berhasil.

Satu percobaan validasi awal menjalankan `go test ./...` dan `go vet ./...` dari
root repository, bukan dari module Go di `services/api`; Go menolak pola tersebut
karena root tidak berisi module. Perintah yang sama kemudian dijalankan dari
`services/api` dan berhasil.

## Batasan verifikasi

- Belum ada test integrasi yang menjalankan query atau script DDL terhadap PostgreSQL.
- Belum ada transaksi pembayaran, jurnal debit/kredit, alokasi setoran, atau bukti
  pembayaran dalam cakupan ini.
- Generator S12 dan aturan tagihan diuji pada level unit; perilaku skema deployment
  tetap perlu diverifikasi setelah DDL diterapkan pada lingkungan database uji.
