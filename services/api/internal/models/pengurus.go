package models

// ----------------------------------------------------------------------------
// Dashboard pengurus (docs/api/06-pengurus-endpoints.md)
// ----------------------------------------------------------------------------

// PengurusPosition — satu baris GET /me/pengurus.
type PengurusPosition struct {
	IDKoperasi     int          `json:"id_koperasi"`
	IDJabatan      int          `json:"id_jabatan"`
	Jabatan        string       `json:"jabatan"`
	PeriodeMulai   string       `json:"periode_mulai"`
	PeriodeSelesai *string      `json:"periode_selesai"`
	Status         string       `json:"status"`
	Koperasi       KoperasiRef `json:"koperasi"`
}

// KoperasiRef — potongan koperasi yang dibutuhkan kartu pengurus.
type KoperasiRef struct {
	NamaKoperasi string `json:"nama_koperasi"`
}

// ----------------------------------------------------------------------------
// Konfigurasi pendaftaran (#4/#5)
// ----------------------------------------------------------------------------

type PendaftaranConfiguration struct {
	Status       string           `json:"status"`
	SyaratBerkas []SyaratBerkas   `json:"syarat_berkas"`
}

type SyaratBerkas struct {
	IDSyarat   int      `json:"id_syarat"`
	NamaBerkas string   `json:"nama_berkas"`
	Wajib      bool     `json:"wajib"`
	TipeFile   []string `json:"tipe_file"`
	MaxSizeKB  int      `json:"max_size_kb"`
	Urutan     int      `json:"urutan"`
}

// ----------------------------------------------------------------------------
// Verifikasi pendaftaran (#6/#7)
// ----------------------------------------------------------------------------

type PendaftaranReviewItem struct {
	IDPendaftaran int     `json:"id_pendaftaran"`
	NamaPendaftar string  `json:"nama_pendaftar"`
	Email         *string `json:"email"`
	TanggalAjuan  *string `json:"tanggal_ajuan"`
	Status        string  `json:"status"`

	// Field aditif untuk layar verifikasi yang sudah ada (nomor formulir,
	// kategori keanggotaan, dan waktu submit). Tidak menggantikan field
	// kontrak #6, hanya menambah.
	NoPendaftaran  string  `json:"no_pendaftaran"`
	IDJenisAnggota int     `json:"id_jenis_anggota"`
	NamaJenis      string  `json:"nama_jenis"`
	TanggalSubmit  *string `json:"tanggal_submit"`
}

type PendaftaranReviewDetail struct {
	IDPendaftaran     int                        `json:"id_pendaftaran"`
	NamaPendaftar     string                     `json:"nama_pendaftar"`
	Email             *string                    `json:"email"`
	NIK               string                     `json:"nik"`
	NoTelepon         *string                    `json:"no_telepon"`
	TanggalAjuan      *string                    `json:"tanggal_ajuan"`
	Status            string                     `json:"status"`
	Catatan           *string                    `json:"catatan"`
	TanggalVerifikasi *string                    `json:"tanggal_verifikasi"`
	Berkas            []PendaftaranReviewBerkas  `json:"berkas"`

	// ----------------------------------------------------------------
	// Field aditif: identitas lengkap + dokumen mentah.
	//
	// `docs/api/06-pengurus-endpoints.md` #7 hanya mewajibkan `berkas[]`,
	// tetapi layar verifikasi yang sudah ada menampilkan tempat/tanggal
	// lahir, alamat, jenis kelamin, serta tombol verifikasi per dokumen.
	// Semua field di bawah bersifat tambahan (tidak mengubah field kontrak)
	// dan nilainya dibaca dari baris yang sama, sehingga tidak ada
	// ketidakcocokan data antara `berkas[]` dan `dokumen[]`.
	// ----------------------------------------------------------------
	NoPendaftaran    string                `json:"no_pendaftaran"`
	IDJenisAnggota   int                   `json:"id_jenis_anggota"`
	NamaJenis        string                `json:"nama_jenis"`
	TempatLahir      *string               `json:"tempat_lahir"`
	TanggalLahir     *string               `json:"tanggal_lahir"`
	JenisKelamin     *string               `json:"jenis_kelamin"`
	Kota             *string               `json:"kota"`
	Kecamatan        *string               `json:"kecamatan"`
	Desa             *string               `json:"desa"`
	RTRW             *string               `json:"rt_rw"`
	TanggalSubmit    *string               `json:"tanggal_submit"`
	CatatanPengurus  *string               `json:"catatan_pengurus"`
	DiverifikasiOleh *int                  `json:"diverifikasi_oleh"`
	Dokumen          []PendaftaranDokumen  `json:"dokumen"`
}

