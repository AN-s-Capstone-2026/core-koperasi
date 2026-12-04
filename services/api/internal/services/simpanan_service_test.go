package services

import (
	"testing"
	"time"

	"koperasi-api/internal/models"
)

func TestValidSimpananPeriod(t *testing.T) {
	tests := []struct {
		period string
		valid  bool
	}{
		{"2026-01", true},
		{"2026-12", true},
		{"2026-00", false},
		{"2026-13", false},
		{"2026-1", false},
		{"26-01-01", false},
		{"abcd-01", false},
	}
	for _, test := range tests {
		if got := validSimpananPeriod(test.period); got != test.valid {
			t.Errorf("validSimpananPeriod(%q) = %t, want %t", test.period, got, test.valid)
		}
	}
}

func TestEffectiveConfigForUsesLatestApplicablePeriod(t *testing.T) {
	configs := []models.RiwayatKonfigurasiSimpanan{
		{BerlakuMulai: "2025-01", NominalPokok: 100, NominalWajib: 10},
		{BerlakuMulai: "2026-04", NominalPokok: 200, NominalWajib: 20},
		{BerlakuMulai: "2027-01", NominalPokok: 300, NominalWajib: 30},
	}
	if got := effectiveConfigFor(configs, "2024-12"); got != nil {
		t.Fatalf("effectiveConfigFor before first row = %#v, want nil", got)
	}
	got := effectiveConfigFor(configs, "2026-11")
	if got == nil || got.BerlakuMulai != "2026-04" || got.NominalWajib != 20 {
		t.Fatalf("effectiveConfigFor() = %#v, want 2026-04 configuration", got)
	}
	if got := effectiveConfigFor(configs, "2027-01"); got == nil || got.NominalPokok != 300 {
		t.Fatalf("effectiveConfigFor at boundary = %#v, want 2027 configuration", got)
	}
}

func TestInvoiceNumberAndDueDate(t *testing.T) {
	if got, want := invoiceNumber("Pokok", "2026-11", "KSP-7"), "INV/SP/2026/11/KSP-7"; got != want {
		t.Fatalf("invoiceNumber() = %q, want %q", got, want)
	}
	if got, want := invoiceNumber("Wajib", "2026-11", "KSP-7"), "INV/SW/2026/11/KSP-7"; got != want {
		t.Fatalf("invoiceNumber() = %q, want %q", got, want)
	}
	got := dueDate("2026-02", 28)
	if want := "2026-02-28"; got.Format("2006-01-02") != want {
		t.Fatalf("dueDate() = %s, want %s", got.Format("2006-01-02"), want)
	}
}

func TestSimpananPeriodArithmetic(t *testing.T) {
	if got, want := nextSimpananPeriod("2026-12"), "2027-01"; got != want {
		t.Fatalf("nextSimpananPeriod() = %q, want %q", got, want)
	}
	if got, want := previousSimpananPeriod("2027-01"), "2026-12"; got != want {
		t.Fatalf("previousSimpananPeriod() = %q, want %q", got, want)
	}
	if got, want := monthPeriod(time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)), "2026-11"; got != want {
		t.Fatalf("monthPeriod() = %q, want %q", got, want)
	}
}

func TestValidInvoiceFilters(t *testing.T) {
	tests := []struct {
		name      string
		kind      string
		period    string
		status    string
		orderBy   string
		direction string
		want      bool
	}{
		{"defaults", "", "", "", "periode", "desc", true},
		{"valid filter", "Wajib", "2026-11", "Jatuh Tempo", "sisa", "asc", true},
		{"invalid kind", "Sukarela", "", "", "periode", "desc", false},
		{"invalid status", "", "", "Belum", "periode", "desc", false},
		{"invalid order", "", "", "", "tanggal", "desc", false},
		{"invalid direction", "", "", "", "periode", "DESC", false},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			got := validInvoiceFilters(test.kind, test.period, test.status, test.orderBy, test.direction)
			if got != test.want {
				t.Fatalf("validInvoiceFilters() = %t, want %t", got, test.want)
			}
		})
	}
}

