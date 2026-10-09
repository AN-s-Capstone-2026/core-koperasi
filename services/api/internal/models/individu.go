package models

import "time"

// Individu merepresentasikan tabel `individu`.
// Ini adalah data pribadi orang — nama, NIK, alamat, dll.
type Individu struct {
	ID           int       `json:"id_individu"`
	NamaDepan    string    `json:"nama_depan"`
	NamaBelakang *string   `json:"nama_belakang,omitempty"`
	Kota         string    `json:"kota"`
	Kecamatan    string    `json:"kecamatan"`
	Desa         string    `json:"desa"`
	RTRW         string    `json:"rt_rw"`
	NIK          string    `json:"nik"`
	TempatLahir  string    `json:"tempat_lahir"`
	TanggalLahir time.Time `json:"tanggal_lahir"`
	JenisKelamin string    `json:"jenis_kelamin"`
	StatusHidup  string    `json:"status_hidup"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}
