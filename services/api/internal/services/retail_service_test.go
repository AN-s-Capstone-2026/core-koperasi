package services

import (
	"encoding/json"
	"errors"
	"testing"

	"koperasi-api/internal/models"
)

// ----------------------------------------------------------------------------
// HPP rata-rata tertimbang bergerak
// ----------------------------------------------------------------------------

func hppPtr(v int64) *int64 { return &v }

func TestRetailAverageHPPWeightedMovingAverage(t *testing.T) {
	// Beli 10 @ 3000 (nilai 30.000), beli 10 @ 5000 (nilai 80.000 total),
	// jual 4 → rata-rata 80.000/20 = 4.000 → HPP 16.000, sisa nilai 64.000.
	lines := []RetailLedgerLine{
		{Jenis: "Pembelian", JumlahMasuk: 10, HppPerUnit: hppPtr(3000)},
		{Jenis: "Pembelian", JumlahMasuk: 10, HppPerUnit: hppPtr(5000)},
		{Jenis: "Penjualan", JumlahKeluar: 4},
	}
	hpp, onHand, nilai := RetailAverageHPP(lines)
	if hpp != 4000 {
		t.Fatalf("hpp per unit = %d, want 4000", hpp)
	}
	if onHand != 16 {
		t.Fatalf("on hand = %d, want 16", onHand)
	}
	if nilai != 64000 {
		t.Fatalf("nilai persediaan = %d, want 64000", nilai)
	}
}

func TestRetailAverageHPPRoundsHalfUpWithoutFloat(t *testing.T) {
	// Beli 3 @ 1000 = 3000; beli 1 @ 5001 → nilai 8001, onHand 4 →
	// 8001/4 = 2000,25 → pembulatan setengah ke atas = 2000.
	lines := []RetailLedgerLine{
		{Jenis: "Pembelian", JumlahMasuk: 3, HppPerUnit: hppPtr(1000)},
		{Jenis: "Pembelian", JumlahMasuk: 1, HppPerUnit: hppPtr(5001)},
	}
	hpp, onHand, nilai := RetailAverageHPP(lines)
	if hpp != 2000 {
		t.Fatalf("hpp per unit = %d, want 2000 (bulat setengah ke atas dari 2000,25)", hpp)
	}
	if onHand != 4 || nilai != 8001 {
		t.Fatalf("onHand/nilai = %d/%d, want 4/8001", onHand, nilai)
	}

	// 3 unit @ 2000 = 6000 dengan onHand 3 → 2000 persis.
	lines = []RetailLedgerLine{
		{Jenis: "Pembelian", JumlahMasuk: 3, HppPerUnit: hppPtr(2000)},
	}
	hpp, _, _ = RetailAverageHPP(lines)
	if hpp != 2000 {
		t.Fatalf("hpp per unit = %d, want 2000", hpp)
	}
}

func TestRetailAverageHPPResetsWhenStockReachesZero(t *testing.T) {
	// Habis terjual → onHand 0 dan nilai 0 agar sisa pembulatan tidak terbawa.
	lines := []RetailLedgerLine{
		{Jenis: "Pembelian", JumlahMasuk: 2, HppPerUnit: hppPtr(3001)},
		{Jenis: "Penjualan", JumlahKeluar: 2},
	}
	hpp, onHand, nilai := RetailAverageHPP(lines)
	if hpp != 0 || onHand != 0 || nilai != 0 {
		t.Fatalf("hpp/onHand/nilai = %d/%d/%d, want 0/0/0", hpp, onHand, nilai)
	}

	// Siklus baru dimulai bersih: beli 2 @ 1000 → rata-rata 1000.
	lines = append(lines, RetailLedgerLine{Jenis: "Pembelian", JumlahMasuk: 2, HppPerUnit: hppPtr(1000)})
	hpp, onHand, nilai = RetailAverageHPP(lines)
	if hpp != 1000 || onHand != 2 || nilai != 2000 {
		t.Fatalf("hpp/onHand/nilai = %d/%d/%d, want 1000/2/2000", hpp, onHand, nilai)
	}
}

