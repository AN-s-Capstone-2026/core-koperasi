# 🗄️ BAGIAN 1: Database Spec

## A. Tabel

Urutan eksekusi (dependency-safe):

| # | Tabel | Kategori | Untuk Endpoint Apa |
|---|---|---|---|
| 1 | `koperasi` | Core | GET/PATCH /koperasi |
| 2 | `unit_kerja` | Core | Struktural scope, akses layanan (future) |
| 3 | `permission` | Katalog | RBAC check semua endpoint |
| 4 | `jabatan` | Katalog | Struktural, jabatan anggota |
| 5 | `individu` | Identitas | Profil, pendaftaran |
| 6 | `users` | Identitas | Auth (sudah ada) |
| 7 | `individu_telepon` | Identitas | Profil (sudah ada) |
| 8 | `jenis_anggota` | Keanggotaan | CRUD jenis anggota |
| 9 | `anggota` | Keanggotaan | Anggota management |
| 10 | `pendaftaran_anggota` | Keanggotaan | Alur pengajuan |
| 11 | `pengelola` | Kepegawaian | CRUD pengelola |
| 12 | `struktural` | Jabatan | Aktifkan jabatan per koperasi |
| 13 | `jabatan_anggota` | Jabatan | Angkat/copot pengurus |
| 14 | `hak_akses_jabatan` | Hak Akses | Permission via jabatan |
| 15 | `jenis_anggota_permission` | Hak Akses | Permission via jenis anggota |
| 16 | `hak_akses_pengelola` | Hak Akses | Permission via pengelola |
| 17 | `hak_user_istimewa` | Hak Akses | Permission exception |
| 18 | `dokumen` | Dokumen | Upload syarat |
| 19 | `keputusan` | Audit | Jejak keputusan (untuk aksi rapat) |
| 20 | `token` | Token | Auth (sudah ada) |
| 21 | `audit_log` | Audit | Log aktivitas |

## B. Tabel Disiapkan Tapi Belum Dipakai (4 tabel)

**Bikin tabelnya, biarkan kosong, tidak ada endpoint-nya sekarang:**

| # | Tabel | Alasan |
|---|---|---|
| 22 | `role` | Untuk multi-role (nanti) |
| 23 | `user_role_assignment` | Untuk multi-role (nanti) |
| 24 | `layanan` | Untuk akses layanan (nanti, tunggu unit usaha) |
| 25 | `akses_layanan` | Untuk akses layanan (nanti) |

**⚠️ Tabel `role` dan `user_role_assignment` wajib ada sekarang** karena `hak_akses_jabatan` dan `jenis_anggota_permission` nanti akan disatukan ke sistem role — biar migration lebih mudah.

## C. Seed Data — WAJIB Sebelum Dev Mulai

**File:** `scripts/seed.sql`

```sql
-- ============================================================
-- SEED DATA — WAJIB SEBELUM DEV MULAI
-- Jalankan setelah init-db.sql
-- ============================================================

-- 1. KOPERASI (1 baris, isi sesuai koperasi sebenarnya)
INSERT INTO koperasi (
    nama_koperasi, bentuk, jenis, nomor_induk_koperasi, no_badan_hukum,
    npwp, tanggal_pendirian, kota, kecamatan, desa, rt_rw,
    nomor_telpon, email, status
) VALUES (
    'Koperasi Sejahtera', 'Primer', 'Serba Usaha',
    'NIK-0000001', 'AHU-0000001.AH.01.26',
    '01.234.567.8-901.000', '2020-01-01',
    'Jakarta', 'Kebayoran Baru', 'Senayan', '001/002',
    '02112345678', 'koperasi@example.com', 'Aktif'
);

-- 2. UNIT KERJA (minimal 1 — Kantor Pusat)
INSERT INTO unit_kerja (id_koperasi, nama_unit, jenis, status) VALUES
    (1, 'Kantor Pusat', 'Kantor Pusat', 'Aktif');
-- Nanti bisa tambah: Unit Simpan Pinjam, Unit Toko, dll

-- 3. JABATAN (5 jabatan struktural — sesuai UU)
INSERT INTO jabatan (nama_jabatan, tingkat) VALUES
    ('Ketua', 1),
    ('Sekretaris', 2),
    ('Bendahara', 2),
    ('Ketua Pengawas', 1),
    ('Anggota Pengawas', 2);

-- 4. JENIS ANGGOTA (minimal 2 — sesuai AD/ART)
INSERT INTO jenis_anggota (id_koperasi, nama_jenis, urutan, status) VALUES
    (1, 'Anggota Penuh', 1, 'Aktif'),
    (1, 'Anggota Luar Biasa', 2, 'Aktif'),
    (1, 'Calon Anggota', 3, 'Aktif');

-- 5. PERMISSION (16 kode — semua privileged action)
INSERT INTO permission (kode_permission, modul, aksi, deskripsi) VALUES
    ('user.view.all',             'user',          'view',    'Lihat semua user'),
    ('user.manage',               'user',          'manage',  'Update status user'),
    ('koperasi.update',           'koperasi',      'update',  'Update info koperasi'),
    ('jenis_anggota.manage',      'jenis_anggota', 'manage',  'CRUD jenis anggota'),
    ('pendaftaran.review',        'pendaftaran',   'review',  'Review pendaftaran anggota'),
    ('anggota.view.all',          'anggota',       'view',    'Lihat semua anggota'),
    ('anggota.manage',            'anggota',       'manage',  'Update anggota'),
    ('anggota.keluarkan',         'anggota',       'delete',  'Keluarkan anggota'),
    ('pengelola.view.all',        'pengelola',     'view',    'Lihat semua pengelola'),
    ('pengelola.manage',          'pengelola',     'manage',  'CRUD pengelola'),
    ('struktural.manage',         'struktural',    'manage',  'Aktifkan/nonaktifkan jabatan'),
    ('jabatan_anggota.assign',    'jabatan',       'assign',  'Angkat/copot jabatan'),
    ('hak_akses.view',            'hak_akses',     'view',    'Lihat hak akses'),
    ('hak_akses.manage',          'hak_akses',     'manage',  'Assign/cabut hak akses'),
    ('audit_log.view',            'audit',         'view',    'Lihat audit log'),
    ('dokumen.verify',            'dokumen',       'verify',  'Verifikasi dokumen');

-- 6. ROLE (disiapkan untuk future multi-role — isi saja, belum dipakai)
INSERT INTO role (nama, scope, id_jabatan) VALUES
    ('Ketua',            'koperasi', 1),
    ('Sekretaris',       'koperasi', 2),
    ('Bendahara',        'koperasi', 3),
    ('Ketua Pengawas',   'koperasi', 4),
    ('Anggota Pengawas', 'koperasi', 5),
    ('Anggota',          'koperasi', NULL),
    ('Pengelola',        'koperasi', NULL);

-- 7. STRUKTURAL (aktifkan 5 jabatan di koperasi 1)
INSERT INTO struktural (id_koperasi, id_jabatan, urutan, status) VALUES
    (1, 1, 1, 'Aktif'),  -- Ketua
    (1, 2, 2, 'Aktif'),  -- Sekretaris
    (1, 3, 3, 'Aktif'),  -- Bendahara
    (1, 4, 4, 'Aktif'),  -- Ketua Pengawas
    (1, 5, 5, 'Aktif');  -- Anggota Pengawas
```

