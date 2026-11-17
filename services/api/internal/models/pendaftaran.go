package models

import (
	"encoding/json"
	"time"
)

type PendaftaranListItem struct {
	ID             int        `json:"id_pendaftaran"`
	Nomor          string     `json:"no_pendaftaran"`
	NamaPendaftar  string     `json:"nama_pendaftar"`
	Email          *string    `json:"email"`
	IDJenisAnggota int        `json:"id_jenis_anggota"`
	NamaJenis      string     `json:"nama_jenis"`
	IDJenisFinal   *int       `json:"id_jenis_anggota_final"`
	NamaJenisFinal *string    `json:"nama_jenis_final"`
	TanggalSubmit  *time.Time `json:"tanggal_submit"`
	Status         string     `json:"status"`
}

type PendaftaranDetail struct {
	ID                int                  `json:"id_pendaftaran"`
	Nomor             string               `json:"no_pendaftaran"`
	Status            string               `json:"status"`
	IDJenisAnggota    int                  `json:"id_jenis_anggota"`
	NamaJenis         string               `json:"nama_jenis"`
	IDJenisFinal      *int                 `json:"id_jenis_anggota_final"`
	NamaJenisFinal    *string              `json:"nama_jenis_final"`
	NamaPendaftar     string               `json:"nama_pendaftar"`
	Email             *string              `json:"email"`
	NIK               string               `json:"nik"`
	TempatLahir       *string              `json:"tempat_lahir"`
	TanggalLahir      *string              `json:"tanggal_lahir"`
	JenisKelamin      *string              `json:"jenis_kelamin"`
	Kota              *string              `json:"kota"`
	Kecamatan         *string              `json:"kecamatan"`
	Desa              *string              `json:"desa"`
	RTRW              *string              `json:"rt_rw"`
	NoTelepon         string               `json:"no_telepon"`
	TanggalSubmit     *time.Time           `json:"tanggal_submit"`
	TanggalVerifikasi *time.Time           `json:"tanggal_verifikasi"`
	CatatanPengurus   *string              `json:"catatan_pengurus"`
	DiverifikasiOleh  *int                 `json:"diverifikasi_oleh"`
	Dokumen           []PendaftaranDokumen `json:"dokumen"`
}

type PendaftaranDokumen struct {
	IDDokumen  int    `json:"id_dokumen"`
	Jenis      string `json:"jenis"`
	NamaFile   string `json:"nama_file"`
	UkuranByte int64  `json:"ukuran_byte"`
	MIMEType   string `json:"mime_type"`
	Status     string `json:"status"`
	URLPreview string `json:"url_preview"`
	PathMinIO  string `json:"-"`
}

type PendaftaranAuditItem struct {
	IDLog      int64           `json:"id_log"`
	UserID     *int            `json:"id_user"`
	Aksi       string          `json:"aksi"`
	DataLama   json.RawMessage `json:"data_lama,omitempty"`
	DataBaru   json.RawMessage `json:"data_baru,omitempty"`
	Status     string          `json:"status"`
	Keterangan *string         `json:"keterangan"`
	Timestamp  time.Time       `json:"timestamp"`
}

type PendaftaranApproval struct {
	IDAnggota              int     `json:"id_anggota"`
	NomorAnggota           string  `json:"no_anggota"`
	IDJenisAnggotaDiajukan int     `json:"id_jenis_anggota_diajukan"`
	IDJenisAnggotaFinal    int     `json:"id_jenis_anggota_final"`
	AlasanPengecualian     string  `json:"alasan_pengecualian,omitempty"`
	StatusRatifikasi       string  `json:"status_ratifikasi"`
	Catatan                string  `json:"catatan"`
	Email                  *string `json:"-"`
	Nama                   string  `json:"-"`
}
