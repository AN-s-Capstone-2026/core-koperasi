package services

import (
	"testing"
	"time"

	"koperasi-api/internal/models"
)

// Referensi waktu tetap: 2026-12-03 10:00 Asia/Jakarta.
func ratTestNow() time.Time {
	return time.Date(2026, 12, 3, 10, 0, 0, 0, time.FixedZone("Asia/Jakarta", 7*3600))
}

func strPtr(value string) *string { return &value }

// baseSchedule menghasilkan payload R3 yang valid untuk dimodifikasi tiap kasus.
func baseSchedule() models.RatScheduleInput {
	return models.RatScheduleInput{
		TahunBuku:          2027,
		Tanggal:            "2027-02-15",
		WaktuMulai:         "09:00",
		Mode:               "Luring",
		Lokasi:             strPtr("Aula koperasi"),
		Tautan:             nil,
		Agenda:             []string{"LPJ 2026", "Rencana kerja 2027"},
		BatasUploadDokumen: "2027-02-22T23:59:59+07:00",
	}
}

func TestValidateRatScheduleModeRules(t *testing.T) {
	cases := []struct {
		nama    string
		ubah    func(in *models.RatScheduleInput)
		wantErr bool
	}{
		{
			nama: "Luring dengan lokasi dan tautan null diterima",
			ubah: func(in *models.RatScheduleInput) {},
		},
		{
			nama: "Luring tanpa lokasi ditolak",
			ubah: func(in *models.RatScheduleInput) { in.Lokasi = nil },
			wantErr: true,
		},
		{
			nama: "Luring dengan tautan ditolak",
			ubah: func(in *models.RatScheduleInput) { in.Tautan = strPtr("https://meet.example.test/x") },
			wantErr: true,
		},
		{
			nama: "Daring dengan tautan HTTPS dan lokasi null diterima",
			ubah: func(in *models.RatScheduleInput) {
				in.Mode = "Daring"
				in.Lokasi = nil
				in.Tautan = strPtr("https://meet.example.test/rat")
			},
		},
		{
			nama: "Daring dengan lokasi ditolak",
			ubah: func(in *models.RatScheduleInput) {
				in.Mode = "Daring"
				in.Tautan = strPtr("https://meet.example.test/rat")
			},
			wantErr: true,
		},
		{
			nama: "Daring dengan tautan http ditolak",
			ubah: func(in *models.RatScheduleInput) {
				in.Mode = "Daring"
				in.Lokasi = nil
				in.Tautan = strPtr("http://meet.example.test/rat")
			},
			wantErr: true,
		},
		{
			nama: "Daring tanpa tautan ditolak",
			ubah: func(in *models.RatScheduleInput) {
				in.Mode = "Daring"
				in.Lokasi = nil
				in.Tautan = nil
			},
			wantErr: true,
		},
		{
			nama: "Hybrid dengan lokasi dan tautan diterima",
			ubah: func(in *models.RatScheduleInput) {
				in.Mode = "Hybrid"
				in.Tautan = strPtr("https://meet.example.test/rat")
			},
		},
		{
			nama: "Hybrid tanpa tautan ditolak",
			ubah: func(in *models.RatScheduleInput) { in.Mode = "Hybrid" },
			wantErr: true,
		},
		{
			nama: "Hybrid tanpa lokasi ditolak",
			ubah: func(in *models.RatScheduleInput) {
				in.Mode = "Hybrid"
				in.Lokasi = nil
				in.Tautan = strPtr("https://meet.example.test/rat")
			},
			wantErr: true,
		},
		{
			nama: "lokasi berisi spasi dianggap tidak diisi",
			ubah: func(in *models.RatScheduleInput) { in.Lokasi = strPtr("   ") },
			wantErr: true,
		},
		{
			nama: "mode tidak dikenal ditolak",
			ubah: func(in *models.RatScheduleInput) { in.Mode = "Virtual" },
			wantErr: true,
		},
	}

	for _, tc := range cases {
		t.Run(tc.nama, func(t *testing.T) {
			in := baseSchedule()
			tc.ubah(&in)
			_, err := ValidateRatSchedule(in, ratTestNow())
			if tc.wantErr && err == nil {
				t.Fatalf("diharapkan error, dapat nil")
			}
			if !tc.wantErr && err != nil {
				t.Fatalf("diharapkan sukses, dapat error: %v", err)
			}
		})
	}
}

