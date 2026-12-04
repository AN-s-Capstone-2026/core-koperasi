package services

import (
	"testing"

	"koperasi-api/internal/repositories"
)

func TestDeriveUserRoles(t *testing.T) {
	tests := []struct {
		name        string
		affiliation repositories.UserAffiliationDTO
		jabatan     []repositories.JabatanAktifDTO
		pengurus    bool
		pengawas    bool
	}{
		{
			name:        "anggota biasa bukan pengurus atau pengawas",
			affiliation: repositories.UserAffiliationDTO{IsAnggota: true},
		},
		{
			name:        "ketua adalah pengurus",
			affiliation: repositories.UserAffiliationDTO{IsAnggota: true},
			jabatan:     []repositories.JabatanAktifDTO{{NamaJabatan: "Ketua"}},
			pengurus:    true,
		},
		{
			name:        "ketua pengawas bukan pengurus",
			affiliation: repositories.UserAffiliationDTO{IsAnggota: true},
			jabatan:     []repositories.JabatanAktifDTO{{NamaJabatan: "Ketua Pengawas"}},
			pengawas:    true,
		},
		{
			name:        "pengelola non-anggota tidak mendapat role struktural",
			affiliation: repositories.UserAffiliationDTO{IsPengelola: true},
			jabatan:     []repositories.JabatanAktifDTO{{NamaJabatan: "Ketua"}},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			pengurus, pengawas := deriveUserRoles(tt.affiliation, tt.jabatan)
			if pengurus != tt.pengurus || pengawas != tt.pengawas {
				t.Fatalf("deriveUserRoles() = (%v, %v), want (%v, %v)", pengurus, pengawas, tt.pengurus, tt.pengawas)
			}
		})
	}
}
