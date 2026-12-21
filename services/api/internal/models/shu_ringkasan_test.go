package models

import (
	"encoding/json"
	"testing"
)

func TestShuRingkasanMarshalsNestedPeriode(t *testing.T) {
	raw, err := json.Marshal(ShuRingkasan{
		Periode: ShuPeriode{
			TanggalMulai:   "2026-01-01",
			TanggalSelesai: "2026-12-31",
		},
		ZonaWaktu: "Asia/Jakarta",
	})
	if err != nil {
		t.Fatalf("marshal ShuRingkasan: %v", err)
	}
	var obj map[string]any
	if err := json.Unmarshal(raw, &obj); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	periode, ok := obj["periode"].(map[string]any)
	if !ok {
		t.Fatalf("expected nested periode object, got: %s", string(raw))
	}
	if periode["tanggal_mulai"] != "2026-01-01" || periode["tanggal_selesai"] != "2026-12-31" {
		t.Fatalf("unexpected periode values: %#v", periode)
	}
}
