package services

import (
	"errors"
	"regexp"
	"strings"
	"time"

	"koperasi-api/internal/models"
)

// Validasi jadwal RAT (kontrak §4 aturan mode + §8 kode error).
//
// Semua aturan diterapkan di server: validasi browser hanya untuk UX.

var (
	ratTimePattern = regexp.MustCompile(`^([01][0-9]|2[0-3]):[0-5][0-9]$`)
	ratDatePattern = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)
)

// ratModes — himpunan mode yang diizinkan skema (CHECK constraint juga ada).
var ratModes = map[string]bool{"Luring": true, "Daring": true, "Hybrid": true}

// ratStatuses — himpunan status yang diizinkan.
var ratStatuses = map[string]bool{
	"Terjadwal": true, "Berlangsung": true, "Selesai": true, "Dibatalkan": true,
}

// ratStatusTransitions — transisi status yang sah (kontrak §2 #3/#4).
//
// Terjadwal -> Berlangsung -> Selesai adalah alur normal. Pembatalan hanya
// mungkin sebelum rapat selesai. Status akhir bersifat terminal.
var ratStatusTransitions = map[string]map[string]bool{
	"Terjadwal":   {"Berlangsung": true, "Dibatalkan": true},
	"Berlangsung": {"Selesai": true, "Dibatalkan": true},
	"Selesai":     {},
	"Dibatalkan":  {},
}

// ValidStatusTransitionRat menyatakan perpindahan status RAT sah.
func ValidStatusTransitionRat(from, to string) bool {
	if from == to {
		return true
	}
	allowed, ok := ratStatusTransitions[from]
	if !ok {
		return false
	}
	return allowed[to]
}

// normalizeRatText mengosongkan string yang hanya berisi spasi menjadi
// nil, supaya aturan mode tidak bisa diakali dengan " " sebagai lokasi.
func normalizeRatText(value *string) *string {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

// isValidRatHTTPS memastikan tautan daring benar-benar HTTPS dan punya host.
func isValidRatHTTPS(raw string) bool {
	trimmed := strings.TrimSpace(raw)
	if !strings.HasPrefix(strings.ToLower(trimmed), "https://") {
		return false
	}
	rest := trimmed[len("https://"):]
	host := rest
	if idx := strings.IndexAny(rest, "/?#"); idx >= 0 {
		host = rest[:idx]
	}
	return host != "" && !strings.Contains(host, " ")
}

// validateRatMode menerapkan aturan §4: Luring wajib lokasi & tautan null;
// Daring wajib tautan HTTPS & lokasi null; Hybrid wajib keduanya.
func validateRatMode(mode string, lokasi, tautan *string) error {
	if !ratModes[mode] {
		return ErrRatInvalidInput
	}
	hasLokasi := lokasi != nil
	hasTautan := tautan != nil
	if hasTautan && !isValidRatHTTPS(*tautan) {
		return ErrRatInvalidInput
	}
	switch mode {
	case "Luring":
		if !hasLokasi || hasTautan {
			return ErrRatInvalidInput
		}
	case "Daring":
		if hasLokasi || !hasTautan {
			return ErrRatInvalidInput
		}
	case "Hybrid":
		if !hasLokasi || !hasTautan {
			return ErrRatInvalidInput
		}
	}
	return nil
}

// ValidateRatSchedule memvalidasi payload R3 secara utuh dan mengembalikan
// salinan yang sudah dinormalkan (teks trim, tanggal/waktu format baku).
func ValidateRatSchedule(in models.RatScheduleInput, now time.Time) (models.RatScheduleInput, error) {
	out := in
	out.Lokasi = normalizeRatText(in.Lokasi)
	out.Tautan = normalizeRatText(in.Tautan)
	out.Agenda = normalizeRatAgenda(in.Agenda)

	if out.TahunBuku < 1900 || out.TahunBuku > 2999 {
		return out, ErrRatInvalidInput
	}
	if !ratDatePattern.MatchString(strings.TrimSpace(out.Tanggal)) {
		return out, ErrRatInvalidInput
	}
	if _, err := time.Parse("2006-01-02", strings.TrimSpace(out.Tanggal)); err != nil {
		return out, ErrRatInvalidInput
	}
	// Tanggal rapat tidak boleh di masa lalu (Asia/Jakarta, granularitas hari).
	today := now.Format("2006-01-02")
	if strings.TrimSpace(out.Tanggal) < today {
		return out, ErrRatInvalidInput
	}
	if !ratTimePattern.MatchString(strings.TrimSpace(out.WaktuMulai)) {
		return out, ErrRatInvalidInput
	}
	if err := validateRatMode(out.Mode, out.Lokasi, out.Tautan); err != nil {
		return out, err
	}
	if len(out.Agenda) == 0 {
		return out, ErrRatInvalidInput
	}
	batas, err := parseRatTimeValue(out.BatasUploadDokumen)
	if err != nil {
		return out, ErrRatInvalidInput
	}
	// batas_upload_dokumen harus setelah waktu mulai rapat.
	mulai, err := time.ParseInLocation("2006-01-02 15:04",
		strings.TrimSpace(out.Tanggal)+" "+strings.TrimSpace(out.WaktuMulai),
		time.FixedZone("Asia/Jakarta", 7*3600))
	if err != nil {
		return out, ErrRatInvalidInput
	}
	if !batas.After(mulai) {
		return out, ErrRatInvalidInput
	}
	return out, nil
}

// normalizeRatAgenda membuang agenda kosong dan memangkas spasi tiap butir.
func normalizeRatAgenda(values []string) []string {
	out := make([]string, 0, len(values))
	for _, value := range values {
		trimmed := strings.TrimSpace(value)
		if trimmed == "" {
			continue
		}
		if len(trimmed) > 500 {
			trimmed = trimmed[:500]
		}
		out = append(out, trimmed)
	}
	return out
}

// parseRatTimeValue menerima timestamp ISO-8601 dengan offset (kontrak
// mengirim "2027-02-22T23:59:59+07:00"). Timestamp tanpa zona ditafsirkan
// sebagai Asia/Jakarta.
func parseRatTimeValue(raw string) (time.Time, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return time.Time{}, errors.New("batas_upload_dokumen wajib diisi")
	}
	layouts := []string{time.RFC3339, "2006-01-02T15:04:05", "2006-01-02T15:04", "2006-01-02 15:04:05"}
	for _, layout := range layouts {
		if parsed, err := time.ParseInLocation(layout, trimmed, time.FixedZone("Asia/Jakarta", 7*3600)); err == nil {
			return parsed, nil
		}
	}
	return time.Time{}, errors.New("format batas_upload_dokumen tidak valid")
}

