package handlers

import (
	"encoding/json"
	"testing"
)

func TestParseAnggotaPatchSupportsExplicitNull(t *testing.T) {
	request := anggotaPatchRequest{
		UnitID:        json.RawMessage("null"),
		TanggalKeluar: json.RawMessage(`"2026-10-17"`),
		Status:        stringPointer("Keluar"),
	}
	patch, err := parseAnggotaPatch(request)
	if err != nil {
		t.Fatalf("parseAnggotaPatch returned error: %v", err)
	}
	if !patch.SetUnit || patch.UnitID != nil {
		t.Fatal("explicit null id_unit_kerja should clear the unit")
	}
	if !patch.SetTanggalKeluar || patch.TanggalKeluar == nil || patch.TanggalKeluar.Format("2006-01-02") != "2026-10-17" {
		t.Fatal("tanggal_keluar was not parsed")
	}
}

func TestParseAnggotaPatchRequiresExitDate(t *testing.T) {
	request := anggotaPatchRequest{Status: stringPointer("Keluar")}
	if _, err := parseAnggotaPatch(request); err == nil {
		t.Fatal("expected missing tanggal_keluar to be rejected")
	}
}

func stringPointer(value string) *string { return &value }
