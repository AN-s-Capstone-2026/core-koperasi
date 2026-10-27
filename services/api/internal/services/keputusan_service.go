package services

import (
	"context"
	"log"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/repositories"
)

type KeputusanService struct {
	db *pgxpool.Pool
}

func NewKeputusanService(db *pgxpool.Pool) *KeputusanService {
	return &KeputusanService{db: db}
}

type KeputusanInput struct {
	Entitas    string // 'anggota', 'jabatan_anggota', 'pendaftaran_anggota', 'pengelola'
	IDEntitas  int
	Jenis      string // 'angkat', 'copot', 'approve', 'keluarkan', 'ubah_jenis', 'berhentikan'
	Dasar      string // 'bootstrap', 'pengurus', 'rapat'
	IDPengurus *int
	IDRapat    *int // NULL dulu (modul rapat belum ada)
	Status     string // 'sementara', 'ratified', 'rejected'
	Catatan    string
}

const insertKeputusanSQL = `
INSERT INTO keputusan (
    entitas, id_entitas, jenis, dasar,
    id_pengurus, id_rapat, status, catatan
) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`

// Record — best-effort. Untuk aksi yang tidak kritikal.
// Kalau gagal, log ke stderr, operasi utama tetap sukses.
func (s *KeputusanService) Record(ctx context.Context, in KeputusanInput) {
	_, err := s.db.Exec(ctx, insertKeputusanSQL,
		in.Entitas, in.IDEntitas, in.Jenis, in.Dasar,
		in.IDPengurus, in.IDRapat, in.Status, in.Catatan,
	)
	if err != nil {
		log.Printf("[KEPUTUSAN FAIL] %v | entitas=%s id=%d jenis=%s",
			err, in.Entitas, in.IDEntitas, in.Jenis)
	}
}

// RecordTx — WAJIB untuk aksi organisasi kritikal. Caller harus dalam transaksi.
// Kalau return error, caller WAJIB rollback.
//
// Wajib dipakai di:
//   - T-908 (angkat jabatan)
//   - T-910 (copot jabatan)
//   - T-941B (approve pendaftaran)
//   - T-947 (ubah jenis anggota)
//   - T-948 (keluarkan anggota)
//   - T-952 (angkat pengelola)
//   - T-954 (berhentikan pengelola)
func (s *KeputusanService) RecordTx(ctx context.Context, q repositories.Querier, in KeputusanInput) error {
	_, err := q.Exec(ctx, insertKeputusanSQL,
		in.Entitas, in.IDEntitas, in.Jenis, in.Dasar,
		in.IDPengurus, in.IDRapat, in.Status, in.Catatan,
	)
	return err
}

// Ratify — untuk modul rapat nanti (update status jadi 'ratified').
func (s *KeputusanService) Ratify(ctx context.Context, idKeputusan, idRapat int) error {
	_, err := s.db.Exec(ctx,
		`UPDATE keputusan SET status='ratified', id_rapat=$1, updated_at=NOW() WHERE id_keputusan=$2`,
		idRapat, idKeputusan)
	return err
}

// Reject — untuk modul rapat nanti (update status jadi 'rejected').
func (s *KeputusanService) Reject(ctx context.Context, idKeputusan, idRapat int, catatan string) error {
	_, err := s.db.Exec(ctx,
		`UPDATE keputusan SET status='rejected', id_rapat=$1, catatan=$2, updated_at=NOW() WHERE id_keputusan=$3`,
		idRapat, catatan, idKeputusan)
	return err
}