func TestCanonicalRequestHashIgnoresObjectKeyOrderAndWhitespace(t *testing.T) {
	first := CanonicalRequestHash([]byte(`{"jenis_simpanan":"Wajib","id_anggota":7}`))
	second := CanonicalRequestHash([]byte("{ \"id_anggota\": 7, \"jenis_simpanan\": \"Wajib\" }"))
	if first != second {
		t.Fatalf("canonical hashes differ for equivalent JSON: %s != %s", first, second)
	}
	if first == CanonicalRequestHash([]byte(`{"jenis_simpanan":"Wajib","id_anggota":8}`)) {
		t.Fatal("canonical hash did not change when a request value changed")
	}
}

func TestValidIdempotencyKey(t *testing.T) {
	for _, test := range []struct {
		key  string
		want bool
	}{
		{"request-2026:11", true},
		{"1234567", false},
		{"bad key 123", false},
		{"invalid/key", false},
	} {
		if got := ValidIdempotencyKey(test.key); got != test.want {
			t.Errorf("ValidIdempotencyKey(%q) = %t, want %t", test.key, got, test.want)
		}
	}
}

func TestTransactionReferencePrefix(t *testing.T) {
	for kind, want := range map[string]string{
		"Pokok":    "TRX/SP/2026/11/",
		"Wajib":    "TRX/SW/2026/11/",
		"Sukarela": "TRX/SS/2026/11/",
	} {
		if got := transactionReferencePrefix(kind, "2026-11-04"); got != want {
			t.Errorf("transactionReferencePrefix(%q) = %q, want %q", kind, got, want)
		}
	}
}

func TestValidateSimpananTransactionInput(t *testing.T) {
	nominal := int64(25000)
	valid := CatatTransaksiSimpananInput{
		JenisSimpanan: "Wajib", IDAnggota: 4,
		Alokasi:      []AlokasiSimpananInput{{Periode: "2026-11", Nominal: nominal}},
		TanggalBayar: "2026-11-04", Metode: "Tunai",
	}
	if err := validateTransactionInput(valid); err != nil {
		t.Fatalf("valid transaction input rejected: %v", err)
	}
	valid.Arah = "Setor"
	if err := validateTransactionInput(valid); err != nil {
		t.Fatalf("Setor transaction input rejected: %v", err)
	}
	valid.Arah = "Tarik"
	if err := validateTransactionInput(valid); err == nil || err.Code != "VALIDATION_ERROR" {
		t.Fatalf("withdrawal direction error = %v, want VALIDATION_ERROR", err)
	}
	valid.Arah = ""
	valid.Alokasi = append(valid.Alokasi, valid.Alokasi[0])
	if err := validateTransactionInput(valid); err == nil || err.Code != "ALOKASI_TIDAK_VALID" {
		t.Fatalf("duplicate allocation error = %v, want ALOKASI_TIDAK_VALID", err)
	}
}

func TestInvoiceStatusUsesDueDateAndPaidAmount(t *testing.T) {
	today := time.Date(2026, 11, 17, 0, 0, 0, 0, jakartaLocation())
	due := time.Date(2026, 11, 10, 0, 0, 0, 0, jakartaLocation())
	if got := invoiceStatus(100, 100, due, today); got != "Lunas" {
		t.Fatalf("paid invoice status = %q, want Lunas", got)
	}
	if got := invoiceStatus(100, 20, due, today); got != "Jatuh Tempo" {
		t.Fatalf("overdue partial payment status = %q, want Jatuh Tempo", got)
	}
	if got := invoiceStatus(100, 0, due, today); got != "Jatuh Tempo" {
		t.Fatalf("overdue unpaid status = %q, want Jatuh Tempo", got)
	}
}

func TestTransactionDateAllowsJakartaTodayAndRejectsFuture(t *testing.T) {
	today := time.Date(2026, 11, 17, 0, 0, 0, 0, jakartaLocation())
	if !transactionDateAllowed("2026-11-17", today) {
		t.Fatal("transaction dated today in Jakarta should be accepted")
	}
	if transactionDateAllowed("2026-11-18", today) {
		t.Fatal("future transaction date should be rejected")
	}
}
