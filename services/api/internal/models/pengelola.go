package models

type PengelolaListItem struct {
	ID                int     `json:"id_karyawan"`
	NIP               string  `json:"nip"`
	Nama              string  `json:"nama"`
	PosisiFungsional  string  `json:"posisi_fungsional"`
	IDUnitKerja       *int    `json:"id_unit_kerja"`
	NamaUnit          *string `json:"nama_unit"`
	Status            string  `json:"status"`
	TanggalMasukKerja string  `json:"tanggal_masuk_kerja"`
}

type PengelolaDetail struct {
	ID                 int      `json:"id_karyawan"`
	IDKoperasi         int      `json:"id_koperasi"`
	IDIndividu         int      `json:"id_individu"`
	NIP                string   `json:"nip"`
	Nama               string   `json:"nama"`
	NamaDepan          string   `json:"nama_depan"`
	NamaBelakang       *string  `json:"nama_belakang"`
	NIK                string   `json:"nik"`
	TempatLahir        *string  `json:"tempat_lahir"`
	TanggalLahir       *string  `json:"tanggal_lahir"`
	JenisKelamin       *string  `json:"jenis_kelamin"`
	Kota               *string  `json:"kota"`
	Kecamatan          *string  `json:"kecamatan"`
	Desa               *string  `json:"desa"`
	RTRW               *string  `json:"rt_rw"`
	NoTelepon          []string `json:"no_telepon"`
	IDUnitKerja        *int     `json:"id_unit_kerja"`
	NamaUnit           *string  `json:"nama_unit"`
	PosisiFungsional   string   `json:"posisi_fungsional"`
	TanggalMasukKerja  string   `json:"tanggal_masuk_kerja"`
	TanggalKeluarKerja *string  `json:"tanggal_keluar_kerja"`
	Status             string   `json:"status"`
}
