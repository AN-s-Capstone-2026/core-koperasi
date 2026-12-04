package services

import (
	"context"
	"fmt"
	"strconv"
	"strings"

	"koperasi-api/internal/models"
)

// ----------------------------------------------------------------------------
// R3 — Buat jadwal
// ----------------------------------------------------------------------------

// RatCreateResult — hasil R3. Bila Claim.Replayed true, handler wajib
// mengirimkan Claim.Body/Claim.HTTPStatus apa adanya (idempotent replay).
type RatCreateResult struct {
	Claim *IdempotencyClaim
	Rat   *models.Rat
}

// CreateSchedule membuat jadwal RAT baru (R3, permission `rat.manage`,
// wajib Idempotency-Key).
//
// Bila sudah ada RAT aktif pada tahun buku yang sama:
//   - lanjut_meski_ada = false -> 409 RAT_TAHUN_SUDAH_ADA + details.id_rat
//   - lanjut_meski_ada = true  -> jadwal lama dibatalkan dan jadwal baru dibuat
//     dalam SATU transaksi (kontrak §2 #2).
func (s *RatService) CreateSchedule(
	ctx context.Context, userID, koperasiID int, key string, in models.RatScheduleInput,
) (*RatCreateResult, error) {
	actor, err := s.authorizeRead(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.requirePermission(ctx, actor, "rat.manage"); err != nil {
		return nil, err
	}

	valid, err := ValidateRatSchedule(in, jakartaNow())
	if err != nil {
		return nil, err
	}

	requestHash := HashIdempotentRequest([]byte(scheduleFingerprint(valid)))
	claim, err := s.idem.Claim(ctx, koperasiID, key, requestHash)
	if err != nil {
		return nil, err
	}
	if claim.Replayed {
		return &RatCreateResult{Claim: claim}, nil
	}

	item, err := s.createScheduleTx(ctx, actor, valid)
	if err != nil {
		s.idem.Release(ctx, koperasiID, key)
		return nil, err
	}
	return &RatCreateResult{Rat: item}, nil
}

// CompleteIdempotency menyimpan respons akhir untuk key yang sudah diklaim.
func (s *RatService) CompleteIdempotency(
	ctx context.Context, koperasiID int, key string, status int, body []byte,
) {
	s.idem.Complete(ctx, koperasiID, key, status, body)
}

// ReleaseIdempotency menghapus klaim agar klien dapat mengulang.
func (s *RatService) ReleaseIdempotency(ctx context.Context, koperasiID int, key string) {
	s.idem.Release(ctx, koperasiID, key)
}

// scheduleFingerprint menyusun representasi stabil payload R3 untuk hashing
// idempotensi. Pointer di-normalkan agar "tidak dikirim" dan "null" sama.
func scheduleFingerprint(in models.RatScheduleInput) string {
	lokasi, tautan := "", ""
	if in.Lokasi != nil {
		lokasi = *in.Lokasi
	}
	if in.Tautan != nil {
		tautan = *in.Tautan
	}
	return fmt.Sprintf("tahun=%d|tanggal=%s|waktu=%s|mode=%s|lokasi=%s|tautan=%s|agenda=%s|batas=%s|lanjut=%t",
		in.TahunBuku, in.Tanggal, in.WaktuMulai, in.Mode, lokasi, tautan,
		strings.Join(in.Agenda, "\x1f"), in.BatasUploadDokumen, in.LanjutMeskiAda)
}

// createScheduleTx menjalankan pembuatan jadwal + riwayat + outbox atomik.
func (s *RatService) createScheduleTx(
	ctx context.Context, actor Actor, in models.RatScheduleInput,
) (*models.Rat, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	existingID, exists, err := repo.LockActiveRATForYear(ctx, actor.KoperasiID, in.TahunBuku)
	if err != nil {
		return nil, err
	}
	if exists && !in.LanjutMeskiAda {
		return nil, &RatTahunConflict{IDRat: existingID}
	}
	if exists {
		// Batalkan jadwal lama dalam transaksi yang sama. Status Dibatalkan
		// melepas partial unique index sehingga insert berikutnya sah.
		if err := repo.SetRATStatus(ctx, actor.KoperasiID, existingID, "Dibatalkan"); err != nil {
			return nil, err
		}
		if err := repo.InsertRiwayat(ctx, existingID, "Status Diubah",
			"Dibatalkan otomatis karena jadwal baru untuk tahun buku yang sama diterbitkan",
			map[string]any{"status": "Terjadwal"}, map[string]any{"status": "Dibatalkan"}, actor.UserID); err != nil {
			return nil, err
		}
	}

	idRat, err := repo.InsertRAT(ctx, actor.KoperasiID, actor.UserID, in)
	if err != nil {
		return nil, err
	}
	if err := repo.InsertRiwayat(ctx, idRat, "Jadwal Dibuat",
		fmt.Sprintf("Jadwal RAT tahun buku %d dibuat", in.TahunBuku),
		nil, ratScheduleSnapshot(in), actor.UserID); err != nil {
		return nil, err
	}
	if err := repo.InsertOutbox(ctx, actor.KoperasiID, "RAT_SCHEDULED", "rat",
		strconv.Itoa(idRat), "Jadwal RAT Diterbitkan",
		fmt.Sprintf("Jadwal RAT tahun buku %d telah diterbitkan pada %s pukul %s (%s).",
			in.TahunBuku, in.Tanggal, in.WaktuMulai, in.Mode),
		ratTautanApp(idRat), map[string]any{"id_rat": idRat, "tahun_buku": in.TahunBuku}); err != nil {
		return nil, err
	}
	if exists {
		if err := repo.InsertOutbox(ctx, actor.KoperasiID, "RAT_CANCELLED", "rat",
			strconv.Itoa(existingID), "Jadwal RAT Dibatalkan",
			fmt.Sprintf("Jadwal RAT sebelumnya untuk tahun buku %d dibatalkan karena ada jadwal baru.",
				in.TahunBuku),
			ratTautanApp(existingID), map[string]any{"id_rat": existingID}); err != nil {
			return nil, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	item, err := s.repo.GetRAT(ctx, actor.KoperasiID, idRat, true)
	if err != nil {
		return nil, err
	}
	s.logAudit(ctx, "CREATE", "rat", idRat, nil, ratScheduleSnapshot(in), actor, "Jadwal RAT dibuat")
	return item, nil
}

// ratScheduleSnapshot menyiapkan representasi jadwal untuk riwayat/audit.
func ratScheduleSnapshot(in models.RatScheduleInput) map[string]any {
	return map[string]any{
		"tahun_buku":           in.TahunBuku,
		"tanggal":              in.Tanggal,
		"waktu_mulai":          in.WaktuMulai,
		"mode":                 in.Mode,
		"lokasi":               in.Lokasi,
		"tautan":               in.Tautan,
		"agenda":               in.Agenda,
		"batas_upload_dokumen": in.BatasUploadDokumen,
	}
}

// ratTautanApp menyusun tautan in-app yang dibuka anggota dari notifikasi.
func ratTautanApp(idRat int) *string {
	value := fmt.Sprintf("/dashboard/rat/%d", idRat)
	return &value
}

func (s *RatService) logAudit(
	ctx context.Context, aksi, entitas string, id int, lama, baru any, actor Actor, keterangan string,
) {
	if s.audit == nil {
		return
	}
	userID := actor.UserID
	s.audit.Log(ctx, AuditLogInput{
		UserID: &userID, Aksi: aksi, Entitas: entitas,
		IDEntitas: strconv.Itoa(id), DataLama: lama, DataBaru: baru,
		Status: "Sukses", Keterangan: keterangan,
	})
}
