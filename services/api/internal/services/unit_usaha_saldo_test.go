package services

import (
	"errors"
	"testing"
)

func TestValidasiSaldoPengeluaran(t *testing.T) {
	if err := validasiSaldoPengeluaran(500_000, 500_000); err != nil {
		t.Fatalf("saldo sama dengan pengeluaran harus lolos, dapat: %v", err)
	}
	if err := validasiSaldoPengeluaran(500_000, 250_000); err != nil {
		t.Fatalf("saldo lebih besar dari pengeluaran harus lolos, dapat: %v", err)
	}
	if err := validasiSaldoPengeluaran(100_000, 150_000); !errors.Is(err, ErrUnitUsahaSaldoTidakCukup) {
		t.Fatalf("saldo kurang harus gagal dengan ErrUnitUsahaSaldoTidakCukup, dapat: %v", err)
	}
	if err := validasiSaldoPengeluaran(0, 1); !errors.Is(err, ErrUnitUsahaSaldoTidakCukup) {
		t.Fatalf("saldo nol harus menolak pengeluaran positif, dapat: %v", err)
	}
}
