# Koperasi Core System

Aplikasi koperasi dengan frontend Next.js, API Go, PostgreSQL, Redis, dan penyimpanan objek MinIO. Panduan ini untuk **instalasi baru di mesin lokal** menggunakan Docker Compose; jalankan perintah dari root repositori.

## 1. Prerequisite

- Git untuk mengambil repositori.
- Docker Engine dan plugin Docker Compose (`docker compose`); di Windows gunakan Docker Desktop dengan kontainer Linux. Pastikan daemon berjalan dan dapat menarik image dari internet.
- Port host **80**, **9000**, **9001**, dan **8080** tersedia. Compose juga mempublikasikan **443** (belum dikonfigurasi TLS) dan **8000** hanya pada `127.0.0.1`. Jika port bentrok, sesuaikan mapping di `compose.yaml` atau hentikan layanan lain.
- Terminal interaktif untuk membuat akun Ketua pertama. Go dan Node.js **tidak perlu diinstal di host** untuk alur Docker ini; image membangun API dengan Go 1.26 dan frontend dengan Node.js 20/pnpm.

## 2. Langkah-langkah instalasi

1. Clone repositori, lalu buka direktori `core-koperasi` di terminal. Jika repositori sudah tersedia, langsung buka direktori ini.
2. Salin contoh konfigurasi dan sesuaikan nilainya sesuai bagian 3. Contoh di PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

3. **Sebelum PostgreSQL pertama kali dijalankan**, ganti identitas koperasi contoh di `scripts/02-seed.sql` dengan data organisasi yang benar. SQL inisialisasi hanya dijalankan ketika volume database masih kosong.
4. Untuk instalasi baru, mulai layanan internal terlebih dahulu, lalu buat akun Ketua pertama melalui terminal interaktif:

   ```sh
   docker compose up -d --build postgres redis minio api
   docker compose exec api ./bootstrap-admin
   ```

   Masukkan nama lengkap, NIK 16 digit, email login, nomor anggota, nomor SK pengangkatan, dan kata sandi baru yang unik (minimal 16 karakter). Pastikan muncul pesan `Bootstrap Ketua pertama berhasil`. Jangan membuka aplikasi ke publik sebelum langkah ini selesai. Lihat [panduan bootstrap Ketua](docs/deploy/bootstrap-admin.md) untuk rincian dan prosedur bila terjadi kegagalan.
5. Setelah bootstrap berhasil, nyalakan frontend, reverse proxy, dan dokumentasi API:

   ```sh
   docker compose up -d --build frontend nginx swagger-ui
   ```

   Jangan gunakan `docker compose up -d --build` tanpa daftar layanan untuk setup lokal ini: perintah itu juga akan menyalakan `tunnel` dan `quick-tunnel`. Tunnel hanya boleh diaktifkan setelah konfigurasi dan pengamanan akses publik selesai.

## 3. Konfigurasi yang harus diubah

