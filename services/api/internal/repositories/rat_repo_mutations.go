package repositories

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"

	"koperasi-api/internal/models"
)

// Mutasi modul RAT: penjadwalan, perubahan status, versi dokumen, riwayat,
// dan outbox notifikasi. Semua penulisan menerima idKoperasi (kecuali yang
// sudah dipastikan lewat GetRATHeader di dalam transaksi yang sama).

// ----------------------------------------------------------------------------
// Penjadwalan
// ----------------------------------------------------------------------------

// ActiveRATForYear mencari RAT non-Dibatalkan pada tahun buku tertentu.
// Dikembalikan (id, ada, error).
func (r *RatRepository) ActiveRATForYear(
	ctx context.Context, koperasiID, tahunBuku int,
) (int, bool, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		SELECT id_rat FROM rat
		WHERE id_koperasi = $1 AND tahun_buku = $2 AND status <> 'Dibatalkan'
		ORDER BY id_rat DESC
		LIMIT 1
	`, koperasiID, tahunBuku).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, err
	}
	return id, true, nil
}

// LockActiveRATForYear sama dengan ActiveRATForYear tetapi mengunci barisnya
// (dipakai saat lanjut_meski_ada agar pembatalan + pembuatan atomik).
func (r *RatRepository) LockActiveRATForYear(
	ctx context.Context, koperasiID, tahunBuku int,
) (int, bool, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		SELECT id_rat FROM rat
		WHERE id_koperasi = $1 AND tahun_buku = $2 AND status <> 'Dibatalkan'
		ORDER BY id_rat DESC
		LIMIT 1
		FOR UPDATE
	`, koperasiID, tahunBuku).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, err
	}
	return id, true, nil
}

// InsertRAT menyimpan jadwal RAT baru dan mengembalikan id-nya.
func (r *RatRepository) InsertRAT(
	ctx context.Context, koperasiID, dibuatOleh int, in models.RatScheduleInput,
) (int, error) {
	agenda, err := encodeStringArray(in.Agenda)
	if err != nil {
		return 0, err
	}
	// batas_upload_dokumen dikirim sebagai timestamp dengan offset; PostgreSQL
	// menyimpannya sebagai TIMESTAMPTZ sehingga zona waktu tetap benar.
	var id int
	err = r.db.QueryRow(ctx, `
		INSERT INTO rat (
			id_koperasi, tahun_buku, tanggal, waktu_mulai, mode, lokasi, tautan,
			agenda, status, batas_upload_dokumen, dibuat_oleh, dibuat_pada, diperbarui_pada
		) VALUES (
			$1, $2, $3::date, $4::time, $5, $6, $7,
			$8::jsonb, 'Terjadwal', $9::timestamptz, $10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
		)
		RETURNING id_rat
	`, koperasiID, in.TahunBuku, in.Tanggal, in.WaktuMulai, in.Mode, in.Lokasi, in.Tautan,
		string(agenda), in.BatasUploadDokumen, dibuatOleh).Scan(&id)
	return id, err
}

// UpdateRATPatch menerapkan perubahan parsial pada satu RAT.
//
// Parameter yang nil berarti "tidak berubah". lokasi/tautan/agenda memakai
// pointer tambahan (set*), karena nil pada *string berarti tidak dikirim,
// sementara nilai null eksplisit berarti mengosongkan kolom.
func (r *RatRepository) UpdateRATPatch(
	ctx context.Context, koperasiID, idRat int,
	patch models.RatSchedulePatch,
	setLokasi, setTautan, setAgenda bool, pelaku int,
) error {
	agendaJSON := "[]"
	if patch.Agenda != nil {
		encoded, err := encodeStringArray(*patch.Agenda)
		if err != nil {
			return err
		}
		agendaJSON = string(encoded)
	}
	_, err := r.db.Exec(ctx, `
		UPDATE rat SET
			tahun_buku          = COALESCE($3::smallint, tahun_buku),
			tanggal             = COALESCE($4::date, tanggal),
			waktu_mulai         = COALESCE($5::time, waktu_mulai),
			mode                = COALESCE($6::text, mode),
			lokasi              = CASE WHEN $7::boolean THEN $8::text ELSE lokasi END,
			tautan              = CASE WHEN $9::boolean THEN $10::text ELSE tautan END,
			agenda              = CASE WHEN $11::boolean THEN $12::jsonb ELSE agenda END,
			status              = COALESCE($13::text, status),
			batas_upload_dokumen = COALESCE($14::timestamptz, batas_upload_dokumen),
			diperbarui_pada     = CURRENT_TIMESTAMP
		WHERE id_koperasi = $1 AND id_rat = $2
	`, koperasiID, idRat, patch.TahunBuku, patch.Tanggal, patch.WaktuMulai, patch.Mode,
		setLokasi, patch.Lokasi, setTautan, patch.Tautan, setAgenda, agendaJSON,
		patch.Status, patch.BatasUploadDokumen)
	return err
}

