package models

type SimpananKonfigurasi struct {
	IDKoperasi     int                          `json:"id_koperasi"`
	NominalPokok   int64                        `json:"nominal_pokok"`
	NominalWajib   int64                        `json:"nominal_wajib"`
	JatuhTempoHari int                          `json:"jatuh_tempo_hari"`
	BerlakuMulai   *string                      `json:"berlaku_mulai"`
	DiperbaruiOleh *string                      `json:"diperbarui_oleh"`
	DiperbaruiPada *string                      `json:"diperbarui_pada"`
	Riwayat        []RiwayatKonfigurasiSimpanan `json:"riwayat"`
	Dampak         *DampakKonfigurasiSimpanan   `json:"dampak,omitempty"`
}

type RiwayatKonfigurasiSimpanan struct {
	IDKonfigurasi  int    `json:"id_konfigurasi"`
	NominalPokok   int64  `json:"nominal_pokok"`
	NominalWajib   int64  `json:"nominal_wajib"`
	JatuhTempoHari int    `json:"jatuh_tempo_hari"`
	BerlakuMulai   string `json:"berlaku_mulai"`
	DiperbaruiOleh string `json:"diperbarui_oleh"`
	DiperbaruiPada string `json:"diperbarui_pada"`
}

type DampakKonfigurasiSimpanan struct {
	PeriodeBerlaku       string  `json:"periode_berlaku"`
	PeriodeSelesai       *string `json:"periode_selesai"`
	TagihanDibuat        int     `json:"tagihan_dibuat"`
	TagihanDihitungUlang int     `json:"tagihan_dihitung_ulang"`
	TagihanTetap         int     `json:"tagihan_tetap"`
	KonflikTerbayar      int     `json:"konflik_terbayar"`
	AnggotaTerdampak     int     `json:"anggota_terdampak"`
	DapatDisimpan        bool    `json:"dapat_disimpan"`
}

type OverrideNominalSimpanan struct {
	Periode      string `json:"periode"`
	NominalWajib int64  `json:"nominal_wajib"`
	DiubahOleh   string `json:"diubah_oleh"`
	DiubahPada   string `json:"diubah_pada"`
}

type TagihanSimpanan struct {
	IDTagihan            int64   `json:"id_tagihan"`
	NoTagihan            string  `json:"no_tagihan"`
	IDAnggota            int     `json:"id_anggota"`
	NoAnggota            string  `json:"no_anggota"`
	Nama                 string  `json:"nama"`
	JenisSimpanan        string  `json:"jenis_simpanan"`
	Periode              string  `json:"periode"`
	Nominal              int64   `json:"nominal"`
	Terbayar             int64   `json:"terbayar"`
	Sisa                 int64   `json:"sisa"`
	JatuhTempo           string  `json:"jatuh_tempo"`
	Status               string  `json:"status"`
	TanggalBayarTerakhir *string `json:"tanggal_bayar_terakhir"`
}

type RingkasanTagihanSimpanan struct {
	PeriodeBerjalan         string `json:"periode_berjalan"`
	TotalTunggakan          int64  `json:"total_tunggakan"`
	JumlahAnggotaMenunggak  int    `json:"jumlah_anggota_menunggak"`
	JumlahTagihanJatuhTempo int    `json:"jumlah_tagihan_jatuh_tempo"`
	TotalTerbayarBulanIni   int64  `json:"total_terbayar_bulan_ini"`
}

type MatriksTagihanSimpanan struct {
	Tahun         int                    `json:"tahun"`
	JenisSimpanan string                 `json:"jenis_simpanan"`
	Kolom         []string               `json:"kolom"`
	Baris         []BarisMatriksSimpanan `json:"baris"`
}

type BarisMatriksSimpanan struct {
	IDAnggota int                  `json:"id_anggota"`
	NoAnggota string               `json:"no_anggota"`
	Nama      string               `json:"nama"`
	TotalSisa int64                `json:"total_sisa"`
	Sel       []SelMatriksSimpanan `json:"sel"`
}

type SelMatriksSimpanan struct {
	Periode    string  `json:"periode"`
	IDTagihan  *int64  `json:"id_tagihan"`
	Nominal    *int64  `json:"nominal"`
	Terbayar   *int64  `json:"terbayar"`
	Sisa       *int64  `json:"sisa"`
	JatuhTempo *string `json:"jatuh_tempo"`
	Status     *string `json:"status"`
}