- **`.env`**: ganti `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `MINIO_ROOT_PASSWORD`/`MINIO_SECRET_KEY`, dan `JWT_SECRET` dengan nilai kuat yang berbeda. Samakan `MINIO_ACCESS_KEY` dengan `MINIO_ROOT_USER` serta `MINIO_SECRET_KEY` dengan `MINIO_ROOT_PASSWORD`. Biarkan `MINIO_ENDPOINT=minio:9000` untuk jaringan Compose dan `PORT=8000` agar sesuai dengan routing/healthcheck yang ada.
- **`infra/redis/redis.conf`**: file di repositori saat ini kosong, sedangkan API memakai `REDIS_PASSWORD` dari `.env`. Untuk menjalankan konfigurasi Compose saat ini, isi file tersebut secara lokal dengan `requirepass <nilai-REDIS_PASSWORD>` (tanpa tanda kurung sudut), **persis sama** dengan `.env`, sebelum menyalakan Redis. File ini dilacak Git: **jangan commit atau bagikan perubahan yang memuat password**. Untuk lingkungan bersama/produksi, gunakan pengelolaan secret yang aman; pengaturan Redis ini belum siap untuk produksi apa adanya.
- **`scripts/02-seed.sql`**: sesuaikan data koperasi contoh *sebelum* volume PostgreSQL dibuat. Mengedit seed setelah database terisi tidak memperbarui data yang sudah ada.
- **`FRONTEND_URL`**: untuk akses lokal via Nginx, ubah menjadi `http://localhost/` agar tautan email menuju alamat yang benar; nilai contoh `http://localhost:3000/` merujuk port frontend yang tidak dipublikasikan oleh Compose. Jika memakai domain lain, gunakan URL publik yang sesuai.
- **SMTP**: untuk menguji verifikasi email dan reset password, isi `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, dan `SMTP_FROM` dengan kredensial pengirim yang valid. Jika hanya menguji aplikasi tanpa pengiriman email, kosongkan `SMTP_HOST` agar mode stub aktif; contoh `.env.example` mengisi host Gmail tetapi mengosongkan kredensial.
- **Akses publik/TLS**: `infra/nginx/default.conf` hanya mendengarkan HTTP port 80 meskipun Compose mempublikasikan 443. Jangan menganggap HTTPS sudah aktif; atur TLS, hostname, dan pembatasan akses sebelum digunakan di luar mesin lokal. `NEXT_PUBLIC_API_URL` pada build Compose sudah disetel ke `/api`; `NEXT_PUBLIC_AUTH_API_URL` opsional dan default-nya juga `/api`.

Jaga `.env` dan semua kredensial tetap privat. Untuk upgrade instalasi yang sudah memiliki data, **jangan** ulangi bootstrap atau hapus volume; ikuti bagian upgrade pada [panduan bootstrap Ketua](docs/deploy/bootstrap-admin.md).

## 4. Verifikasi instalasi dan layanan

1. Jalankan `docker compose ps`. PostgreSQL, Redis, MinIO, API, Nginx, dan frontend harus berjalan; periksa status healthcheck yang tersedia. Jika startup masih berlangsung, tunggu lalu periksa ulang.
2. Buka `http://localhost/` untuk frontend, `http://localhost/api/health` untuk API (respons JSON berisi `"status":"ok"`), `http://localhost/nginx-health` untuk Nginx (`OK`), dan `http://localhost:8080/` untuk Swagger UI. Konsol MinIO tersedia di `http://localhost:9001/`.
3. Masuk ke frontend memakai email dan kata sandi Ketua yang dibuat saat bootstrap. Periksa data koperasi serta hak akses akun. Respons `/health` menunjukkan layanan API hidup, **bukan** bukti SMTP dapat mengirim email atau semua alur bisnis berfungsi.

## 5. Penanganan masalah umum

| Gejala | Pemeriksaan dan tindakan |
| --- | --- |
| `docker compose` tidak dikenali / daemon tidak tersedia | Instal atau jalankan Docker Desktop/Engine beserta plugin Compose; periksa `docker compose version` dan `docker info`. |
| API terus restart, log berisi `redis: ...` atau `AUTH` | Pastikan `infra/redis/redis.conf` berisi `requirepass` dengan nilai yang sama seperti `REDIS_PASSWORD` di `.env`, lalu restart Redis dan API. Healthcheck Redis saja tidak cukup membuktikan autentikasi API berhasil. |
| PostgreSQL gagal atau data koperasi tetap contoh | Periksa `docker compose logs postgres` dan isi `scripts/02-seed.sql`. Script init hanya berjalan pada volume baru; **jangan gunakan `docker compose down -v` untuk memperbaiki instalasi yang berisi data**. |
| Bootstrap ditolak / terminal tidak interaktif | Gunakan `docker compose exec api ./bootstrap-admin` dari terminal interaktif. CLI menolak database yang sudah mempunyai user; baca [panduan bootstrap](docs/deploy/bootstrap-admin.md), jangan menghapus volume untuk mengulang. |
| API gagal tersambung ke MinIO | Periksa health/log MinIO, nilai `MINIO_ENDPOINT=minio:9000`, dan kesamaan kredensial root/API di `.env`; API akan mencoba membuat bucket `MINIO_BUCKET` jika belum ada. |
| Halaman tidak terbuka / port sudah digunakan | Periksa `docker compose ps` dan `docker compose logs nginx frontend api`; kosongkan port 80 atau ubah mapping host di `compose.yaml`. Port 3000 frontend hanya tersedia di jaringan Compose. |
| Email tidak terkirim / tautan email salah | Periksa kredensial SMTP dan `FRONTEND_URL`. Mode stub (host SMTP kosong) tidak mengirim email; status `"configured"` pada `/health` tidak membuktikan koneksi SMTP berhasil. |
| Tunnel restart berulang / HTTPS port 443 gagal | Jangan jalankan layanan tunnel tanpa konfigurasi. Nginx saat ini hanya melayani HTTP; siapkan TLS secara terpisah sebelum mengekspos aplikasi. |

Untuk diagnosis lebih lanjut, jalankan `docker compose logs --tail=100 <nama-layanan>` (misalnya `api`, `redis`, atau `postgres`) tanpa membagikan log yang memuat data sensitif.

## 6. Flowchart (Google Drive)

Berikut link Google Drive untuk flowchart alur pengguna sistem (akun, keanggotaan, simpanan, dan unit usaha):

https://drive.google.com/drive/folders/1aFEoLBjIx3eKmf-WECoQfkKOTGTTSUPv?usp=sharing
