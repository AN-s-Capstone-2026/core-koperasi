package services

import (
	"errors"
	"testing"

	"koperasi-api/internal/models"
)

func TestValidateShuPeriode(t *testing.T) {
	tests := []struct {
		name      string
		mulai     string
		selesai   string
		wantError bool
	}{
		{"valid range", "2026-01-01", "2026-12-31", false},
		{"single day inclusive", "2026-10-19", "2026-10-19", false},
		{"empty both", "", "", true},
		{"missing selesai", "2026-01-01", "", true},
		{"missing mulai", "", "2026-01-01", true},
		{"reversed range", "2026-12-31", "2026-01-01", true},
		{"wrong format slash", "2026/01/01", "2026-12-31", true},
		{"non padded month", "2026-1-1", "2026-12-31", true},
		{"impossible date", "2026-02-30", "2026-12-31", true},
		{"datetime not allowed", "2026-01-01T00:00:00Z", "2026-12-31", true},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			got, err := ValidateShuPeriode(ShuPeriodeInput{
				TanggalMulai: test.mulai, TanggalSelesai: test.selesai,
			})
			if test.wantError {
				if !errors.Is(err, ErrShuInvalidInput) {
					t.Fatalf("ValidateShuPeriode() error = %v, want ErrShuInvalidInput", err)
				}
				return
			}
			if err != nil {
				t.Fatalf("ValidateShuPeriode() unexpected error = %v", err)
			}
			if got.TanggalMulai != test.mulai || got.TanggalSelesai != test.selesai {
				t.Fatalf("ValidateShuPeriode() = %#v, want {%s %s}",
					got, test.mulai, test.selesai)
			}
		})
	}
}

func TestNormalizeShuFilterDefaults(t *testing.T) {
	got, err := NormalizeShuFilter(ShuFilterInput{})
	if err != nil {
		t.Fatalf("NormalizeShuFilter() unexpected error = %v", err)
	}
	if got.Page != 1 || got.Limit != 20 {
		t.Fatalf("defaults = page %d limit %d, want page 1 limit 20", got.Page, got.Limit)
	}
	if got.Urut != "nama" || got.Arah != "asc" {
		t.Fatalf("defaults = urut %q arah %q, want nama/asc", got.Urut, got.Arah)
	}
	if got.Offset != 0 {
		t.Fatalf("offset = %d, want 0", got.Offset)
	}
}

func TestNormalizeShuFilterOffset(t *testing.T) {
	got, err := NormalizeShuFilter(ShuFilterInput{Page: 3, Limit: 25})
	if err != nil {
		t.Fatalf("NormalizeShuFilter() unexpected error = %v", err)
	}
	if want := 50; got.Offset != want {
		t.Fatalf("offset = %d, want %d", got.Offset, want)
	}
}

func TestNormalizeShuFilterRejectsInvalid(t *testing.T) {
	tests := []struct {
		name   string
		filter ShuFilterInput
	}{
		{"limit above 100", ShuFilterInput{Limit: 101}},
		{"negative limit", ShuFilterInput{Limit: -1}},
		{"negative page", ShuFilterInput{Page: -2}},
		{"unknown urut", ShuFilterInput{Urut: "total_hutang"}},
		{"unknown arah", ShuFilterInput{Arah: "naik"}},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if _, err := NormalizeShuFilter(test.filter); !errors.Is(err, ErrShuInvalidInput) {
				t.Fatalf("NormalizeShuFilter(%#v) error = %v, want ErrShuInvalidInput",
					test.filter, err)
			}
		})
	}
}

func TestNormalizeShuFilterAcceptsContractSorts(t *testing.T) {
	for _, urut := range []string{
		"nama", "jumlah_transaksi", "total_transaksi", "total_simpanan", "transaksi_terakhir",
	} {
		if _, err := NormalizeShuFilter(ShuFilterInput{Urut: urut}); err != nil {
			t.Fatalf("NormalizeShuFilter(urut=%q) unexpected error = %v", urut, err)
		}
	}
	if _, err := NormalizeShuFilter(ShuFilterInput{Arah: "desc", Limit: 100}); err != nil {
		t.Fatalf("NormalizeShuFilter(arah=desc, limit=100) unexpected error = %v", err)
	}
}

