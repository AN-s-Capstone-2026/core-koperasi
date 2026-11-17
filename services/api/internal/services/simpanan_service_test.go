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