## D. Bootstrap Admin Pertama

**File:** `scripts/bootstrap-admin.sql`

**Buat manual via SQL** karena ini admin pertama (chicken-and-egg: tidak ada pengurus yang bisa approve).

```sql
-- ============================================================
-- BOOTSTRAP ADMIN PERTAMA
-- Ganti nilai di bawah sesuai data sebenarnya
-- Password hash di bawah = hasil hash "rahasia123" dengan Argon2id
-- Untuk generate hash baru, gunakan endpoint dev / pkg/hash
-- ============================================================

-- 1. Insert individu (Ketua Pertama)
INSERT INTO individu (
    nama_depan, nama_belakang, nik, tempat_lahir, tanggal_lahir,
    jenis_kelamin, kota, kecamatan, desa, rt_rw
) VALUES (
    'Admin', 'Pertama', '3201234567890001', 'Jakarta', '1990-01-01',
    'L', 'Jakarta', 'Kebayoran Baru', 'Senayan', '001/001'
) RETURNING id_individu;

-- 2. Insert user (email admin@koperasi.local, password: rahasia123)
INSERT INTO users (id_individu, email, password, email_terverifikasi, status)
VALUES (
    1,
    'admin@koperasi.local',
    '$argon2id$v=19$m=65536,t=2,p=1$REPLACE_SALT$REPLACE_HASH',
    TRUE,
    'Aktif'
) RETURNING id_user;

-- 3. Insert anggota (agar bisa jadi pengurus — UU: pengurus = anggota)
INSERT INTO anggota (
    id_koperasi, id_individu, id_jenis_anggota, no_anggota,
    tanggal_masuk, status_keanggotaan
) VALUES (
    1, 1, 1, 'A-0001', CURRENT_DATE, 'Aktif'
) RETURNING id_anggota;

-- 4. Angkat sebagai Ketua
INSERT INTO jabatan_anggota (
    id_anggota, id_jabatan, periode_mulai, periode_selesai,
    no_sk, tanggal_sk, status
) VALUES (
    1, 1, CURRENT_DATE, CURRENT_DATE + INTERVAL '2 years',
    'SK-001/2026', CURRENT_DATE, 'Aktif'
);

-- 5. Catat keputusan (bootstrap)
INSERT INTO keputusan (entitas, id_entitas, jenis, dasar, status, catatan)
VALUES (
    'jabatan_anggota', 1, 'angkat', 'bootstrap', 'sementara',
    'Pengurus pertama — menunggu ratifikasi Rapat Anggota Pertama'
);

-- 6. Assign SEMUA permission ke Ketua (lewat hak_akses_jabatan)
INSERT INTO hak_akses_jabatan (
    id_koperasi, id_jabatan, kode_permission,
    ditetapkan_oleh, tanggal_ditetapkan
)
SELECT 1, 1, kode_permission, 1, CURRENT_DATE
FROM permission;
```

**⚠️ Password hash:** Generate pakai CLI kecil atau manual via `pkg/hash`. Contoh:
```bash
cd services/api
cat > /tmp/hashgen.go <<'EOF'
package main
import ("fmt"; "koperasi-api/pkg/hash")
func main() {
    h, _ := hash.HashPassword("rahasia123")
    fmt.Println(h)
}
EOF
go run /tmp/hashgen.go
```

## E. Cek Lisensi Database

- [ ] 25 tabel dibuat
- [ ] Seed data 7 baris tabel referensi
- [ ] Bootstrap admin 1 user dengan password hash asli
- [ ] `admin@koperasi.local` bisa login
- [ ] `admin` punya jabatan Ketua
- [ ] `admin` punya semua 16 permission
- [ ] Test: `GET /me` return data admin lengkap
