package services

import (
	"strconv"
	"strings"
	"testing"
	"time"

	"koperasi-api/internal/repositories"
)

func TestCompleteApplicantProfile(t *testing.T) {
	value := func(input string) *string { return &input }
	profile := &repositories.ApplicantProfile{
		NIK:          "1234567890123456",
		TempatLahir:  value("Bandung"),
		TanggalLahir: pointer(time.Date(1995, 4, 12, 0, 0, 0, 0, time.UTC)),
		JenisKelamin: value("P"),
		Kota:         value("Bandung"),
		Kecamatan:    value("Coblong"),
		Desa:         value("Dago"),
		RTRW:         value("003/007"),
	}
	if !completeApplicantProfile(profile) {
		t.Fatal("expected complete profile to pass")
	}

	profile.Kota = nil
	if completeApplicantProfile(profile) {
		t.Fatal("expected profile without city to fail")
	}
	if completeApplicantProfile(nil) {
		t.Fatal("expected nil profile to fail")
	}
}

func TestGenerateRegistrationNumber(t *testing.T) {
	date := time.Date(2026, 11, 3, 10, 0, 0, 0, time.FixedZone("Jakarta", 7*60*60))
	number, err := generateRegistrationNumber(date)
	if err != nil {
		t.Fatalf("generateRegistrationNumber returned error: %v", err)
	}
	if !strings.HasPrefix(number, "REG-20261103-") {
		t.Fatalf("unexpected registration number prefix: %q", number)
	}
	if len(number) != len("REG-20261103-00001") {
		t.Fatalf("unexpected registration number length: %q", number)
	}
	sequence, err := strconv.Atoi(number[len(number)-5:])
	if err != nil || sequence < 1 || sequence > 99999 {
		t.Fatalf("invalid registration sequence in %q", number)
	}
}

func TestMaskApplicantPersonalData(t *testing.T) {
	if got, want := maskNIK("1234567890123456"), "1234********3456"; got != want {
		t.Fatalf("maskNIK() = %q, want %q", got, want)
	}
	if got, want := maskPhone("+6281234567890"), "+62812****7890"; got != want {
		t.Fatalf("maskPhone() = %q, want %q", got, want)
	}
}

func pointer[T any](value T) *T {
	return &value
}
