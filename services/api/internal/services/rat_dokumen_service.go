package services

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"net/url"
	"path"
	"strings"
	"time"

	"github.com/google/uuid"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// ----------------------------------------------------------------------------
// R5 / R6 / R7 — dokumen RAT
// ----------------------------------------------------------------------------

// ratJenisDokumen — himpunan jenis dokumen yang sah (kontrak §2 #5).
var ratJenisDokumen = map[string]bool{"LPJ": true, "Rencana Anggaran": true, "LHP": true}

// ratJenisPengurus — jenis yang hanya boleh diunggah Pengurus.
var ratJenisPengurus = map[string]bool{"LPJ": true, "Rencana Anggaran": true}

// ratMagicPDF — magic bytes yang wajib ada di awal berkas.
var ratMagicPDF = []byte("%PDF-")

// RatUploadInput — parameter unggah dokumen R5.
type RatUploadInput struct {
	Jenis    string
	FileName string
	MIME     string
	Content  []byte
	// Key adalah Idempotency-Key (wajib, kontrak §6 #7 "operasi metadata dan
	// finalisasi object harus idempoten").
	Key string
}

// RatMalwareScanner — pemindai malware opsional (§6 #6). Bila dikonfigurasi,
// dokumen hanya boleh berstatus `Bersih` setelah pemindaian benar-benar
// dijalankan dan menyatakan bersih; bila tidak, unggahan ditolak.
type RatMalwareScanner interface {
	// Scan mengembalikan (bersih bool, err error).
	Scan(ctx context.Context, content []byte) (bool, error)
}

// RatUploadResult — hasil R5. Claim.Replayed true berarti klien mengulang
// unggahan yang sama; dokumen tidak dibuat ulang dan respons tersimpan
// dikembalikan apa adanya.
type RatUploadResult struct {
	Claim *IdempotencyClaim
	Rat   *models.Rat
}

// ratUploadFingerprint menyusun hash isi unggahan. Jenis + nama file + checksum
// isi berkas adalah identitas unggahan: mengunggah berkas berbeda dengan key
// yang sama harus ditolak 422 IDEMPOTENCY_KEY_REUSED.
func ratUploadFingerprint(in RatUploadInput) string {
	sum := sha256.Sum256(in.Content)
	return fmt.Sprintf("jenis=%s|nama=%s|mime=%s|ukuran=%d|sha256=%x",
		in.Jenis, SanitizeRatFileName(in.FileName),
		strings.ToLower(strings.TrimSpace(in.MIME)), len(in.Content), sum)
}

