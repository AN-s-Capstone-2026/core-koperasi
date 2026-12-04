package repositories

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

// RatRepository — query modul RAT (docs/api/12-rat-endpoints.md).
//
// Semua method menerima idKoperasi agar isolasi tenant ditegakkan di level
// query: RAT milik koperasi lain diperlakukan sebagai tidak ada (404).
type RatRepository struct{ db Querier }

func NewRatRepository(db *pgxpool.Pool) *RatRepository {
	return &RatRepository{db: db}
}

func (r *RatRepository) WithTx(tx pgx.Tx) *RatRepository {
	return &RatRepository{db: tx}
}

// Ekspresi SQL berulang supaya format tanggal/waktu/timestamp seragam dan
// tidak bergantung pada TimeZone sesi koneksi.
const (
	ratTimestampJakarta = `TO_CHAR(%s AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00'`
	ratNamaUser         = `COALESCE(
		NULLIF(TRIM(COALESCE(ind.nama_depan, '') || ' ' || COALESCE(ind.nama_belakang, '')), ''),
		usr.username, 'Sistem')`
)

// ----------------------------------------------------------------------------
// Daftar & detail
// ----------------------------------------------------------------------------

// RatListFilters — filter R1.
type RatListFilters struct {
	Tahun  *int
	Status *string
	Limit  int
	Offset int
}

