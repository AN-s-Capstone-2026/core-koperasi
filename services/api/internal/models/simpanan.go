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

type PratinjauKonfigurasiSimpanan struct {
	PeriodeBerlaku       string            `json:"periode_berlaku"`
	PeriodeSelesai       *string           `json:"periode_selesai"`
	TagihanDibuat        int               `json:"tagihan_dibuat"`
	TagihanDihitungUlang int               `json:"tagihan_dihitung_ulang"`
	TagihanTetap         int               `json:"tagihan_tetap"`
	KonflikTerbayar      int               `json:"konflik_terbayar"`
	AnggotaTerdampak     int               `json:"anggota_terdampak"`
	DapatDisimpan        bool              `json:"dapat_disimpan"`
	Konflik              []SimpananKonflik `json:"konflik"`
}

type SimpananKonflik struct {
	IDAnggota     int    `json:"id_anggota"`
	NoAnggota     string `json:"no_anggota"`
	Periode       string `json:"periode"`
	JenisSimpanan string `json:"jenis_simpanan"`
	Terbayar      int64  `json:"terbayar"`
	NominalBaru   int64  `json:"nominal_baru"`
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

type AlokasiSimpanan struct {
	IDTagihan int64  `json:"id_tagihan"`
	Periode   string `json:"periode"`
	Nominal   int64  `json:"nominal"`
}

type TransaksiSimpanan struct {
	IDTransaksi   int64             `json:"id_transaksi"`
	NoReferensi   string            `json:"no_referensi"`
	IDAnggota     int               `json:"id_anggota"`
	NoAnggota     string            `json:"no_anggota"`
	Nama          string            `json:"nama"`
	JenisSimpanan string            `json:"jenis_simpanan"`
	Nominal       int64             `json:"nominal"`
	TanggalBayar  string            `json:"tanggal_bayar"`
	Metode        string            `json:"metode"`
	DicatatOleh   string            `json:"dicatat_oleh"`
	Catatan       *string           `json:"catatan"`
	SaldoSebelum  *int64            `json:"saldo_sebelum"`
	SaldoSesudah  *int64            `json:"saldo_sesudah"`
	Alokasi       []AlokasiSimpanan `json:"alokasi"`
}

type TagihanTerdampakSimpanan struct {
	IDTagihan int64  `json:"id_tagihan"`
	Periode   string `json:"periode"`
	Sisa      int64  `json:"sisa"`
	Status    string `json:"status"`
}

type HasilTransaksiSimpanan struct {
	Transaksi        TransaksiSimpanan          `json:"transaksi"`
	TagihanTerdampak []TagihanTerdampakSimpanan `json:"tagihan_terdampak"`
	SaldoSukarela    *SaldoSukarela             `json:"saldo_sukarela"`
}

type SaldoSukarela struct {
	IDAnggota    int    `json:"id_anggota"`
	NoAnggota    string `json:"no_anggota"`
	Nama         string `json:"nama"`
	Saldo        int64  `json:"saldo"`
	TotalSetoran int64  `json:"total_setoran"`
}

type RingkasanSimpananAnggota struct {
	Anggota            AnggotaSimpanan     `json:"anggota"`
	KonfigurasiTerisi  bool                `json:"konfigurasi_terisi"`
	TotalTunggakan     int64               `json:"total_tunggakan"`
	TagihanOutstanding []TagihanSimpanan   `json:"tagihan_outstanding"`
	Tagihan            []TagihanSimpanan   `json:"tagihan"`
	SaldoSukarela      *SaldoSukarela      `json:"saldo_sukarela"`
	RiwayatTransaksi   []TransaksiSimpanan `json:"riwayat_transaksi"`
}

type AnggotaSimpanan struct {
	IDAnggota         int    `json:"id_anggota"`
	NoAnggota         string `json:"no_anggota"`
	Nama              string `json:"nama"`
	StatusKeanggotaan string `json:"status_keanggotaan"`
	TanggalMasuk      string `json:"tanggal_masuk"`
}
