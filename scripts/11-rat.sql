-- =====================================================================
-- 10 — RAPAT ANGGOTA TAHUNAN (RAT) + OUTBOX NOTIFIKASI
-- Aditif + idempoten. Aman dijalankan berulang pada database berisi data.
-- Skema mengikuti docs/api/12-rat-endpoints.md §9.
-- =====================================================================

CREATE TABLE IF NOT EXISTS rat (
    id_rat SERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    tahun_buku SMALLINT NOT NULL CHECK (tahun_buku BETWEEN 1900 AND 2999),
    tanggal DATE NOT NULL,
    waktu_mulai TIME NOT NULL,
    mode VARCHAR(10) NOT NULL CHECK (mode IN ('Luring', 'Daring', 'Hybrid')),
    lokasi TEXT,
    tautan TEXT,
    agenda JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(20) NOT NULL DEFAULT 'Terjadwal'
        CHECK (status IN ('Terjadwal', 'Berlangsung', 'Selesai', 'Dibatalkan')),
    batas_upload_dokumen TIMESTAMPTZ NOT NULL,
    dibuat_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Aturan mode (kontrak §4)
    CHECK (
        (mode = 'Luring'  AND lokasi IS NOT NULL AND tautan IS NULL)
        OR (mode = 'Daring'  AND tautan IS NOT NULL AND lokasi IS NULL)
        OR (mode = 'Hybrid'  AND lokasi IS NOT NULL AND tautan IS NOT NULL)
    )
);

-- Hanya boleh ada satu RAT non-Dibatalkan per (koperasi, tahun buku).
CREATE UNIQUE INDEX IF NOT EXISTS uq_rat_aktif_tahun
    ON rat (id_koperasi, tahun_buku)
    WHERE status <> 'Dibatalkan';

CREATE INDEX IF NOT EXISTS idx_rat_koperasi_tanggal
    ON rat (id_koperasi, tahun_buku DESC, id_rat DESC);

CREATE TABLE IF NOT EXISTS dokumen_rat (
    id_dokumen SERIAL PRIMARY KEY,
    id_rat INT NOT NULL REFERENCES rat(id_rat) ON DELETE CASCADE,
    jenis VARCHAR(30) NOT NULL
        CHECK (jenis IN ('LPJ', 'Rencana Anggaran', 'LHP')),
    versi INT NOT NULL CHECK (versi > 0),
    object_key TEXT NOT NULL UNIQUE,
    nama_file_asli TEXT NOT NULL,
    mime VARCHAR(100) NOT NULL,
    ukuran BIGINT NOT NULL CHECK (ukuran > 0),
    checksum_sha256 CHAR(64) NOT NULL,
    status_scan VARCHAR(20) NOT NULL DEFAULT 'Bersih'
        CHECK (status_scan IN ('Menunggu', 'Bersih', 'Mencurigakan')),
    diunggah_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    peran_pengunggah VARCHAR(20) NOT NULL
        CHECK (peran_pengunggah IN ('Pengurus', 'Pengawas')),
    diunggah_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id_rat, jenis, versi)
);

CREATE INDEX IF NOT EXISTS idx_dokumen_rat
    ON dokumen_rat (id_rat, jenis, versi DESC);

CREATE TABLE IF NOT EXISTS riwayat_rat (
    id_riwayat BIGSERIAL PRIMARY KEY,
    id_rat INT NOT NULL REFERENCES rat(id_rat) ON DELETE CASCADE,
    jenis VARCHAR(40) NOT NULL,
    pesan TEXT NOT NULL,
    data_sebelum JSONB,
    data_sesudah JSONB,
    pelaku INT REFERENCES users(id_user) ON DELETE SET NULL,
    dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_riwayat_rat
    ON riwayat_rat (id_rat, dibuat_pada DESC, id_riwayat DESC);

-- ---------------------------------------------------------------------
-- Outbox event (kontrak §7). Ditulis dalam transaksi yang sama dengan
-- mutasi RAT sehingga kegagalan pengiriman tidak membatalkan perubahan.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notification_outbox (
    id_event BIGSERIAL PRIMARY KEY,
    event_id UUID NOT NULL DEFAULT gen_random_uuid(),
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE CASCADE,
    jenis VARCHAR(40) NOT NULL
        CHECK (jenis IN ('RAT_SCHEDULED', 'RAT_UPDATED', 'RAT_CANCELLED', 'RAT_DOCUMENT_AVAILABLE')),
    entitas VARCHAR(50) NOT NULL,
    id_entitas VARCHAR(50) NOT NULL,
    judul VARCHAR(150) NOT NULL,
    pesan TEXT NOT NULL,
    tautan VARCHAR(255),
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'diproses', 'selesai', 'gagal')),
    percobaan INT NOT NULL DEFAULT 0,
    tersedia_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    terakhir_error TEXT,
    dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    diproses_pada TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_outbox_event
    ON notification_outbox (event_id);

CREATE INDEX IF NOT EXISTS idx_notification_outbox_pending
    ON notification_outbox (tersedia_pada)
    WHERE status IN ('pending', 'gagal');