type PendaftaranReviewBerkas struct {
	IDBerkas   int     `json:"id_berkas"`
	IDSyarat   *int    `json:"id_syarat"`
	NamaSyarat *string `json:"nama_syarat"`
	NamaFile   string  `json:"nama_file"`
	Ukuran     int     `json:"ukuran"`
	Mime       string  `json:"mime"`
}

// ----------------------------------------------------------------------------
// Buku anggota (#12/#13)
// ----------------------------------------------------------------------------

// BukuAnggotaListItem — baris GET /koperasi/:idKoperasi/anggota.
type BukuAnggotaListItem struct {
	IDAnggota          int                     `json:"id_anggota"`
	NoAnggota          string                  `json:"no_anggota"`
	Nama               string                  `json:"nama"`
	NIK                string                  `json:"nik"`
	NamaJenis          string                  `json:"nama_jenis"`
	NamaUnit           *string                 `json:"nama_unit"`
	StatusKeanggotaan  string                  `json:"status_keanggotaan"`
	TanggalMasuk       string                  `json:"tanggal_masuk"`
	// Field opsional (docs/api/06-simpanan-perubahan-endpoint.md §2).
	StatusPengurus     bool                    `json:"status_pengurus"`
	JabatanAktif       []BukuAnggotaJabatanAktif   `json:"jabatan_aktif"`
}

type BukuAnggotaJabatanAktif struct {
	IDJabatan   int    `json:"id_jabatan"`
	NamaJabatan string `json:"nama_jabatan"`
	PeriodeMulai string `json:"periode_mulai"`
}

// BukuAnggotaDetail — detail anggota bentuk #13.
type BukuAnggotaDetail struct {
	IDAnggota         int                  `json:"id_anggota"`
	IDIndividu        int                  `json:"id_individu"`
	NoAnggota         string               `json:"no_anggota"`
	TanggalMasuk      string               `json:"tanggal_masuk"`
	TanggalKeluar     *string              `json:"tanggal_keluar"`
	StatusKeanggotaan string               `json:"status_keanggotaan"`
	IDJenisAnggota    int                  `json:"id_jenis_anggota"`
	NamaJenis         string               `json:"nama_jenis"`
	IDUnitKerja       *int                 `json:"id_unit_kerja"`
	NamaUnit          *string              `json:"nama_unit"`
	DapatMengubah     bool                 `json:"dapat_mengubah"`
	Individu          BukuAnggotaIndividu  `json:"individu"`
	Jabatan           []BukuAnggotaJabatan `json:"jabatan"`
	Berkas            []BukuAnggotaBerkas  `json:"berkas"`
}

type BukuAnggotaIndividu struct {
	NamaDepan     string   `json:"nama_depan"`
	NamaBelakang  *string  `json:"nama_belakang"`
	NIK           string   `json:"nik"`
	TempatLahir   *string  `json:"tempat_lahir"`
	TanggalLahir  *string  `json:"tanggal_lahir"`
	JenisKelamin  *string  `json:"jenis_kelamin"`
	StatusHidup   string   `json:"status_hidup"`
	Kota          *string  `json:"kota"`
	Kecamatan     *string  `json:"kecamatan"`
	Desa          *string  `json:"desa"`
	RTRW          *string  `json:"rt_rw"`
	NoTelepon     []string `json:"no_telepon"`
}

