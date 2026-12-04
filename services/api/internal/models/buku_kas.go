package models

// ----------------------------------------------------------------------------
// Buku Kas (docs/api/09-retail-endpoints.md #11, #12, #13, #13a)
//
// Buku Kas bersifat append-only: baris hanya dibuat oleh transaksi sumber
// (simpanan, pembelian, penjualan, transaksi unit) atau oleh pembalikannya.
// Tidak ada endpoint POST/PATCH/DELETE langsung ke Buku Kas.
// ----------------------------------------------------------------------------

// BukuKasAkses — metadata kontrol akses pada respons ledger (Flow 24).
// Pengawas menerima read_only true, can_export false, dan watermark.
type BukuKasAkses struct {
	ReadOnly  bool    `json:"read_only"`
	CanExport bool    `json:"can_export"`
	Watermark *string `json:"watermark"`
}

// BukuKasSumber — discriminated union asal satu baris Buku Kas.
//
// Field pembalikan hanya terisi ketika Jenis = "Pembalikan".
type BukuKasSumber struct {
	Jenis       string `json:"jenis"`
	IDTransaksi int64  `json:"id_transaksi"`
	NoReferensi string `json:"no_referensi"`

	IDTransaksiAsal *int64       `json:"id_transaksi_asal,omitempty"`
	NoReferensiAsal *string      `json:"no_referensi_asal,omitempty"`
	Alasan          *string      `json:"alasan,omitempty"`
	DibalikOleh     *RetailActor `json:"dibalik_oleh,omitempty"`
	DibalikPada     *string      `json:"dibalik_pada,omitempty"`
}

// BukuKasBaris — satu baris ledger Buku Kas (kontrak §4.3).
type BukuKasBaris struct {
	IDBaris      int64         `json:"id_baris"`
	Tanggal      string        `json:"tanggal"`
	Keterangan   string        `json:"keterangan"`
	Kategori     string        `json:"kategori"`
	Pelaku       RetailActor   `json:"pelaku"`
	Debit        int64         `json:"debit"`
	Kredit       int64         `json:"kredit"`
	SaldoSetelah int64         `json:"saldo_setelah"`
	Sumber       BukuKasSumber `json:"sumber"`
	Status       string        `json:"status"`
	CreatedAt    string        `json:"created_at"`
}

// BukuKasRingkasan — ringkasan saldo (#11). Seluruh angka dihitung server.
type BukuKasRingkasan struct {
	AsOf             string `json:"as_of"`
	SaldoAwal        int64  `json:"saldo_awal"`
	TotalDebit       int64  `json:"total_debit"`
	TotalKredit      int64  `json:"total_kredit"`
	SaldoSekarang    int64  `json:"saldo_sekarang"`
	VersiPerhitungan string `json:"versi_perhitungan"`
}

// BukuKasFilter — filter ledger (#12).
type BukuKasFilter struct {
	IDUnitUsaha *int
	Dari        *string
	Sampai      *string
	Kategori    *string
	Sisi        *string
	IDPelaku    *int
	Query       *string
	Limit       int
	Offset      int
	// UnitIDs membatasi hasil ke unit tertentu (scope Pengelola).
	UnitIDs []int
}

// BukuKasPembalikan — detail transaksi asal sebuah baris pembalik (#13).
type BukuKasPembalikan struct {
	JenisAsal       string       `json:"jenis_asal"`
	IDTransaksiAsal int64        `json:"id_transaksi_asal"`
	NoReferensiAsal string       `json:"no_referensi_asal"`
	Alasan          *string      `json:"alasan"`
	Aktor           *RetailActor `json:"aktor"`
	DibalikPada     *string      `json:"dibalik_pada"`
}

// BukuKasDetailSumber — objek detail per cabang `sumber.jenis` (#13).
type BukuKasDetailSumber struct {
	Jenis string `json:"jenis"`

	// Simpanan / Penarikan
	Simpanan *TransaksiSimpanan `json:"simpanan,omitempty"`
	Kwitansi *string            `json:"kwitansi,omitempty"`

	// Pembelian / Penjualan
	Pembelian *RetailPembelian `json:"pembelian,omitempty"`
	Penjualan *RetailPenjualan `json:"penjualan,omitempty"`

	// Transaksi Unit
	TransaksiUnit *UnitUsahaTransaksiDetail `json:"transaksi_unit,omitempty"`

	// Pembalikan
	Pembalikan *BukuKasPembalikan `json:"pembalikan,omitempty"`
}

// BukuKasDetail — baris + satu objek detail sesuai `sumber.jenis`.
type BukuKasDetail struct {
	BukuKasBaris
	Detail BukuKasDetailSumber `json:"detail"`
}
