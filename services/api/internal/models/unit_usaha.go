package models

// Tipe modul unit usaha (docs/api/07-unit-usaha-endpoints.md).
//
// Seluruh nominal memakai int64 (integer Rupiah). Tanggal dikirim sebagai
// string "YYYY-MM-DD" dan timestamp sebagai ISO-8601 UTC agar tidak ada
// konversi timezone yang tidak disengaja di klien.

// ----------------------------------------------------------------------------
// Pengelola pada unit
// ----------------------------------------------------------------------------

// UnitUsahaPengelolaItem — satu Pengelola aktif yang ditugaskan ke unit.
type UnitUsahaPengelolaItem struct {
	IDPengelola        int      `json:"id_pengelola"`
	NIP                string   `json:"nip"`
	Nama               string   `json:"nama"`
	PosisiFungsional   string   `json:"posisi_fungsional"`
	RoleUnit           *string  `json:"role_unit"`
	AccessTemplate     *string  `json:"access_template"`
	PermissionsEfektif []string `json:"permissions_efektif"`
	Status             string   `json:"status"`
}

// ----------------------------------------------------------------------------
// Unit usaha
// ----------------------------------------------------------------------------

type UnitUsahaListItem struct {
	IDUnitUsaha     int                      `json:"id_unit_usaha"`
	NamaUnit        string                   `json:"nama_unit"`
	JenisUtama      *string                  `json:"jenis_utama"`
	JenisLabel      *string                  `json:"jenis_label"`
	ModulAktif      []string                 `json:"modul_aktif"`
	Deskripsi       *string                  `json:"deskripsi"`
	Alamat          *string                  `json:"alamat"`
	Status          string                   `json:"status"`
	SaldoSaatIni    int64                    `json:"saldo_saat_ini"`
	JumlahTransaksi int64                    `json:"jumlah_transaksi"`
	Pengelola       []UnitUsahaPengelolaItem `json:"pengelola"`
	UpdatedAt       *string                  `json:"updated_at"`
}

// UnitUsahaDetail — profil unit + ringkasan periode berjalan.
type UnitUsahaDetail struct {
	UnitUsahaListItem
	Ringkasan *UnitUsahaRingkasan `json:"ringkasan"`
}

type UnitUsahaCreateInput struct {
	NamaUnit   string   `json:"nama_unit"`
	JenisUtama string   `json:"jenis_utama"`
	ModulAktif []string `json:"modul_aktif"`
	Deskripsi  *string  `json:"deskripsi"`
	Alamat     *string  `json:"alamat"`
}

// UnitUsahaUpdateInput — partial update (nil = tidak diubah).
type UnitUsahaUpdateInput struct {
	NamaUnit   *string   `json:"nama_unit"`
	JenisUtama *string   `json:"jenis_utama"`
	ModulAktif *[]string `json:"modul_aktif"`
	Deskripsi  *string   `json:"deskripsi"`
	Alamat     *string   `json:"alamat"`
	Status     *string   `json:"status"`
}

type UnitUsahaRingkasan struct {
	IDUnitUsaha      int    `json:"id_unit_usaha"`
	Dari             string `json:"dari"`
	Sampai           string `json:"sampai"`
	SaldoAwal        int64  `json:"saldo_awal"`
	TotalPemasukan   int64  `json:"total_pemasukan"`
	TotalPengeluaran int64  `json:"total_pengeluaran"`
	SaldoAkhir       int64  `json:"saldo_akhir"`
	JumlahTransaksi  int64  `json:"jumlah_transaksi"`
}

// UnitUsahaJenisItem — katalog jenis unit usaha (endpoint #5a).
type UnitUsahaJenisItem struct {
	Kode         string   `json:"kode"`
	Nama         string   `json:"nama"`
	Deskripsi    *string  `json:"deskripsi"`
	ModulDefault []string `json:"modul_default"`
	Status       string   `json:"status"`
}

// ----------------------------------------------------------------------------
// Kategori & transaksi
// ----------------------------------------------------------------------------

type UnitUsahaKategoriItem struct {
	IDKategori int    `json:"id_kategori"`
	Kode       string `json:"kode"`
	Nama       string `json:"nama"`
	Jenis      string `json:"jenis"`
}

