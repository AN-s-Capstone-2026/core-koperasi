# Panduan operator: inisialisasi Ketua pertama

## Ringkasan

Deploy server **tidak otomatis menjadikan pengelolanya admin**. Pengelola server
menjalankan perintah lokal satu kali untuk membuat akun Ketua pertama. Koperasi
dibuat dari `scripts/02-seed.sql`; Ketua pertama adalah anggota koperasi itu.
Tidak ada endpoint HTTP untuk membuat admin awal. Setiap orang dengan kendali
atas host/database tetap memiliki akses administratif infrastruktur, sehingga
akses tersebut harus dibatasi terpisah dari hak akses aplikasi.

## Deployment baru (volume PostgreSQL kosong)

1. Siapkan `.env` privat, TLS dan backup. Jangan bagikan `.env` atau memasukkan
   kata sandi ke git, riwayat shell, argumen proses atau dokumen ini.
2. **Sebelum membuat volume database**, ganti data contoh koperasi di
   `scripts/02-seed.sql` dengan data organisasi yang benar. Database yang sudah
   berisi data **tidak** diperbarui dengan mengedit file seed.
3. Jangan buka frontend atau tunnel untuk umum sebelum bootstrap. Dari root
   repo di host yang berwenang, jalankan:

   ```sh
   docker compose up -d --build postgres redis minio api
   docker compose exec api ./bootstrap-admin
   ```

   Perintah `exec` membutuhkan terminal interaktif. Masukkan nama lengkap
   Ketua, NIK 16 digit, alamat email login, nomor anggota, nomor SK pengangkatan,
   lalu kata sandi **baru dan unik minimal 16 karakter** dua kali. Kata sandi
   tidak ditampilkan dan hanya disimpan sebagai hash Argon2id.
4. CLI harus menampilkan `Bootstrap Ketua pertama berhasil`. Jika gagal, lihat
   pesan, periksa seed dan koneksi; **jangan hapus volume atau data** untuk
   mengulang. Perintah ini menolak database dengan user apa pun, termasuk akun
   pendaftaran yang dibuat lebih dulu.
5. Setelah berhasil, hidupkan layanan publik:

   ```sh
   docker compose up -d --build
   ```

6. Login menggunakan email dan kata sandi yang tadi dimasukkan. Periksa
   `GET /me` untuk jabatan Ketua, permission, dan data koperasi. Catat dan
   jadwalkan ratifikasi keputusan pengangkatan pada Rapat Anggota Pertama;
   status keputusan bootstrap awal adalah `sementara`.

## Deployment lama / upgrade

- **Jangan jalankan bootstrap CLI pada database lama**. Volume PostgreSQL yang
  sudah ada tidak menjalankan ulang init SQL; CLI juga menolak semua database
  yang sudah punya user. Upgrade ini tidak merotasi akun lama secara otomatis.
- Jika instance lama pernah dibuat dengan `03-bootstrap-admin.sql`, anggap
  kata sandi lama dan token yang mungkin sudah terbit **terkompromi**. Batasi
  akses publik terlebih dahulu, lakukan backup, lalu melalui akun yang sah
  ubah kata sandinya ke kata sandi unik lewat fitur ganti kata sandi
  (`POST /me/change-password`). Alur tersebut mencabut token JWT user tersebut
  secara best-effort. Audit log, token aktif, dan pengguna lain perlu diperiksa.
  Jika akun tidak bisa diakses secara sah, minta prosedur pemulihan terkontrol
  dari pengelola database; jangan menjalankan bootstrap ulang atau membuang data.
- Simpan cadangan database dan secret di luar repo. Jika kredensial DB/JWT/SMTP
  pernah bocor, rotasi secara terpisah. Untuk menguji upgrade, gunakan salinan
  terisolasi, bukan database produksi.

## Perilaku keamanan dan batasan

- `scripts/03-bootstrap-admin.sql` lama dihapus dari repo saat ini, **namun
  tetap ada di riwayat git**. Jangan menganggap password lama menjadi rahasia.
- `compose.yaml` hanya memount daftar SQL yang diizinkan secara eksplisit;
  file SQL baru tidak otomatis ikut dijalankan. Tambahkan migration baru ke
  allowlist untuk database baru dan jalankan migration yang sesuai secara
  terkontrol pada database yang sudah berjalan.
- CLI hanya dijalankan oleh operator yang bisa `docker compose exec` ke API,
  menggunakan `DATABASE_URL` milik kontainer; tidak menerima password lewat
  opsi CLI, variable lingkungan, pipe, atau endpoint HTTP.
- Semua perubahan identitas, user, anggota, jabatan, keputusan, dan permission
  dilakukan dalam satu transaksi. CLI menolak database berisi user dan tidak
  memilih ID dengan asumsi bernilai 1. Akun pengurus berikutnya dikelola lewat
  mekanisme aplikasi biasa, bukan dengan perintah bootstrap ini.
- Password baru ditentukan operator sebelum login pertama; **belum ada fitur
  paksa ganti password saat login pertama**. Jangan gunakan kata sandi contoh.
