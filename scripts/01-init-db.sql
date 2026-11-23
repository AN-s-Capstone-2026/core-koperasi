-- =====================================================================
-- KOPERASI — INIT DATABASE (PostgreSQL)
-- =====================================================================
-- Urutan: dependency-safe, bisa langsung eksekusi.
-- Jalankan: psql -U koperasi -d koperasi -f scripts/init-db.sql
-- =====================================================================

--1.
--note
--Dipakai untuk 1 koperasi saja ini
--berarti dilanjutkan sampai ke simpanan pokok, wajib, sukarela

--2.
--Untuk Next -> Asignment role, pencatatan transaksi dan juga simpanan (simpanan dulu) -> bisa melihat anggota mana aja yang belum melihat simpanan wajib
--Dashboard tagihan anggota -> pengurus (Yang masih ada tagihan siapa aja biar traceable)

--3.
--Pencatatan transaksi, dan perhitungan tagihan -> pengurus
--setting nominal simpanan wajib dan pokok -> pengurus (Ada konfigurasi simpanan pokok itu berapa, wajib berapa -> landasan pelunasan hitungan simpanan pokok dan wajib)
--note simpanan wajib itu tiap bulan dan bentuknya kayak arisan
--Jadi masing-masing anggota itu punya data simpanan wajibnya tapi bisa dibayarnya terserah anggotanya mau berapa bulan sekaligus
--Bahkan bisa bayar beberapa bulan kedepan (?) Berarti harus bisa memfasilitasi pembayaran yang fluid
--kita bikin pas sebulan aja (minimal) atau lebih 
--interfacenya bisa ambil inspirasi tabel buku arisan misalnya (nama, tagihan, bulan, status bayar, tanggal bayar, dll)

--nanti perputaran uangnya di shu (belakangan)

--Flow untuk simpanan untuk UI UX juga di posting @Daffa 
--Pencatatan Transaksi = Nama, nomor anggota, lalu disimpan transaksi nya (untuk audit transaksi)

-- =====================================================================
-- RUMPUN 1: KOPERASI & UNIT USAHA
-- =====================================================================