func TestRetailAverageHPPHandlesReversals(t *testing.T) {
	// Beli 10 @ 2000 = 20.000; jual 2 pada HPP 2000; reversal mengembalikan stok.
	// onHand kembali 10, nilai kembali 20.000, rata-rata tetap 2000.
	lines := []RetailLedgerLine{
		{Jenis: "Pembelian", JumlahMasuk: 10, HppPerUnit: hppPtr(2000)},
		{Jenis: "Penjualan", JumlahKeluar: 2},
		{Jenis: "Pembalikan Penjualan", JumlahMasuk: 2, HppPerUnit: hppPtr(2000)},
	}
	hpp, onHand, nilai := RetailAverageHPP(lines)
	if hpp != 2000 || onHand != 10 || nilai != 20000 {
		t.Fatalf("hpp/onHand/nilai = %d/%d/%d, want 2000/10/20000", hpp, onHand, nilai)
	}

	// Pembalikan pembelian mengurangi nilai dan kuantitas sesuai harga beli.
	hpp, onHand, nilai = RetailAverageHPP([]RetailLedgerLine{
		{Jenis: "Pembelian", JumlahMasuk: 10, HppPerUnit: hppPtr(2000)},
		{Jenis: "Pembalikan Pembelian", JumlahKeluar: 4, HppPerUnit: hppPtr(2000)},
	})
	if hpp != 2000 || onHand != 6 || nilai != 12000 {
		t.Fatalf("hpp/onHand/nilai = %d/%d/%d, want 2000/6/12000", hpp, onHand, nilai)
	}
}

func TestRetailAverageHPPEmptyLedger(t *testing.T) {
	hpp, onHand, nilai := RetailAverageHPP(nil)
	if hpp != 0 || onHand != 0 || nilai != 0 {
		t.Fatalf("empty ledger should produce zeros, got %d/%d/%d", hpp, onHand, nilai)
	}
}

func TestRetailAverageHPPSaleRoundingNeverGoesNegative(t *testing.T) {
	// 1 unit sisa bernilai 3 Rupiah, lalu rata-rata dibulatkan setengah ke atas
	// menjadi 3; menjual 1 unit tidak boleh membuat nilai persediaan negatif.
	hpp, onHand, nilai := RetailAverageHPP([]RetailLedgerLine{
		{Jenis: "Pembelian", JumlahMasuk: 3, HppPerUnit: hppPtr(1)},
		{Jenis: "Penjualan", JumlahKeluar: 1},
	})
	if hpp < 0 || onHand < 0 || nilai < 0 {
		t.Fatalf("hpp/onHand/nilai = %d/%d/%d, must never be negative", hpp, onHand, nilai)
	}
}

// ----------------------------------------------------------------------------
// Validasi
// ----------------------------------------------------------------------------

func TestValidateRetailBarangInput(t *testing.T) {
	valid := models.RetailBarangInput{
		KodeBarang: "BRG-IND-001", NamaBarang: "Indomie Goreng", Satuan: "bungkus",
	}
	if err := ValidateRetailBarangInput(valid); err != nil {
		t.Fatalf("valid input rejected: %v", err)
	}

	harga := int64(3500)
	valid.HargaJualAktif = &harga
	if err := ValidateRetailBarangInput(valid); err != nil {
		t.Fatalf("valid input with price rejected: %v", err)
	}

	negatif := int64(-1)
	negativeCase := valid
	negativeCase.HargaJualAktif = &negatif
	if err := ValidateRetailBarangInput(negativeCase); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("negative price must be rejected, got %v", err)
	}

	for name, mutate := range map[string]func(*models.RetailBarangInput){
		"empty code":   func(in *models.RetailBarangInput) { in.KodeBarang = "  " },
		"empty name":   func(in *models.RetailBarangInput) { in.NamaBarang = "" },
		"empty satuan": func(in *models.RetailBarangInput) { in.Satuan = "" },
	} {
		t.Run(name, func(t *testing.T) {
			input := models.RetailBarangInput{
				KodeBarang: "BRG-1", NamaBarang: "Beras", Satuan: "kg",
			}
			mutate(&input)
			if err := ValidateRetailBarangInput(input); !errors.Is(err, ErrRetailInvalidInput) {
				t.Fatalf("expected invalid input, got %v", err)
			}
		})
	}
}

