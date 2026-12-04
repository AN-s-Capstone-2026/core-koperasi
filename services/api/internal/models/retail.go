package models

// ----------------------------------------------------------------------------
// Modul retail / unit usaha swalayan
// (docs/api/09-retail-endpoints.md, tabel pada scripts/10-unit-usaha-retail.sql)
//
// Seluruh nominal adalah integer Rupiah dan seluruh kuantitas integer positif.
// Tanggal dikirim sebagai string `YYYY-MM-DD`, timestamp sebagai ISO-8601 UTC.
// ----------------------------------------------------------------------------

// RetailUnitRef — potongan unit usaha (`id_unit_usaha` = unit_kerja.id_unit_kerja).
type RetailUnitRef struct {
	IDUnitUsaha int    `json:"id_unit_usaha"`
	NamaUnit    string `json:"nama_unit"`
}

// RetailActor — pelaku transaksi (buku kas / audit).
type RetailActor struct {
	IDUser int     `json:"id_user"`
	Nama   string  `json:"nama"`
	Peran  *string `json:"peran"`
}

// RetailSumberTransaksi — discriminated union sumber sebuah peristiwa.
type RetailSumberTransaksi struct {
	Jenis       string `json:"jenis"`
	IDTransaksi int64  `json:"id_transaksi"`
	NoReferensi string `json:"no_referensi"`
}

// ----------------------------------------------------------------------------
// Barang (#1–#4)
// ----------------------------------------------------------------------------

// RetailBarangRef — identitas minimum barang pada relasi.
type RetailBarangRef struct {
	IDBarang   int    `json:"id_barang"`
	KodeBarang string `json:"kode_barang"`
	NamaBarang string `json:"nama_barang"`
}

// RetailBarang — master barang + stok berjalan + harga jual aktif.
type RetailBarang struct {
	IDBarang       int     `json:"id_barang"`
	KodeBarang     string  `json:"kode_barang"`
	NamaBarang     string  `json:"nama_barang"`
	Merek          *string `json:"merek"`
	Jenis          *string `json:"jenis"`
	Varian         *string `json:"varian"`
	Ukuran         *string `json:"ukuran"`
	Satuan         string  `json:"satuan"`
	HargaJualAktif *int64  `json:"harga_jual_aktif"`
	StokSaatIni    int     `json:"stok_saat_ini"`
	Status         string  `json:"status"`
	UpdatedAt      string  `json:"updated_at"`
}

// RetailHargaBarang — satu baris histori harga jual.
type RetailHargaBarang struct {
	IDHarga        int64   `json:"id_harga"`
	HargaJual      int64   `json:"harga_jual"`
	BerlakuDari    string  `json:"berlaku_dari"`
	DitetapkanOleh *string `json:"ditetapkan_oleh"`
}

// RetailBarangDetail — master barang + stok + harga aktif + mutasi terakhir.
type RetailBarangDetail struct {
	RetailBarang
	IDUnitUsaha    int                 `json:"id_unit_usaha"`
	MutasiTerakhir *RetailMutasiStok   `json:"mutasi_terakhir"`
	RiwayatHarga   []RetailHargaBarang `json:"riwayat_harga"`
}

// RetailBarangInput — body POST /barang. Stok tidak dapat disetel.
type RetailBarangInput struct {
	KodeBarang     string  `json:"kode_barang"`
	NamaBarang     string  `json:"nama_barang"`
	Merek          *string `json:"merek"`
	Jenis          *string `json:"jenis"`
	Varian         *string `json:"varian"`
	Ukuran         *string `json:"ukuran"`
	Satuan         string  `json:"satuan"`
	HargaJualAktif *int64  `json:"harga_jual_aktif"`
}

// RetailBarangPatch — body PATCH /barang/:idBarang. Partial; tanpa field stok.
type RetailBarangPatch struct {
	KodeBarang     *string `json:"kode_barang"`
	NamaBarang     *string `json:"nama_barang"`
	Merek          *string `json:"merek"`
	Jenis          *string `json:"jenis"`
	Varian         *string `json:"varian"`
	Ukuran         *string `json:"ukuran"`
	Satuan         *string `json:"satuan"`
	HargaJualAktif *int64  `json:"harga_jual_aktif"`
	Status         *string `json:"status"`
}

// ----------------------------------------------------------------------------
// Buku Kas (hanya bentuk baca; baris dibuat oleh transaksi sumber)
// ----------------------------------------------------------------------------