// UnitUsahaTransaksiUnitRef — unit ringkas yang menempel pada transaksi.
type UnitUsahaTransaksiUnitRef struct {
	IDUnitUsaha int    `json:"id_unit_usaha"`
	NamaUnit    string `json:"nama_unit"`
}

type UnitUsahaTransaksiKategoriRef struct {
	IDKategori int    `json:"id_kategori"`
	Nama       string `json:"nama"`
}

type UnitUsahaTransaksiActorRef struct {
	IDUser int    `json:"id_user"`
	Nama   string `json:"nama"`
	Peran  string `json:"peran"`
}

// UnitUsahaTransaksiRow — satu baris ledger transaksi unit.
type UnitUsahaTransaksiRow struct {
	IDTransaksi        int                           `json:"id_transaksi"`
	NoReferensi        string                        `json:"no_referensi"`
	Unit               UnitUsahaTransaksiUnitRef     `json:"unit"`
	Jenis              string                        `json:"jenis"`
	Kategori           UnitUsahaTransaksiKategoriRef `json:"kategori"`
	Nominal            int64                         `json:"nominal"`
	TanggalTransaksi   string                        `json:"tanggal_transaksi"`
	Metode             string                        `json:"metode"`
	ReferensiEksternal *string                       `json:"referensi_eksternal"`
	Deskripsi          string                        `json:"deskripsi"`
	Status             string                        `json:"status"`
	DicatatOleh        UnitUsahaTransaksiActorRef    `json:"dicatat_oleh"`
	CreatedAt          string                        `json:"created_at"`
}

// UnitUsahaPembalikan — informasi pembalikan pada detail transaksi.
type UnitUsahaPembalikan struct {
	IDTransaksi *int                        `json:"id_transaksi_pembalikan"`
	NoReferensi *string                     `json:"no_referensi"`
	Alasan      string                      `json:"alasan"`
	Aktor       *UnitUsahaTransaksiActorRef `json:"aktor"`
	DibalikPada *string                     `json:"dibalik_pada"`
}

// UnitUsahaTransaksiDetail — detail lengkap satu transaksi.
type UnitUsahaTransaksiDetail struct {
	UnitUsahaTransaksiRow
	Pembalikan *UnitUsahaPembalikan `json:"pembalikan"`
}

// UnitUsahaTransaksiFilter — filter ledger (lintas unit maupun per unit).
type UnitUsahaTransaksiFilter struct {
	IDUnitUsaha *int
	Jenis       *string
	IDKategori  *int
	Dari        *string
	Sampai      *string
	Query       *string
	Limit       int
	Offset      int
}

type UnitUsahaCreateTransaksiInput struct {
	Jenis              string  `json:"jenis"`
	IDKategori         int     `json:"id_kategori"`
	Nominal            int64   `json:"nominal"`
	TanggalTransaksi   string  `json:"tanggal_transaksi"`
	Metode             string  `json:"metode"`
	ReferensiEksternal *string `json:"referensi_eksternal"`
	Deskripsi          string  `json:"deskripsi"`
}

type UnitUsahaReverseInput struct {
	Alasan string `json:"alasan"`
}

// ----------------------------------------------------------------------------
// Dana koperasi (#15)
// ----------------------------------------------------------------------------

type UnitUsahaSimpananTotals struct {
	Total    int64 `json:"total"`
	Pokok    int64 `json:"pokok"`
	Wajib    int64 `json:"wajib"`
	Sukarela int64 `json:"sukarela"`
}

type UnitUsahaSaldoUnit struct {
	IDUnitUsaha int    `json:"id_unit_usaha"`
	NamaUnit    string `json:"nama_unit"`
	Saldo       int64  `json:"saldo"`
}

type UnitUsahaDanaOperasional struct {
	Total   int64                `json:"total"`
	PerUnit []UnitUsahaSaldoUnit `json:"per_unit"`
}

type UnitUsahaDanaRingkasan struct {
	AsOf                 string                   `json:"as_of"`
	MataUang             string                   `json:"mata_uang"`
	TotalDanaKoperasi    int64                    `json:"total_dana_koperasi"`
	TotalSimpananAnggota UnitUsahaSimpananTotals  `json:"total_simpanan_anggota"`
	DanaOperasionalUnit  UnitUsahaDanaOperasional `json:"dana_operasional_unit_usaha"`
	EliminasiInternal    int64                    `json:"eliminasi_internal"`
	VersiPerhitungan     string                   `json:"versi_perhitungan"`
}