// UploadDokumen menyimpan versi baru dokumen RAT (R5).
//
// Seluruh kontrol kontrak §6 diterapkan server-side: ukuran <= 10 MiB,
// ekstensi .pdf + MIME application/pdf + magic bytes %PDF- harus sepakat,
// object key dibuat server (UUID), bucket privat, nama file asli disanitasi.
// Versi lama tidak pernah ditimpa; setiap unggahan menambah versi baru.
//
// Idempotensi (§6 #7): `Idempotency-Key` wajib. Key yang sama dengan isi
// berkas yang sama mengembalikan respons tersimpan tanpa menambah versi;
// key yang sama dengan berkas berbeda → 422 IDEMPOTENCY_KEY_REUSED.
func (s *RatService) UploadDokumen(
	ctx context.Context, userID, koperasiID, idRat int, in RatUploadInput,
) (*RatUploadResult, error) {
	actor, err := s.authorizeRead(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}

	if err := validateRatDokumenPayload(in); err != nil {
		return nil, err
	}

	peran := "Pengurus"
	if in.Jenis == "LHP" {
		// LHP hanya boleh diunggah Pengawas (kontrak §2 #6).
		if !actor.Pengawas {
			return nil, ErrRatForbidden
		}
		if err := s.requirePermission(ctx, actor, "rat.lhp.upload"); err != nil {
			return nil, err
		}
		peran = "Pengawas"
	} else {
		// LPJ & Rencana Anggaran hanya boleh diunggah Pengurus (§2 #6).
		if actor.Pengawas && !actor.Pengurus {
			return nil, ErrRatForbidden
		}
		if err := s.requirePermission(ctx, actor, "rat.document.manage"); err != nil {
			return nil, err
		}
	}

	current, err := s.repo.GetRATHeader(ctx, koperasiID, idRat)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrRatNotFound
	}
	if err != nil {
		return nil, err
	}
	if ratLocked(current.Status) {
		return nil, ErrRatTerkunci
	}

	// LHP: hanya dalam jendela waktu mulai RAT s/d batas_upload_dokumen.
	if in.Jenis == "LHP" {
		if err := ratLHPDalamPeriode(current, jakartaNow()); err != nil {
			return nil, err
		}
	}

	// Object key dibuat server: nama pengguna tidak pernah jadi path.
	extension := ".pdf"
	objectKey := fmt.Sprintf("%s/%d/%d/%s%s", ratDokumenPrefix, koperasiID, idRat, uuid.NewString(), extension)
	mime := "application/pdf"

	// Klaim idempotensi dilakukan SEBELUM unggah ke object storage supaya
	// pengulangan tidak menghasilkan object yatim.
	requestHash := HashIdempotentRequest([]byte(ratUploadFingerprint(in)))
	claim, err := s.idem.Claim(ctx, koperasiID, in.Key, requestHash)
	if err != nil {
		return nil, err
	}
	if claim.Replayed {
		return &RatUploadResult{Claim: claim}, nil
	}

	if err := s.storage.Upload(ctx, objectKey, bytes.NewReader(in.Content), int64(len(in.Content)), mime); err != nil {
		s.idem.Release(ctx, koperasiID, in.Key)
		return nil, err
	}
	uploaded := true
	defer func() {
		if uploaded {
			// Object yatim dibersihkan bila metadata gagal disimpan.
			if delErr := s.storage.Delete(context.Background(), objectKey); delErr != nil {
				log.Printf("[RAT CLEANUP FAIL] key=%s error=%v", objectKey, delErr)
			}
		}
	}()

	sum := sha256.Sum256(in.Content)
	namaAsli := SanitizeRatFileName(in.FileName)
	statusScan, err := s.ratScanStatus(ctx, in.Content)
	if err != nil {
		s.idem.Release(ctx, koperasiID, in.Key)
		return nil, err
	}
	// §6 #6: berkas yang belum lolos pemindaian tidak boleh berstatus
	// `Tersedia`. Tanpa scanner terkonfigurasi, kontrol ini tidak berlaku dan
	// berkas langsung `Bersih` (perilaku yang sama seperti `dokumen` modul lain).
	if statusScan != "Bersih" {
		s.idem.Release(ctx, koperasiID, in.Key)
		return nil, ErrRatDokumenTidakValid
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		s.idem.Release(ctx, koperasiID, in.Key)
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	// Kunci baris RAT agar dua unggahan paralel tidak mengambil versi yang sama.
	locked, err := repo.GetRATHeader(ctx, koperasiID, idRat)
	if errors.Is(err, repositories.ErrNotFound) {
		s.idem.Release(ctx, koperasiID, in.Key)
		return nil, ErrRatNotFound
	}
	if err != nil {
		s.idem.Release(ctx, koperasiID, in.Key)
		return nil, err
	}
	if ratLocked(locked.Status) {
		s.idem.Release(ctx, koperasiID, in.Key)
		return nil, ErrRatTerkunci
	}

	versi, err := repo.NextDokumenVersion(ctx, idRat, in.Jenis)
	if err != nil {
		s.idem.Release(ctx, koperasiID, in.Key)
		return nil, err
	}
	idDokumen, err := repo.InsertDokumenRAT(ctx, idRat, in.Jenis, versi, objectKey, namaAsli, mime,
		int64(len(in.Content)), hex.EncodeToString(sum[:]), statusScan, actor.UserID, peran)
	if err != nil {
		s.idem.Release(ctx, koperasiID, in.Key)
		return nil, err
	}
	pesanRiwayat := fmt.Sprintf("Dokumen %s versi %d diunggah", in.Jenis, versi)
	if err := repo.InsertRiwayat(ctx, idRat, "Dokumen Diunggah", pesanRiwayat,
		nil, map[string]any{
			"id_dokumen": idDokumen, "jenis": in.Jenis, "versi": versi,
			"ukuran": int64(len(in.Content)), "mime": mime,
		}, actor.UserID); err != nil {
		s.idem.Release(ctx, koperasiID, in.Key)
		return nil, err
	}
	if err := repo.InsertOutbox(ctx, koperasiID, "RAT_DOCUMENT_AVAILABLE", "rat",
		fmt.Sprintf("%d", idRat), "Dokumen RAT Tersedia",
		fmt.Sprintf("Dokumen %s versi %d untuk RAT tahun buku %d telah tersedia.",
			in.Jenis, versi, locked.TahunBuku),
		ratTautanApp(idRat),
		map[string]any{"id_rat": idRat, "id_dokumen": idDokumen, "jenis": in.Jenis, "versi": versi}); err != nil {
		s.idem.Release(ctx, koperasiID, in.Key)
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		s.idem.Release(ctx, koperasiID, in.Key)
		return nil, err
	}
	uploaded = false

	item, err := s.repo.GetRAT(ctx, koperasiID, idRat, true)
	if err != nil {
		return nil, err
	}
	s.logAudit(ctx, "CREATE", "dokumen_rat", idDokumen, nil, map[string]any{
		"id_rat": idRat, "jenis": in.Jenis, "versi": versi, "nama_file": namaAsli,
		"ukuran": int64(len(in.Content)), "mime": mime,
	}, actor, "Dokumen RAT diunggah")
	return &RatUploadResult{Rat: item}, nil
}

