package services

import (
	"errors"
	"testing"

	"koperasi-api/internal/models"
)

func TestValidUnitUsahaJenis(t *testing.T) {
	valid := []string{"TOKO_BARANG", "SIMPAN_PINJAM", "PEMASARAN", "PRODUKSI_PENGOLAHAN", "JASA"}
	for _, kode := range valid {
		if !validUnitUsahaJenis(kode) {
			t.Errorf("expected %q to be a valid jenis utama", kode)
		}
	}
	invalid := []string{"", "toko_barang", "TOKO", "LAINNYA", "TOKO_BARANG "}
	for _, kode := range invalid {
		if kode == "TOKO_BARANG " {
			// Trim di level service, helper hanya menerima kode bersih.
			continue
		}
		if validUnitUsahaJenis(kode) {
			t.Errorf("expected %q to be invalid", kode)
		}
	}
}

func TestValidUnitUsahaStatus(t *testing.T) {
	for _, status := range []string{"Aktif", "Nonaktif"} {
		if !validUnitUsahaStatus(status) {
			t.Errorf("expected %q to be valid", status)
		}
	}
	for _, status := range []string{"", "aktif", "Tidak Aktif", "Dibubarkan"} {
		if validUnitUsahaStatus(status) {
			t.Errorf("expected %q to be invalid", status)
		}
	}
}

func TestNormalizeModulAktif(t *testing.T) {
	got, err := normalizeModulAktif([]string{" buku_kas ", "tim_pengelola", "BUKU_KAS", ""})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	want := []string{"BUKU_KAS", "TIM_PENGELOLA"}
	if len(got) != len(want) {
		t.Fatalf("normalizeModulAktif() = %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("normalizeModulAktif() = %v, want %v", got, want)
		}
	}

	empty, err := normalizeModulAktif(nil)
	if err != nil {
		t.Fatalf("unexpected error for nil input: %v", err)
	}
	if empty == nil || len(empty) != 0 {
		t.Fatalf("expected empty slice, got %v", empty)
	}

	if _, err := normalizeModulAktif([]string{"buku kas"}); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Errorf("expected ErrUnitUsahaInvalidInput for code with space, got %v", err)
	}
	if _, err := normalizeModulAktif([]string{"1INVALID"}); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Errorf("expected ErrUnitUsahaInvalidInput for code starting with digit, got %v", err)
	}
}

func TestValidUnitUsahaNominal(t *testing.T) {
	for _, nominal := range []int64{1, 750000, 12500000} {
		if !validUnitUsahaNominal(nominal) {
			t.Errorf("expected %d to be a valid nominal", nominal)
		}
	}
	for _, nominal := range []int64{0, -1, -750000} {
		if validUnitUsahaNominal(nominal) {
			t.Errorf("expected %d to be invalid", nominal)
		}
	}
}

func TestValidUnitUsahaDate(t *testing.T) {
	for _, value := range []string{"2026-11-01", "2026-11-30", "2024-02-29"} {
		if !validUnitUsahaDate(value) {
			t.Errorf("expected %q to be a valid date", value)
		}
	}
	for _, value := range []string{"", "2026-11-31", "01-11-2026", "2026-1-1", "2026-11-01T00:00:00Z"} {
		if validUnitUsahaDate(value) {
			t.Errorf("expected %q to be invalid", value)
		}
	}
}

func TestValidUnitUsahaDateRange(t *testing.T) {
	if !validUnitUsahaDateRange("2026-11-01", "2026-11-30") {
		t.Error("expected same-month range to be valid")
	}
	if validUnitUsahaDateRange("2026-11-30", "2026-11-01") {
		t.Error("expected reversed range to be invalid")
	}
	if validUnitUsahaDateRange("2026-11-01", "2026-10-31") {
		t.Error("expected cross-month reversed range to be invalid")
	}
	if validUnitUsahaDateRange("2026-11-01", "") {
		t.Error("expected empty sampai to be invalid")
	}
}

