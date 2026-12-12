package services

import (
	"errors"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

func TestDokumenValidators(t *testing.T) {
	for _, value := range []string{"KTP", "KK", "Pas_Foto", "Surat_Kerja", "Slip_Gaji", "NPWP", "Lainnya"} {
		if !validDokumenJenis(value) {
			t.Errorf("validDokumenJenis(%q) = false", value)
		}
	}
	for _, value := range []string{"", "ktp", "Passport"} {
		if validDokumenJenis(value) {
			t.Errorf("validDokumenJenis(%q) = true", value)
		}
	}

	for _, value := range []string{"pendaftaran", "akses_layanan", "profil", "pengunduran_diri"} {
		if !validDokumenTujuan(value) {
			t.Errorf("validDokumenTujuan(%q) = false", value)
		}
	}
	for _, value := range []string{"", "Pendaftaran", "lainnya"} {
		if validDokumenTujuan(value) {
			t.Errorf("validDokumenTujuan(%q) = true", value)
		}
	}

	for _, value := range []string{"image/jpeg", "image/png", "application/pdf"} {
		if !validDokumenMIME(value) {
			t.Errorf("validDokumenMIME(%q) = false", value)
		}
	}
	for _, value := range []string{"", "image/gif", "application/octet-stream"} {
		if validDokumenMIME(value) {
			t.Errorf("validDokumenMIME(%q) = true", value)
		}
	}
	if got, want := MaxDokumenBytes(), int64(5*1024*1024); got != want {
		t.Errorf("MaxDokumenBytes() = %d, want %d", got, want)
	}
}

func TestDokumenUploadRejectsInvalidInputBeforeUsingDependencies(t *testing.T) {
	service := &DokumenService{}
	valid := UploadDokumenInput{
		UserID: 1, FileName: "document.pdf", Content: []byte("%PDF-1.4"),
		MIMEType: "application/pdf", Jenis: "KTP", Tujuan: "profil",
	}
	tests := []struct {
		name string
		edit func(*UploadDokumenInput)
		want error
	}{
		{"non-positive user", func(in *UploadDokumenInput) { in.UserID = 0 }, ErrDokumenInvalidInput},
		{"invalid kind", func(in *UploadDokumenInput) { in.Jenis = "passport" }, ErrDokumenInvalidInput},
		{"invalid target", func(in *UploadDokumenInput) { in.Tujuan = "other" }, ErrDokumenInvalidInput},
		{"empty content", func(in *UploadDokumenInput) { in.Content = nil }, ErrDokumenInvalidInput},
		{"oversized content", func(in *UploadDokumenInput) { in.Content = make([]byte, maxDokumenBytes+1) }, ErrDokumenTooLarge},
		{"invalid MIME", func(in *UploadDokumenInput) { in.MIMEType = "image/gif" }, ErrDokumenInvalidFormat},
		{"registration missing ID", func(in *UploadDokumenInput) { in.Tujuan = "pendaftaran" }, ErrDokumenInvalidInput},
		{"non-registration with ID", func(in *UploadDokumenInput) {
			in.IDPendaftaran = intPointer(12)
		}, ErrDokumenInvalidInput},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			input := valid
			test.edit(&input)
			_, err := service.Upload(t.Context(), input)
			if !errors.Is(err, test.want) {
				t.Fatalf("Upload() error = %v, want %v", err, test.want)
			}
		})
	}
}

func TestPengelolaCreateRejectsInvalidInputBeforeDatabaseAccess(t *testing.T) {
	service := &PengelolaService{}
	valid := PengelolaCreateInput{
		IDIndividu: 1, NIP: "NIP-1", PosisiFungsional: "Bendahara",
		TanggalMasukKerja: "2026-01-02",
	}
	longNIP := strings.Repeat("x", 31)
	longPosition := strings.Repeat("x", 51)
	zeroUnit := 0
	tests := []struct {
		name  string
		actor int
		edit  func(*PengelolaCreateInput)
	}{
		{"invalid actor", 0, func(*PengelolaCreateInput) {}},
		{"invalid individu", 1, func(in *PengelolaCreateInput) { in.IDIndividu = 0 }},
		{"blank NIP", 1, func(in *PengelolaCreateInput) { in.NIP = "  " }},
		{"NIP too long", 1, func(in *PengelolaCreateInput) { in.NIP = longNIP }},
		{"blank position", 1, func(in *PengelolaCreateInput) { in.PosisiFungsional = " " }},
		{"position too long", 1, func(in *PengelolaCreateInput) { in.PosisiFungsional = longPosition }},
		{"invalid start date", 1, func(in *PengelolaCreateInput) { in.TanggalMasukKerja = "02-01-2026" }},
		{"non-positive unit", 1, func(in *PengelolaCreateInput) { in.IDUnitKerja = &zeroUnit }},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			input := valid
			test.edit(&input)
			_, err := service.Create(t.Context(), test.actor, input)
			if !errors.Is(err, ErrPengelolaInvalidInput) {
				t.Fatalf("Create() error = %v, want ErrPengelolaInvalidInput", err)
			}
		})
	}
}

