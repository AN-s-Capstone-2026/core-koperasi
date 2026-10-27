-- =====================================================================
-- BOOTSTRAP ADMIN PERTAMA
-- Ganti $ARGON2_HASH dengan hash dari `go run ./cmd/hashgen <password>`
-- =====================================================================

BEGIN;

-- 1. Individu
INSERT INTO individu (
    nama_depan, nama_belakang, nik, tempat_lahir, tanggal_lahir,
    jenis_kelamin, kota, kecamatan, desa, rt_rw
) VALUES (
    'Admin', 'Pertama', '3201234567890001', 'Jakarta', '1990-01-01',
    'L', 'Jakarta', 'Kebayoran Baru', 'Senayan', '001/001'
);

-- 2. User (ganti email & hash)
INSERT INTO users (id_individu, email, password, email_terverifikasi, status)
VALUES (
    1,
    'admin@koperasi.local',
    '$argon2id$v=19$m=65536,t=2,p=1$XUABjXMhMDKz3cdoYTsvxQ$HUiChkit5oBbQ2+ond2+E3Yw0p17HvzzBXPE3RhycKs',
    TRUE,
    'Aktif'
);

-- 3. Anggota (pengurus wajib anggota)
INSERT INTO anggota (
    id_koperasi, id_individu, id_jenis_anggota, no_anggota,
    tanggal_masuk, status_keanggotaan
) VALUES (
    1, 1, 1, 'A-0001', CURRENT_DATE, 'Aktif'
);

-- 4. Jabatan Ketua
INSERT INTO jabatan_anggota (
    id_anggota, id_jabatan, periode_mulai, periode_selesai,
    no_sk, tanggal_sk, status
) VALUES (
    1, 1, CURRENT_DATE, CURRENT_DATE + INTERVAL '2 years',
    'SK-001/2026', CURRENT_DATE, 'Aktif'
);

-- 5. Keputusan bootstrap
INSERT INTO keputusan (entitas, id_entitas, jenis, dasar, status, catatan)
VALUES (
    'jabatan_anggota', 1, 'angkat', 'bootstrap', 'sementara',
    'Pengurus pertama — menunggu ratifikasi Rapat Anggota Pertama'
);

-- 6. Assign semua permission ke Ketua
INSERT INTO hak_akses_jabatan (
    id_koperasi, id_jabatan, kode_permission, id_unit_kerja,
    ditetapkan_oleh, tanggal_ditetapkan
)
SELECT 1, 1, kode_permission, NULL, 1, CURRENT_DATE
FROM permission;

COMMIT;
