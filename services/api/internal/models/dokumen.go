package models

import "time"

type Dokumen struct {
	ID                 int        `json:"id_dokumen"`
	IDIndividu         int        `json:"-"`
	IDPendaftaran      *int       `json:"id_pendaftaran,omitempty"`
	Jenis              string     `json:"jenis"`
	Tujuan             string     `json:"tujuan,omitempty"`
	NamaFile           string     `json:"nama_file,omitempty"`
	PathMinIO          string     `json:"-"`
	UkuranByte         int64      `json:"ukuran_byte,omitempty"`
	MIMEType           string     `json:"mime_type,omitempty"`
	HashFile           string     `json:"hash_file,omitempty"`
	Status             string     `json:"status"`
	StatusAktif        bool       `json:"status_aktif"`
	CatatanVerifikasi  *string    `json:"catatan_verifikasi"`
	DiverifikasiOleh   *int       `json:"-"`
	TanggalVerifikasi  *time.Time `json:"tanggal_verifikasi"`
	CreatedAt          time.Time  `json:"created_at,omitempty"`
	URLPreview         string     `json:"url_preview,omitempty"`
}
