package models

// ShuPeriode — rentang tanggal inklusif (YYYY-MM-DD) satu periode SHU
// (docs/api/10-shu-information-endpoints.md §Konvensi).
type ShuPeriode struct {
	TanggalMulai   string `json:"tanggal_mulai"`
	TanggalSelesai string `json:"tanggal_selesai"`
}

// ShuKomponenPenghasilan — komponen laba rugi integer Rupiah.
// `penghasilan_bersih` selalu dihitung backend:
// total_pendapatan - total_hpp - total_beban (§Definisi agregat).
type ShuKomponenPenghasilan struct {
	TotalPendapatan   int64 `json:"total_pendapatan"`
	TotalHpp          int64 `json:"total_hpp"`
	TotalBeban        int64 `json:"total_beban"`
	PenghasilanBersih int64 `json:"penghasilan_bersih"`
}

// ShuMetadata — metadata perhitungan yang wajib ikut pada SETIAP agregat
// (docs/api/10 §Konvensi: "Semua agregat membawa `dihitung_pada` (ISO-8601)
// dan `versi_perhitungan`"). Di-embed pada baris ringkasan, baris per unit,
// baris kontribusi anggota, dan detail kontribusi anggota.
type ShuMetadata struct {
	DihitungPada     string `json:"dihitung_pada"`
	VersiPerhitungan string `json:"versi_perhitungan"`
}

// ShuRingkasan — ringkasan lintas seluruh Toko pada satu periode.
type ShuRingkasan struct {
	Periode   ShuPeriode `json:"periode"`
	ZonaWaktu string     `json:"zona_waktu"`
	ShuMetadata
	JumlahUnitToko    int   `json:"jumlah_unit_toko"`
	TotalPendapatan   int64 `json:"total_pendapatan"`
	TotalHpp          int64 `json:"total_hpp"`
	TotalBeban        int64 `json:"total_beban"`
	PenghasilanBersih int64 `json:"penghasilan_bersih"`
}

// ShuPenghasilanUnit — penghasilan bersih satu Toko.
type ShuPenghasilanUnit struct {
	IDUnitUsaha int    `json:"id_unit_usaha"`
	NamaUnit    string `json:"nama_unit"`
	ShuKomponenPenghasilan
	ShuMetadata
	JumlahTransaksi int `json:"jumlah_transaksi"`
}

// ShuAktivitasTransaksiAnggota — aktivitas Toko satu anggota pada periode.
// Tanggal null berarti anggota tidak punya transaksi efektif.
type ShuAktivitasTransaksiAnggota struct {
	JumlahTransaksi   int     `json:"jumlah_transaksi"`
	TotalNominal      int64   `json:"total_nominal"`
	TransaksiTerakhir *string `json:"transaksi_terakhir"`
}

// ShuKontribusiSukarelaAnggota — setoran simpanan sukarela (indikator
// terpisah, hanya setoran efektif dalam periode).
type ShuKontribusiSukarelaAnggota struct {
	JumlahSetoran   int     `json:"jumlah_setoran"`
	TotalSetoran    int64   `json:"total_setoran"`
	SetoranTerakhir *string `json:"setoran_terakhir"`
}

// ShuKontribusiAnggota — satu baris daftar kontribusi anggota.
type ShuKontribusiAnggota struct {
	IDAnggota        int                          `json:"id_anggota"`
	NoAnggota        string                       `json:"no_anggota"`
	Nama             string                       `json:"nama"`
	TransaksiToko    ShuAktivitasTransaksiAnggota `json:"transaksi_toko"`
	SimpananSukarela ShuKontribusiSukarelaAnggota `json:"simpanan_sukarela"`
	ShuMetadata
}

// ShuKontribusiUnitAnggota — agregat transaksi anggota pada satu Toko
// (bagian dari detail anggota).
type ShuKontribusiUnitAnggota struct {
	IDUnitUsaha       int     `json:"id_unit_usaha"`
	NamaUnit          string  `json:"nama_unit"`
	JumlahTransaksi   int     `json:"jumlah_transaksi"`
	TotalNominal      int64   `json:"total_nominal"`
	TransaksiTerakhir *string `json:"transaksi_terakhir"`
}

// ShuDetailKontribusiAnggota — detail sumber kontribusi satu anggota.
type ShuDetailKontribusiAnggota struct {
	ShuKontribusiAnggota
	Periode   ShuPeriode                 `json:"periode"`
	UnitUsaha []ShuKontribusiUnitAnggota `json:"unit_usaha"`
}
