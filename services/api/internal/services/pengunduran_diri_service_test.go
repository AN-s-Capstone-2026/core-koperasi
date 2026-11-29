package services

import (
	"errors"
	"testing"
	"time"

	"koperasi-api/internal/models"
)

func validSubmitRequestForTest() models.SubmitPengunduranDiriRequest {
	return models.SubmitPengunduranDiriRequest{
		NoAnggota:           "A-0001",
		TanggalPengajuan:    "2026-11-24",
		Alasan:              "Pindah domisili ke luar kota sehingga tidak dapat aktif lagi.",
		PernyataanDisetujui: true,
		Dokumen: []models.BerkasPengunduranDiri{
			{
				KodeDokumen:  "surat_permohonan",
				NamaSyarat:   "Surat Permohonan Pengunduran Diri",
				NamaFile:     "surat.pdf",
				UkuranByte:   1024,
				MIMEType:     "application/pdf",
				DiunggahPada: "2026-11-24T04:00:00Z",
			},
			{
				KodeDokumen:  "foto_ktp",
				NamaSyarat:   "Foto / Scan KTP",
				NamaFile:     "ktp.jpg",
				UkuranByte:   2048,
				MIMEType:     "image/jpeg",
				DiunggahPada: "2026-11-24T04:00:00Z",
			},
			{
				KodeDokumen:  "bukti_kepemilikan_simpanan",
				NamaSyarat:   "Bukti Kepemilikan Simpanan / Buku Anggota",
				NamaFile:     "buku.png",
				UkuranByte:   4096,
				MIMEType:     "image/png",
				DiunggahPada: "2026-11-24T04:00:00Z",
			},
		},
	}
}

func TestValidateSubmitPengunduranDiri(t *testing.T) {
	ketentuan := DefaultKetentuanPengunduranDiri()
	today := time.Date(2026, 11, 24, 0, 0, 0, 0, time.UTC)

	t.Run("valid submission", func(t *testing.T) {
		req := validSubmitRequestForTest()
		tgl, docs, err := ValidateSubmitPengunduranDiri(req, ketentuan, today)
		if err != nil {
			t.Fatalf("expected valid submission, got error: %v", err)
		}
		if tgl.Format("2006-01-02") != "2026-11-24" {
			t.Fatalf("tanggal = %s, want 2026-11-24", tgl.Format("2006-01-02"))
		}
		if len(docs) != 3 {
			t.Fatalf("len(docs) = %d, want 3", len(docs))
		}
	})

	cases := []struct {
		name string
		edit func(*models.SubmitPengunduranDiriRequest)
	}{
		{"empty reason", func(r *models.SubmitPengunduranDiriRequest) { r.Alasan = "   " }},
		{"short reason", func(r *models.SubmitPengunduranDiriRequest) { r.Alasan = "pindah" }},
		{"statement unchecked", func(r *models.SubmitPengunduranDiriRequest) { r.PernyataanDisetujui = false }},
		{"invalid date", func(r *models.SubmitPengunduranDiriRequest) { r.TanggalPengajuan = "24-11-2026" }},
		{"future date", func(r *models.SubmitPengunduranDiriRequest) { r.TanggalPengajuan = "2026-11-25" }},
		{"missing required doc", func(r *models.SubmitPengunduranDiriRequest) { r.Dokumen = r.Dokumen[:2] }},
		{"empty filename", func(r *models.SubmitPengunduranDiriRequest) { r.Dokumen[0].NamaFile = " " }},
		{"zero file size", func(r *models.SubmitPengunduranDiriRequest) { r.Dokumen[0].UkuranByte = 0 }},
		{"oversized file", func(r *models.SubmitPengunduranDiriRequest) { r.Dokumen[0].UkuranByte = maxDokumenBytes + 1 }},
		{"unsupported mime", func(r *models.SubmitPengunduranDiriRequest) { r.Dokumen[1].MIMEType = "image/gif" }},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := validSubmitRequestForTest()
			tc.edit(&req)
			_, _, err := ValidateSubmitPengunduranDiri(req, ketentuan, today)
			var domainErr *PengunduranDiriError
			if !errors.As(err, &domainErr) || domainErr.Code != "VALIDATION_ERROR" {
				t.Fatalf("expected VALIDATION_ERROR, got %v", err)
			}
		})
	}
}