func TestValidateRatScheduleFieldRules(t *testing.T) {
	cases := []struct {
		nama    string
		ubah    func(in *models.RatScheduleInput)
		wantErr bool
	}{
		{"tanggal lampau ditolak", func(in *models.RatScheduleInput) {
			in.Tanggal = "2026-12-02"
			in.BatasUploadDokumen = "2026-12-10T23:59:59+07:00"
		}, true},
		{"tanggal hari ini diterima", func(in *models.RatScheduleInput) {
			in.Tanggal = "2026-12-03"
			in.WaktuMulai = "19:00"
			in.BatasUploadDokumen = "2026-12-10T23:59:59+07:00"
		}, false},
		{"format tanggal salah ditolak", func(in *models.RatScheduleInput) {
			in.Tanggal = "15-02-2027"
		}, true},
		{"tahun buku di luar rentang ditolak", func(in *models.RatScheduleInput) {
			in.TahunBuku = 1800
		}, true},
		{"waktu mulai tidak valid ditolak", func(in *models.RatScheduleInput) {
			in.WaktuMulai = "25:00"
		}, true},
		{"agenda kosong ditolak", func(in *models.RatScheduleInput) {
			in.Agenda = []string{"  ", ""}
		}, true},
		{"batas unggah sebelum waktu mulai ditolak", func(in *models.RatScheduleInput) {
			in.BatasUploadDokumen = "2027-02-15T08:00:00+07:00"
		}, true},
		{"batas unggah tanpa zona ditafsirkan Jakarta", func(in *models.RatScheduleInput) {
			in.BatasUploadDokumen = "2027-02-22T23:59:59"
		}, false},
		{"batas unggah rusak ditolak", func(in *models.RatScheduleInput) {
			in.BatasUploadDokumen = "besok"
		}, true},
	}

	for _, tc := range cases {
		t.Run(tc.nama, func(t *testing.T) {
			in := baseSchedule()
			tc.ubah(&in)
			_, err := ValidateRatSchedule(in, ratTestNow())
			if tc.wantErr && err == nil {
				t.Fatalf("diharapkan error, dapat nil")
			}
			if !tc.wantErr && err != nil {
				t.Fatalf("diharapkan sukses, dapat error: %v", err)
			}
		})
	}
}

func TestValidStatusTransitionRat(t *testing.T) {
	allowed := [][2]string{
		{"Terjadwal", "Berlangsung"},
		{"Terjadwal", "Dibatalkan"},
		{"Berlangsung", "Selesai"},
		{"Berlangsung", "Dibatalkan"},
		{"Selesai", "Selesai"},
	}
	for _, pair := range allowed {
		if !ValidStatusTransitionRat(pair[0], pair[1]) {
			t.Errorf("transisi %s -> %s seharusnya sah", pair[0], pair[1])
		}
	}
	rejected := [][2]string{
		{"Terjadwal", "Selesai"},
		{"Selesai", "Berlangsung"},
		{"Selesai", "Dibatalkan"},
		{"Dibatalkan", "Terjadwal"},
		{"Berlangsung", "Terjadwal"},
		{"Tidak Ada", "Selesai"},
	}
	for _, pair := range rejected {
		if ValidStatusTransitionRat(pair[0], pair[1]) {
			t.Errorf("transisi %s -> %s seharusnya ditolak", pair[0], pair[1])
		}
	}
}

func TestValidateRatPatchEvaluatesMergedState(t *testing.T) {
	// Mode diubah ke Daring tetapi lokasi lama masih tersimpan dan tautan tidak
	// dikirim: aturan mode melanggar sehingga patch harus ditolak.
	mode := "Daring"
	err := validateRatPatch(models.RatSchedulePatch{Mode: &mode},
		"Luring", strPtr("Aula"), nil)
	if err == nil {
		t.Fatal("patch Daring tanpa tautan seharusnya ditolak")
	}

	// Patch lengkap yang konsisten diterima.
	tautan := "https://meet.example.test/rat"
	kosong := ""
	err = validateRatPatch(models.RatSchedulePatch{Mode: &mode, Lokasi: &kosong, Tautan: &tautan},
		"Luring", strPtr("Aula"), nil)
	if err != nil {
		t.Fatalf("patch Daring lengkap seharusnya diterima, dapat: %v", err)
	}

	// Status akhir tidak boleh menjadi nilai di luar enum.
	status := "Batal"
	if err := validateRatPatch(models.RatSchedulePatch{Status: &status},
		"Terjadwal", strPtr("Aula"), nil); err == nil {
		t.Fatal("status tidak dikenal seharusnya ditolak")
	}
}

