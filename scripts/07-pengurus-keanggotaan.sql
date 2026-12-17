-- =====================================================================
-- 07 — PENGURUS & KEANGGOTAAN
-- Aditif + idempoten. Aman dijalankan berulang pada database berisi data.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Peran anggota (docs/api/06-pengurus-endpoints.md #20/#21)
-- Berbeda dari jabatan struktural: maksimal satu peran aktif per anggota.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS peran (
    id_peran SERIAL PRIMARY KEY,
    id_koperasi INT REFERENCES koperasi(id_koperasi) ON DELETE CASCADE,
    nama_peran VARCHAR(50) NOT NULL,
    urutan INT NOT NULL DEFAULT 1,
    status VARCHAR(20) NOT NULL DEFAULT 'Aktif'
        CHECK (status IN ('Aktif', 'Nonaktif')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Katalog peran global (id_koperasi NULL) unik per nama.
CREATE UNIQUE INDEX IF NOT EXISTS uq_peran_global_nama
    ON peran (LOWER(nama_peran))
    WHERE id_koperasi IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_peran_koperasi_nama
    ON peran (id_koperasi, LOWER(nama_peran))
    WHERE id_koperasi IS NOT NULL;

ALTER TABLE anggota
    ADD COLUMN IF NOT EXISTS id_peran INT REFERENCES peran(id_peran) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_anggota_peran ON anggota(id_peran);

-- Riwayat peran: peran lama ditutup, peran baru dicatat. Tidak dihapus.
CREATE TABLE IF NOT EXISTS riwayat_peran_anggota (
    id_riwayat_peran SERIAL PRIMARY KEY,
    id_anggota INT NOT NULL REFERENCES anggota(id_anggota) ON DELETE CASCADE,
    id_peran INT REFERENCES peran(id_peran) ON DELETE SET NULL,
    periode_mulai DATE NOT NULL,
    periode_selesai DATE,
    no_sk VARCHAR(100),
    tanggal_sk DATE,
    catatan TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'Aktif'
        CHECK (status IN ('Aktif', 'Selesai', 'Dibatalkan')),
    ditetapkan_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (periode_selesai IS NULL OR periode_selesai >= periode_mulai)
);

CREATE INDEX IF NOT EXISTS idx_riwayat_peran_anggota
    ON riwayat_peran_anggota (id_anggota, periode_mulai DESC);

-- Seed katalog peran global.
INSERT INTO peran (id_koperasi, nama_peran, urutan, status) VALUES
    (NULL, 'Pengurus', 1, 'Aktif'),
    (NULL, 'Pengawas', 2, 'Aktif'),
    (NULL, 'Pengelola', 3, 'Aktif'),
    (NULL, 'Anggota', 4, 'Aktif')
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- Konfigurasi pendaftaran (docs/api/06-pengurus-endpoints.md #4/#5)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS konfigurasi_pendaftaran (
    id_koperasi INT PRIMARY KEY REFERENCES koperasi(id_koperasi) ON DELETE CASCADE,
    status VARCHAR(10) NOT NULL DEFAULT 'Open'
        CHECK (status IN ('Open', 'Closed')),
    diperbarui_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS syarat_berkas_pendaftaran (
    id_syarat SERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE CASCADE,
    nama_berkas VARCHAR(150) NOT NULL,
    wajib BOOLEAN NOT NULL DEFAULT TRUE,
    tipe_file JSONB NOT NULL DEFAULT '["pdf"]'::jsonb,
    max_size_kb INT NOT NULL DEFAULT 2048 CHECK (max_size_kb > 0),
    urutan INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_syarat_berkas_koperasi
    ON syarat_berkas_pendaftaran (id_koperasi, urutan);

-- Berkas pendaftaran perlu menunjuk syarat yang dipenuhinya.
ALTER TABLE dokumen
    ADD COLUMN IF NOT EXISTS id_syarat INT
    REFERENCES syarat_berkas_pendaftaran(id_syarat) ON DELETE SET NULL;

-- Baris konfigurasi default untuk koperasi yang sudah ada.
INSERT INTO konfigurasi_pendaftaran (id_koperasi, status)
SELECT id_koperasi, 'Open' FROM koperasi
ON CONFLICT (id_koperasi) DO NOTHING;

-- ---------------------------------------------------------------------
-- Notifikasi in-app (dipakai modul RAT, lihat scripts/12)
-- Tabel dibuat di sini karena modul keanggotaan membaca status notifikasi
-- milik user. Lihat scripts/12-rat-notifikasi.sql untuk outbox RAT.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifikasi (
    id_notifikasi BIGSERIAL PRIMARY KEY,
    id_user INT NOT NULL REFERENCES users(id_user) ON DELETE CASCADE,
    id_koperasi INT REFERENCES koperasi(id_koperasi) ON DELETE CASCADE,
    event_id UUID,
    jenis VARCHAR(40) NOT NULL,
    judul VARCHAR(150) NOT NULL,
    pesan TEXT NOT NULL,
    entitas VARCHAR(50),
    id_entitas VARCHAR(50),
    tautan VARCHAR(255),
    dibaca_pada TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_notifikasi_event_user
    ON notifikasi (event_id, id_user)
    WHERE event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifikasi_user
    ON notifikasi (id_user, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifikasi_user_unread
    ON notifikasi (id_user)
    WHERE dibaca_pada IS NULL;
