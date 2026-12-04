# Implementasi Simpanan & Tagihan L1–L7

Dokumen ini mencatat implementasi backend Simpanan & Tagihan tahap L1–L7, keputusan
bisnis yang diklarifikasi, batasan verifikasi, serta kegagalan test yang muncul selama
pengembangan. Spesifikasi endpoint tetap ada di
[`06-simpanan-endpoints.md`](./06-simpanan-endpoints.md) dan
[`simpanan-endpoints.md`](../../clients/web/simpanan-endpoints.md).

> Catatan fold (2026-12-04): dokumen ini adalah catatan pengembangan branch
> `feat/simpanan-frontend`. Implementasi yang dipertahankan setelah fold memakai
> arsitektur WIP `endpoints-integration`, bukan menyalin backend branch lama.

## Cakupan

| Tahap | Endpoint | Fungsi |
|---|---|---|
| L1 | S1–S4 | Membaca dan mengatur konfigurasi simpanan serta override nominal per periode |
| L2 | S5, S6, S12 | Daftar tagihan, ringkasan tagihan, dan generator tagihan manual |
| L3 | S7 | Matriks tagihan anggota per bulan |
| L4 | S9–S11 | Pencatatan setoran, riwayat transaksi, detail transaksi, serta alokasi pembayaran |
| L5 | S8 | Ringkasan simpanan per anggota dan akses data milik anggota sendiri |
| L6 | S13 | Pratinjau dampak perubahan konfigurasi tanpa menulis data |
| L7 | #9, #14 | Status/jabatan anggota dan kategori jabatan Pengurus/Pengawas |

Implementasi mencakup model, repository, service, handler, middleware permission,
skema OpenAPI, dan unit test logika bisnis.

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
  menunggak, jumlah invoice overdue secara kumulatif sampai `periode` query, dan
  pembayaran dari invoice dengan periode yang dipilih.
- S7 hanya menyertakan anggota yang memiliki invoice untuk tahun dan jenis simpanan
  yang dipilih; `meta.total` memakai kriteria yang sama.
- S12 dapat menjalankan generator secara manual. Simpanan Pokok hanya dibuat sekali
  per anggota, pada periode pertama anggota memenuhi syarat dengan nominal positif;
  Simpanan Wajib dibuat per periode.
- S9 menyimpan setoran sesuai jenis, memperbarui alokasi tagihan dalam satu transaksi,
  dan menggunakan `Idempotency-Key` dengan klaim atomik. Nomor referensi diurutkan
  per jenis simpanan dan bulan: `SP` untuk Pokok, `SW` untuk Wajib, serta `SS` untuk
  Sukarela.
- Saldo transaksi Sukarela merupakan saldo historis berdasarkan `tanggal_bayar`,
  dengan `id_transaksi` sebagai urutan stabil untuk transaksi pada tanggal yang sama.
  Saat setoran bertanggal lampau dicatat, saldo transaksi berikutnya dihitung ulang.
- S8 dan S10 mengizinkan anggota aktif membaca data miliknya sendiri; akses data
  anggota lain tetap memerlukan permission Pengurus. S11 hanya tersedia bagi
  pemegang `simpanan.view`.
- S13 menghitung dampak secara baca-saja; tidak ada konfigurasi atau tagihan yang
  ditulis selama pratinjau.
- L7 membedakan jabatan Pengawas dari Pengurus berdasarkan apakah nama jabatan
  mengandung kata `Pengawas` tanpa membedakan kapitalisasi. Tabel jabatan belum
  memiliki kolom kategori.

## Perubahan database dan permission

Pada branch asal, `scripts/01-init-db.sql` mendapat tabel konfigurasi, riwayat
konfigurasi, override nominal, tagihan, transaksi, alokasi pembayaran, dan
idempotensi. Pada hasil fold, migrasi tabel tersebut berada di
`scripts/08-simpanan-tagihan.sql`; perubahan branch lama pada script init tidak
diambil. `scripts/02-seed.sql` menyediakan permission
`simpanan.view`, `simpanan.config`, dan `simpanan.record`.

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
- Belum ada jurnal debit/kredit atau pencatatan buku besar. S9 menyimpan transaksi
  simpanan dan alokasi saja, sesuai cakupan spesifikasi yang dikonfirmasi.
- Unit test tidak menjalankan query atau script DDL terhadap PostgreSQL. Query,
  penguncian, constraint, dan alur idempotensi perlu diuji integrasi pada database
  uji setelah skema disiapkan.
