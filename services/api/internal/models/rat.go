package models

// ----------------------------------------------------------------------------
// Modul RAT (docs/api/12-rat-endpoints.md)
// ----------------------------------------------------------------------------

// RatDokumen — satu versi dokumen RAT.
type RatDokumen struct {
	IDDokumen      int     `json:"id_dokumen"`
	Jenis          string  `json:"jenis"`
	NamaFile       string  `json:"nama_file"`
	MIME           string  `json:"mime"`
	Ukuran         int64   `json:"ukuran"`
	Versi          int     `json:"versi"`
	StatusScan     string  `json:"status_scan"`
	DiunggahOleh   string  `json:"diunggah_oleh"`
	PeranPengunggah string `json:"peran_pengunggah"`
	DiunggahPada   string  `json:"diunggah_pada"`
}

// RatRiwayat — satu baris riwayat perubahan RAT.
type RatRiwayat struct {
	IDRiwayat  int64   `json:"id_riwayat"`
	Jenis      string  `json:"jenis"`
	Pesan      string  `json:"pesan"`
	Pelaku     string  `json:"pelaku"`
	DibuatPada string  `json:"dibuat_pada"`
}

// Rat — model RAT lengkap sesuai kontrak §4.
type Rat struct {
	IDRat              int          `json:"id_rat"`
	IDKoperasi         int          `json:"id_koperasi"`
	TahunBuku          int          `json:"tahun_buku"`
	Tanggal            string       `json:"tanggal"`
	WaktuMulai         string       `json:"waktu_mulai"`
	Mode               string       `json:"mode"`
	Lokasi             *string      `json:"lokasi"`
	Tautan             *string      `json:"tautan"`
	Agenda             []string     `json:"agenda"`
	Status             string       `json:"status"`
	BatasUploadDokumen string       `json:"batas_upload_dokumen"`
	DibuatOleh         string       `json:"dibuat_oleh"`
	DibuatPada         string       `json:"dibuat_pada"`
	DiperbaruiPada     string       `json:"diperbarui_pada"`
	Dokumen            []RatDokumen `json:"dokumen"`
	Riwayat            []RatRiwayat `json:"riwayat"`
}

// RatListItem — baris daftar R1 (tanpa riwayat).
type RatListItem struct {
	IDRat              int          `json:"id_rat"`
	IDKoperasi         int          `json:"id_koperasi"`
	TahunBuku          int          `json:"tahun_buku"`
	Tanggal            string       `json:"tanggal"`
	WaktuMulai         string       `json:"waktu_mulai"`
	Mode               string       `json:"mode"`
	Lokasi             *string      `json:"lokasi"`
	Tautan             *string      `json:"tautan"`
	Agenda             []string     `json:"agenda"`
	Status             string       `json:"status"`
	BatasUploadDokumen string       `json:"batas_upload_dokumen"`
	DibuatOleh         string       `json:"dibuat_oleh"`
	DibuatPada         string       `json:"dibuat_pada"`
	DiperbaruiPada     string       `json:"diperbarui_pada"`
	Dokumen            []RatDokumen `json:"dokumen"`
}

// RatScheduleInput — payload R3.
type RatScheduleInput struct {
	TahunBuku          int      `json:"tahun_buku"`
	Tanggal            string   `json:"tanggal"`
	WaktuMulai         string   `json:"waktu_mulai"`
	Mode               string   `json:"mode"`
	Lokasi             *string  `json:"lokasi"`
	Tautan             *string  `json:"tautan"`
	Agenda             []string `json:"agenda"`
	BatasUploadDokumen string   `json:"batas_upload_dokumen"`
	LanjutMeskiAda     bool     `json:"lanjut_meski_ada"`
}

// RatSchedulePatch — payload R4; hanya field yang dikirim yang berubah.
type RatSchedulePatch struct {
	TahunBuku          *int      `json:"tahun_buku"`
	Tanggal            *string   `json:"tanggal"`
	WaktuMulai         *string   `json:"waktu_mulai"`
	Mode               *string   `json:"mode"`
	Lokasi             *string   `json:"lokasi"`
	Tautan             *string   `json:"tautan"`
	Agenda             *[]string `json:"agenda"`
	Status             *string   `json:"status"`
	BatasUploadDokumen *string   `json:"batas_upload_dokumen"`
}

// RatDocumentRef — hasil resolusi dokumen untuk R6 (stream/signed URL).
type RatDocumentRef struct {
	ObjectKey    string
	NamaFileAsli string
	MIME         string
	Ukuran       int64
}

// ----------------------------------------------------------------------------
// Notifikasi in-app (A3 pada spec: read path turunan sesi)
// ----------------------------------------------------------------------------

// Notifikasi — satu notifikasi yang dibaca pemiliknya.
type Notifikasi struct {
	IDNotifikasi int     `json:"id_notifikasi"`
	IDKoperasi   *int    `json:"id_koperasi"`
	Jenis        string  `json:"jenis"`
	Judul        string  `json:"judul"`
	Pesan        string  `json:"pesan"`
	Entitas      *string `json:"entitas"`
	IDEntitas    *string `json:"id_entitas"`
	Tautan       *string `json:"tautan"`
	DibacaPada   *string `json:"dibaca_pada"`
	DibuatPada   string  `json:"created_at"`
}