// validateRatPatch memvalidasi R4. Nilai mode/lokasi/tautan divalidasi
// terhadap keadaan akhir (hasil gabungan patch + data tersimpan), bukan hanya
// field yang dikirim, agar aturan mode tidak bisa dilanggar lewat patch parsial.
func validateRatPatch(
	patch models.RatSchedulePatch, currentMode string,
	currentLokasi, currentTautan *string,
) error {
	mode := currentMode
	if patch.Mode != nil {
		if !ratModes[*patch.Mode] {
			return ErrRatInvalidInput
		}
		mode = *patch.Mode
	}
	lokasi := currentLokasi
	if patch.Lokasi != nil {
		lokasi = normalizeRatText(patch.Lokasi)
	}
	tautan := currentTautan
	if patch.Tautan != nil {
		tautan = normalizeRatText(patch.Tautan)
	}
	// Patch yang mengubah mode tanpa menyertakan lokasi/tautan akan dinilai
	// dengan kombinasi lama; aturan mode tetap harus terpenuhi.
	if err := validateRatMode(mode, lokasi, tautan); err != nil {
		return err
	}
	if patch.Tanggal != nil {
		if !ratDatePattern.MatchString(strings.TrimSpace(*patch.Tanggal)) {
			return ErrRatInvalidInput
		}
		if _, err := time.Parse("2006-01-02", strings.TrimSpace(*patch.Tanggal)); err != nil {
			return ErrRatInvalidInput
		}
	}
	if patch.WaktuMulai != nil && !ratTimePattern.MatchString(strings.TrimSpace(*patch.WaktuMulai)) {
		return ErrRatInvalidInput
	}
	if patch.TahunBuku != nil && (*patch.TahunBuku < 1900 || *patch.TahunBuku > 2999) {
		return ErrRatInvalidInput
	}
	if patch.Status != nil && !ratStatuses[*patch.Status] {
		return ErrRatInvalidInput
	}
	if patch.Agenda != nil && len(normalizeRatAgenda(*patch.Agenda)) == 0 {
		return ErrRatInvalidInput
	}
	if patch.BatasUploadDokumen != nil {
		if _, err := parseRatTimeValue(*patch.BatasUploadDokumen); err != nil {
			return ErrRatInvalidInput
		}
	}
	return nil
}
