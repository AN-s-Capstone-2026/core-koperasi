-- =====================================================================
-- 09 — UNIT USAHA, BUKU KAS, RETAIL
-- Aditif + idempoten. Aman dijalankan berulang pada database berisi data.
-- Skema mengikuti docs/api/07-unit-usaha-endpoints.md dan
-- docs/api/09-retail-endpoints.md.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Unit usaha memakai entitas `unit_kerja` yang sudah ada (kontrak §F):
-- `id_unit_usaha` dipetakan ke `unit_kerja.id_unit_kerja`.
-- ---------------------------------------------------------------------
ALTER TABLE unit_kerja
    ADD COLUMN IF NOT EXISTS jenis_utama VARCHAR(40),
    ADD COLUMN IF NOT EXISTS modul_aktif JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_unit_kerja_koperasi_jenis
    ON unit_kerja (id_koperasi, jenis_utama);

-- Jenis unit usaha: katalog server-side (kontrak #5a).
CREATE TABLE IF NOT EXISTS jenis_unit_usaha (
    kode VARCHAR(40) PRIMARY KEY,
    nama VARCHAR(100) NOT NULL,
    deskripsi TEXT,
    modul_default JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(20) NOT NULL DEFAULT 'Aktif'
        CHECK (status IN ('Aktif', 'Nonaktif'))
);

INSERT INTO jenis_unit_usaha (kode, nama, deskripsi, modul_default, status) VALUES
    ('TOKO_BARANG', 'Toko / Barang',
     'Penjualan barang dan pengelolaan persediaan.',
     '["BUKU_KAS","TIM_PENGELOLA","KATALOG_BARANG","PEMBELIAN","PENJUALAN","INVENTARIS"]'::jsonb,
     'Aktif'),
    ('SIMPAN_PINJAM', 'Simpan Pinjam',
     'Layanan simpanan dan pinjaman anggota.',
     '["BUKU_KAS","TIM_PENGELOLA","PRODUK_SIMPANAN","PINJAMAN","ANGSURAN","PENAGIHAN"]'::jsonb,
     'Aktif'),
    ('PEMASARAN', 'Pemasaran',
     'Pemasaran dan distribusi hasil anggota.',
     '["BUKU_KAS","TIM_PENGELOLA","GRADING","PACKAGING","OFFTAKER","DISTRIBUSI_HASIL"]'::jsonb,
     'Aktif'),
    ('PRODUKSI_PENGOLAHAN', 'Produksi / Pengolahan',
     'Pengolahan bahan baku menjadi produk.',
     '["BUKU_KAS","TIM_PENGELOLA","BAHAN_BAKU","BATCH_PRODUKSI","HASIL_PRODUKSI","QUALITY_CONTROL","ASET_PRODUKSI"]'::jsonb,
     'Aktif'),
    ('JASA', 'Jasa',
     'Layanan jasa, penyewaan, dan PPOB.',
     '["BUKU_KAS","TIM_PENGELOLA","KATALOG_LAYANAN","BOOKING","PENYEWAAN_ASET","PPOB","PEMELIHARAAN"]'::jsonb,
     'Aktif')
ON CONFLICT (kode) DO NOTHING;

-- ---------------------------------------------------------------------
-- Template hak akses pengelola (docs/api/11-pengelola-access-endpoints.md)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS access_template (
    id_template VARCHAR(120) PRIMARY KEY,
    id_koperasi INT REFERENCES koperasi(id_koperasi) ON DELETE CASCADE,
    code VARCHAR(60) NOT NULL,
    name VARCHAR(120) NOT NULL,
    description TEXT,
    source VARCHAR(10) NOT NULL CHECK (source IN ('SYSTEM', 'CUSTOM')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (
        (source = 'SYSTEM' AND id_koperasi IS NULL)
        OR (source = 'CUSTOM' AND id_koperasi IS NOT NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_access_template_custom_code
    ON access_template (id_koperasi, LOWER(code))
    WHERE source = 'CUSTOM';

CREATE TABLE IF NOT EXISTS access_template_permission (
    id_template VARCHAR(120) NOT NULL
        REFERENCES access_template(id_template) ON DELETE CASCADE,
    kode_permission VARCHAR(50) NOT NULL
        REFERENCES permission(kode_permission) ON DELETE RESTRICT,
    PRIMARY KEY (id_template, kode_permission)
);

-- Template sistem awal.
INSERT INTO access_template (id_template, id_koperasi, code, name, description, source) VALUES
    ('system:kepala-unit', NULL, 'KEPALA_UNIT', 'Kepala Unit',
     'Pengelola penuh atas satu unit usaha.', 'SYSTEM'),
    ('system:petugas-operasional', NULL, 'PETUGAS_OPERASIONAL', 'Petugas Operasional',
     'Pencatatan transaksi harian unit.', 'SYSTEM'),
    ('system:administrasi-unit', NULL, 'ADMINISTRASI_UNIT', 'Administrasi Unit',
     'Administrasi master barang dan pemasok.', 'SYSTEM')
ON CONFLICT (id_template) DO NOTHING;

-- Kode permission baru dibuat pada scripts/11; INSERT ini memakai SELECT +
-- WHERE EXISTS supaya skrip tetap aman bila dijalankan sebelum 11.
INSERT INTO access_template_permission (id_template, kode_permission)
SELECT v.id_template, v.kode_permission
FROM (VALUES
    ('system:kepala-unit', 'unit_usaha.view'),
    ('system:kepala-unit', 'unit_usaha.transaksi.view'),
    ('system:kepala-unit', 'unit_usaha.transaksi.create'),
    ('system:kepala-unit', 'unit_usaha.barang.view'),
    ('system:kepala-unit', 'unit_usaha.barang.manage'),
    ('system:kepala-unit', 'unit_usaha.pembelian.view'),
    ('system:kepala-unit', 'unit_usaha.pembelian.create'),
    ('system:kepala-unit', 'unit_usaha.penjualan.view'),
    ('system:kepala-unit', 'unit_usaha.penjualan.create'),
    ('system:kepala-unit', 'buku_kas.view'),
    ('system:petugas-operasional', 'unit_usaha.view'),
    ('system:petugas-operasional', 'unit_usaha.transaksi.view'),
    ('system:petugas-operasional', 'unit_usaha.transaksi.create'),
    ('system:petugas-operasional', 'buku_kas.view'),
    ('system:administrasi-unit', 'unit_usaha.view'),
    ('system:administrasi-unit', 'unit_usaha.barang.view'),
    ('system:administrasi-unit', 'unit_usaha.barang.manage'),
    ('system:administrasi-unit', 'unit_usaha.pembelian.view'),
    ('system:administrasi-unit', 'pemasok.manage')
) AS v(id_template, kode_permission)
WHERE EXISTS (
    SELECT 1 FROM permission p WHERE p.kode_permission = v.kode_permission
)
ON CONFLICT DO NOTHING;

-- Pengelola: satu template aktif + satu unit aktif (docs/api/11).
ALTER TABLE pengelola
    ADD COLUMN IF NOT EXISTS id_template VARCHAR(120)
    REFERENCES access_template(id_template) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_pengelola_template ON pengelola(id_template);

-- ---------------------------------------------------------------------
-- Kategori transaksi unit (kontrak 07 #9)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS kategori_transaksi_unit (
    id_kategori SERIAL PRIMARY KEY,
    kode VARCHAR(50) NOT NULL UNIQUE,
    nama VARCHAR(100) NOT NULL,
    jenis VARCHAR(20) NOT NULL CHECK (jenis IN ('Pemasukan', 'Pengeluaran')),
    -- Kategori simpanan anggota tidak boleh muncul pada form transaksi unit
    -- (docs/api/09 baris 45). Ditandai di sini agar filter bisa ditegakkan.
    khusus_simpanan BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(20) NOT NULL DEFAULT 'Aktif'
        CHECK (status IN ('Aktif', 'Nonaktif'))
);

INSERT INTO kategori_transaksi_unit (kode, nama, jenis, khusus_simpanan, status) VALUES
    ('PENJUALAN', 'Penjualan', 'Pemasukan', FALSE, 'Aktif'),
    ('PENDAPATAN_JASA', 'Pendapatan Jasa', 'Pemasukan', FALSE, 'Aktif'),
    ('PENYERTAAN_MODAL', 'Penyertaan Modal Koperasi', 'Pemasukan', FALSE, 'Aktif'),
    ('PEMBELIAN_STOK', 'Pembelian Stok', 'Pengeluaran', FALSE, 'Aktif'),
    ('BEBAN_OPERASIONAL', 'Beban Operasional', 'Pengeluaran', FALSE, 'Aktif'),
    ('BEBAN_GAJI', 'Beban Gaji', 'Pengeluaran', FALSE, 'Aktif'),
    ('PENGEMBALIAN_MODAL', 'Pengembalian Modal Koperasi', 'Pengeluaran', FALSE, 'Aktif'),
    ('SETORAN_SIMPANAN', 'Setoran Simpanan Anggota', 'Pemasukan', TRUE, 'Aktif'),
    ('PENARIKAN_SIMPANAN', 'Penarikan Simpanan Anggota', 'Pengeluaran', TRUE, 'Aktif')
ON CONFLICT (kode) DO NOTHING;

-- ---------------------------------------------------------------------
-- Transaksi unit usaha (kontrak 07 #12–#14) — append-only + reversal
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transaksi_unit_usaha (
    id_transaksi SERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    id_unit_kerja INT NOT NULL REFERENCES unit_kerja(id_unit_kerja) ON DELETE RESTRICT,
    no_referensi VARCHAR(80) NOT NULL UNIQUE,
    jenis VARCHAR(20) NOT NULL CHECK (jenis IN ('Pemasukan', 'Pengeluaran')),
    id_kategori INT NOT NULL REFERENCES kategori_transaksi_unit(id_kategori) ON DELETE RESTRICT,
    nominal BIGINT NOT NULL CHECK (nominal > 0),
    tanggal_transaksi DATE NOT NULL,
    metode VARCHAR(20) NOT NULL CHECK (metode IN ('Tunai', 'Transfer')),
    referensi_eksternal VARCHAR(120),
    deskripsi TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Tercatat'
        CHECK (status IN ('Tercatat', 'Dibalik')),
    dicatat_oleh INT NOT NULL REFERENCES users(id_user) ON DELETE RESTRICT,
    -- Pembalikan tertaut (tidak mengubah baris asli).
    id_transaksi_asal INT REFERENCES transaksi_unit_usaha(id_transaksi) ON DELETE RESTRICT,
    alasan_pembalikan TEXT,
    dibalik_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    dibalik_pada TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_transaksi_unit_pembalikan
    ON transaksi_unit_usaha (id_transaksi_asal)
    WHERE id_transaksi_asal IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transaksi_unit_unit_tanggal
    ON transaksi_unit_usaha (id_unit_kerja, tanggal_transaksi DESC, id_transaksi DESC);
CREATE INDEX IF NOT EXISTS idx_transaksi_unit_koperasi_tanggal
    ON transaksi_unit_usaha (id_koperasi, tanggal_transaksi DESC, id_transaksi DESC);

-- Ledger Buku Kas: append-only, satu baris per peristiwa sumber.
CREATE TABLE IF NOT EXISTS buku_kas (
    id_baris BIGSERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    id_unit_kerja INT REFERENCES unit_kerja(id_unit_kerja) ON DELETE RESTRICT,
    tanggal DATE NOT NULL,
    keterangan TEXT NOT NULL,
    kategori VARCHAR(120) NOT NULL,
    id_pelaku INT REFERENCES users(id_user) ON DELETE SET NULL,
    peran_pelaku VARCHAR(20),
    debit BIGINT NOT NULL DEFAULT 0 CHECK (debit >= 0),
    kredit BIGINT NOT NULL DEFAULT 0 CHECK (kredit >= 0),
    saldo_setelah BIGINT NOT NULL,
    sumber_jenis VARCHAR(30) NOT NULL
        CHECK (sumber_jenis IN ('Simpanan', 'Penarikan', 'Pembelian', 'Penjualan', 'Transaksi Unit', 'Pembalikan')),
    sumber_id BIGINT NOT NULL,
    sumber_referensi VARCHAR(80) NOT NULL,
    id_sumber_asal BIGINT,
    alasan_pembalikan TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'Tercatat'
        CHECK (status IN ('Tercatat', 'Dibalik')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (NOT (debit > 0 AND kredit > 0))
);

CREATE INDEX IF NOT EXISTS idx_buku_kas_koperasi_tanggal
    ON buku_kas (id_koperasi, tanggal, created_at, id_baris);
CREATE INDEX IF NOT EXISTS idx_buku_kas_unit_tanggal
    ON buku_kas (id_unit_kerja, tanggal, created_at, id_baris);
CREATE INDEX IF NOT EXISTS idx_buku_kas_pelaku
    ON buku_kas (id_pelaku);
CREATE UNIQUE INDEX IF NOT EXISTS uq_buku_kas_sumber
    ON buku_kas (sumber_jenis, sumber_id);

-- ---------------------------------------------------------------------
-- Master barang (kontrak 09 #1–#4)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS barang (
    id_barang SERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    id_unit_kerja INT NOT NULL REFERENCES unit_kerja(id_unit_kerja) ON DELETE RESTRICT,
    kode_barang VARCHAR(60) NOT NULL,
    nama_barang VARCHAR(150) NOT NULL,
    merek VARCHAR(100),
    jenis VARCHAR(100),
    varian VARCHAR(100),
    ukuran VARCHAR(100),
    satuan VARCHAR(40) NOT NULL,
    harga_jual_aktif BIGINT CHECK (harga_jual_aktif IS NULL OR harga_jual_aktif >= 0),
    stok_saat_ini INT NOT NULL DEFAULT 0 CHECK (stok_saat_ini >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'Aktif'
        CHECK (status IN ('Aktif', 'Nonaktif')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id_unit_kerja, kode_barang)
);

CREATE INDEX IF NOT EXISTS idx_barang_unit_status
    ON barang (id_unit_kerja, status);

CREATE TABLE IF NOT EXISTS harga_barang (
    id_harga BIGSERIAL PRIMARY KEY,
    id_barang INT NOT NULL REFERENCES barang(id_barang) ON DELETE CASCADE,
    harga_jual BIGINT NOT NULL CHECK (harga_jual >= 0),
    berlaku_dari TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ditetapkan_oleh INT REFERENCES users(id_user) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_harga_barang
    ON harga_barang (id_barang, berlaku_dari DESC);

CREATE TABLE IF NOT EXISTS mutasi_stok (
    id_mutasi BIGSERIAL PRIMARY KEY,
    id_barang INT NOT NULL REFERENCES barang(id_barang) ON DELETE RESTRICT,
    jenis VARCHAR(30) NOT NULL
        CHECK (jenis IN ('Pembelian', 'Penjualan', 'Pembalikan Pembelian', 'Pembalikan Penjualan')),
    jumlah_masuk INT NOT NULL DEFAULT 0 CHECK (jumlah_masuk >= 0),
    jumlah_keluar INT NOT NULL DEFAULT 0 CHECK (jumlah_keluar >= 0),
    stok_setelah INT NOT NULL CHECK (stok_setelah >= 0),
    hpp_per_unit BIGINT,
    sumber_jenis VARCHAR(20) NOT NULL CHECK (sumber_jenis IN ('Pembelian', 'Penjualan', 'Pembalikan')),
    sumber_id BIGINT NOT NULL,
    sumber_referensi VARCHAR(80) NOT NULL,
    id_sumber_asal BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_mutasi_stok_barang
    ON mutasi_stok (id_barang, created_at DESC, id_mutasi DESC);

-- ---------------------------------------------------------------------
-- Master pemasok (kontrak 09 #18–#20, opsional)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pemasok (
    id_pemasok SERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    nama VARCHAR(150) NOT NULL,
    alamat TEXT,
    nomor_telepon VARCHAR(30),
    status VARCHAR(20) NOT NULL DEFAULT 'Aktif'
        CHECK (status IN ('Aktif', 'Nonaktif')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pemasok_koperasi_nama
    ON pemasok (id_koperasi, LOWER(nama));

-- ---------------------------------------------------------------------
-- Pembelian stok (kontrak 09 #5–#8)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pembelian (
    id_pembelian SERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    id_unit_kerja INT NOT NULL REFERENCES unit_kerja(id_unit_kerja) ON DELETE RESTRICT,
    no_referensi VARCHAR(80) NOT NULL UNIQUE,
    tanggal_pembelian DATE NOT NULL,
    id_pemasok INT REFERENCES pemasok(id_pemasok) ON DELETE SET NULL,
    nama_pemasok VARCHAR(150) NOT NULL,
    nomor_faktur VARCHAR(120),
    total_pembelian BIGINT NOT NULL CHECK (total_pembelian > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'Tercatat'
        CHECK (status IN ('Tercatat', 'Dibalik')),
    id_baris_buku_kas BIGINT REFERENCES buku_kas(id_baris) ON DELETE SET NULL,
    id_pembelian_asal INT REFERENCES pembelian(id_pembelian) ON DELETE RESTRICT,
    alasan_pembalikan TEXT,
    dibalik_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    dibalik_pada TIMESTAMPTZ,
    dicatat_oleh INT NOT NULL REFERENCES users(id_user) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pembelian_pembalikan
    ON pembelian (id_pembelian_asal)
    WHERE id_pembelian_asal IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_pembelian_faktur_unit
    ON pembelian (id_unit_kerja, nomor_faktur)
    WHERE nomor_faktur IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pembelian_unit_tanggal
    ON pembelian (id_unit_kerja, tanggal_pembelian DESC, id_pembelian DESC);

CREATE TABLE IF NOT EXISTS pembelian_item (
    id_detail BIGSERIAL PRIMARY KEY,
    id_pembelian INT NOT NULL REFERENCES pembelian(id_pembelian) ON DELETE CASCADE,
    id_barang INT NOT NULL REFERENCES barang(id_barang) ON DELETE RESTRICT,
    jumlah INT NOT NULL CHECK (jumlah > 0),
    harga_beli_per_unit BIGINT NOT NULL CHECK (harga_beli_per_unit > 0),
    harga_jual_ditetapkan BIGINT,
    subtotal BIGINT NOT NULL CHECK (subtotal > 0)
);

CREATE INDEX IF NOT EXISTS idx_pembelian_item
    ON pembelian_item (id_pembelian);

-- ---------------------------------------------------------------------
-- Penjualan swalayan (kontrak 09 #14–#17)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS penjualan (
    id_penjualan SERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    id_unit_kerja INT NOT NULL REFERENCES unit_kerja(id_unit_kerja) ON DELETE RESTRICT,
    no_referensi VARCHAR(80) NOT NULL UNIQUE,
    tanggal_penjualan DATE NOT NULL,
    metode VARCHAR(20) NOT NULL CHECK (metode IN ('Tunai', 'Transfer')),
    jenis_pelanggan VARCHAR(20) NOT NULL
        CHECK (jenis_pelanggan IN ('Anggota', 'Umum')),
    id_anggota INT REFERENCES anggota(id_anggota) ON DELETE SET NULL,
    no_anggota_snapshot VARCHAR(50),
    nama_pelanggan_snapshot VARCHAR(150),
    referensi_eksternal VARCHAR(120),
    total_penjualan BIGINT NOT NULL CHECK (total_penjualan > 0),
    total_hpp BIGINT NOT NULL DEFAULT 0 CHECK (total_hpp >= 0),
    laba BIGINT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'Tercatat'
        CHECK (status IN ('Tercatat', 'Dibalik')),
    id_baris_buku_kas BIGINT REFERENCES buku_kas(id_baris) ON DELETE SET NULL,
    id_penjualan_asal INT REFERENCES penjualan(id_penjualan) ON DELETE RESTRICT,
    alasan_pembalikan TEXT,
    dibalik_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    dibalik_pada TIMESTAMPTZ,
    dicatat_oleh INT NOT NULL REFERENCES users(id_user) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (
        (jenis_pelanggan = 'Anggota' AND id_anggota IS NOT NULL)
        OR (jenis_pelanggan = 'Umum' AND id_anggota IS NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_penjualan_pembalikan
    ON penjualan (id_penjualan_asal)
    WHERE id_penjualan_asal IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_penjualan_unit_tanggal
    ON penjualan (id_unit_kerja, tanggal_penjualan DESC, id_penjualan DESC);
CREATE INDEX IF NOT EXISTS idx_penjualan_anggota
    ON penjualan (id_anggota, tanggal_penjualan DESC)
    WHERE id_anggota IS NOT NULL;

CREATE TABLE IF NOT EXISTS penjualan_item (
    id_detail BIGSERIAL PRIMARY KEY,
    id_penjualan INT NOT NULL REFERENCES penjualan(id_penjualan) ON DELETE CASCADE,
    id_barang INT NOT NULL REFERENCES barang(id_barang) ON DELETE RESTRICT,
    jumlah INT NOT NULL CHECK (jumlah > 0),
    harga_jual_per_unit BIGINT NOT NULL CHECK (harga_jual_per_unit > 0),
    subtotal BIGINT NOT NULL CHECK (subtotal > 0),
    hpp_per_unit BIGINT NOT NULL DEFAULT 0 CHECK (hpp_per_unit >= 0),
    total_hpp BIGINT NOT NULL DEFAULT 0 CHECK (total_hpp >= 0),
    laba BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_penjualan_item
    ON penjualan_item (id_penjualan);
