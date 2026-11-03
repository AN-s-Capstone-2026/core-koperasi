package services

import "testing"

func TestMaskMemberIdentifiers(t *testing.T) {
	if got, want := maskMemberNIK("3201123456789012"), "3201**********12"; got != want {
		t.Errorf("maskMemberNIK() = %q, want %q", got, want)
	}
	if got, want := maskMemberPhone("+628123456789"), "+62********89"; got != want {
		t.Errorf("maskMemberPhone() = %q, want %q", got, want)
	}
}

func TestValidAnggotaStatus(t *testing.T) {
	for _, status := range []string{"Aktif", "Tidak Aktif", "Calon", "Keluar"} {
		if !validAnggotaStatus(status) {
			t.Errorf("expected %q to be valid", status)
		}
	}
	for _, status := range []string{"", "Nonaktif", "aktif"} {
		if validAnggotaStatus(status) {
			t.Errorf("expected %q to be invalid", status)
		}
	}
}