// ratLHPDalamPeriode memeriksa jendela unggah LHP (kontrak §2 #7):
// sejak waktu mulai RAT sampai batas_upload_dokumen.
func ratLHPDalamPeriode(h *repositories.RatHeader, now time.Time) error {
	mulai, err := time.ParseInLocation("2006-01-02 15:04", h.Tanggal+" "+h.WaktuMulai,
		time.FixedZone("Asia/Jakarta", 7*3600))
	if err != nil {
		return ErrRatInvalidInput
	}
	batas := *h
	batasUpload, err := parseRatTimeValue(batas.BatasUploadDokumen)
	if err != nil {
		return ErrRatInvalidInput
	}
	if now.Before(mulai) || now.After(batasUpload) {
		return ErrRatPeriodeBerakhir
	}
	return nil
}

// ratScanStatus menentukan status_scan dokumen (§6 #6).
//
// Bila scanner dikonfigurasi, hasil pemindaian yang menentukan: bersih →
// `Bersih`, terinfeksi → `Mencurigakan`, gagal → galat. Tanpa scanner, berkas
// langsung `Bersih` supaya unggahan tetap berfungsi pada deployment yang belum
// menyediakan scanner — kontrak menyebutkan kontrol ini kondisional
// ("jika scanner tersedia").
func (s *RatService) ratScanStatus(ctx context.Context, content []byte) (string, error) {
	if s.scanner == nil {
		return "Bersih", nil
	}
	clean, err := s.scanner.Scan(ctx, content)
	if err != nil {
		return "", err
	}
	if !clean {
		return "Mencurigakan", nil
	}
	return "Bersih", nil
}

// validateRatDokumenPayload menerapkan kontrol kontrak §6 #1/#2.
func validateRatDokumenPayload(in RatUploadInput) error {
	if !ratJenisDokumen[in.Jenis] {
		return ErrRatDokumenTidakValid
	}
	if len(in.Content) == 0 || int64(len(in.Content)) > ratMaxDokumenBytes {
		return ErrRatDokumenTidakValid
	}
	if !strings.EqualFold(path.Ext(strings.TrimSpace(in.FileName)), ".pdf") {
		return ErrRatDokumenTidakValid
	}
	if !strings.EqualFold(strings.TrimSpace(in.MIME), "application/pdf") {
		return ErrRatDokumenTidakValid
	}
	if !bytes.HasPrefix(in.Content, ratMagicPDF) {
		return ErrRatDokumenTidakValid
	}
	return nil
}