func TestValidateRetailPembelianInput(t *testing.T) {
	nama := "Toko Grosir Makmur"
	valid := models.RetailPembelianInput{
		TanggalPembelian: "2026-11-12",
		NamaPemasok:      &nama,
		Items: []models.RetailPembelianItemInput{
			{IDBarang: 31, Jumlah: 50, HargaBeliPerUnit: 3000},
		},
	}
	if err := ValidateRetailPembelianInput(valid); err != nil {
		t.Fatalf("valid pembelian rejected: %v", err)
	}

	if err := ValidateRetailPembelianInput(models.RetailPembelianInput{
		TanggalPembelian: "2026-11-12", NamaPemasok: &nama,
	}); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("empty items must be rejected, got %v", err)
	}

	zeroJumlah := valid
	zeroJumlah.Items = []models.RetailPembelianItemInput{
		{IDBarang: 31, Jumlah: 0, HargaBeliPerUnit: 3000},
	}
	if err := ValidateRetailPembelianInput(zeroJumlah); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("zero quantity must be rejected, got %v", err)
	}

	zeroHarga := valid
	zeroHarga.Items = []models.RetailPembelianItemInput{
		{IDBarang: 31, Jumlah: 2, HargaBeliPerUnit: 0},
	}
	if err := ValidateRetailPembelianInput(zeroHarga); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("zero purchase price must be rejected, got %v", err)
	}

	badDate := valid
	badDate.TanggalPembelian = "2026-13-01"
	if err := ValidateRetailPembelianInput(badDate); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("invalid date must be rejected, got %v", err)
	}

	noSupplier := valid
	noSupplier.NamaPemasok = nil
	if err := ValidateRetailPembelianInput(noSupplier); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("missing supplier must be rejected, got %v", err)
	}

	// Master pemasok saja (tanpa nama free-text) tetap valid.
	masterOnly := valid
	masterOnly.NamaPemasok = nil
	masterOnly.IDPemasok = intPtrRetail(2)
	if err := ValidateRetailPembelianInput(masterOnly); err != nil {
		t.Fatalf("master supplier only must be accepted: %v", err)
	}
}

func TestValidateRetailPenjualanInputRejectsContradictoryCustomer(t *testing.T) {
	items := []models.RetailPenjualanItemInput{{IDBarang: 31, Jumlah: 2, HargaJualPerUnit: 3500}}

	anggota := models.RetailPenjualanInput{
		TanggalPenjualan: "2026-11-12", Metode: "Tunai",
		JenisPelanggan: "Anggota", IDAnggota: intPtrRetail(7), Items: items,
	}
	if err := ValidateRetailPenjualanInput(anggota); err != nil {
		t.Fatalf("valid Anggota sale rejected: %v", err)
	}

	umum := models.RetailPenjualanInput{
		TanggalPenjualan: "2026-11-12", Metode: "Tunai",
		JenisPelanggan: "Umum", Items: items,
	}
	if err := ValidateRetailPenjualanInput(umum); err != nil {
		t.Fatalf("valid Umum sale rejected: %v", err)
	}

	// Anggota tanpa id_anggota tidak boleh dikoersi menjadi Umum.
	tanpaAnggota := anggota
	tanpaAnggota.IDAnggota = nil
	if err := ValidateRetailPenjualanInput(tanpaAnggota); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("Anggota without id_anggota must be rejected, got %v", err)
	}

	// Umum dengan id_anggota tidak boleh dikoersi menjadi Anggota.
	umumDenganAnggota := umum
	umumDenganAnggota.IDAnggota = intPtrRetail(7)
	if err := ValidateRetailPenjualanInput(umumDenganAnggota); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("Umum with id_anggota must be rejected, got %v", err)
	}

	jenisAneh := umum
	jenisAneh.JenisPelanggan = "Lainnya"
	if err := ValidateRetailPenjualanInput(jenisAneh); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("unknown jenis_pelanggan must be rejected, got %v", err)
	}

	metodeSalah := umum
	metodeSalah.Metode = "Kredit"
	if err := ValidateRetailPenjualanInput(metodeSalah); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("unknown metode must be rejected, got %v", err)
	}
}