CREATE TABLE koperasi (
    id_koperasi SERIAL PRIMARY KEY,
    nama_koperasi VARCHAR(100) NOT NULL,
    bentuk VARCHAR(50) NOT NULL,
    jenis VARCHAR(50) NOT NULL,
    nomor_induk_koperasi VARCHAR(50) NOT NULL UNIQUE,
    no_badan_hukum VARCHAR(50) NOT NULL UNIQUE,
    npwp VARCHAR(20) NOT NULL UNIQUE,
    tanggal_pendirian DATE NOT NULL,
    kota VARCHAR(50) NOT NULL,
    kecamatan VARCHAR(50) NOT NULL,
    desa VARCHAR(50) NOT NULL,
    rt_rw VARCHAR(50) NOT NULL,
    koordinat_x NUMERIC(10, 8),
    koordinat_y NUMERIC(11, 8),
    nomor_telpon VARCHAR(20) NOT NULL,
    email VARCHAR(100) NOT NULL,
    nomor_rekening VARCHAR(30),
    nama_bank VARCHAR(50),
    status VARCHAR(20) NOT NULL CHECK (status IN ('Aktif', 'Tidak Aktif', 'Dibubarkan')),
    tanggal_berlaku_sertifikat_nik DATE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
-- unit usaha
CREATE TABLE unit_kerja (
    id_unit_kerja SERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    nama_unit VARCHAR(100) NOT NULL,
    jenis VARCHAR(50) NOT NULL,
    deskripsi TEXT,
    alamat VARCHAR(255),
    status VARCHAR(20) NOT NULL CHECK (status IN ('Aktif', 'Nonaktif')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id_koperasi, nama_unit)
);


-- =====================================================================
-- RUMPUN 2: KATALOG GLOBAL
-- =====================================================================

CREATE TABLE permission (
    kode_permission VARCHAR(50) PRIMARY KEY,
    modul VARCHAR(50) NOT NULL,
    aksi VARCHAR(50) NOT NULL,
    deskripsi VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE jabatan (
    id_jabatan SERIAL PRIMARY KEY,
    nama_jabatan VARCHAR(50) NOT NULL UNIQUE,
    deskripsi VARCHAR(255),
    tingkat INT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE role (
    id_role SERIAL PRIMARY KEY,
    nama VARCHAR(50) NOT NULL UNIQUE,
    deskripsi VARCHAR(255),
    scope VARCHAR(20) NOT NULL CHECK (scope IN ('koperasi', 'unit')),
    id_jabatan INT REFERENCES jabatan(id_jabatan) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);


-- =====================================================================
-- RUMPUN 3: IDENTITAS
-- =====================================================================

CREATE TABLE individu (
    id_individu SERIAL PRIMARY KEY,
    nama_depan VARCHAR(50) NOT NULL,
    nama_belakang VARCHAR(50),
    nik VARCHAR(16) NOT NULL UNIQUE,
    tempat_lahir VARCHAR(50),
    tanggal_lahir DATE,
    jenis_kelamin CHAR(1) CHECK (jenis_kelamin IN ('L', 'P')),
    status_hidup VARCHAR(20) NOT NULL DEFAULT 'Hidup'
        CHECK (status_hidup IN ('Hidup', 'Meninggal')),
    kota VARCHAR(50),
    kecamatan VARCHAR(50),
    desa VARCHAR(50),
    rt_rw VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE users (
    id_user SERIAL PRIMARY KEY,
    id_individu INT UNIQUE REFERENCES individu(id_individu) ON DELETE RESTRICT,
    username VARCHAR(50) UNIQUE,
    email VARCHAR(255) UNIQUE,
    password VARCHAR(255),
    email_terverifikasi BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(20) NOT NULL CHECK (status IN ('Aktif', 'Nonaktif', 'Locked', 'Pending')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE individu_telepon (
    id_individu INT NOT NULL REFERENCES individu(id_individu) ON DELETE CASCADE,
    no_telepon VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_individu, no_telepon)
);


-- =====================================================================
-- RUMPUN 4: KEANGGOTAAN
-- =====================================================================

CREATE TABLE jenis_anggota (
    id_jenis_anggota SERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    nama_jenis VARCHAR(50) NOT NULL,
    deskripsi VARCHAR(255),
    urutan INT NOT NULL DEFAULT 1,
    status VARCHAR(20) NOT NULL CHECK (status IN ('Aktif', 'Nonaktif')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id_koperasi, nama_jenis)
);

CREATE TABLE anggota (
    id_anggota SERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    id_individu INT NOT NULL REFERENCES individu(id_individu) ON DELETE RESTRICT,
    id_jenis_anggota INT NOT NULL REFERENCES jenis_anggota(id_jenis_anggota) ON DELETE RESTRICT,
    id_unit_kerja INT REFERENCES unit_kerja(id_unit_kerja) ON DELETE SET NULL,
    no_anggota VARCHAR(50) NOT NULL,
    tanggal_masuk DATE NOT NULL,
    tanggal_keluar DATE,
    status_keanggotaan VARCHAR(20) NOT NULL
        CHECK (status_keanggotaan IN ('Aktif', 'Tidak Aktif', 'Calon', 'Keluar')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id_koperasi, no_anggota),
    UNIQUE (id_individu, id_koperasi)
);

CREATE TABLE pendaftaran_anggota (
    id_pendaftaran SERIAL PRIMARY KEY,
    id_individu INT NOT NULL REFERENCES individu(id_individu) ON DELETE RESTRICT,
    id_jenis_anggota INT NOT NULL REFERENCES jenis_anggota(id_jenis_anggota) ON DELETE RESTRICT,
    no_pendaftaran VARCHAR(50) NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'Draft'
        CHECK (status IN ('Draft', 'Submitted', 'In_Review', 'Approved', 'Rejected', 'Revision')),
    catatan_pengurus VARCHAR(500),
    diverifikasi_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    tanggal_submit TIMESTAMPTZ,
    tanggal_verifikasi TIMESTAMPTZ,
    id_anggota INT UNIQUE REFERENCES anggota(id_anggota) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_pendaftaran_anggota_individu_aktif
    ON pendaftaran_anggota(id_individu)
    WHERE status IN ('Draft', 'Submitted', 'In_Review', 'Revision');


-- =====================================================================
-- RUMPUN 5: KEPEGAWAIAN
-- =====================================================================

CREATE TABLE pengelola (
    id_karyawan SERIAL PRIMARY KEY,
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    id_individu INT NOT NULL REFERENCES individu(id_individu) ON DELETE RESTRICT,
    id_unit_kerja INT REFERENCES unit_kerja(id_unit_kerja) ON DELETE SET NULL,
    nip VARCHAR(30) NOT NULL,
    posisi_fungsional VARCHAR(50) NOT NULL,
    tanggal_masuk_kerja DATE NOT NULL,
    tanggal_keluar_kerja DATE,
    status VARCHAR(20) NOT NULL CHECK (status IN ('Aktif', 'Nonaktif', 'Cuti', 'Resign')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id_koperasi, nip),
    UNIQUE (id_individu, id_koperasi)
);


-- =====================================================================
-- RUMPUN 6: JABATAN STRUKTURAL
-- =====================================================================

CREATE TABLE struktural (
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE CASCADE,
    id_jabatan INT NOT NULL REFERENCES jabatan(id_jabatan) ON DELETE RESTRICT,
    urutan INT,
    status VARCHAR(20) NOT NULL CHECK (status IN ('Aktif', 'Nonaktif')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_koperasi, id_jabatan)
);

CREATE TABLE jabatan_anggota (
    id_anggota INT NOT NULL REFERENCES anggota(id_anggota) ON DELETE RESTRICT,
    id_jabatan INT NOT NULL REFERENCES jabatan(id_jabatan) ON DELETE RESTRICT,
    periode_mulai DATE NOT NULL,
    periode_selesai DATE,
    no_sk VARCHAR(50) NOT NULL,
    tanggal_sk DATE NOT NULL,
    status VARCHAR(20) NOT NULL
        CHECK (status IN ('Aktif', 'Selesai', 'Dibatalkan')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_anggota, id_jabatan)
);


-- =====================================================================
-- RUMPUN 7: HAK AKSES
-- =====================================================================

CREATE TABLE hak_akses_jabatan (
    id_koperasi INT NOT NULL,
    id_jabatan INT NOT NULL,
    kode_permission VARCHAR(50) NOT NULL REFERENCES permission(kode_permission) ON DELETE RESTRICT,
    id_unit_kerja INT REFERENCES unit_kerja(id_unit_kerja) ON DELETE CASCADE,
    -- NULL = koperasi-wide; filled = scope unit tertentu
    ditetapkan_oleh INT NOT NULL REFERENCES users(id_user) ON DELETE RESTRICT,
    tanggal_ditetapkan DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_koperasi, id_jabatan, kode_permission),  -- ← FIX: tanpa id_unit_kerja
    FOREIGN KEY (id_koperasi, id_jabatan)
        REFERENCES struktural(id_koperasi, id_jabatan) ON DELETE CASCADE
);

-- Unique: kombinasi (koperasi, jabatan, permission, unit) — NULL dianggap 0
CREATE UNIQUE INDEX uq_hak_akses_jabatan_unit
ON hak_akses_jabatan (id_koperasi, id_jabatan, kode_permission, COALESCE(id_unit_kerja, 0));

CREATE TABLE jenis_anggota_permission (
    id_jenis_anggota INT NOT NULL REFERENCES jenis_anggota(id_jenis_anggota) ON DELETE CASCADE,
    kode_permission VARCHAR(50) NOT NULL REFERENCES permission(kode_permission) ON DELETE RESTRICT,
    ditetapkan_oleh INT NOT NULL REFERENCES users(id_user) ON DELETE RESTRICT,
    tanggal_ditetapkan DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_jenis_anggota, kode_permission)
);

CREATE TABLE hak_akses_pengelola (
    id_karyawan INT NOT NULL REFERENCES pengelola(id_karyawan) ON DELETE CASCADE,
    kode_permission VARCHAR(50) NOT NULL REFERENCES permission(kode_permission) ON DELETE RESTRICT,
    ditetapkan_oleh INT NOT NULL REFERENCES users(id_user) ON DELETE RESTRICT,
    tanggal_ditetapkan DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_karyawan, kode_permission)
);

CREATE TABLE hak_user_istimewa (
    id_hak SERIAL PRIMARY KEY,
    id_user INT NOT NULL REFERENCES users(id_user) ON DELETE CASCADE,
    kode_permission VARCHAR(50) NOT NULL REFERENCES permission(kode_permission) ON DELETE RESTRICT,
    id_unit_kerja INT REFERENCES unit_kerja(id_unit_kerja) ON DELETE CASCADE,
    tanggal_mulai DATE NOT NULL,
    tanggal_selesai DATE,
    jenis VARCHAR(30) NOT NULL CHECK (jenis IN ('delegasi', 'override', 'exception', 'system')),
    alasan VARCHAR(255) NOT NULL,
    id_penerima INT NOT NULL REFERENCES users(id_user) ON DELETE RESTRICT,
    id_pemberi INT NOT NULL REFERENCES users(id_user) ON DELETE RESTRICT,
    status VARCHAR(20) NOT NULL CHECK (status IN ('Aktif', 'Kadaluarsa', 'Dicabut')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id_user, kode_permission, id_unit_kerja, tanggal_mulai)
);

CREATE TABLE user_role_assignment (
    id_assignment SERIAL PRIMARY KEY,
    id_user INT NOT NULL REFERENCES users(id_user) ON DELETE CASCADE,
    id_role INT NOT NULL REFERENCES role(id_role) ON DELETE RESTRICT,
    id_unit_kerja INT REFERENCES unit_kerja(id_unit_kerja) ON DELETE CASCADE,
    aktif BOOLEAN NOT NULL DEFAULT TRUE,
    periode_mulai DATE,
    periode_selesai DATE,
    ditetapkan_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id_user, id_role, id_unit_kerja)
);


-- =====================================================================
-- RUMPUN 8: LAYANAN (katalog — disiapkan, endpoint belum)
-- =====================================================================

CREATE TABLE layanan (
    id_layanan SERIAL PRIMARY KEY,
    id_unit_kerja INT NOT NULL REFERENCES unit_kerja(id_unit_kerja) ON DELETE RESTRICT,
    nama VARCHAR(100) NOT NULL,
    deskripsi TEXT,
    kategori VARCHAR(50),
    status VARCHAR(20) NOT NULL CHECK (status IN ('Aktif', 'Nonaktif')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id_unit_kerja, nama)
);

CREATE TABLE akses_layanan (
    id_akses SERIAL PRIMARY KEY,
    id_anggota INT NOT NULL REFERENCES anggota(id_anggota) ON DELETE CASCADE,
    id_layanan INT NOT NULL REFERENCES layanan(id_layanan) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'Pending'
        CHECK (status IN ('Pending', 'Aktif', 'Nonaktif', 'Dicabut')),
    alasan_nonaktif VARCHAR(255),
    tanggal_aktif TIMESTAMPTZ,
    tanggal_nonaktif TIMESTAMPTZ,
    ditetapkan_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id_anggota, id_layanan)
);

-- =====================================================================
-- SIMPANAN & TAGIHAN (L1-L7)
-- =====================================================================

CREATE TABLE konfigurasi_simpanan (
    id_koperasi INT PRIMARY KEY REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    nominal_pokok BIGINT NOT NULL DEFAULT 0 CHECK (nominal_pokok >= 0),
    nominal_wajib BIGINT NOT NULL DEFAULT 0 CHECK (nominal_wajib >= 0),
    jatuh_tempo_hari SMALLINT NOT NULL DEFAULT 10 CHECK (jatuh_tempo_hari BETWEEN 1 AND 28),
    berlaku_mulai CHAR(7),
    diperbarui_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    diperbarui_pada TIMESTAMPTZ,
    CHECK (berlaku_mulai IS NULL OR berlaku_mulai ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);

CREATE TABLE riwayat_konfigurasi_simpanan (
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

CREATE TABLE nominal_simpanan_periode (
    id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi) ON DELETE RESTRICT,
    periode CHAR(7) NOT NULL CHECK (periode ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    nominal_wajib BIGINT NOT NULL CHECK (nominal_wajib >= 0),
    diubah_oleh INT NOT NULL REFERENCES users(id_user) ON DELETE RESTRICT,
    diubah_pada TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_koperasi, periode)
);

CREATE TABLE tagihan_simpanan (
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

CREATE INDEX idx_tagihan_simpanan_periode ON tagihan_simpanan (periode, jenis_simpanan);
CREATE INDEX idx_tagihan_simpanan_anggota ON tagihan_simpanan (id_anggota, periode DESC);

CREATE TABLE transaksi_simpanan (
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

CREATE INDEX idx_transaksi_simpanan_anggota_tanggal
    ON transaksi_simpanan (id_anggota, tanggal_bayar DESC, id_transaksi DESC);
CREATE INDEX idx_transaksi_simpanan_jenis_tanggal
    ON transaksi_simpanan (jenis_simpanan, tanggal_bayar DESC);

CREATE TABLE alokasi_pembayaran (
    id_transaksi INT NOT NULL REFERENCES transaksi_simpanan(id_transaksi) ON DELETE RESTRICT,
    id_tagihan INT NOT NULL REFERENCES tagihan_simpanan(id_tagihan) ON DELETE RESTRICT,
    nominal BIGINT NOT NULL CHECK (nominal > 0),
    PRIMARY KEY (id_transaksi, id_tagihan)
);

CREATE INDEX idx_alokasi_pembayaran_tagihan ON alokasi_pembayaran (id_tagihan);

CREATE TABLE idempotency_key (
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

CREATE FUNCTION buat_konfigurasi_simpanan_default()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO konfigurasi_simpanan (id_koperasi) VALUES (NEW.id_koperasi)
    ON CONFLICT (id_koperasi) DO NOTHING;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_koperasi_konfigurasi_simpanan
AFTER INSERT ON koperasi
FOR EACH ROW EXECUTE FUNCTION buat_konfigurasi_simpanan_default();

INSERT INTO konfigurasi_simpanan (id_koperasi)
SELECT id_koperasi FROM koperasi
ON CONFLICT (id_koperasi) DO NOTHING;


-- =====================================================================
-- RUMPUN 9: DOKUMEN
-- =====================================================================

CREATE TABLE dokumen (
    id_dokumen SERIAL PRIMARY KEY,
    id_individu INT NOT NULL REFERENCES individu(id_individu) ON DELETE CASCADE,
    id_pendaftaran INT REFERENCES pendaftaran_anggota(id_pendaftaran) ON DELETE CASCADE,
    id_akses_layanan INT REFERENCES akses_layanan(id_akses) ON DELETE CASCADE,
    jenis VARCHAR(30) NOT NULL,
    tujuan VARCHAR(30) NOT NULL CHECK (tujuan IN (
        'pendaftaran', 'akses_layanan', 'profil'
    )),
    nama_file VARCHAR(255) NOT NULL,
    path_minio VARCHAR(500) NOT NULL,
    ukuran_byte INT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    hash_file VARCHAR(64) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Pending'
        CHECK (status IN ('Pending', 'Diterima', 'Ditolak')),
    status_aktif BOOLEAN NOT NULL DEFAULT TRUE,
    catatan_verifikasi VARCHAR(255),
    diverifikasi_oleh INT REFERENCES users(id_user) ON DELETE SET NULL,
    tanggal_verifikasi TIMESTAMPTZ,
    tanggal_kadaluarsa DATE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);


-- =====================================================================
-- RUMPUN 10: KEPUTUSAN
-- =====================================================================

CREATE TABLE keputusan (
    id_keputusan SERIAL PRIMARY KEY,
    entitas VARCHAR(50) NOT NULL,
    id_entitas INT NOT NULL,
    jenis VARCHAR(30) NOT NULL,
    dasar VARCHAR(30) NOT NULL CHECK (dasar IN ('bootstrap', 'pengurus', 'rapat')),
    id_pengurus INT REFERENCES users(id_user) ON DELETE SET NULL,
    id_rapat INT,
    status VARCHAR(20) NOT NULL DEFAULT 'sementara'
        CHECK (status IN ('sementara', 'ratified', 'rejected')),
    catatan TEXT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);


-- =====================================================================
-- RUMPUN 11: TOKEN & AUDIT
-- =====================================================================

CREATE TABLE token (
    id_token SERIAL PRIMARY KEY,
    id_user INT NOT NULL REFERENCES users(id_user) ON DELETE CASCADE,
    jenis VARCHAR(30) NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    tanggal_dibuat TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    tanggal_kadaluarsa TIMESTAMPTZ NOT NULL,
    tanggal_dipakai TIMESTAMPTZ,
    status VARCHAR(20) NOT NULL
        CHECK (status IN ('Aktif', 'Dipakai', 'Kadaluarsa', 'Dicabut')),
    ip_dibuat VARCHAR(45),
    ip_dipakai VARCHAR(45)
);

CREATE TABLE audit_log (
    id_log BIGSERIAL PRIMARY KEY,
    id_user INT REFERENCES users(id_user) ON DELETE SET NULL,
    aksi VARCHAR(30) NOT NULL,
    entitas VARCHAR(50) NOT NULL,
    id_entitas VARCHAR(50),
    data_lama JSONB,
    data_baru JSONB,
    ip_address VARCHAR(45),
    user_agent VARCHAR(255),
    status VARCHAR(20) NOT NULL CHECK (status IN ('Sukses', 'Gagal')),
    keterangan VARCHAR(255),
    timestamp TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);


-- =====================================================================
-- INDEXES (untuk performa query)
-- =====================================================================

-- Token
CREATE INDEX idx_token_hash ON token(token_hash) WHERE status = 'Aktif';
CREATE INDEX idx_token_user_jenis ON token(id_user, jenis);

-- Audit
CREATE INDEX idx_audit_log_user_time ON audit_log(id_user, timestamp DESC);
CREATE INDEX idx_audit_log_entitas ON audit_log(entitas, id_entitas);

-- Dokumen
CREATE INDEX idx_dokumen_individu ON dokumen(id_individu);
CREATE INDEX idx_dokumen_pendaftaran ON dokumen(id_pendaftaran);
CREATE INDEX idx_dokumen_tujuan ON dokumen(tujuan, status_aktif);

-- Akses layanan
CREATE INDEX idx_akses_layanan_status ON akses_layanan(id_layanan, status);
CREATE INDEX idx_akses_layanan_anggota ON akses_layanan(id_anggota);

-- Role assignment (disiapkan)
CREATE INDEX idx_user_role_user ON user_role_assignment(id_user, aktif);
CREATE INDEX idx_user_role_unit ON user_role_assignment(id_unit_kerja, aktif);

-- Keputusan
CREATE INDEX idx_keputusan_entitas ON keputusan(entitas, id_entitas);
CREATE INDEX idx_keputusan_status ON keputusan(status);
