package services

import (
	"context"
	"errors"
	"fmt"
	"strconv"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// ----------------------------------------------------------------------------
// R4 — Ubah jadwal atau status
// ----------------------------------------------------------------------------

// UpdateSchedule menerapkan patch parsial pada RAT (R4, `rat.manage`).
//
// Setiap perubahan jadwal menulis riwayat + event outbox RAT_UPDATED; setiap
// perubahan status menulis riwayat (kontrak §5 R4). Status Selesai/Dibatalkan
// mengunci jadwal dan dokumen (409 RAT_TERKUNCI).
func (s *RatService) UpdateSchedule(
	ctx context.Context, userID, koperasiID, idRat int, patch models.RatSchedulePatch,
) (*models.Rat, error) {
	actor, err := s.authorizeRead(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.requirePermission(ctx, actor, "rat.manage"); err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	current, err := repo.GetRATHeader(ctx, koperasiID, idRat)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrRatNotFound
	}
	if err != nil {
		return nil, err
	}
	if ratLocked(current.Status) {
		return nil, ErrRatTerkunci
	}

	if err := validateRatPatch(patch, current.Mode, current.Lokasi, current.Tautan); err != nil {
		return nil, err
	}
	if patch.Status != nil && !ValidStatusTransitionRat(current.Status, *patch.Status) {
		return nil, ErrRatInvalidInput
	}

	setLokasi := patch.Lokasi != nil
	setTautan := patch.Tautan != nil
	setAgenda := patch.Agenda != nil
	normalized := patch
	if setLokasi {
		normalized.Lokasi = normalizeRatText(patch.Lokasi)
	}
	if setTautan {
		normalized.Tautan = normalizeRatText(patch.Tautan)
	}
	if setAgenda {
		nilai := normalizeRatAgenda(*patch.Agenda)
		normalized.Agenda = &nilai
	}

	if err := repo.UpdateRATPatch(ctx, koperasiID, idRat, normalized,
		setLokasi, setTautan, setAgenda, actor.UserID); err != nil {
		return nil, err
	}

	// Riwayat: bedakan perubahan jadwal dan perubahan status.
	jadwalBerubah := patch.TahunBuku != nil || patch.Tanggal != nil || patch.WaktuMulai != nil ||
		patch.Mode != nil || setLokasi || setTautan || setAgenda || patch.BatasUploadDokumen != nil
	if jadwalBerubah {
		if err := repo.InsertRiwayat(ctx, idRat, "Jadwal Diubah",
			"Jadwal atau agenda RAT diubah", ratHeaderSnapshot(current),
			ratPatchSnapshot(normalized, current), actor.UserID); err != nil {
			return nil, err
		}
	}
	if patch.Status != nil && *patch.Status != current.Status {
		if err := repo.InsertRiwayat(ctx, idRat, "Status Diubah",
			fmt.Sprintf("Status RAT diubah dari %s menjadi %s", current.Status, *patch.Status),
			map[string]any{"status": current.Status}, map[string]any{"status": *patch.Status},
			actor.UserID); err != nil {
			return nil, err
		}
	}

	if jadwalBerubah {
		jenis := "RAT_UPDATED"
		judul := "Jadwal RAT Diperbarui"
		pesan := fmt.Sprintf("Jadwal RAT tahun buku %d telah diperbarui. Silakan periksa tanggal, waktu, dan agenda terbaru.",
			current.TahunBuku)
		if err := repo.InsertOutbox(ctx, koperasiID, jenis, "rat", strconv.Itoa(idRat),
			judul, pesan, ratTautanApp(idRat),
			map[string]any{"id_rat": idRat, "tahun_buku": current.TahunBuku}); err != nil {
			return nil, err
		}
	}
	if patch.Status != nil && *patch.Status == "Dibatalkan" && current.Status != "Dibatalkan" {
		if err := repo.InsertOutbox(ctx, koperasiID, "RAT_CANCELLED", "rat", strconv.Itoa(idRat),
			"Jadwal RAT Dibatalkan",
			fmt.Sprintf("RAT tahun buku %d dibatalkan oleh pengurus.", current.TahunBuku),
			ratTautanApp(idRat),
			map[string]any{"id_rat": idRat, "tahun_buku": current.TahunBuku}); err != nil {
			return nil, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	item, err := s.repo.GetRAT(ctx, koperasiID, idRat, true)
	if err != nil {
		return nil, err
	}
	s.logAudit(ctx, "UPDATE", "rat", idRat, ratHeaderSnapshot(current),
		ratPatchSnapshot(normalized, current), actor, "Jadwal/status RAT diubah")
	return item, nil
}

// ratHeaderSnapshot menyiapkan state tersimpan untuk riwayat/audit.
func ratHeaderSnapshot(h *repositories.RatHeader) map[string]any {
	return map[string]any{
		"tahun_buku":           h.TahunBuku,
		"tanggal":              h.Tanggal,
		"waktu_mulai":          h.WaktuMulai,
		"mode":                 h.Mode,
		"lokasi":               h.Lokasi,
		"tautan":               h.Tautan,
		"agenda":               h.Agenda,
		"status":               h.Status,
		"batas_upload_dokumen": h.BatasUploadDokumen,
	}
}

// ratPatchSnapshot menggabungkan patch dengan state tersimpan sehingga
// riwayat mencatat keadaan sesudah yang utuh.
func ratPatchSnapshot(patch models.RatSchedulePatch, current *repositories.RatHeader) map[string]any {
	out := ratHeaderSnapshot(current)
	if patch.TahunBuku != nil {
		out["tahun_buku"] = *patch.TahunBuku
	}
	if patch.Tanggal != nil {
		out["tanggal"] = *patch.Tanggal
	}
	if patch.WaktuMulai != nil {
		out["waktu_mulai"] = *patch.WaktuMulai
	}
	if patch.Mode != nil {
		out["mode"] = *patch.Mode
	}
	if patch.Lokasi != nil {
		out["lokasi"] = normalizeRatText(patch.Lokasi)
	}
	if patch.Tautan != nil {
		out["tautan"] = normalizeRatText(patch.Tautan)
	}
	if patch.Agenda != nil {
		out["agenda"] = normalizeRatAgenda(*patch.Agenda)
	}
	if patch.Status != nil {
		out["status"] = *patch.Status
	}
	if patch.BatasUploadDokumen != nil {
		out["batas_upload_dokumen"] = *patch.BatasUploadDokumen
	}
	return out
}