// SanitizeRatFileName membersihkan nama file asli untuk header
// Content-Disposition: hanya basename, tanpa karakter kontrol.
func SanitizeRatFileName(name string) string {
	base := path.Base(strings.ReplaceAll(strings.TrimSpace(name), `\`, "/"))
	base = strings.Map(func(r rune) rune {
		switch r {
		case '"', '\r', '\n', 0:
			return -1
		}
		if r < 0x20 {
			return -1
		}
		return r
	}, base)
	if base == "" || base == "." || base == ".." || base == "/" {
		return "dokumen-rat.pdf"
	}
	if len(base) > 200 {
		base = base[len(base)-200:]
	}
	return base
}

// ----------------------------------------------------------------------------
// R6 / R7
// ----------------------------------------------------------------------------

// DokumenUntukUnduh mengembalikan metadata dokumen setelah memverifikasi
// tenant dan kewenangan baca (R6).
func (s *RatService) DokumenUntukUnduh(
	ctx context.Context, userID, koperasiID, idRat, idDokumen int,
) (*models.RatDocumentRef, error) {
	if _, err := s.authorizeRead(ctx, userID, koperasiID); err != nil {
		return nil, err
	}
	ref, err := s.repo.GetDokumenRef(ctx, koperasiID, idRat, idDokumen)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrRatNotFound
	}
	return ref, err
}

// DokumenSignedURL membuat signed URL privat berumur <= 5 menit (R6).
func (s *RatService) DokumenSignedURL(ref *models.RatDocumentRef) (string, error) {
	if s.storage == nil {
		return "", errors.New("storage tidak dikonfigurasi")
	}
	return s.storage.SignedURLWithExpiry(context.Background(), ref.ObjectKey, ratSignedURLExpiry)
}

// DokumenStream membaca isi PDF untuk dialirkan inline (R6). Ukuran dibatasi
// 10 MiB + 1 supaya object yang tiba-tiba membesar tidak dibaca penuh.
func (s *RatService) DokumenStream(ctx context.Context, ref *models.RatDocumentRef) ([]byte, error) {
	if s.storage == nil {
		return nil, errors.New("storage tidak dikonfigurasi")
	}
	return s.storage.Read(ctx, ref.ObjectKey, ratMaxDokumenBytes)
}

// RatDocumentRefURL — helper untuk memastikan URL hanya http(s) sebelum
// dijadikan Location pada respons redirect.
func RatDocumentRefURL(raw string) (string, bool) {
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Host == "" {
		return "", false
	}
	if parsed.Scheme != "https" && parsed.Scheme != "http" {
		return "", false
	}
	return parsed.String(), true
}

// ListDokumen membaca versi dokumen (R7). Seluruh versi hanya untuk pemegang
// `rat.audit.view` atau Pengurus/Pengawas (kontrak §5 R7).
func (s *RatService) ListDokumen(
	ctx context.Context, userID, koperasiID, idRat int, jenis *string,
) ([]models.RatDokumen, error) {
	actor, err := s.authorizeRead(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if jenis != nil && !ratJenisDokumen[*jenis] {
		return nil, ErrRatInvalidInput
	}
	if _, err := s.repo.GetRATHeader(ctx, koperasiID, idRat); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return nil, ErrRatNotFound
		}
		return nil, err
	}

	latestOnly := true
	allowed, err := s.scope.HasCooperativePermission(ctx, actor, "rat.audit.view")
	if err != nil {
		return nil, err
	}
	if allowed || actor.Pengurus || actor.Pengawas {
		latestOnly = false
	}
	return s.repo.DokumenList(ctx, idRat, jenis, latestOnly)
}