func TestAnggotaUpdateRejectsInvalidInputBeforeDatabaseAccess(t *testing.T) {
	service := &AnggotaService{}
	_, _, err := service.Update(t.Context(), 1, 0, repositories.AnggotaPatch{Status: stringPointerForTest("Aktif")})
	if !errors.Is(err, ErrAnggotaInvalid) {
		t.Fatalf("Update() error = %v, want ErrAnggotaInvalid", err)
	}
	_, _, err = service.Update(t.Context(), 1, 1, repositories.AnggotaPatch{})
	if !errors.Is(err, ErrAnggotaInvalid) {
		t.Fatalf("Update(empty patch) error = %v, want ErrAnggotaInvalid", err)
	}
}

func TestPendaftaranProfileAndNonEmptyValidation(t *testing.T) {
	value := func(s string) *string { return &s }
	birthDate := time.Date(1990, 1, 2, 0, 0, 0, 0, time.UTC)
	if nonEmpty(nil) || nonEmpty(value(" \t")) || !nonEmpty(value("ok")) {
		t.Fatal("nonEmpty must reject nil/whitespace and accept non-whitespace strings")
	}

	profile := &repositories.ApplicantProfile{
		NIK: "1234567890123456", TempatLahir: value("Bandung"),
		TanggalLahir: &birthDate, JenisKelamin: value("P"),
		Kota: value("Bandung"), Kecamatan: value("Coblong"), Desa: value("Dago"), RTRW: value("001/002"),
	}
	if !completeApplicantProfile(profile) {
		t.Fatal("complete profile was rejected")
	}
	for field, mutate := range map[string]func(*repositories.ApplicantProfile){
		"nil profile": func(*repositories.ApplicantProfile) {},
		"NIK":         func(p *repositories.ApplicantProfile) { p.NIK = " " },
		"birth place": func(p *repositories.ApplicantProfile) { p.TempatLahir = nil },
		"birth date":  func(p *repositories.ApplicantProfile) { p.TanggalLahir = nil },
		"gender":      func(p *repositories.ApplicantProfile) { p.JenisKelamin = value(" ") },
		"city":        func(p *repositories.ApplicantProfile) { p.Kota = nil },
		"district":    func(p *repositories.ApplicantProfile) { p.Kecamatan = nil },
		"village":     func(p *repositories.ApplicantProfile) { p.Desa = nil },
		"RT/RW":       func(p *repositories.ApplicantProfile) { p.RTRW = nil },
	} {
		t.Run(field, func(t *testing.T) {
			if field == "nil profile" {
				if completeApplicantProfile(nil) {
					t.Fatal("nil profile was accepted")
				}
				return
			}
			copy := *profile
			mutate(&copy)
			if completeApplicantProfile(&copy) {
				t.Fatal("incomplete profile was accepted")
			}
		})
	}
}

func intPointer(value int) *int { return &value }

func stringPointerForTest(value string) *string { return &value }

func TestPengelolaUniqueViolationMapping(t *testing.T) {
	tests := []struct {
		constraint string
		want       error
	}{
		{"pengelola_id_koperasi_nip_key", ErrPengelolaNIPDuplicate},
		{"pengelola_id_individu_id_koperasi_key", ErrPengelolaExists},
	}
	for _, test := range tests {
		err := mapPengelolaUniqueViolation(&pgconn.PgError{Code: "23505", ConstraintName: test.constraint})
		if !errors.Is(err, test.want) {
			t.Errorf("mapped error = %v, want %v", err, test.want)
		}
	}
	other := mapPengelolaUniqueViolation(errors.New("some other DB error"))
	if !errors.Is(other, repositories.ErrDuplicate) {
		t.Fatalf("unknown error mapping = %v, want ErrDuplicate", other)
	}
}

func TestMaskPengelolaDetailMasksPersonalIdentifiers(t *testing.T) {
	detail := &models.PengelolaDetail{
		NIK: "1234567890123456", NoTelepon: []string{"+6281234567890", "123"},
	}
	maskPengelolaDetail(detail)
	if detail.NIK != "1234********3456" {
		t.Errorf("masked NIK = %q", detail.NIK)
	}
	if want := []string{"+62812****7890", "***"}; !reflect.DeepEqual(detail.NoTelepon, want) {
		t.Errorf("masked phones = %v, want %v", detail.NoTelepon, want)
	}
}

func TestPermissionHelpers(t *testing.T) {
	for _, test := range []struct {
		value int
		want  string
	}{
		{0, "0"}, {1, "1"}, {-1, "-1"}, {123456, "123456"},
	} {
		if got := itoa(test.value); got != test.want {
			t.Errorf("itoa(%d) = %q, want %q", test.value, got, test.want)
		}
	}
	if !contains([]string{"read", "write"}, "write") {
		t.Error("contains failed to find present value")
	}
	if contains([]string{"read", "write"}, "delete") || contains(nil, "read") {
		t.Error("contains reported missing value as present")
	}
}

func TestUserMaskingAndOptionalString(t *testing.T) {
	if got := maskNIK("1234567890123456"); got != "1234********3456" {
		t.Errorf("maskNIK() = %q", got)
	}
	if got := maskNIK("123"); got != "***" {
		t.Errorf("short maskNIK() = %q", got)
	}
	if got := maskPhone("+6281234567890"); got != "+62812****7890" {
		t.Errorf("maskPhone() = %q", got)
	}
	if got := maskPhone("123"); got != "***" {
		t.Errorf("short maskPhone() = %q", got)
	}
	if strPtrIfNotEmpty("") != nil {
		t.Fatal("empty string must map to nil")
	}
	if got := strPtrIfNotEmpty("value"); got == nil || *got != "value" {
		t.Fatal("non-empty string must be returned through a pointer")
	}
}
