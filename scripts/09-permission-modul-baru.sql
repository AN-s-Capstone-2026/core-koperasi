-- =====================================================================
-- 11 — PERMISSION & GRANT UNTUK SELURUH MODUL BARU
-- Aditif + idempoten. Aman dijalankan berulang pada database berisi data.
-- Nama kode mengikuti docs/api/06-simpanan, 07-unit-usaha, 09-retail,
-- 11-pengelola-access, dan 12-rat.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Katalog permission
-- ---------------------------------------------------------------------
INSERT INTO permission (kode_permission, modul, aksi, deskripsi) VALUES
    -- Simpanan & Tagihan
    ('simpanan.view',               'simpanan',      'view',     'Lihat konfigurasi, tagihan, dan transaksi simpanan'),
    ('simpanan.record',             'simpanan',      'record',   'Catat setoran simpanan anggota'),
    ('simpanan.config',             'simpanan',      'config',   'Ubah nominal simpanan dan jalankan generator tagihan'),
    -- Unit usaha
    ('unit_usaha.view',             'unit_usaha',    'view',     'Lihat unit usaha dan ringkasannya'),
    ('unit_usaha.manage',           'unit_usaha',    'manage',   'Kelola unit usaha dan penugasan Pengelola'),
    ('unit_usaha.transaksi.view',   'unit_usaha',    'view',     'Lihat ledger transaksi unit'),
    ('unit_usaha.transaksi.create', 'unit_usaha',    'create',   'Catat transaksi unit'),
    ('unit_usaha.transaksi.reverse','unit_usaha',    'reverse',  'Balikkan transaksi unit'),
    ('dana_koperasi.view',          'dana_koperasi', 'view',     'Lihat total dana koperasi'),
    -- Retail
    ('unit_usaha.barang.view',      'barang',        'view',     'Lihat master barang dan stok'),
    ('unit_usaha.barang.manage',    'barang',        'manage',   'Kelola master barang dan harga jual'),
    ('unit_usaha.pembelian.view',   'pembelian',     'view',     'Lihat pembelian stok unit'),
    ('unit_usaha.pembelian.create', 'pembelian',     'create',   'Catat pembelian stok'),
    ('unit_usaha.pembelian.reverse','pembelian',     'reverse',  'Balikkan pembelian stok'),
    ('unit_usaha.penjualan.view',   'penjualan',     'view',     'Lihat penjualan unit'),
    ('unit_usaha.penjualan.create', 'penjualan',     'create',   'Catat penjualan unit'),
    ('unit_usaha.penjualan.reverse','penjualan',     'reverse',  'Balikkan penjualan unit'),
    ('buku_kas.view',               'buku_kas',      'view',     'Lihat Buku Kas sesuai scope peran'),
    ('buku_kas.export',             'buku_kas',      'export',   'Ekspor Buku Kas'),
    ('pemasok.manage',              'pemasok',       'manage',   'Kelola master pemasok'),
    -- Akses pengelola
    ('access_template.view',        'access_template','view',    'Lihat template hak akses Pengelola'),
    ('access_template.create',      'access_template','create',  'Buat atau duplikasi template hak akses'),
    ('access_template.update',      'access_template','update',  'Ubah template hak akses kustom'),
    ('access_template.delete',      'access_template','delete',  'Hapus template hak akses kustom'),
    ('unit.manager.assign',         'pengelola',     'assign',   'Tetapkan template hak akses Pengelola'),
    -- RAT
    ('rat.view',                    'rat',           'view',     'Lihat jadwal, agenda, dan dokumen RAT'),
    ('rat.manage',                  'rat',           'manage',   'Kelola jadwal dan status RAT'),
    ('rat.document.manage',         'rat',           'document', 'Unggah LPJ dan Rencana Anggaran'),
    ('rat.lhp.upload',              'rat',           'upload',   'Unggah LHP sebagai Pengawas'),
    ('rat.audit.view',              'rat',           'audit',    'Lihat seluruh versi dokumen RAT'),
    -- SHU (docs/api/10-shu-information-endpoints.md)
    ('shu.view',                    'shu',           'view',     'Lihat informasi dasar SHU koperasi'),
    -- Pelengkap modul pengurus
    ('anggota.update',              'anggota',       'update',   'Ubah data keanggotaan dan peran')
