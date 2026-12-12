package services

import (
	"context"
	"errors"
	"log"
	"time"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// NotifikasiService — baca notifikasi in-app dan consumer outbox RAT.
//
// Kontrak yang dipenuhi (docs/api/12-rat-endpoints.md §7):
//   - event ditulis dalam transaksi mutasi RAT (lihat RatService),
//   - consumer menerjemahkannya menjadi baris `notifikasi` untuk seluruh
//     anggota Aktif yang punya akun user,
//   - kegagalan kirim dicatat dan dicoba ulang dengan backoff, tanpa pernah
//     membatalkan mutasi RAT yang sudah commit,
//   - penulisan notifikasi idempoten pada (event_id, id_user).
type NotifikasiService struct {
	repo *repositories.NotifikasiRepository
}

func NewNotifikasiService(repo *repositories.NotifikasiRepository) *NotifikasiService {
	return &NotifikasiService{repo: repo}
}

var ErrNotifikasiNotFound = errors.New("notifikasi tidak ditemukan")

// List membaca notifikasi milik user. userID selalu berasal dari sesi.
func (s *NotifikasiService) List(
	ctx context.Context, userID int, koperasiID *int, hanyaBelumDibaca bool, page, limit int,
) ([]models.Notifikasi, int, error) {
	offset := (page - 1) * limit
	return s.repo.ListNotifikasi(ctx, userID, koperasiID, hanyaBelumDibaca, limit, offset)
}

// CountBelumDibaca menghitung notifikasi belum dibaca milik user.
func (s *NotifikasiService) CountBelumDibaca(ctx context.Context, userID int, koperasiID *int) (int, error) {
	return s.repo.CountBelumDibaca(ctx, userID, koperasiID)
}

// MarkDibaca menandai satu notifikasi milik user sebagai dibaca.
func (s *NotifikasiService) MarkDibaca(ctx context.Context, userID, idNotifikasi int) error {
	ok, err := s.repo.MarkDibaca(ctx, userID, idNotifikasi)
	if err != nil {
		return err
	}
	if !ok {
		return ErrNotifikasiNotFound
	}
	return nil
}

// MarkSemuaDibaca menandai seluruh notifikasi user sebagai dibaca.
func (s *NotifikasiService) MarkSemuaDibaca(ctx context.Context, userID int, koperasiID *int) (int64, error) {
	return s.repo.MarkSemuaDibaca(ctx, userID, koperasiID)
}

// ----------------------------------------------------------------------------
// Consumer outbox
// ----------------------------------------------------------------------------

// outboxLockWindow — event yang tertahan di status `diproses` lebih lama dari
// ini dianggap ditinggal consumer yang mati dan boleh diklaim ulang.
const outboxLockWindow = 2 * time.Minute

// outboxBackoff mengembalikan jeda sebelum percobaan berikutnya.
// 5s, 10s, 20s, ... dibatasi 30 menit (kontrak: retry dengan backoff).
func outboxBackoff(percobaan int) time.Duration {
	if percobaan < 1 {
		percobaan = 1
	}
	base := 5 * time.Second
	for i := 1; i < percobaan && base < 30*time.Minute; i++ {
		base *= 2
	}
	if base > 30*time.Minute {
		base = 30 * time.Minute
	}
	return base
}

// ProcessOnce mengklaim dan memproses satu event outbox.
// Dikembalikan true bila ada event yang diproses (berhasil maupun gagal).
//
// Kegagalan pengiriman hanya dicatat; event tetap tersimpan dan dijadwalkan
// ulang sehingga mutasi RAT yang sudah commit tidak pernah terpengaruh.
func (s *NotifikasiService) ProcessOnce(ctx context.Context) (bool, error) {
	event, err := s.repo.ClaimOutboxEvent(ctx, time.Now())
	if err != nil {
		return false, err
	}
	if event == nil {
		return false, nil
	}

	if err := s.deliver(ctx, *event); err != nil {
		log.Printf("[OUTBOX] event %d (%s) gagal: %v", event.IDEvent, event.Jenis, err)
		percobaan := event.Percobaan + 1
		if failErr := s.repo.FailOutboxEvent(ctx, event.IDEvent, percobaan,
			err.Error(), time.Now().Add(outboxBackoff(percobaan))); failErr != nil {
			log.Printf("[OUTBOX] catat kegagalan event %d juga gagal: %v", event.IDEvent, failErr)
		}
		return true, nil
	}

	if err := s.repo.CompleteOutboxEvent(ctx, event.IDEvent); err != nil {
		return true, err
	}
	return true, nil
}

// deliver menulis satu notifikasi per penerima. Penerima tanpa akun user
// dilewati (dicatat sebagai skipped) karena notifikasi in-app mustahil
// dikirimkan kepada mereka.
func (s *NotifikasiService) deliver(ctx context.Context, event repositories.OutboxEvent) error {
	recipients, err := s.repo.OutboxRecipients(ctx, event.IDKoperasi)
	if err != nil {
		return err
	}
	if len(recipients) == 0 {
		// Tidak ada penerima berkemampuan in-app: bukan kegagalan teknis.
		log.Printf("[OUTBOX] event %d (%s) koperasi %d tidak punya penerima berakun",
			event.IDEvent, event.Jenis, event.IDKoperasi)
		return nil
	}

	created := 0
	for _, userID := range recipients {
		baru, err := s.repo.InsertNotifikasiDariEvent(ctx, event, userID)
		if err != nil {
			return err
		}
		if baru {
			created++
		}
	}
	log.Printf("[OUTBOX] event %d (%s) terkirim ke %d/%d penerima (baru=%d)",
		event.IDEvent, event.Jenis, created, len(recipients), created)
	return nil
}

// Run menjalankan consumer sampai ctx dibatalkan. Dipanggil sebagai goroutine
// dari main() sehingga pengiriman notifikasi benar-benar berjalan, bukan hanya
// tersimpan di tabel.
func (s *NotifikasiService) Run(ctx context.Context, interval time.Duration) {
	if interval <= 0 {
		interval = 2 * time.Second
	}
	lastReclaim := time.Time{}
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		default:
		}

		// Rebut event yang ditinggal consumer mati (best-effort).
		if time.Since(lastReclaim) > time.Minute {
			if n, err := s.repo.ResetOutboxProses(ctx, time.Now().Add(-outboxLockWindow)); err != nil {
				log.Printf("[OUTBOX] reset event tertahan gagal: %v", err)
			} else if n > 0 {
				log.Printf("[OUTBOX] %d event tertahan dikembalikan ke antrean", n)
			}
			lastReclaim = time.Now()
		}

		processed := 0
		for processed < 50 {
			ok, err := s.ProcessOnce(ctx)
			if err != nil {
				log.Printf("[OUTBOX] proses event gagal: %v", err)
				break
			}
			if !ok {
				break
			}
			processed++
		}

		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
