-- =====================================================================
-- MIGRASI 06: PENGUNDURAN DIRI ANGGOTA (KELUAR DARI KOPERASI)
-- =====================================================================
-- Idempoten: aman dijalankan ulang pada database existing.
-- =====================================================================

-- 1. Ketentuan AD/ART pengunduran diri per koperasi
CREATE TABLE IF NOT EXISTS ketentuan_pengunduran_diri (
    id_ketentuan SERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL UNIQUE REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    sumber_ketentuan VARCHAR(255) NOT NULL,
    catatan_masa_pemberitahuan TEXT NOT NULL,
    catatan_penyelesaian_kewajiban TEXT NOT NULL,
    catatan_pencairan_simpanan TEXT NOT NULL,
    dokumen_wajib JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Pengajuan pengunduran diri anggota
CREATE TABLE IF NOT EXISTS pengunduran_diri_anggota (
    id_pengajuan VARCHAR(40) PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    id_anggota INT NOT NULL REFERENCES anggota(id_anggota) ON DELETE RESTRICT,
    tanggal_pengajuan DATE NOT NULL DEFAULT CURRENT_DATE,
    alasan TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'Diajukan'
        CHECK (status IN (
            'Diajukan',
            'Ditinjau',
            'Menunggu_Pelunasan',
            'Disetujui',
            'Ditolak',
            'Dibatalkan'
        )),
    pernyataan_disetujui BOOLEAN NOT NULL DEFAULT TRUE,
    dokumen JSONB NOT NULL DEFAULT '[]'::jsonb,
    catatan_pengurus TEXT,
    alasan_penolakan TEXT,
    pemberitahuan_kewajiban TEXT,
    berita_acara_dibuat BOOLEAN NOT NULL DEFAULT FALSE,
    penyelesaian JSONB,
    diproses_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Maksimal 1 pengajuan aktif/berjalan per anggota pada satu waktu
CREATE UNIQUE INDEX IF NOT EXISTS uq_pengunduran_diri_anggota_aktif
    ON pengunduran_diri_anggota(id_anggota)
    WHERE status IN ('Diajukan', 'Ditinjau', 'Menunggu_Pelunasan');

CREATE INDEX IF NOT EXISTS idx_pengunduran_diri_koperasi_status
    ON pengunduran_diri_anggota(id_koperasi, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_pengunduran_diri_anggota_updated
    ON pengunduran_diri_anggota(id_anggota, updated_at DESC);

-- 3. Perluas tujuan dokumen agar mendukung unggahan berkas pengunduran diri
ALTER TABLE dokumen
    DROP CONSTRAINT IF EXISTS dokumen_tujuan_check;

ALTER TABLE dokumen
    ADD CONSTRAINT dokumen_tujuan_check
    CHECK (tujuan IN ('pendaftaran', 'akses_layanan', 'profil', 'pengunduran_diri'));

-- 4. Seed default ketentuan AD/ART untuk koperasi existing & koperasi baru
CREATE OR REPLACE FUNCTION buat_ketentuan_pengunduran_diri_default()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO ketentuan_pengunduran_diri (
        id_koperasi,
        sumber_ketentuan,
        catatan_masa_pemberitahuan,
        catatan_penyelesaian_kewajiban,
        catatan_pencairan_simpanan,
        dokumen_wajib
    ) VALUES (
        NEW.id_koperasi,
        'AD/ART Koperasi Bab IV Pasal 12',
        'Pengajuan diproses pengurus setelah verifikasi dokumen dan catatan keuangan selesai.',
        'Seluruh tunggakan simpanan wajib dan kewajiban lain wajib dilunasi sebelum penyusunan Berita Acara dan pencairan simpanan.',
        'Simpanan pokok, simpanan wajib, simpanan sukarela, dan hak SHU yang belum diambil dicairkan berdasarkan Berita Acara Penyelesaian.',
        '[
            {
                "kode": "surat_permohonan",
                "label": "Surat Permohonan Pengunduran Diri",
                "deskripsi": "Surat permohonan bertanda tangan anggota.",
                "wajib": true,
                "format_diterima": ["application/pdf", "image/jpeg", "image/png"],
                "maks_ukuran_byte": 5242880
            },
            {
                "kode": "foto_ktp",
                "label": "Foto / Scan KTP",
                "deskripsi": "Identitas KTP anggota aktif untuk verifikasi kesesuaian data.",
                "wajib": true,
                "format_diterima": ["image/jpeg", "image/png", "application/pdf"],
                "maks_ukuran_byte": 5242880
            },
            {
                "kode": "bukti_kepemilikan_simpanan",
                "label": "Bukti Kepemilikan Simpanan / Buku Anggota",
                "deskripsi": "Bukti kepemilikan simpanan atau buku anggota.",
                "wajib": true,
                "format_diterima": ["application/pdf", "image/jpeg", "image/png"],
                "maks_ukuran_byte": 5242880
            }
        ]'::jsonb
    )
    ON CONFLICT (id_koperasi) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_koperasi_ketentuan_pengunduran_diri ON koperasi;

CREATE TRIGGER trg_koperasi_ketentuan_pengunduran_diri
AFTER INSERT ON koperasi
FOR EACH ROW EXECUTE FUNCTION buat_ketentuan_pengunduran_diri_default();

INSERT INTO ketentuan_pengunduran_diri (
    id_koperasi,
    sumber_ketentuan,
    catatan_masa_pemberitahuan,
    catatan_penyelesaian_kewajiban,
    catatan_pencairan_simpanan,
    dokumen_wajib
)
SELECT
    id_koperasi,
    'AD/ART Koperasi Bab IV Pasal 12',
    'Pengajuan diproses pengurus setelah verifikasi dokumen dan catatan keuangan selesai.',
    'Seluruh tunggakan simpanan wajib dan kewajiban lain wajib dilunasi sebelum penyusunan Berita Acara dan pencairan simpanan.',
    'Simpanan pokok, simpanan wajib, simpanan sukarela, dan hak SHU yang belum diambil dicairkan berdasarkan Berita Acara Penyelesaian.',
    '[
        {
            "kode": "surat_permohonan",
            "label": "Surat Permohonan Pengunduran Diri",
            "deskripsi": "Surat permohonan bertanda tangan anggota.",
            "wajib": true,
            "format_diterima": ["application/pdf", "image/jpeg", "image/png"],
            "maks_ukuran_byte": 5242880
        },
        {
            "kode": "foto_ktp",
            "label": "Foto / Scan KTP",
            "deskripsi": "Identitas KTP anggota aktif untuk verifikasi kesesuaian data.",
            "wajib": true,
            "format_diterima": ["image/jpeg", "image/png", "application/pdf"],
            "maks_ukuran_byte": 5242880
        },
        {
            "kode": "bukti_kepemilikan_simpanan",
            "label": "Bukti Kepemilikan Simpanan / Buku Anggota",
            "deskripsi": "Bukti kepemilikan simpanan atau buku anggota.",
            "wajib": true,
            "format_diterima": ["application/pdf", "image/jpeg", "image/png"],
            "maks_ukuran_byte": 5242880
        }
    ]'::jsonb
FROM koperasi
ON CONFLICT (id_koperasi) DO NOTHING;