ON CONFLICT (kode_permission) DO NOTHING;

-- Alias lama: `anggota.manage` sudah dipakai kode backend dan seed lama.
-- Keduanya dipertahankan; grant diberikan ke keduanya agar konsisten.
INSERT INTO permission (kode_permission, modul, aksi, deskripsi) VALUES
    ('pengurus.dashboard.view',     'pengurus',      'view',     'Akses dashboard pengurus')
ON CONFLICT (kode_permission) DO NOTHING;

-- ---------------------------------------------------------------------
-- Grant ke jabatan pengurus (Ketua, Sekretaris, Bendahara → id_jabatan 1..3)
-- dan pengawas (Ketua Pengawas, Anggota Pengawas → id_jabatan 4..5).
-- Mengikuti tabel peran pada dokumen kontrak: Pengurus penuh, Pengawas
-- hanya baca + unggah LHP.
-- ---------------------------------------------------------------------
WITH pengurus AS (
    SELECT DISTINCT h.id_koperasi, h.id_jabatan
    FROM struktural h
    WHERE h.status = 'Aktif'
      AND h.id_jabatan IN (1, 2, 3)
),
daftar AS (
    SELECT unnest(ARRAY[
        'simpanan.view', 'simpanan.record', 'simpanan.config',
        'unit_usaha.view', 'unit_usaha.manage',
        'unit_usaha.transaksi.view', 'unit_usaha.transaksi.create', 'unit_usaha.transaksi.reverse',
        'dana_koperasi.view',
        'unit_usaha.barang.view', 'unit_usaha.barang.manage',
        'unit_usaha.pembelian.view', 'unit_usaha.pembelian.create', 'unit_usaha.pembelian.reverse',
        'unit_usaha.penjualan.view', 'unit_usaha.penjualan.create', 'unit_usaha.penjualan.reverse',
        'buku_kas.view', 'buku_kas.export', 'pemasok.manage',
        'access_template.view', 'access_template.create', 'access_template.update',
        'access_template.delete', 'unit.manager.assign',
        'rat.view', 'rat.manage', 'rat.document.manage', 'rat.audit.view',
        'shu.view',
        'anggota.update'
    ]) AS kode_permission
)
INSERT INTO hak_akses_jabatan (
    id_koperasi, id_jabatan, kode_permission, id_unit_kerja, ditetapkan_oleh, tanggal_ditetapkan
)
SELECT p.id_koperasi, p.id_jabatan, d.kode_permission, NULL,
       (SELECT id_user FROM users ORDER BY id_user LIMIT 1),
       CURRENT_DATE
FROM pengurus p
CROSS JOIN daftar d
WHERE EXISTS (SELECT 1 FROM users)
ON CONFLICT DO NOTHING;

WITH pengawas AS (
    SELECT DISTINCT h.id_koperasi, h.id_jabatan
    FROM struktural h
    WHERE h.status = 'Aktif'
      AND h.id_jabatan IN (4, 5)
),
daftar AS (
    SELECT unnest(ARRAY[
        'rat.view', 'rat.lhp.upload', 'rat.audit.view',
        'buku_kas.view'
    ]) AS kode_permission
)
INSERT INTO hak_akses_jabatan (
    id_koperasi, id_jabatan, kode_permission, id_unit_kerja, ditetapkan_oleh, tanggal_ditetapkan
)
SELECT p.id_koperasi, p.id_jabatan, d.kode_permission, NULL,
       (SELECT id_user FROM users ORDER BY id_user LIMIT 1),
       CURRENT_DATE
FROM pengawas p
CROSS JOIN daftar d
WHERE EXISTS (SELECT 1 FROM users)
ON CONFLICT DO NOTHING;
