-- =====================================================================
-- KOPERASI — User Management Tables (PostgreSQL)
-- =====================================================================

-- KOPERASI
CREATE TABLE koperasi (
    id_koperasi SERIAL PRIMARY KEY,
    nama_koperasi VARCHAR(100) NOT NULL,
    bentuk VARCHAR(50) NOT NULL,
    nomor_induk_koperasi VARCHAR(50) NOT NULL UNIQUE,
    tanggal_pendirian DATE NOT NULL,
    kecamatan VARCHAR(50) NOT NULL,
    kota VARCHAR(50) NOT NULL,
    rt_rw VARCHAR(50) NOT NULL,
    desa VARCHAR(50) NOT NULL,
    no_badan_hukum VARCHAR(50) NOT NULL UNIQUE,
    koordinat_x NUMERIC(10, 8) NOT NULL,
    koordinat_y NUMERIC(11, 8) NOT NULL,
    npwp VARCHAR(20) NOT NULL UNIQUE,
    nomor_telpon VARCHAR(20) NOT NULL,
    email VARCHAR(100) NOT NULL,
    nomor_rekening VARCHAR(30) NOT NULL,
    nama_bank VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL,
    tanggal_berlaku_sertifikat_nik DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- INDIVIDU
CREATE TABLE individu (
    id_individu SERIAL PRIMARY KEY,
    nama_depan VARCHAR(50) NOT NULL,
    nama_belakang VARCHAR(50),
    kota VARCHAR(50) NOT NULL,
    kecamatan VARCHAR(50) NOT NULL,
    desa VARCHAR(50) NOT NULL,
    rt_rw VARCHAR(50) NOT NULL,
    nik VARCHAR(16) NOT NULL UNIQUE,
    tempat_lahir VARCHAR(50) NOT NULL,
    tanggal_lahir DATE NOT NULL,
    jenis_kelamin CHAR(1) NOT NULL CHECK (jenis_kelamin IN ('L', 'P')),
    status_hidup VARCHAR(20) NOT NULL CHECK (status_hidup IN ('Hidup', 'Meninggal')),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- USERS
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

-- INDIVIDU_TELEPON
CREATE TABLE individu_telepon (
    id_individu INT NOT NULL REFERENCES individu(id_individu) ON DELETE CASCADE,
    no_telepon VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_individu, no_telepon)
);

-- TOKEN
CREATE TABLE token (
    id_token SERIAL PRIMARY KEY,
    id_user INT NOT NULL REFERENCES users(id_user) ON DELETE CASCADE,
    jenis VARCHAR(30) NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    tanggal_dibuat TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    tanggal_kadaluarsa TIMESTAMPTZ NOT NULL,
    tanggal_dipakai TIMESTAMPTZ,
    status VARCHAR(20) NOT NULL CHECK (status IN ('Aktif', 'Dipakai', 'Kadaluarsa', 'Dicabut')),
    ip_dibuat VARCHAR(45),
    ip_dipakai VARCHAR(45)
);

CREATE INDEX idx_token_hash ON token(token_hash) WHERE status = 'Aktif';

-- AUDIT_LOG
CREATE TABLE audit_log (
    id_log BIGSERIAL PRIMARY KEY,
    id_user INT REFERENCES users(id_user) ON DELETE SET NULL,
    id_koperasi INT REFERENCES koperasi(id_koperasi) ON DELETE SET NULL,
    aksi VARCHAR(30) NOT NULL,
    entitas VARCHAR(50) NOT NULL,
    id_entitas VARCHAR(50),
    data_lama JSONB,
    data_baru JSONB,
    ip_address VARCHAR(45),
    user_agent VARCHAR(255),
    status VARCHAR(20) NOT NULL,
    keterangan VARCHAR(255),
    timestamp TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_log_user_time ON audit_log(id_user, timestamp DESC);
