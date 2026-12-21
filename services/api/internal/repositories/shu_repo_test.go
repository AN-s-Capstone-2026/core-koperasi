package repositories

import (
	"strings"
	"testing"
)

func TestShuOrderClauseUsesBarisAlias(t *testing.T) {
	cases := []struct {
		urut, arah, wantCol, wantDir string
	}{
		{"nama", "asc", "nama", "ASC"},
		{"jumlah_transaksi", "desc", "trx_jumlah", "DESC"},
		{"total_transaksi", "asc", "trx_total", "ASC"},
		{"total_simpanan", "desc", "suk_total", "DESC"},
		{"transaksi_terakhir", "desc", "trx_terakhir", "DESC"},
		{"tidak_dikenal", "asc", "nama", "ASC"},
	}
	for _, tc := range cases {
		got := shuOrderClause(tc.urut, tc.arah)
		if !strings.Contains(got, "ORDER BY "+tc.wantCol+" "+tc.wantDir+" NULLS LAST, b.id_anggota ASC") {
			t.Fatalf("shuOrderClause(%q, %q) = %q, want alias b.id_anggota", tc.urut, tc.arah, got)
		}
		if strings.Contains(got, "a.id_anggota") {
			t.Fatalf("shuOrderClause(%q, %q) tidak boleh memakai alias a.id_anggota: %q", tc.urut, tc.arah, got)
		}
	}
}