type BukuAnggotaJabatan struct {
	IDJabatan      int     `json:"id_jabatan"`
	NamaJabatan    string  `json:"nama_jabatan"`
	PeriodeMulai   string  `json:"periode_mulai"`
	PeriodeSelesai *string `json:"periode_selesai"`
	NoSK           string  `json:"no_sk"`
	TanggalSK      string  `json:"tanggal_sk"`
	Status         string  `json:"status"`
}

type BukuAnggotaBerkas struct {
	IDBerkas   int     `json:"id_berkas"`
	NamaSyarat *string `json:"nama_syarat"`
	NamaFile   string  `json:"nama_file"`
	Ukuran     int     `json:"ukuran"`
	Mime       string  `json:"mime"`
}

// ----------------------------------------------------------------------------
// Dropdown (#15/#16/#17)
// ----------------------------------------------------------------------------

type JenisAnggotaOption struct {
	IDJenisAnggota int    `json:"id_jenis_anggota"`
	NamaJenis      string `json:"nama_jenis"`
}

type UnitKerjaOption struct {
	IDUnitKerja int    `json:"id_unit_kerja"`
	NamaUnit    string `json:"nama_unit"`
}

type JabatanOption struct {
	IDJabatan   int    `json:"id_jabatan"`
	NamaJabatan string `json:"nama_jabatan"`
	Tingkat     int    `json:"tingkat"`
	// Field opsional (docs/api/06-simpanan-perubahan-endpoint.md §3.2).
	Kategori string `json:"kategori,omitempty"`
}

// ----------------------------------------------------------------------------
// Peran anggota (#20/#21)
// ----------------------------------------------------------------------------

type PeranOption struct {
	IDPeran    *int   `json:"id_peran"`
	NamaPeran  string `json:"nama_peran"`
	Urutan     int    `json:"urutan"`
}

type BukuAnggotaPeran struct {
	IDPeran        *int    `json:"id_peran"`
	NamaPeran      *string `json:"nama_peran"`
	PeriodeMulai   string  `json:"periode_mulai"`
	PeriodeSelesai *string `json:"periode_selesai"`
	Status         string  `json:"status"`
	NoSK           *string `json:"no_sk"`
	TanggalSK      *string `json:"tanggal_sk"`
}

type BukuAnggotaRiwayatPeran struct {
	IDRiwayatPeran int     `json:"id_riwayat_peran"`
	IDPeran        *int    `json:"id_peran"`
	NamaPeran      *string `json:"nama_peran"`
	PeriodeMulai   string  `json:"periode_mulai"`
	PeriodeSelesai *string `json:"periode_selesai"`
	NoSK           *string `json:"no_sk"`
	TanggalSK      *string `json:"tanggal_sk"`
	Status         string  `json:"status"`
}

// PeranGantiResult — respons #21.
//
// docs/api/06 #21 mensyaratkan "bentuk #13 terbaru **ditambah** `peran` dan
// `riwayat_peran`". `BukuAnggotaDetail` di-embed sehingga seluruh field #13
// (id_anggota, no_anggota, individu, jabatan, berkas, dst.) tampil sejajar
// dengan `berubah`, `anggota`, dan `riwayat_peran` pada `data`. Bentuk
// `anggota` dipertahankan karena itu yang dipakai frontend dan dicontohkan
// dokumen.
type PeranGantiResult struct {
	BukuAnggotaDetail
	Berubah      bool                       `json:"berubah"`
	Anggota      PeranGantiAnggota          `json:"anggota"`
	RiwayatPeran []BukuAnggotaRiwayatPeran  `json:"riwayat_peran"`
}

type PeranGantiAnggota struct {
	IDAnggota        int                       `json:"id_anggota"`
	Peran            *BukuAnggotaPeran         `json:"peran"`
	JabatanDiakhiri  []JabatanDiakhiri         `json:"jabatan_diakhiri"`
}

type JabatanDiakhiri struct {
	IDJabatan      int    `json:"id_jabatan"`
	NamaJabatan    string `json:"nama_jabatan"`
	PeriodeSelesai string `json:"periode_selesai"`
}
