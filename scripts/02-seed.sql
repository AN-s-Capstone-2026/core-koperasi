-- =====================================================================
-- SEED DATA — Referensi wajib
-- Jalankan setelah init-db.sql
-- =====================================================================

-- 1. KOPERASI (1 baris — ganti dengan data asli)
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

-- 2. UNIT KERJA (minimal Kantor Pusat — wajib karena FK)
INSERT INTO unit_kerja (id_koperasi, nama_unit, jenis, status) VALUES
    (1, 'Kantor Pusat', 'Kantor Pusat', 'Aktif');

-- 3. JABATAN (5 jabatan sesuai UU Perkoperasian)
INSERT INTO jabatan (nama_jabatan, tingkat) VALUES
    ('Ketua', 1),
    ('Sekretaris', 2),
    ('Bendahara', 2),
    ('Ketua Pengawas', 1),
    ('Anggota Pengawas', 2);

-- 4. JENIS ANGGOTA
INSERT INTO jenis_anggota (id_koperasi, nama_jenis, urutan, status) VALUES
    (1, 'Anggota Penuh', 1, 'Aktif'),
    (1, 'Anggota Luar Biasa', 2, 'Aktif'),
    (1, 'Calon Anggota', 3, 'Aktif');

-- 5. PERMISSION
INSERT INTO permission (kode_permission, modul, aksi, deskripsi) VALUES
    ('user.view.all',          'user',          'view',   'Lihat semua user'),
    ('user.manage',            'user',          'manage', 'Update status user'),
    ('koperasi.update',        'koperasi',      'update', 'Update info koperasi'),
    ('jenis_anggota.manage',   'jenis_anggota', 'manage', 'CRUD jenis anggota'),
    ('pendaftaran.review',     'pendaftaran',   'review', 'Review pendaftaran anggota'),
    ('anggota.view.all',       'anggota',       'view',   'Lihat semua anggota'),
    ('anggota.manage',         'anggota',       'manage', 'Update data anggota'),
    ('anggota.keluarkan',      'anggota',       'delete', 'Keluarkan anggota'),
    ('pengelola.view.all',     'pengelola',     'view',   'Lihat semua pengelola'),
    ('pengelola.manage',       'pengelola',     'manage', 'CRUD pengelola'),
    ('struktural.manage',      'struktural',    'manage', 'Aktifkan jabatan di koperasi'),
    ('jabatan_anggota.assign', 'jabatan',       'assign', 'Angkat/copot jabatan'),
    ('hak_akses.view',         'hak_akses',     'view',   'Lihat hak akses'),
    ('hak_akses.manage',       'hak_akses',     'manage', 'Assign/cabut hak akses'),
    ('audit_log.view',         'audit',         'view',   'Lihat audit log'),
    ('dokumen.verify',        'dokumen',       'verify', 'Verifikasi dokumen'),
    ('simpanan.view',          'simpanan',      'view',   'Lihat konfigurasi dan tagihan simpanan'),
    ('simpanan.record',        'simpanan',      'record', 'Mencatat transaksi setoran simpanan'),
    ('simpanan.config',        'simpanan',      'config', 'Mengubah konfigurasi simpanan dan generate tagihan');

-- 6. ROLE (disiapkan untuk multi-role — belum dipakai endpoint)
INSERT INTO role (nama, scope, id_jabatan) VALUES
    ('Ketua',            'koperasi', 1),
    ('Sekretaris',       'koperasi', 2),
    ('Bendahara',        'koperasi', 3),
    ('Ketua Pengawas',   'koperasi', 4),
    ('Anggota Pengawas', 'koperasi', 5),
    ('Anggota',          'koperasi', NULL),
    ('Pengelola',        'koperasi', NULL);

-- 7. STRUKTURAL (aktifkan 5 jabatan)
INSERT INTO struktural (id_koperasi, id_jabatan, urutan, status) VALUES
    (1, 1, 1, 'Aktif'),
    (1, 2, 2, 'Aktif'),
    (1, 3, 3, 'Aktif'),
    (1, 4, 4, 'Aktif'),
    (1, 5, 5, 'Aktif');
