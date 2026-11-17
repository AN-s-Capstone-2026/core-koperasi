package models

import (
	"encoding/json"
	"time"
)

type AnggotaListItem struct {
	ID             int                   `json:"id_anggota"`
	Nomor          string                `json:"no_anggota"`
	Nama           string                `json:"nama"`
	NIK            string                `json:"nik"`
	NamaJenis      string                `json:"nama_jenis"`
	NamaUnit       *string               `json:"nama_unit"`
	Status         string                `json:"status_keanggotaan"`
	TanggalMasuk   time.Time             `json:"tanggal_masuk"`
	StatusPengurus bool                  `json:"status_pengurus"`
	JabatanAktif   []JabatanAktifRingkas `json:"jabatan_aktif"`
}

type JabatanAktifRingkas struct {
	IDJabatan   int    `json:"id_jabatan"`
	NamaJabatan string `json:"nama_jabatan"`
}

type AnggotaDetail struct {
	ID               int              `json:"id_anggota"`
	IDIndividu       int              `json:"id_individu"`
	Nomor            string           `json:"no_anggota"`
	TanggalMasuk     time.Time        `json:"tanggal_masuk"`
	TanggalKeluar    *time.Time       `json:"tanggal_keluar"`
	Status           string           `json:"status_keanggotaan"`
	IDJenisAnggota   int              `json:"id_jenis_anggota"`
	NamaJenis        string           `json:"nama_jenis"`
	IDUnitKerja      *int             `json:"id_unit_kerja"`
	NamaUnit         *string          `json:"nama_unit"`
	DapatMengubah    bool             `json:"dapat_mengubah"`
	StatusRatifikasi *string          `json:"status_ratifikasi"`
	Individu         AnggotaIndividu  `json:"individu"`
	Jabatan          []AnggotaJabatan `json:"jabatan"`
	Dokumen          []AnggotaDokumen `json:"dokumen"`
}

type AnggotaIndividu struct {
	NamaDepan    string     `json:"nama_depan"`
	NamaBelakang *string    `json:"nama_belakang"`
	NIK          string     `json:"nik"`
	TempatLahir  *string    `json:"tempat_lahir"`
	TanggalLahir *time.Time `json:"tanggal_lahir"`
	JenisKelamin *string    `json:"jenis_kelamin"`
	StatusHidup  string     `json:"status_hidup"`
	Kota         *string    `json:"kota"`
	Kecamatan    *string    `json:"kecamatan"`
	Desa         *string    `json:"desa"`
	RTRW         *string    `json:"rt_rw"`
	NoTelepon    []string   `json:"no_telepon"`
}

type AnggotaJabatan struct {
	ID             int        `json:"id_jabatan"`
	Nama           string     `json:"nama_jabatan"`
	PeriodeMulai   time.Time  `json:"periode_mulai"`
	PeriodeSelesai *time.Time `json:"periode_selesai"`
	NoSK           string     `json:"no_sk"`
	TanggalSK      time.Time  `json:"tanggal_sk"`
	Status         string     `json:"status"`
}

type AnggotaDokumen struct {
	ID         int    `json:"id_dokumen"`
	Jenis      string `json:"jenis"`
	NamaFile   string `json:"nama_file"`
	UkuranByte int64  `json:"ukuran_byte"`
	MIMEType   string `json:"mime_type"`
	Status     string `json:"status"`
	URLPreview string `json:"url_preview"`
	StorageKey string `json:"-"`
}

type AnggotaHistoryItem struct {
	Tipe       string          `json:"tipe"`
	Aksi       string          `json:"aksi"`
	Timestamp  time.Time       `json:"timestamp"`
	DataLama   json.RawMessage `json:"data_lama,omitempty"`
	DataBaru   json.RawMessage `json:"data_baru,omitempty"`
	Keterangan *string         `json:"keterangan,omitempty"`
}