func TestValidateRetailPemasokInputAndPatch(t *testing.T) {
	if err := ValidateRetailPemasokInput(models.RetailPemasokInput{Nama: "Toko A"}); err != nil {
		t.Fatalf("valid pemasok rejected: %v", err)
	}
	if err := ValidateRetailPemasokInput(models.RetailPemasokInput{Nama: "   "}); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("blank name must be rejected, got %v", err)
	}

	aktif, nonaktif, salah := "Aktif", "Nonaktif", "Dihapus"
	if err := ValidateRetailPemasokPatch(models.RetailPemasokPatch{Status: &aktif}); err != nil {
		t.Fatalf("Aktif rejected: %v", err)
	}
	if err := ValidateRetailPemasokPatch(models.RetailPemasokPatch{Status: &nonaktif}); err != nil {
		t.Fatalf("Nonaktif rejected: %v", err)
	}
	if err := ValidateRetailPemasokPatch(models.RetailPemasokPatch{Status: &salah}); !errors.Is(err, ErrRetailInvalidInput) {
		t.Fatalf("invalid status must be rejected, got %v", err)
	}
}

// ----------------------------------------------------------------------------
// Helper lain
// ----------------------------------------------------------------------------

func TestRetailStokStatusUsesServerThreshold(t *testing.T) {
	cases := []struct {
		stok int
		want string
	}{
		{0, "habis"},
		{-3, "habis"},
		{1, "menipis"},
		{RetailStokMenipisAmbang, "menipis"},
		{RetailStokMenipisAmbang + 1, "tersedia"},
	}
	for _, c := range cases {
		if got := RetailStokStatus(c.stok, RetailStokMenipisAmbang); got != c.want {
			t.Errorf("RetailStokStatus(%d) = %q, want %q", c.stok, got, c.want)
		}
	}
}

func TestValidRetailDate(t *testing.T) {
	for _, value := range []string{"2026-11-12", "2024-02-29"} {
		if !ValidRetailDate(value) {
			t.Errorf("expected %q to be valid", value)
		}
	}
	for _, value := range []string{"", "2026-11-12T00:00:00Z", "2026-13-01", "2025-02-29", "12-11-2026"} {
		if ValidRetailDate(value) {
			t.Errorf("expected %q to be invalid", value)
		}
	}
}

func TestRetailOffsetValidation(t *testing.T) {
	if _, err := retailOffset(1, 20); err != nil {
		t.Fatalf("valid pagination rejected: %v", err)
	}
	if offset, err := retailOffset(3, 20); err != nil || offset != 40 {
		t.Fatalf("offset = %d, err = %v, want 40", offset, err)
	}
	for _, c := range []struct{ page, limit int }{
		{0, 20}, {1, 0}, {1, 101}, {int(^uint(0) >> 1), 2},
	} {
		if _, err := retailOffset(c.page, c.limit); !errors.Is(err, ErrRetailInvalidInput) {
			t.Errorf("page=%d limit=%d should be rejected, got %v", c.page, c.limit, err)
		}
	}
}