func TestPengunduranDiriStateMachineHelpers(t *testing.T) {
	if !CanCancelStatus("Diajukan") {
		t.Fatal("Diajukan must be cancellable")
	}
	for _, s := range []string{"Ditinjau", "Menunggu_Pelunasan", "Disetujui", "Ditolak", "Dibatalkan"} {
		if CanCancelStatus(s) {
			t.Errorf("status %s must not be cancellable", s)
		}
	}

	if !CanTransitionToDitinjau("Diajukan") || CanTransitionToDitinjau("Ditinjau") {
		t.Fatal("CanTransitionToDitinjau only allows Diajukan")
	}
	if !CanTransitionToMenungguPelunasan("Ditinjau") || !CanTransitionToMenungguPelunasan("Menunggu_Pelunasan") || CanTransitionToMenungguPelunasan("Diajukan") {
		t.Fatal("CanTransitionToMenungguPelunasan transition check failed")
	}
	if !CanSettleObligation("Menunggu_Pelunasan") || !CanSettleObligation("Ditinjau") || CanSettleObligation("Disetujui") {
		t.Fatal("CanSettleObligation transition check failed")
	}
	for _, s := range []string{"Diajukan", "Ditinjau", "Menunggu_Pelunasan"} {
		if !CanRejectStatus(s) {
			t.Errorf("status %s should be rejectable", s)
		}
	}
	for _, s := range []string{"Disetujui", "Ditolak", "Dibatalkan"} {
		if CanRejectStatus(s) {
			t.Errorf("terminal status %s should not be rejectable", s)
		}
	}
	for _, s := range []string{"Diajukan", "Ditinjau", "Menunggu_Pelunasan", "Disetujui", "Ditolak", "Dibatalkan"} {
		if !ValidPengunduranDiriStatus(s) {
			t.Errorf("ValidPengunduranDiriStatus(%q) = false", s)
		}
	}
	if ValidPengunduranDiriStatus("Pending") {
		t.Fatal("Pending must not be valid status")
	}
}

func TestEvaluateFlow26PrerequisitesAndSettlement(t *testing.T) {
	ringkasan := &models.RingkasanKeuanganPengunduranDiri{
		SimpananPokokTerbayar:  500000,
		SimpananWajibTerbayar:  1200000,
		SaldoSimpananSukarela:  2500000,
		TotalSimpananTercatat:  4200000,
		TotalTunggakanSimpanan: 150000,
		TotalSeluruhKewajiban:  150000,
		JabatanAktif:           []string{"Sekretaris"},
	}

	blockers := EvaluateFlow26Prerequisites(ringkasan, false, true)
	if len(blockers) != 3 {
		t.Fatalf("expected 3 blockers (kewajiban, jabatan, berita acara), got %d: %v", len(blockers), blockers)
	}

	ringkasan.TotalTunggakanSimpanan = 0
	ringkasan.TotalSeluruhKewajiban = 0
	ringkasan.JabatanAktif = nil

	if blockers := EvaluateFlow26Prerequisites(ringkasan, false, false); len(blockers) != 0 {
		t.Fatalf("expected ready for berita acara, got %v", blockers)
	}
	if blockers := EvaluateFlow26Prerequisites(ringkasan, false, true); len(blockers) != 1 {
		t.Fatalf("expected missing berita acara blocker, got %v", blockers)
	}

	settlement := CalculateSettlementFromRingkasan(ringkasan, 350000, "BA-SETTLE/20261124/0001", "2026-11-24")
	if settlement.TotalHakSimpanan != 4550000 {
		t.Fatalf("TotalHakSimpanan = %d, want 4550000", settlement.TotalHakSimpanan)
	}
	if settlement.TotalPotonganKewajiban != 0 {
		t.Fatalf("TotalPotonganKewajiban = %d, want 0", settlement.TotalPotonganKewajiban)
	}
	if settlement.NominalPencairanBersih != 4550000 {
		t.Fatalf("NominalPencairanBersih = %d, want 4550000", settlement.NominalPencairanBersih)
	}
}

func TestValidateApproveAndRejectPengunduranDiri(t *testing.T) {
	today := time.Date(2026, 11, 24, 0, 0, 0, 0, time.UTC)

	tgl, err := ValidateApprovePengunduranDiri(models.SetujuiPengunduranDiriRequest{
		MetodePencairan:        "Transfer",
		NamaFileBuktiPencairan: "bukti_transfer.pdf",
	}, today)
	if err != nil {
		t.Fatalf("expected valid approval, got %v", err)
	}
	if tgl.Format("2006-01-02") != "2026-11-24" {
		t.Fatalf("default tanggal keluar = %s, want 2026-11-24", tgl.Format("2006-01-02"))
	}

	future := "2026-11-25"
	for _, req := range []models.SetujuiPengunduranDiriRequest{
		{MetodePencairan: "QRIS", NamaFileBuktiPencairan: "bukti.pdf"},
		{MetodePencairan: "Tunai", NamaFileBuktiPencairan: " "},
		{MetodePencairan: "Tunai", NamaFileBuktiPencairan: "kw.pdf", TanggalKeluarResmi: &future},
	} {
		if _, err := ValidateApprovePengunduranDiri(req, today); err == nil {
			t.Errorf("expected error for invalid approve request %+v", req)
		}
	}

	if _, err := ValidateRejectPengunduranDiri(models.TolakPengunduranDiriRequest{AlasanPenolakan: "kurang"}); err == nil {
		t.Fatal("expected error for short rejection reason")
	}
	reason, err := ValidateRejectPengunduranDiri(models.TolakPengunduranDiriRequest{AlasanPenolakan: "  Dokumen bukti kepemilikan simpanan buram.  "})
	if err != nil || reason != "Dokumen bukti kepemilikan simpanan buram." {
		t.Fatalf("unexpected reject validation result: %q, err=%v", reason, err)
	}
}
