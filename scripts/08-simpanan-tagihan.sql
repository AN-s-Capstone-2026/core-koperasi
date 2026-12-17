-- =====================================================================
-- 08 — SIMPANAN & TAGIHAN
-- Aditif + idempoten. Aman dijalankan berulang pada database berisi data.
-- Skema mengikuti docs/api/06-simpanan-endpoints.md.
-- =====================================================================

CREATE TABLE IF NOT EXISTS konfigurasi_simpanan (
    id_koperasi INT PRIMARY KEY REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    nominal_pokok BIGINT NOT NULL DEFAULT 0 CHECK (nominal_pokok >= 0),
    nominal_wajib BIGINT NOT NULL DEFAULT 0 CHECK (nominal_wajib >= 0),
    jatuh_tempo_hari SMALLINT NOT NULL DEFAULT 10 CHECK (jatuh_tempo_hari BETWEEN 1 AND 28),
    berlaku_mulai CHAR(7),
    diperbarui_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    diperbarui_pada TIMESTAMPTZ,
    CHECK (berlaku_mulai IS NULL OR berlaku_mulai ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);

CREATE TABLE IF NOT EXISTS riwayat_konfigurasi_simpanan (
    id_konfigurasi SERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    nominal_pokok BIGINT NOT NULL CHECK (nominal_pokok >= 0),
    nominal_wajib BIGINT NOT NULL CHECK (nominal_wajib >= 0),
    jatuh_tempo_hari SMALLINT NOT NULL CHECK (jatuh_tempo_hari BETWEEN 1 AND 28),
    berlaku_mulai CHAR(7) NOT NULL
        CHECK (berlaku_mulai ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    diperbarui_oleh INT NOT NULL REFERENCES users(id_user) ON DELETE RESTRICT,
    diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id_koperasi, berlaku_mulai)
);

CREATE TABLE IF NOT EXISTS nominal_simpanan_periode (
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    periode CHAR(7) NOT NULL CHECK (periode ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    nominal_wajib BIGINT NOT NULL CHECK (nominal_wajib >= 0),
    diubah_oleh INT NOT NULL REFERENCES users(id_user) ON DELETE RESTRICT,
    diubah_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_koperasi, periode)
);

CREATE TABLE IF NOT EXISTS tagihan_simpanan (
    id_tagihan SERIAL PRIMARY KEY,
    no_tagihan VARCHAR(120) NOT NULL UNIQUE,
    id_anggota INT NOT NULL REFERENCES anggota(id_anggota) ON DELETE RESTRICT,
    jenis_simpanan VARCHAR(10) NOT NULL CHECK (jenis_simpanan IN ('Pokok', 'Wajib')),
    periode CHAR(7) NOT NULL CHECK (periode ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    nominal BIGINT NOT NULL CHECK (nominal > 0),
    terbayar BIGINT NOT NULL DEFAULT 0 CHECK (terbayar >= 0 AND terbayar <= nominal),
    jatuh_tempo DATE NOT NULL,
    UNIQUE (id_anggota, jenis_simpanan, periode)
);

CREATE INDEX IF NOT EXISTS idx_tagihan_simpanan_periode
    ON tagihan_simpanan (periode, jenis_simpanan);
CREATE INDEX IF NOT EXISTS idx_tagihan_simpanan_anggota
    ON tagihan_simpanan (id_anggota, periode DESC);

CREATE TABLE IF NOT EXISTS transaksi_simpanan (
    id_transaksi SERIAL PRIMARY KEY,
    no_referensi VARCHAR(80) NOT NULL UNIQUE,
    id_anggota INT NOT NULL REFERENCES anggota(id_anggota) ON DELETE RESTRICT,
    jenis_simpanan VARCHAR(10) NOT NULL
        CHECK (jenis_simpanan IN ('Pokok', 'Wajib', 'Sukarela')),
    nominal BIGINT NOT NULL CHECK (nominal > 0),
    tanggal_bayar DATE NOT NULL,
    metode VARCHAR(20) NOT NULL CHECK (metode IN ('Tunai', 'Transfer')),
    dicatat_oleh INT NOT NULL REFERENCES users(id_user) ON DELETE RESTRICT,
    catatan TEXT,
    saldo_sebelum BIGINT,
    saldo_sesudah BIGINT,
    idempotency_key VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (
        (jenis_simpanan = 'Sukarela' AND saldo_sebelum IS NOT NULL AND saldo_sesudah IS NOT NULL)
        OR
        (jenis_simpanan <> 'Sukarela' AND saldo_sebelum IS NULL AND saldo_sesudah IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_transaksi_simpanan_anggota_tanggal
    ON transaksi_simpanan (id_anggota, tanggal_bayar DESC, id_transaksi DESC);
CREATE INDEX IF NOT EXISTS idx_transaksi_simpanan_jenis_tanggal
    ON transaksi_simpanan (jenis_simpanan, tanggal_bayar DESC);

CREATE TABLE IF NOT EXISTS alokasi_pembayaran (
    id_transaksi INT NOT NULL REFERENCES transaksi_simpanan(id_transaksi) ON DELETE RESTRICT,
    id_tagihan INT NOT NULL REFERENCES tagihan_simpanan(id_tagihan) ON DELETE RESTRICT,
    nominal BIGINT NOT NULL CHECK (nominal > 0),
    PRIMARY KEY (id_transaksi, id_tagihan)
);

CREATE INDEX IF NOT EXISTS idx_alokasi_pembayaran_tagihan
    ON alokasi_pembayaran (id_tagihan);

-- Klaim idempotensi dipakai bersama seluruh modul (simpanan, unit usaha,
-- retail, access template, RAT). Lihat docs/api/07, 09, 11, 12.
CREATE TABLE IF NOT EXISTS idempotency_key (
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    kunci VARCHAR(255) NOT NULL,
    request_hash CHAR(64) NOT NULL,
    status VARCHAR(20) NOT NULL
        CHECK (status IN ('in_progress', 'selesai', 'gagal')),
    http_status SMALLINT,
    response_body JSON,
    dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    kedaluwarsa TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (id_koperasi, kunci),
    CHECK (kedaluwarsa >= dibuat_pada + INTERVAL '30 days')
);

-- Konfigurasi default saat koperasi baru dibuat.
CREATE OR REPLACE FUNCTION buat_konfigurasi_simpanan_default()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO konfigurasi_simpanan (id_koperasi) VALUES (NEW.id_koperasi)
    ON CONFLICT (id_koperasi) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_koperasi_konfigurasi_simpanan ON koperasi;
CREATE TRIGGER trg_koperasi_konfigurasi_simpanan
AFTER INSERT ON koperasi
FOR EACH ROW EXECUTE FUNCTION buat_konfigurasi_simpanan_default();

INSERT INTO konfigurasi_simpanan (id_koperasi)
SELECT id_koperasi FROM koperasi
ON CONFLICT (id_koperasi) DO NOTHING;