func TestRatDokumenValidation(t *testing.T) {
	pdf := []byte("%PDF-1.7\nisis\n")

	cases := []struct {
		nama    string
		in      RatUploadInput
		wantErr bool
	}{
		{"PDF valid diterima", RatUploadInput{
			Jenis: "LPJ", FileName: "lpj.pdf", MIME: "application/pdf", Content: pdf,
		}, false},
		{"jenis tidak dikenal ditolak", RatUploadInput{
			Jenis: "Neraca", FileName: "lpj.pdf", MIME: "application/pdf", Content: pdf,
		}, true},
		{"ekstensi bukan pdf ditolak", RatUploadInput{
			Jenis: "LPJ", FileName: "lpj.docx", MIME: "application/pdf", Content: pdf,
		}, true},
		{"MIME bukan pdf ditolak", RatUploadInput{
			Jenis: "LPJ", FileName: "lpj.pdf", MIME: "text/html", Content: pdf,
		}, true},
		{"magic bytes salah ditolak", RatUploadInput{
			Jenis: "LPJ", FileName: "lpj.pdf", MIME: "application/pdf",
			Content: []byte("<html>halo</html>"),
		}, true},
		{"berkas kosong ditolak", RatUploadInput{
			Jenis: "LPJ", FileName: "lpj.pdf", MIME: "application/pdf", Content: nil,
		}, true},
		{"berkas melebihi 10 MiB ditolak", RatUploadInput{
			Jenis: "LPJ", FileName: "lpj.pdf", MIME: "application/pdf",
			Content: append(append([]byte{}, pdf...), make([]byte, ratMaxDokumenBytes)...),
		}, true},
	}

	for _, tc := range cases {
		t.Run(tc.nama, func(t *testing.T) {
			err := validateRatDokumenPayload(tc.in)
			if tc.wantErr && err == nil {
				t.Fatal("diharapkan error, dapat nil")
			}
			if !tc.wantErr && err != nil {
				t.Fatalf("diharapkan sukses, dapat error: %v", err)
			}
		})
	}
}

func TestSanitizeRatFileName(t *testing.T) {
	cases := map[string]string{
		"LPJ 2026.pdf":             "LPJ 2026.pdf",
		`..\..\etc\passwd.pdf`:     "passwd.pdf",
		"/tmp/laporan.pdf":         "laporan.pdf",
		"evil\".pdf":               "evil.pdf",
		"baris\nbaru.pdf":          "barisbaru.pdf",
		"":                         "dokumen-rat.pdf",
		"..":                       "dokumen-rat.pdf",
		"../../":                   "dokumen-rat.pdf",
	}
	for input, want := range cases {
		if got := SanitizeRatFileName(input); got != want {
			t.Errorf("SanitizeRatFileName(%q) = %q, mau %q", input, got, want)
		}
	}
}

func TestScheduleFingerprintIgnoresPointerIdentity(t *testing.T) {
	a := baseSchedule()
	b := baseSchedule()
	b.Lokasi = strPtr("Aula koperasi")
	if scheduleFingerprint(a) != scheduleFingerprint(b) {
		t.Fatal("fingerprint harus identik untuk payload yang setara")
	}
	b.Agenda = []string{"LPJ 2026"}
	if scheduleFingerprint(a) == scheduleFingerprint(b) {
		t.Fatal("fingerprint harus berbeda untuk agenda berbeda")
	}
}

func TestOutboxBackoffGrowsAndCaps(t *testing.T) {
	if got := outboxBackoff(1); got != 5*time.Second {
		t.Fatalf("percobaan 1 = %v, mau 5s", got)
	}
	if got := outboxBackoff(3); got != 20*time.Second {
		t.Fatalf("percobaan 3 = %v, mau 20s", got)
	}
	if got := outboxBackoff(50); got != 30*time.Minute {
		t.Fatalf("percobaan 50 = %v, mau 30m", got)
	}
	if got := outboxBackoff(0); got != 5*time.Second {
		t.Fatalf("percobaan 0 = %v, mau 5s", got)
	}
}