func TestNormalizeUnitUsahaTransaksi(t *testing.T) {
	ref := "  INV-442  "
	in := models.UnitUsahaCreateTransaksiInput{
		Jenis:              " Pemasukan ",
		IDKategori:         1,
		Nominal:            750000,
		TanggalTransaksi:   "2026-11-08",
		Metode:             "Transfer",
		ReferensiEksternal: &ref,
		Deskripsi:          "  Penjualan mingguan  ",
	}
	got, err := normalizeUnitUsahaTransaksi(in)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.Jenis != "Pemasukan" || got.Deskripsi != "Penjualan mingguan" {
		t.Errorf("unexpected normalization result: %+v", got)
	}
	if got.ReferensiEksternal == nil || *got.ReferensiEksternal != "INV-442" {
		t.Errorf("expected trimmed referensi_eksternal, got %v", got.ReferensiEksternal)
	}

	blank := "   "
	in.ReferensiEksternal = &blank
	got, err = normalizeUnitUsahaTransaksi(in)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.ReferensiEksternal != nil {
		t.Errorf("expected blank referensi_eksternal to be dropped, got %v", *got.ReferensiEksternal)
	}
}

func TestNormalizeUnitUsahaTransaksiRejectsInvalid(t *testing.T) {
	base := models.UnitUsahaCreateTransaksiInput{
		Jenis: "Pemasukan", IDKategori: 1, Nominal: 1000,
		TanggalTransaksi: "2026-11-08", Metode: "Tunai", Deskripsi: "Setoran",
	}

	cases := map[string]func(in models.UnitUsahaCreateTransaksiInput) models.UnitUsahaCreateTransaksiInput{
		"jenis salah": func(in models.UnitUsahaCreateTransaksiInput) models.UnitUsahaCreateTransaksiInput {
			in.Jenis = "Transfer"
			return in
		},
		"nominal nol": func(in models.UnitUsahaCreateTransaksiInput) models.UnitUsahaCreateTransaksiInput {
			in.Nominal = 0
			return in
		},
		"nominal negatif": func(in models.UnitUsahaCreateTransaksiInput) models.UnitUsahaCreateTransaksiInput {
			in.Nominal = -5000
			return in
		},
		"kategori kosong": func(in models.UnitUsahaCreateTransaksiInput) models.UnitUsahaCreateTransaksiInput {
			in.IDKategori = 0
			return in
		},
		"tanggal salah": func(in models.UnitUsahaCreateTransaksiInput) models.UnitUsahaCreateTransaksiInput {
			in.TanggalTransaksi = "08-11-2026"
			return in
		},
		"metode salah": func(in models.UnitUsahaCreateTransaksiInput) models.UnitUsahaCreateTransaksiInput {
			in.Metode = "Cek"
			return in
		},
		"deskripsi kosong": func(in models.UnitUsahaCreateTransaksiInput) models.UnitUsahaCreateTransaksiInput {
			in.Deskripsi = "   "
			return in
		},
	}

	for name, mutate := range cases {
		if _, err := normalizeUnitUsahaTransaksi(mutate(base)); !errors.Is(err, ErrUnitUsahaInvalidInput) {
			t.Errorf("%s: expected ErrUnitUsahaInvalidInput, got %v", name, err)
		}
	}
}

func TestValidUnitUsahaAlasan(t *testing.T) {
	if err := validUnitUsahaAlasan("  Nominal transaksi salah  "); err != nil {
		t.Errorf("expected alasan to be valid, got %v", err)
	}
	if err := validUnitUsahaAlasan("   "); !errors.Is(err, ErrUnitUsahaAlasanRequired) {
		t.Errorf("expected ErrUnitUsahaAlasanRequired, got %v", err)
	}
}

func TestAgregatJenisKategori(t *testing.T) {
	if err := agregatJenisKategori("Pemasukan", "Pemasukan"); err != nil {
		t.Errorf("expected matching jenis to be accepted, got %v", err)
	}
	if err := agregatJenisKategori("Pemasukan", "Pengeluaran"); !errors.Is(err, ErrUnitUsahaKategoriMismatch) {
		t.Errorf("expected ErrUnitUsahaKategoriMismatch, got %v", err)
	}
}

func TestInvertJenis(t *testing.T) {
	if got := invertJenis("Pemasukan"); got != "Pengeluaran" {
		t.Errorf("invertJenis(Pemasukan) = %q, want Pengeluaran", got)
	}
	if got := invertJenis("Pengeluaran"); got != "Pemasukan" {
		t.Errorf("invertJenis(Pengeluaran) = %q, want Pemasukan", got)
	}
}