// RetailBarisBukuKas — potongan buku_kas yang ditampilkan pada detail transaksi.
type RetailBarisBukuKas struct {
	IDBaris      int64  `json:"id_baris"`
	Tanggal      string `json:"tanggal"`
	Keterangan   string `json:"keterangan"`
	Kategori     string `json:"kategori"`
	Debit        int64  `json:"debit"`
	Kredit       int64  `json:"kredit"`
	SaldoSetelah int64  `json:"saldo_setelah"`
	Status       string `json:"status"`
	CreatedAt    string `json:"created_at"`
}

// RetailPembalikan — data reversal tertaut (transaksi asal tidak diubah).
type RetailPembalikan struct {
	IDTransaksiAsal int64        `json:"id_transaksi_asal"`
	NoReferensiAsal string       `json:"no_referensi_asal"`
	Alasan          *string      `json:"alasan"`
	Aktor           *RetailActor `json:"aktor"`
	DibalikPada     *string      `json:"dibalik_pada"`
}

// ----------------------------------------------------------------------------
// Pemasok (#18–#20)
// ----------------------------------------------------------------------------

// RetailPemasokRef — pemasok pada header pembelian (master opsional).
type RetailPemasokRef struct {
	IDPemasok *int   `json:"id_pemasok"`
	Nama      string `json:"nama"`
}

// RetailPemasok — master pemasok + unit usaha turunan histori pembelian.
type RetailPemasok struct {
	IDPemasok    int             `json:"id_pemasok"`
	Nama         string          `json:"nama"`
	Alamat       *string         `json:"alamat"`
	NomorTelepon *string         `json:"nomor_telepon"`
	Status       string          `json:"status"`
	UnitUsaha    []RetailUnitRef `json:"unit_usaha"`
	CreatedAt    string          `json:"created_at"`
	UpdatedAt    string          `json:"updated_at"`
}

// RetailPemasokInput — body POST /pemasok.
type RetailPemasokInput struct {
	Nama         string  `json:"nama"`
	Alamat       *string `json:"alamat"`
	NomorTelepon *string `json:"nomor_telepon"`
}

// RetailPemasokPatch — body PATCH /pemasok/:idPemasok.
type RetailPemasokPatch struct {
	Nama         *string `json:"nama"`
	Alamat       *string `json:"alamat"`
	NomorTelepon *string `json:"nomor_telepon"`
	Status       *string `json:"status"`
}

// ----------------------------------------------------------------------------
// Pembelian (#5–#8)
// ----------------------------------------------------------------------------

// RetailPembelianItem — satu baris pembelian_item.
type RetailPembelianItem struct {
	IDDetail            int64           `json:"id_detail"`
	Barang              RetailBarangRef `json:"barang"`
	Jumlah              int             `json:"jumlah"`
	HargaBeliPerUnit    int64           `json:"harga_beli_per_unit"`
	HargaJualDitetapkan *int64          `json:"harga_jual_ditetapkan"`
	Subtotal            int64           `json:"subtotal"`
}

// RetailPembelianListItem — baris GET /pembelian tanpa rincian item lengkap.
type RetailPembelianListItem struct {
	IDPembelian      int              `json:"id_pembelian"`
	NoReferensi      string           `json:"no_referensi"`
	Unit             RetailUnitRef    `json:"unit"`
	TanggalPembelian string           `json:"tanggal_pembelian"`
	Pemasok          RetailPemasokRef `json:"pemasok"`
	NomorFaktur      *string          `json:"nomor_faktur"`
	TotalPembelian   int64            `json:"total_pembelian"`
	JumlahItem       int              `json:"jumlah_item"`
	Status           string           `json:"status"`
	DicatatOleh      RetailActor      `json:"dicatat_oleh"`
	CreatedAt        string           `json:"created_at"`
}

// RetailPembelian — bentuk lengkap (#6/#7).
type RetailPembelian struct {
	RetailPembelianListItem
	Items        []RetailPembelianItem `json:"items"`
	BarisBukuKas *RetailBarisBukuKas   `json:"baris_buku_kas"`
	Pembalikan   *RetailPembalikan     `json:"pembalikan"`
}

// RetailPembelianItemInput — item body POST /pembelian.
type RetailPembelianItemInput struct {
	IDBarang         int    `json:"id_barang"`
	Jumlah           int    `json:"jumlah"`
	HargaBeliPerUnit int64  `json:"harga_beli_per_unit"`
	HargaJualBaru    *int64 `json:"harga_jual_baru"`
}

// RetailPembelianInput — body POST /pembelian. Total tidak otoritatif.
type RetailPembelianInput struct {
	TanggalPembelian string                     `json:"tanggal_pembelian"`
	IDPemasok        *int                       `json:"id_pemasok"`
	NamaPemasok      *string                    `json:"nama_pemasok"`
	NomorFaktur      *string                    `json:"nomor_faktur"`
	Items            []RetailPembelianItemInput `json:"items"`
}