// ListRAT mengembalikan daftar RAT satu koperasi beserta total baris.
func (r *RatRepository) ListRAT(
	ctx context.Context, koperasiID int, f RatListFilters,
) ([]models.RatListItem, int, error) {
	var total int
	if err := r.db.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM rat
		WHERE id_koperasi = $1
		  AND ($2::smallint IS NULL OR tahun_buku = $2::smallint)
		  AND ($3::text IS NULL OR status = $3::text)
	`, koperasiID, f.Tahun, f.Status).Scan(&total); err != nil {
		return nil, 0, err
	}

	rows, err := r.db.Query(ctx, `
		SELECT
			r.id_rat, r.id_koperasi, r.tahun_buku,
			TO_CHAR(r.tanggal, 'YYYY-MM-DD'),
			TO_CHAR(r.waktu_mulai, 'HH24:MI'),
			r.mode, r.lokasi, r.tautan,
			COALESCE(r.agenda, '[]'::jsonb)::text,
			r.status,
			TO_CHAR(r.batas_upload_dokumen AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00',
			COALESCE(NULLIF(TRIM(COALESCE(buat.nama_depan, '') || ' ' || COALESCE(buat.nama_belakang, '')), ''),
				buat_user.username, 'Sistem'),
			TO_CHAR(r.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00',
			TO_CHAR(r.diperbarui_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00',
			COALESCE((
				SELECT json_agg(d) FROM (
					SELECT DISTINCT ON (dx.jenis)
						dx.id_dokumen, dx.jenis, dx.nama_file_asli, dx.mime, dx.ukuran,
						dx.versi, dx.status_scan,
						COALESCE(NULLIF(TRIM(COALESCE(ix.nama_depan, '') || ' ' || COALESCE(ix.nama_belakang, '')), ''),
							ux.username, 'Sistem') AS diunggah_oleh,
						dx.peran_pengunggah,
						TO_CHAR(dx.diunggah_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00' AS diunggah_pada
					FROM dokumen_rat dx
					LEFT JOIN users ux ON ux.id_user = dx.diunggah_oleh
					LEFT JOIN individu ix ON ix.id_individu = ux.id_individu
					WHERE dx.id_rat = r.id_rat
					ORDER BY dx.jenis, dx.versi DESC
				) d
			), '[]'::jsonb)
		FROM rat r
		LEFT JOIN users buat_user ON buat_user.id_user = r.dibuat_oleh
		LEFT JOIN individu buat ON buat.id_individu = buat_user.id_individu
		WHERE r.id_koperasi = $1
		  AND ($2::smallint IS NULL OR r.tahun_buku = $2::smallint)
		  AND ($3::text IS NULL OR r.status = $3::text)
		ORDER BY r.tahun_buku DESC, r.tanggal DESC, r.id_rat DESC
		LIMIT $4 OFFSET $5
	`, koperasiID, f.Tahun, f.Status, f.Limit, f.Offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	items := make([]models.RatListItem, 0, f.Limit)
	for rows.Next() {
		var item models.RatListItem
		var agenda, dokumen []byte
		if err := rows.Scan(
			&item.IDRat, &item.IDKoperasi, &item.TahunBuku, &item.Tanggal, &item.WaktuMulai,
			&item.Mode, &item.Lokasi, &item.Tautan, &agenda, &item.Status,
			&item.BatasUploadDokumen, &item.DibuatOleh, &item.DibuatPada, &item.DiperbaruiPada,
			&dokumen,
		); err != nil {
			return nil, 0, err
		}
		item.Agenda = decodeStringArray(agenda)
		item.Dokumen = decodeJSONArray[models.RatDokumen](dokumen)
		items = append(items, item)
	}
	return items, total, rows.Err()
}

// RatHeader — bagian RAT yang dipakai bersama oleh detail dan operasi mutasi.
type RatHeader struct {
	IDRat              int
	IDKoperasi         int
	TahunBuku          int
	Tanggal            string
	WaktuMulai         string
	Mode               string
	Lokasi             *string
	Tautan             *string
	Agenda             []string
	Status             string
	BatasUploadDokumen string
	DibuatOleh         string
	DibuatPada         string
	DiperbaruiPada     string
}

const RatHeaderColumns = `
	r.id_rat, r.id_koperasi, r.tahun_buku,
	TO_CHAR(r.tanggal, 'YYYY-MM-DD'),
	TO_CHAR(r.waktu_mulai, 'HH24:MI'),
	r.mode, r.lokasi, r.tautan,
	COALESCE(r.agenda, '[]'::jsonb)::text,
	r.status,
	TO_CHAR(r.batas_upload_dokumen AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00',
	` + `COALESCE(NULLIF(TRIM(COALESCE(buat.nama_depan, '') || ' ' || COALESCE(buat.nama_belakang, '')), ''), buat_user.username, 'Sistem'),
	TO_CHAR(r.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00',
	TO_CHAR(r.diperbarui_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00'`

const RatHeaderJoins = `
	FROM rat r
	LEFT JOIN users buat_user ON buat_user.id_user = r.dibuat_oleh
	LEFT JOIN individu buat ON buat.id_individu = buat_user.id_individu`

func scanRatHeader(row pgx.Row) (*RatHeader, []byte, error) {
	var h RatHeader
	var agenda []byte
	err := row.Scan(
		&h.IDRat, &h.IDKoperasi, &h.TahunBuku, &h.Tanggal, &h.WaktuMulai,
		&h.Mode, &h.Lokasi, &h.Tautan, &agenda, &h.Status,
		&h.BatasUploadDokumen, &h.DibuatOleh, &h.DibuatPada, &h.DiperbaruiPada,
	)
	if err != nil {
		return nil, nil, err
	}
	h.Agenda = decodeStringArray(agenda)
	return &h, agenda, nil
}

// GetRATHeader membaca header RAT dalam tenant (tanpa dokumen/riwayat).
func (r *RatRepository) GetRATHeader(
	ctx context.Context, koperasiID, idRat int,
) (*RatHeader, error) {
	row := r.db.QueryRow(ctx,
		`SELECT `+RatHeaderColumns+RatHeaderJoins+`
		WHERE r.id_koperasi = $1 AND r.id_rat = $2`,
		koperasiID, idRat)
	h, _, err := scanRatHeader(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return h, nil
}

// GetRAT membaca RAT lengkap: dokumen versi terbaru per jenis (atau seluruh
// versi bila latestOnly=false) dan riwayat perubahan.
func (r *RatRepository) GetRAT(
	ctx context.Context, koperasiID, idRat int, latestOnly bool,
) (*models.Rat, error) {
	header, err := r.GetRATHeader(ctx, koperasiID, idRat)
	if err != nil {
		return nil, err
	}
	dokumen, err := r.DokumenList(ctx, idRat, nil, latestOnly)
	if err != nil {
		return nil, err
	}
	riwayat, err := r.RiwayatList(ctx, idRat)
	if err != nil {
		return nil, err
	}
	return &models.Rat{
		IDRat:              header.IDRat,
		IDKoperasi:         header.IDKoperasi,
		TahunBuku:          header.TahunBuku,
		Tanggal:            header.Tanggal,
		WaktuMulai:         header.WaktuMulai,
		Mode:               header.Mode,
		Lokasi:             header.Lokasi,
		Tautan:             header.Tautan,
		Agenda:             header.Agenda,
		Status:             header.Status,
		BatasUploadDokumen: header.BatasUploadDokumen,
		DibuatOleh:         header.DibuatOleh,
		DibuatPada:         header.DibuatPada,
		DiperbaruiPada:     header.DiperbaruiPada,
		Dokumen:            dokumen,
		Riwayat:            riwayat,
	}, nil
}

// DokumenList membaca dokumen RAT. jenis nil berarti semua jenis. Bila
// latestOnly, hanya versi tertinggi per jenis yang dikembalikan.
func (r *RatRepository) DokumenList(
	ctx context.Context, idRat int, jenis *string, latestOnly bool,
) ([]models.RatDokumen, error) {
	query := `
		SELECT
			dx.id_dokumen, dx.jenis, dx.nama_file_asli, dx.mime, dx.ukuran,
			dx.versi, dx.status_scan,
			COALESCE(NULLIF(TRIM(COALESCE(ix.nama_depan, '') || ' ' || COALESCE(ix.nama_belakang, '')), ''),
				ux.username, 'Sistem'),
			dx.peran_pengunggah,
			TO_CHAR(dx.diunggah_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00'
		FROM dokumen_rat dx
		LEFT JOIN users ux ON ux.id_user = dx.diunggah_oleh
		LEFT JOIN individu ix ON ix.id_individu = ux.id_individu
		WHERE dx.id_rat = $1
		  AND ($2::text IS NULL OR dx.jenis = $2::text)`
	if latestOnly {
		query = `
		SELECT id_dokumen, jenis, nama_file_asli, mime, ukuran, versi, status_scan,
		       diunggah_oleh, peran_pengunggah, diunggah_pada
		FROM (
			SELECT DISTINCT ON (dx.jenis)
				dx.id_dokumen, dx.jenis, dx.nama_file_asli, dx.mime, dx.ukuran, dx.versi, dx.status_scan,
				COALESCE(NULLIF(TRIM(COALESCE(ix.nama_depan, '') || ' ' || COALESCE(ix.nama_belakang, '')), ''),
					ux.username, 'Sistem') AS diunggah_oleh,
				dx.peran_pengunggah,
				TO_CHAR(dx.diunggah_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00' AS diunggah_pada
			FROM dokumen_rat dx
			LEFT JOIN users ux ON ux.id_user = dx.diunggah_oleh
			LEFT JOIN individu ix ON ix.id_individu = ux.id_individu
			WHERE dx.id_rat = $1
			  AND ($2::text IS NULL OR dx.jenis = $2::text)
			ORDER BY dx.jenis, dx.versi DESC
		) latest
		ORDER BY jenis`
	}
	rows, err := r.db.Query(ctx, query, idRat, jenis)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]models.RatDokumen, 0, 4)
	for rows.Next() {
		var item models.RatDokumen
		if err := rows.Scan(
			&item.IDDokumen, &item.Jenis, &item.NamaFile, &item.MIME, &item.Ukuran,
			&item.Versi, &item.StatusScan, &item.DiunggahOleh, &item.PeranPengunggah,
			&item.DiunggahPada,
		); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

// RiwayatList membaca riwayat perubahan RAT, terbaru lebih dulu.
func (r *RatRepository) RiwayatList(ctx context.Context, idRat int) ([]models.RatRiwayat, error) {
	rows, err := r.db.Query(ctx, `
		SELECT h.id_riwayat, h.jenis, h.pesan,
			COALESCE(NULLIF(TRIM(COALESCE(i.nama_depan, '') || ' ' || COALESCE(i.nama_belakang, '')), ''),
				u.username, 'Sistem'),
			TO_CHAR(h.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00'
		FROM riwayat_rat h
		LEFT JOIN users u ON u.id_user = h.pelaku
		LEFT JOIN individu i ON i.id_individu = u.id_individu
		WHERE h.id_rat = $1
		ORDER BY h.dibuat_pada DESC, h.id_riwayat DESC
	`, idRat)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]models.RatRiwayat, 0, 8)
	for rows.Next() {
		var item models.RatRiwayat
		if err := rows.Scan(&item.IDRiwayat, &item.Jenis, &item.Pesan, &item.Pelaku, &item.DibuatPada); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}