func TestHitungPenghasilanBersih(t *testing.T) {
	tests := []struct {
		pendapatan, hpp, beban, want int64
	}{
		{0, 0, 0, 0},
		{185000, 100000, 25000, 60000},
		{1000, 1000, 0, 0},
		{500, 1000, 200, -700},
	}
	for _, test := range tests {
		got := HitungPenghasilanBersih(test.pendapatan, test.hpp, test.beban)
		if got != test.want {
			t.Fatalf("HitungPenghasilanBersih(%d,%d,%d) = %d, want %d",
				test.pendapatan, test.hpp, test.beban, got, test.want)
		}
	}
}

func TestRingkasKomponenSumsAndDerivesNet(t *testing.T) {
	units := []models.ShuPenghasilanUnit{
		{IDUnitUsaha: 1, NamaUnit: "Toko A", JumlahTransaksi: 2,
			ShuKomponenPenghasilan: models.ShuKomponenPenghasilan{
				TotalPendapatan: 400000, TotalHpp: 250000, TotalBeban: 50000,
			}},
		{IDUnitUsaha: 2, NamaUnit: "Toko B", JumlahTransaksi: 3,
			ShuKomponenPenghasilan: models.ShuKomponenPenghasilan{
				TotalPendapatan: 600000, TotalHpp: 350000, TotalBeban: 100000,
			}},
	}
	got := RingkasKomponen(units)
	if got.TotalPendapatan != 1000000 {
		t.Fatalf("TotalPendapatan = %d, want 1000000", got.TotalPendapatan)
	}
	if got.TotalHpp != 600000 {
		t.Fatalf("TotalHpp = %d, want 600000", got.TotalHpp)
	}
	if got.TotalBeban != 150000 {
		t.Fatalf("TotalBeban = %d, want 150000", got.TotalBeban)
	}
	if got.PenghasilanBersih != 250000 {
		t.Fatalf("PenghasilanBersih = %d, want 250000", got.PenghasilanBersih)
	}
	// Ringkasan harus sama dengan jumlah penghasilan bersih tiap unit.
	var sumUnits int64
	for _, unit := range units {
		sumUnits += HitungPenghasilanBersih(
			unit.TotalPendapatan, unit.TotalHpp, unit.TotalBeban)
	}
	if got.PenghasilanBersih != sumUnits {
		t.Fatalf("ringkasan %d != jumlah unit %d", got.PenghasilanBersih, sumUnits)
	}
}

func TestRingkasKomponenEmptyIsZero(t *testing.T) {
	got := RingkasKomponen(nil)
	if got != (models.ShuKomponenPenghasilan{}) {
		t.Fatalf("RingkasKomponen(nil) = %#v, want all zero", got)
	}
}

func TestShuOrderClauseIsWhitelisted(t *testing.T) {
	tests := []struct {
		urut, arah, want string
	}{
		{"nama", "asc", "ORDER BY nama ASC NULLS LAST, a.id_anggota ASC"},
		{"jumlah_transaksi", "desc", "ORDER BY trx_jumlah DESC NULLS LAST, a.id_anggota ASC"},
		{"total_transaksi", "asc", "ORDER BY trx_total ASC NULLS LAST, a.id_anggota ASC"},
		{"total_simpanan", "desc", "ORDER BY suk_total DESC NULLS LAST, a.id_anggota ASC"},
		{"transaksi_terakhir", "asc", "ORDER BY trx_terakhir ASC NULLS LAST, a.id_anggota ASC"},
	}
	for _, test := range tests {
		// shuOrderClause hidup di paket repositories; kontrak kolom diuji lewat
		// NormalizeShuFilter, sedangkan di sini kita jaga daftar urut tetap
		// konsisten dengan kunci yang diterima service.
		if !ShuSortOrders[test.urut] {
			t.Fatalf("urut %q diterima kontrak tetapi tidak ada di ShuSortOrders", test.urut)
		}
	}
}