func TestRetailReferensiFormat(t *testing.T) {
	if got := retailReferensi("BELI", "2026-11-12", 72); got != "BELI/2026/11/0072" {
		t.Fatalf("referensi = %q, want BELI/2026/11/0072", got)
	}
	if got := retailReferensi("JUAL", "2026-01-05", 1); got != "JUAL/2026/01/0001" {
		t.Fatalf("referensi = %q, want JUAL/2026/01/0001", got)
	}
}

func TestRetailMulDoesNotOverflow(t *testing.T) {
	if got := retailMul(2, 3500); got != 7000 {
		t.Fatalf("retailMul(2, 3500) = %d, want 7000", got)
	}
	if got := retailMul(0, 3500); got != 0 {
		t.Fatalf("retailMul(0, 3500) = %d, want 0", got)
	}
}

// Detail error SALDO_BUKU_KAS_TIDAK_CUKUP harus membawa saldo, total, dan
// kekurangan sesuai kontrak §5.6/§8 agar klien dapat menampilkan selisihnya.
func TestRetailSaldoErrorDetailShape(t *testing.T) {
	opErr := retailError(409, "SALDO_BUKU_KAS_TIDAK_CUKUP",
		"Saldo Buku Kas unit tidak cukup untuk pembelian ini.",
		RetailSaldoErrorDetail{SaldoSaatIni: 100000, TotalPembelian: 250000, Kekurangan: 150000})
	body, err := json.Marshal(opErr.Details)
	if err != nil {
		t.Fatalf("marshal details: %v", err)
	}
	var decoded map[string]any
	if err := json.Unmarshal(body, &decoded); err != nil {
		t.Fatalf("decode details: %v", err)
	}
	if decoded["saldo_saat_ini"] != float64(100000) {
		t.Fatalf("details.saldo_saat_ini = %v, want 100000", decoded["saldo_saat_ini"])
	}
	if decoded["total_pembelian"] != float64(250000) {
		t.Fatalf("details.total_pembelian = %v, want 250000", decoded["total_pembelian"])
	}
	if decoded["kekurangan"] != float64(150000) {
		t.Fatalf("details.kekurangan = %v, want 150000", decoded["kekurangan"])
	}
	if opErr.HTTPStatus != 409 || opErr.Code != "SALDO_BUKU_KAS_TIDAK_CUKUP" {
		t.Fatalf("unexpected operation error: %+v", opErr)
	}
}

func TestRetailOperationErrorUnwrapMapsContractCodes(t *testing.T) {
	cases := map[string]error{
		"BARANG_NOT_FOUND":                ErrRetailBarangNotFound,
		"BARANG_EXISTS":                   ErrRetailBarangExists,
		"BARANG_NONAKTIF":                 ErrRetailBarangNonaktif,
		"UNIT_USAHA_NOT_FOUND":            ErrRetailUnitNotFound,
		"UNIT_USAHA_NONAKTIF":             ErrRetailUnitNonaktif,
		"PEMBELIAN_NOT_FOUND":             ErrRetailPembelianNotFound,
		"PEMBELIAN_ALREADY_REVERSED":      ErrRetailPembelianReversed,
		"PENJUALAN_NOT_FOUND":             ErrRetailPenjualanNotFound,
		"PENJUALAN_ALREADY_REVERSED":      ErrRetailPenjualanReversed,
		"PEMASOK_NOT_FOUND":               ErrRetailPemasokNotFound,
		"PEMASOK_EXISTS":                  ErrRetailPemasokExists,
		"SALDO_BUKU_KAS_TIDAK_CUKUP":      ErrRetailSaldoTidakCukup,
		"STOK_TIDAK_CUKUP":                ErrRetailStokTidakCukup,
		"STOK_TIDAK_CUKUP_UNTUK_REVERSAL": ErrRetailStokTidakCukupReversal,
		"DUPLICATE_INVOICE":               ErrRetailDuplicateInvoice,
	}
	for code, want := range cases {
		err := retailError(409, code, "pesan", nil)
		if !errors.Is(err, want) {
			t.Errorf("code %s should unwrap to %v", code, want)
		}
	}
}

func intPtrRetail(v int) *int { return &v }