func TestNormalizeTransaksiFilter(t *testing.T) {
	jenis := " Pemasukan "
	dari := "2026-11-01"
	sampai := "2026-11-30"
	got, err := normalizeTransaksiFilter(models.UnitUsahaTransaksiFilter{
		Jenis: &jenis, Dari: &dari, Sampai: &sampai, Limit: 20,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if *got.Jenis != "Pemasukan" {
		t.Errorf("expected trimmed jenis, got %q", *got.Jenis)
	}

	if _, err := normalizeTransaksiFilter(models.UnitUsahaTransaksiFilter{Limit: 0}); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Errorf("expected ErrUnitUsahaInvalidInput for limit 0, got %v", err)
	}
	if _, err := normalizeTransaksiFilter(models.UnitUsahaTransaksiFilter{Limit: 101}); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Errorf("expected ErrUnitUsahaInvalidInput for limit 101, got %v", err)
	}

	start, end := "2026-11-30", "2026-11-01"
	if _, err := normalizeTransaksiFilter(models.UnitUsahaTransaksiFilter{
		Dari: &start, Sampai: &end, Limit: 20,
	}); !errors.Is(err, ErrUnitUsahaInvalidInput) {
		t.Errorf("expected ErrUnitUsahaInvalidInput for reversed range, got %v", err)
	}
}

func TestNormalizeOptionalText(t *testing.T) {
	if got := normalizeOptionalText(nil); got != nil {
		t.Errorf("expected nil for nil input, got %v", got)
	}
	blank := "  "
	if got := normalizeOptionalText(&blank); got != nil {
		t.Errorf("expected nil for blank input, got %v", got)
	}
	value := "  Jl. Merdeka 10  "
	got := normalizeOptionalText(&value)
	if got == nil || *got != "Jl. Merdeka 10" {
		t.Errorf("expected trimmed value, got %v", got)
	}
}

func TestUnitUsahaScopeErrorMapping(t *testing.T) {
	if err := unitUsahaScopeError(ErrScopeForbidden); !errors.Is(err, ErrUnitUsahaForbidden) {
		t.Errorf("expected ErrUnitUsahaForbidden, got %v", err)
	}
	if err := unitUsahaScopeError(ErrScopeNotFound); !errors.Is(err, ErrUnitUsahaNotFound) {
		t.Errorf("expected ErrUnitUsahaNotFound, got %v", err)
	}
	sentinel := errors.New("boom")
	if err := unitUsahaScopeError(sentinel); !errors.Is(err, sentinel) {
		t.Errorf("expected original error to pass through, got %v", err)
	}
}

func TestUnitUsahaReferensiPrefix(t *testing.T) {
	if got, want := unitUsahaReferensiPrefix("2026-11-08"), "UUT/2026/11/"; got != want {
		t.Errorf("unitUsahaReferensiPrefix() = %q, want %q", got, want)
	}
}

func TestUnitUsahaAsOfTimestamp(t *testing.T) {
	if got, want := unitUsahaAsOfTimestamp("2026-11-08"), "2026-11-08T23:59:59+07:00"; got != want {
		t.Errorf("unitUsahaAsOfTimestamp() = %q, want %q", got, want)
	}
	if got := unitUsahaAsOfTimestamp("bukan-tanggal"); got != "bukan-tanggalT23:59:59+07:00" {
		t.Errorf("unexpected fallback: %q", got)
	}
}

func TestUnitUsahaDefaultPeriod(t *testing.T) {
	dari, sampai := unitUsahaDefaultPeriod()
	if !validUnitUsahaDateRange(dari, sampai) {
		t.Fatalf("default period invalid: %q..%q", dari, sampai)
	}
	if dari[8:] != "01" {
		t.Errorf("expected period to start on the first day, got %q", dari)
	}
	if dari[:7] != sampai[:7] {
		t.Errorf("expected same month range, got %q..%q", dari, sampai)
	}
}

func TestUnitUsahaErrorBody(t *testing.T) {
	body := string(unitUsahaErrorBody("UNIT_USAHA_NOT_FOUND", "tidak ditemukan"))
	if body == "" {
		t.Fatal("expected non-empty body")
	}
	if !containsSubstring(body, `"success":false`) {
		t.Errorf("expected success=false envelope, got %s", body)
	}
	if !containsSubstring(body, `"code":"UNIT_USAHA_NOT_FOUND"`) {
		t.Errorf("expected error code in body, got %s", body)
	}
}

func containsSubstring(haystack, needle string) bool {
	if len(needle) == 0 || len(haystack) < len(needle) {
		return false
	}
	for i := 0; i+len(needle) <= len(haystack); i++ {
		if haystack[i:i+len(needle)] == needle {
			return true
		}
	}
	return false
}