// RetailPembalikanInput — body reversal pembelian/penjualan.
type RetailPembalikanInput struct {
	Alasan string `json:"alasan"`
}

// ----------------------------------------------------------------------------
// Stok (#9,#10)
// ----------------------------------------------------------------------------

// RetailMutasiStok — satu baris ledger mutasi_stok.
type RetailMutasiStok struct {
	IDMutasi     int64                 `json:"id_mutasi"`
	Barang       RetailBarangRef       `json:"barang"`
	Jenis        string                `json:"jenis"`
	JumlahMasuk  int                   `json:"jumlah_masuk"`
	JumlahKeluar int                   `json:"jumlah_keluar"`
	StokSetelah  int                   `json:"stok_setelah"`
	HppPerUnit   *int64                `json:"hpp_per_unit"`
	Sumber       RetailSumberTransaksi `json:"sumber"`
	CreatedAt    string                `json:"created_at"`
}

// RetailStokRow — satu baris GET /stok.
type RetailStokRow struct {
	Barang          RetailBarangRef `json:"barang"`
	Satuan          string          `json:"satuan"`
	StokSaatIni     int             `json:"stok_saat_ini"`
	HargaJualAktif  *int64          `json:"harga_jual_aktif"`
	NilaiPersediaan int64           `json:"nilai_persediaan"`
	Status          string          `json:"status"`
	MutasiTerakhir  *string         `json:"mutasi_terakhir"`
}

// ----------------------------------------------------------------------------
// Penjualan (#14–#17)
// ----------------------------------------------------------------------------

// RetailPelanggan — snapshot pelanggan yang dipertahankan saat reversal.
type RetailPelanggan struct {
	Jenis     string  `json:"jenis"`
	IDAnggota *int    `json:"id_anggota"`
	NoAnggota *string `json:"no_anggota"`
	Nama      *string `json:"nama"`
}

// RetailPenjualanItem — satu baris penjualan_item beserta HPP/laba.
type RetailPenjualanItem struct {
	IDDetail         int64           `json:"id_detail"`
	Barang           RetailBarangRef `json:"barang"`
	Jumlah           int             `json:"jumlah"`
	HargaJualPerUnit int64           `json:"harga_jual_per_unit"`
	Subtotal         int64           `json:"subtotal"`
	HppPerUnit       int64           `json:"hpp_per_unit"`
	TotalHpp         int64           `json:"total_hpp"`
	Laba             int64           `json:"laba"`
}

// RetailPenjualanListItem — baris GET /penjualan.
type RetailPenjualanListItem struct {
	IDPenjualan        int64           `json:"id_penjualan"`
	NoReferensi        string          `json:"no_referensi"`
	Unit               RetailUnitRef   `json:"unit"`
	TanggalPenjualan   string          `json:"tanggal_penjualan"`
	Metode             string          `json:"metode"`
	Pelanggan          RetailPelanggan `json:"pelanggan"`
	ReferensiEksternal *string         `json:"referensi_eksternal"`
	TotalPenjualan     int64           `json:"total_penjualan"`
	TotalHpp           int64           `json:"total_hpp"`
	Laba               int64           `json:"laba"`
	JumlahItem         int             `json:"jumlah_item"`
	Status             string          `json:"status"`
	DicatatOleh        RetailActor     `json:"dicatat_oleh"`
	CreatedAt          string          `json:"created_at"`
}

// RetailPenjualan — bentuk lengkap (#16).
type RetailPenjualan struct {
	RetailPenjualanListItem
	Items        []RetailPenjualanItem `json:"items"`
	BarisBukuKas *RetailBarisBukuKas   `json:"baris_buku_kas"`
	Pembalikan   *RetailPembalikan     `json:"pembalikan"`
}

// RetailPenjualanItemInput — item body POST /penjualan.
type RetailPenjualanItemInput struct {
	IDBarang         int   `json:"id_barang"`
	Jumlah           int   `json:"jumlah"`
	HargaJualPerUnit int64 `json:"harga_jual_per_unit"`
}

// RetailPenjualanInput — body POST /penjualan.
type RetailPenjualanInput struct {
	TanggalPenjualan   string                     `json:"tanggal_penjualan"`
	Metode             string                     `json:"metode"`
	JenisPelanggan     string                     `json:"jenis_pelanggan"`
	IDAnggota          *int                       `json:"id_anggota"`
	ReferensiEksternal *string                    `json:"referensi_eksternal"`
	Items              []RetailPenjualanItemInput `json:"items"`
}