// SetRATStatus mengubah status RAT dan memperbarui timestamp perubahan.
func (r *RatRepository) SetRATStatus(ctx context.Context, koperasiID, idRat int, status string) error {
	_, err := r.db.Exec(ctx, `
		UPDATE rat SET status = $3, diperbarui_pada = CURRENT_TIMESTAMP
		WHERE id_koperasi = $1 AND id_rat = $2
	`, koperasiID, idRat, status)
	return err
}

// ----------------------------------------------------------------------------
// Dokumen
// ----------------------------------------------------------------------------

// NextDokumenVersion mengembalikan nomor versi berikutnya untuk satu jenis.
// Dijalankan di dalam transaksi penulisan sehingga versi tidak pernah bentrok
// (UNIQUE(id_rat, jenis, versi) menjadi pengaman terakhir).
func (r *RatRepository) NextDokumenVersion(ctx context.Context, idRat int, jenis string) (int, error) {
	var versi int
	err := r.db.QueryRow(ctx, `
		SELECT COALESCE(MAX(versi), 0) + 1 FROM dokumen_rat
		WHERE id_rat = $1 AND jenis = $2
	`, idRat, jenis).Scan(&versi)
	return versi, err
}

// InsertDokumenRAT menyimpan metadata satu versi dokumen.
func (r *RatRepository) InsertDokumenRAT(
	ctx context.Context, idRat int, jenis string, versi int,
	objectKey, namaFileAsli, mime string,
	ukuran int64, checksum, statusScan string, diunggahOleh int, peran string,
) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		INSERT INTO dokumen_rat (
			id_rat, jenis, versi, object_key, nama_file_asli, mime, ukuran,
			checksum_sha256, status_scan, diunggah_oleh, peran_pengunggah, diunggah_pada
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, CURRENT_TIMESTAMP)
		RETURNING id_dokumen
	`, idRat, jenis, versi, objectKey, namaFileAsli, mime, ukuran, checksum, statusScan,
		diunggahOleh, peran).Scan(&id)
	return id, err
}

// GetDokumenRef membaca metadata dokumen untuk unduhan (R6), dibatasi tenant.
func (r *RatRepository) GetDokumenRef(
	ctx context.Context, koperasiID, idRat, idDokumen int,
) (*models.RatDocumentRef, error) {
	var ref models.RatDocumentRef
	err := r.db.QueryRow(ctx, `
		SELECT d.object_key, d.nama_file_asli, d.mime, d.ukuran
		FROM dokumen_rat d
		JOIN rat r ON r.id_rat = d.id_rat
		WHERE r.id_koperasi = $1 AND d.id_rat = $2 AND d.id_dokumen = $3
	`, koperasiID, idRat, idDokumen).Scan(&ref.ObjectKey, &ref.NamaFileAsli, &ref.MIME, &ref.Ukuran)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &ref, nil
}

// ----------------------------------------------------------------------------
// Riwayat & outbox
// ----------------------------------------------------------------------------

// InsertRiwayat menulis satu baris riwayat RAT.
func (r *RatRepository) InsertRiwayat(
	ctx context.Context, idRat int, jenis, pesan string,
	sebelum, sesudah any, pelaku int,
) error {
	var before, after []byte
	if sebelum != nil {
		encoded, err := jsonMarshal(sebelum)
		if err != nil {
			return err
		}
		before = encoded
	}
	if sesudah != nil {
		encoded, err := jsonMarshal(sesudah)
		if err != nil {
			return err
		}
		after = encoded
	}
	_, err := r.db.Exec(ctx, `
		INSERT INTO riwayat_rat (id_rat, jenis, pesan, data_sebelum, data_sesudah, pelaku)
		VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6)
	`, idRat, jenis, pesan, nullableJSON(before), nullableJSON(after), pelaku)
	return err
}

// InsertOutbox menulis event notifikasi ke outbox. Wajib dipanggil di dalam
// transaksi yang sama dengan mutasi RAT (kontrak §7).
func (r *RatRepository) InsertOutbox(
	ctx context.Context, koperasiID int, jenis, entitas, idEntitas, judul, pesan string,
	tautan *string, payload any,
) error {
	var payloadJSON []byte
	if payload != nil {
		encoded, err := jsonMarshal(payload)
		if err != nil {
			return err
		}
		payloadJSON = encoded
	}
	if len(payloadJSON) == 0 {
		payloadJSON = []byte("{}")
	}
	_, err := r.db.Exec(ctx, `
		INSERT INTO notification_outbox (
			id_koperasi, jenis, entitas, id_entitas, judul, pesan, tautan, payload, status
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, 'pending')
	`, koperasiID, jenis, entitas, idEntitas, judul, pesan, tautan, string(payloadJSON))
	return err
}
