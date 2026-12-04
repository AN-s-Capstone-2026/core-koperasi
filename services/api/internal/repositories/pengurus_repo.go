package repositories

import (
	"context"
	"errors"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

// PengurusRepository — query untuk dashboard pengurus:
// jabatan pengurus, konfigurasi pendaftaran, verifikasi pendaftaran,
// buku anggota, dropdown, dan peran anggota.
//
// Semua method menerima koperasiID agar isolasi tenant ditegakkan di query,
// bukan di handler (docs/api/06 "Semua path berada di bawah scope koperasi").
type PengurusRepository struct{ db Querier }

func NewPengurusRepository(db *pgxpool.Pool) *PengurusRepository {
	return &PengurusRepository{db: db}
}

func (r *PengurusRepository) WithTx(tx pgx.Tx) *PengurusRepository {
	return &PengurusRepository{db: tx}
}

// ----------------------------------------------------------------------------
// Otorisasi berbasis jabatan struktural
// ----------------------------------------------------------------------------

// HasKoperasiPermission menyatakan user memegang jabatan aktif pada koperasi
// yang memiliki kode permission tertentu (scope koperasi-wide).
//
// Dipakai sebagai gerbang seluruh endpoint ber-scope koperasi di modul pengurus:
// kewenangan diturunkan dari DB (jabatan -> hak_akses_jabatan), bukan dari path
// atau body request.
func (r *PengurusRepository) HasKoperasiPermission(
	ctx context.Context, userID, koperasiID int, permission, today string,
) (bool, error) {
	var allowed bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1
			FROM users u
			JOIN anggota a ON a.id_individu = u.id_individu
			JOIN jabatan_anggota ja ON ja.id_anggota = a.id_anggota
			JOIN struktural st
			  ON st.id_koperasi = a.id_koperasi
			 AND st.id_jabatan = ja.id_jabatan
			 AND st.status = 'Aktif'
			JOIN hak_akses_jabatan haj
			  ON haj.id_koperasi = a.id_koperasi
			 AND haj.id_jabatan = ja.id_jabatan
			 AND haj.kode_permission = $3
			 AND haj.id_unit_kerja IS NULL
			WHERE u.id_user = $1
			  AND a.id_koperasi = $2
			  AND ja.status = 'Aktif'
			  AND ja.periode_mulai <= $4::date
			  AND (ja.periode_selesai IS NULL OR ja.periode_selesai >= $4::date)
		)
	`, userID, koperasiID, permission, today).Scan(&allowed)
	return allowed, err
}

// HasCooperativeRole menyatakan user punya jabatan aktif (apa pun) di koperasi.
func (r *PengurusRepository) HasCooperativeRole(
	ctx context.Context, userID, koperasiID int, today string,
) (bool, error) {
	var allowed bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1
			FROM users u
			JOIN anggota a ON a.id_individu = u.id_individu
			JOIN jabatan_anggota ja ON ja.id_anggota = a.id_anggota
			JOIN struktural st
			  ON st.id_koperasi = a.id_koperasi
			 AND st.id_jabatan = ja.id_jabatan
			 AND st.status = 'Aktif'
			WHERE u.id_user = $1
			  AND a.id_koperasi = $2
			  AND ja.status = 'Aktif'
			  AND ja.periode_mulai <= $3::date
			  AND (ja.periode_selesai IS NULL OR ja.periode_selesai >= $3::date)
		)
	`, userID, koperasiID, today).Scan(&allowed)
	return allowed, err
}

// ----------------------------------------------------------------------------
// GET /me/pengurus
// ----------------------------------------------------------------------------

func (r *PengurusRepository) PositionsForUser(ctx context.Context, userID int) ([]models.PengurusPosition, error) {
	rows, err := r.db.Query(ctx, `
		SELECT a.id_koperasi, ja.id_jabatan, j.nama_jabatan,
		       TO_CHAR(ja.periode_mulai, 'YYYY-MM-DD'),
		       TO_CHAR(ja.periode_selesai, 'YYYY-MM-DD'),
		       ja.status, k.nama_koperasi
		FROM jabatan_anggota ja
		JOIN anggota a ON a.id_anggota = ja.id_anggota
		JOIN users u ON u.id_individu = a.id_individu
		JOIN jabatan j ON j.id_jabatan = ja.id_jabatan
		JOIN koperasi k ON k.id_koperasi = a.id_koperasi
		WHERE u.id_user = $1
		  AND ja.status = 'Aktif'
		  AND CURRENT_DATE BETWEEN ja.periode_mulai
		      AND COALESCE(ja.periode_selesai, '9999-12-31')
		ORDER BY a.id_koperasi, j.tingkat, ja.id_jabatan
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.PengurusPosition, 0)
	for rows.Next() {
		var item models.PengurusPosition
		var mulai, selesai *string
		if err := rows.Scan(
			&item.IDKoperasi, &item.IDJabatan, &item.Jabatan,
			&mulai, &selesai, &item.Status, &item.Koperasi.NamaKoperasi,
		); err != nil {
			return nil, err
		}
		if mulai != nil {
			item.PeriodeMulai = *mulai
		}
		item.PeriodeSelesai = selesai
		out = append(out, item)
	}
	return out, rows.Err()
}

// IsPengurus melaporkan apakah user memegang jabatan aktif non-pengawas
// pada koperasi mana pun.
func (r *PengurusRepository) IsPengurus(ctx context.Context, userID int) (bool, error) {
	var ada bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1
			FROM jabatan_anggota ja
			JOIN anggota a ON a.id_anggota = ja.id_anggota
			JOIN users u ON u.id_individu = a.id_individu
			JOIN jabatan j ON j.id_jabatan = ja.id_jabatan
			WHERE u.id_user = $1
			  AND ja.status = 'Aktif'
			  AND CURRENT_DATE BETWEEN ja.periode_mulai
			      AND COALESCE(ja.periode_selesai, '9999-12-31')
			  AND lower(j.nama_jabatan) NOT LIKE '%pengawas%'
		)
	`, userID).Scan(&ada)
	return ada, err
}

// ----------------------------------------------------------------------------
// Konfigurasi pendaftaran (#4/#5)
// ----------------------------------------------------------------------------

func (r *PengurusRepository) RegistrationConfiguration(ctx context.Context, koperasiID int) (*models.PendaftaranConfiguration, error) {
	result := &models.PendaftaranConfiguration{
		Status:       "Open",
		SyaratBerkas: []models.SyaratBerkas{},
	}

	err := r.db.QueryRow(ctx, `
		SELECT status FROM konfigurasi_pendaftaran WHERE id_koperasi = $1
	`, koperasiID).Scan(&result.Status)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}

	rows, err := r.db.Query(ctx, `
		SELECT id_syarat, nama_berkas, wajib, tipe_file, max_size_kb, urutan
		FROM syarat_berkas_pendaftaran
		WHERE id_koperasi = $1
		ORDER BY urutan, id_syarat
	`, koperasiID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var item models.SyaratBerkas
		var tipe []byte
		if err := rows.Scan(&item.IDSyarat, &item.NamaBerkas, &item.Wajib, &tipe,
			&item.MaxSizeKB, &item.Urutan); err != nil {
			return nil, err
		}
		item.TipeFile = decodeStringArray(tipe)
		result.SyaratBerkas = append(result.SyaratBerkas, item)
	}
	return result, rows.Err()
}

// ReplaceRegistrationConfiguration melakukan full replace dalam satu transaksi
// (docs/api/06 #5): elemen dengan id_syarat di-update, tanpa id di-insert,
// baris yang tidak muncul dihapus, dan urutan dinomori ulang 1..n.
func (r *PengurusRepository) ReplaceRegistrationConfiguration(
	ctx context.Context, koperasiID, userID int, status string, items []models.SyaratBerkas,
) error {
	if _, err := r.db.Exec(ctx, `
		INSERT INTO konfigurasi_pendaftaran (id_koperasi, status, diperbarui_oleh, diperbarui_pada)
		VALUES ($1, $2, $3, NOW())
		ON CONFLICT (id_koperasi) DO UPDATE
		SET status = EXCLUDED.status,
		    diperbarui_oleh = EXCLUDED.diperbarui_oleh,
		    diperbarui_pada = NOW()
	`, koperasiID, status, userID); err != nil {
		return err
	}

	keep := make([]int, 0, len(items))
	for index, item := range items {
		tipe, err := encodeStringArray(item.TipeFile)
		if err != nil {
			return err
		}
		urutan := index + 1
		if item.IDSyarat > 0 {
			tag, err := r.db.Exec(ctx, `
				UPDATE syarat_berkas_pendaftaran
				SET nama_berkas = $3, wajib = $4, tipe_file = $5::jsonb,
				    max_size_kb = $6, urutan = $7, updated_at = NOW()
				WHERE id_syarat = $1 AND id_koperasi = $2
			`, item.IDSyarat, koperasiID, item.NamaBerkas, item.Wajib, string(tipe),
				item.MaxSizeKB, urutan)
			if err != nil {
				return err
			}
			if tag.RowsAffected() == 0 {
				// id_syarat milik tenant lain atau sudah dihapus: perlakukan
				// sebagai baris baru agar data pengguna tidak hilang diam-diam.
				var newID int
				if err := r.db.QueryRow(ctx, `
					INSERT INTO syarat_berkas_pendaftaran
						(id_koperasi, nama_berkas, wajib, tipe_file, max_size_kb, urutan)
					VALUES ($1, $2, $3, $4::jsonb, $5, $6)
					RETURNING id_syarat
				`, koperasiID, item.NamaBerkas, item.Wajib, string(tipe),
					item.MaxSizeKB, urutan).Scan(&newID); err != nil {
					return err
				}
				keep = append(keep, newID)
				continue
			}
			keep = append(keep, item.IDSyarat)
			continue
		}

		var newID int
		if err := r.db.QueryRow(ctx, `
			INSERT INTO syarat_berkas_pendaftaran
				(id_koperasi, nama_berkas, wajib, tipe_file, max_size_kb, urutan)
			VALUES ($1, $2, $3, $4::jsonb, $5, $6)
			RETURNING id_syarat
		`, koperasiID, item.NamaBerkas, item.Wajib, string(tipe),
			item.MaxSizeKB, urutan).Scan(&newID); err != nil {
			return err
		}
		keep = append(keep, newID)
	}

	// Hapus baris yang tidak muncul di body.
	if len(keep) == 0 {
		_, err := r.db.Exec(ctx,
			`DELETE FROM syarat_berkas_pendaftaran WHERE id_koperasi = $1`, koperasiID)
		return err
	}
	placeholders := make([]string, len(keep))
	args := make([]any, 0, len(keep)+1)
	args = append(args, koperasiID)
	for i, id := range keep {
		args = append(args, id)
		placeholders[i] = "$" + strconv.Itoa(i+2)
	}
	_, err := r.db.Exec(ctx, `
		DELETE FROM syarat_berkas_pendaftaran
		WHERE id_koperasi = $1 AND id_syarat NOT IN (`+strings.Join(placeholders, ",")+`)
	`, args...)
	return err
}

// ----------------------------------------------------------------------------
// Verifikasi pendaftaran (#6/#7)
//
// Status internal (Draft/Submitted/In_Review/Approved/Rejected/Revision)
// dipetakan ke status kontrak (Diajukan/Ditinjau/Disetujui/Ditolak).
// ----------------------------------------------------------------------------

func (r *PengurusRepository) ListRegistrations(
	ctx context.Context, koperasiID int, status *string, query *string, limit, offset int,
) ([]models.PendaftaranReviewItem, int, error) {
	where := ` WHERE ja.id_koperasi = $1`
	args := []any{koperasiID}
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	if status != nil {
		internal := registrationInternalStatus(*status)
		if internal != "" {
			where += ` AND p.status = ` + add(internal)
		} else {
			// Status kontrak yang tidak dikenal tidak boleh mengembalikan
			// seluruh data.
			where += ` AND FALSE`
		}
	}
	if query != nil {
		p := add("%" + strings.TrimSpace(*query) + "%")
		where += ` AND (i.nama_depan || ' ' || COALESCE(i.nama_belakang,'') ILIKE ` + p +
			` OR u.email ILIKE ` + p + `)`
	}

	var total int
	if err := r.db.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM pendaftaran_anggota p
		JOIN individu i ON i.id_individu = p.id_individu
		JOIN jenis_anggota ja ON ja.id_jenis_anggota = p.id_jenis_anggota
		LEFT JOIN users u ON u.id_individu = i.id_individu
	`+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	queryArgs := append(append([]any(nil), args...), limit, offset)
	rows, err := r.db.Query(ctx, `
		SELECT p.id_pendaftaran, p.no_pendaftaran,
		       i.nama_depan || ' ' || COALESCE(i.nama_belakang, ''),
		       u.email,
		       TO_CHAR(COALESCE(p.tanggal_submit, p.created_at) AT TIME ZONE 'UTC',
		               'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
		       p.status,
		       p.id_jenis_anggota, ja.nama_jenis,
		       TO_CHAR(p.tanggal_submit AT TIME ZONE 'UTC',
		               'YYYY-MM-DD"T"HH24:MI:SS"Z"')
		FROM pendaftaran_anggota p
		JOIN individu i ON i.id_individu = p.id_individu
		JOIN jenis_anggota ja ON ja.id_jenis_anggota = p.id_jenis_anggota
		LEFT JOIN users u ON u.id_individu = i.id_individu
	`+where+`
		ORDER BY COALESCE(p.tanggal_submit, p.created_at) DESC, p.id_pendaftaran DESC
		LIMIT $`+strconv.Itoa(len(args)+1)+` OFFSET $`+strconv.Itoa(len(args)+2), queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	items := make([]models.PendaftaranReviewItem, 0)
	for rows.Next() {
		var item models.PendaftaranReviewItem
		var ajuan, submit *string
		if err := rows.Scan(&item.IDPendaftaran, &item.NoPendaftaran, &item.NamaPendaftar,
			&item.Email, &ajuan, &item.Status, &item.IDJenisAnggota, &item.NamaJenis,
			&submit); err != nil {
			return nil, 0, err
		}
		item.TanggalAjuan = ajuan
		item.TanggalSubmit = submit
		item.Status = registrationContractStatus(item.Status)
		items = append(items, item)
	}
	return items, total, rows.Err()
}

func (r *PengurusRepository) RegistrationDetail(
	ctx context.Context, koperasiID, idPendaftaran int,
) (*models.PendaftaranReviewDetail, error) {
	var item models.PendaftaranReviewDetail
	var ajuan, verifikasi, tanggalLahir, tanggalSubmit *string
	err := r.db.QueryRow(ctx, `
		SELECT p.id_pendaftaran, p.no_pendaftaran,
		       i.nama_depan || ' ' || COALESCE(i.nama_belakang, ''),
		       u.email, i.nik,
		       (SELECT it.no_telepon FROM individu_telepon it
		        WHERE it.id_individu = i.id_individu ORDER BY it.created_at LIMIT 1),
		       TO_CHAR(COALESCE(p.tanggal_submit, p.created_at) AT TIME ZONE 'UTC',
		               'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
		       p.status, p.catatan_pengurus,
		       TO_CHAR(p.tanggal_verifikasi AT TIME ZONE 'UTC',
		               'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
		       p.id_jenis_anggota, ja.nama_jenis,
		       i.tempat_lahir, TO_CHAR(i.tanggal_lahir, 'YYYY-MM-DD'),
		       i.jenis_kelamin, i.kota, i.kecamatan, i.desa, i.rt_rw,
		       TO_CHAR(p.tanggal_submit AT TIME ZONE 'UTC',
		               'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
		       p.diverifikasi_oleh
		FROM pendaftaran_anggota p
		JOIN individu i ON i.id_individu = p.id_individu
		JOIN jenis_anggota ja ON ja.id_jenis_anggota = p.id_jenis_anggota
		LEFT JOIN users u ON u.id_individu = i.id_individu
		WHERE p.id_pendaftaran = $1 AND ja.id_koperasi = $2
	`, idPendaftaran, koperasiID).Scan(
		&item.IDPendaftaran, &item.NoPendaftaran, &item.NamaPendaftar, &item.Email,
		&item.NIK, &item.NoTelepon, &ajuan, &item.Status, &item.Catatan, &verifikasi,
		&item.IDJenisAnggota, &item.NamaJenis,
		&item.TempatLahir, &tanggalLahir, &item.JenisKelamin,
		&item.Kota, &item.Kecamatan, &item.Desa, &item.RTRW,
		&tanggalSubmit, &item.DiverifikasiOleh,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	item.TanggalAjuan = ajuan
	item.TanggalVerifikasi = verifikasi
	item.TanggalLahir = tanggalLahir
	item.TanggalSubmit = tanggalSubmit
	item.CatatanPengurus = item.Catatan
	item.Status = registrationContractStatus(item.Status)

	item.Berkas, err = r.registrationFiles(ctx, idPendaftaran)
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// RegistrationDocuments memuat dokumen mentah formulir (termasuk
// status verifikasi dan path objek) untuk layar verifikasi berkas.
func (r *PengurusRepository) RegistrationDocuments(
	ctx context.Context, idPendaftaran int,
) ([]models.PendaftaranDokumen, error) {
	rows, err := r.db.Query(ctx, `
		SELECT d.id_dokumen, d.jenis, d.nama_file, d.ukuran_byte, d.mime_type,
		       d.status, d.path_minio
		FROM dokumen d
		WHERE d.id_pendaftaran = $1 AND d.status_aktif = TRUE
		ORDER BY d.created_at, d.id_dokumen
	`, idPendaftaran)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.PendaftaranDokumen, 0)
	for rows.Next() {
		var item models.PendaftaranDokumen
		if err := rows.Scan(&item.IDDokumen, &item.Jenis, &item.NamaFile,
			&item.UkuranByte, &item.MIMEType, &item.Status, &item.PathMinIO); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *PengurusRepository) registrationFiles(
	ctx context.Context, idPendaftaran int,
) ([]models.PendaftaranReviewBerkas, error) {
	rows, err := r.db.Query(ctx, `
		SELECT d.id_dokumen, d.id_syarat, s.nama_berkas, d.nama_file, d.ukuran_byte, d.mime_type
		FROM dokumen d
		LEFT JOIN syarat_berkas_pendaftaran s ON s.id_syarat = d.id_syarat
		WHERE d.id_pendaftaran = $1 AND d.status_aktif = TRUE
		ORDER BY d.created_at
	`, idPendaftaran)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.PendaftaranReviewBerkas, 0)
	for rows.Next() {
		var item models.PendaftaranReviewBerkas
		if err := rows.Scan(&item.IDBerkas, &item.IDSyarat, &item.NamaSyarat,
			&item.NamaFile, &item.Ukuran, &item.Mime); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// MoveRegistrationToReview menerapkan transisi Diajukan → Ditinjau.
// Transisi lain ditolak dengan ErrInvalidTransition.
func (r *PengurusRepository) MoveRegistrationToReview(
	ctx context.Context, koperasiID, idPendaftaran, userID int,
) (string, error) {
	var current string
	err := r.db.QueryRow(ctx, `
		SELECT p.status
		FROM pendaftaran_anggota p
		JOIN jenis_anggota ja ON ja.id_jenis_anggota = p.id_jenis_anggota
		WHERE p.id_pendaftaran = $1 AND ja.id_koperasi = $2
	`, idPendaftaran, koperasiID).Scan(&current)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", err
	}
	if current != "Submitted" {
		return registrationContractStatus(current), ErrInvalidTransition
	}

	tag, err := r.db.Exec(ctx, `
		UPDATE pendaftaran_anggota
		SET status = 'In_Review', updated_at = NOW()
		WHERE id_pendaftaran = $1 AND status = 'Submitted'
	`, idPendaftaran)
	if err != nil {
		return "", err
	}
	if tag.RowsAffected() == 0 {
		return registrationContractStatus(current), ErrInvalidTransition
	}
	_ = userID
	return "Ditinjau", nil
}

// ----------------------------------------------------------------------------
// Buku anggota (#12/#13)
// ----------------------------------------------------------------------------

// BukuAnggotaFilters — filter daftar anggota ber-scope koperasi.
type BukuAnggotaFilters struct {
	Query       *string
	Status      *string
	JenisID     *int
	UnitKerjaID *int
	Limit       int
	Offset      int
}

func (r *PengurusRepository) ListMembers(
	ctx context.Context, koperasiID int, f BukuAnggotaFilters,
) ([]models.BukuAnggotaListItem, int, error) {
	where := ` WHERE a.id_koperasi = $1`
	args := []any{koperasiID}
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	if f.Query != nil {
		p := add("%" + strings.TrimSpace(*f.Query) + "%")
		where += ` AND (i.nama_depan || ' ' || COALESCE(i.nama_belakang,'') ILIKE ` + p +
			` OR a.no_anggota ILIKE ` + p + ` OR i.nik ILIKE ` + p + `)`
	}
	if f.Status != nil {
		where += ` AND a.status_keanggotaan = ` + add(*f.Status)
	}
	if f.JenisID != nil {
		where += ` AND a.id_jenis_anggota = ` + add(*f.JenisID)
	}
	if f.UnitKerjaID != nil {
		where += ` AND a.id_unit_kerja = ` + add(*f.UnitKerjaID)
	}

	var total int
	if err := r.db.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM anggota a
		JOIN individu i ON i.id_individu = a.id_individu
	`+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	queryArgs := append(append([]any(nil), args...), f.Limit, f.Offset)
	rows, err := r.db.Query(ctx, `
		SELECT a.id_anggota, a.no_anggota,
		       i.nama_depan || ' ' || COALESCE(i.nama_belakang,''),
		       i.nik, ja.nama_jenis, uk.nama_unit,
		       a.status_keanggotaan,
		       TO_CHAR(a.tanggal_masuk, 'YYYY-MM-DD'),
		       COALESCE((
		           SELECT json_agg(json_build_object(
		                      'id_jabatan', j.id_jabatan,
		                      'nama_jabatan', j.nama_jabatan,
		                      'periode_mulai', TO_CHAR(ja2.periode_mulai, 'YYYY-MM-DD'))
		                  ORDER BY j.tingkat, j.id_jabatan)
		           FROM jabatan_anggota ja2
		           JOIN jabatan j ON j.id_jabatan = ja2.id_jabatan
		           WHERE ja2.id_anggota = a.id_anggota
		             AND ja2.status = 'Aktif'
		             AND ja2.periode_selesai IS NULL
		             AND lower(j.nama_jabatan) NOT LIKE '%pengawas%'
		       ), '[]'::json)
		FROM anggota a
		JOIN individu i ON i.id_individu = a.id_individu
		JOIN jenis_anggota ja ON ja.id_jenis_anggota = a.id_jenis_anggota
		LEFT JOIN unit_kerja uk ON uk.id_unit_kerja = a.id_unit_kerja
	`+where+`
		ORDER BY a.created_at DESC, a.id_anggota DESC
		LIMIT $`+strconv.Itoa(len(args)+1)+` OFFSET $`+strconv.Itoa(len(args)+2), queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	items := make([]models.BukuAnggotaListItem, 0)
	for rows.Next() {
		var item models.BukuAnggotaListItem
		var jabatanJSON []byte
		if err := rows.Scan(&item.IDAnggota, &item.NoAnggota, &item.Nama, &item.NIK,
			&item.NamaJenis, &item.NamaUnit, &item.StatusKeanggotaan,
			&item.TanggalMasuk, &jabatanJSON); err != nil {
			return nil, 0, err
		}
		item.JabatanAktif = decodeJabatanAktif(jabatanJSON)
		item.StatusPengurus = len(item.JabatanAktif) > 0
		items = append(items, item)
	}
	return items, total, rows.Err()
}

func (r *PengurusRepository) MemberDetail(
	ctx context.Context, koperasiID, idAnggota int,
) (*models.BukuAnggotaDetail, error) {
	var item models.BukuAnggotaDetail
	var tanggalKeluar *string
	err := r.db.QueryRow(ctx, `
		SELECT a.id_anggota, a.id_individu, a.no_anggota,
		       TO_CHAR(a.tanggal_masuk, 'YYYY-MM-DD'),
		       TO_CHAR(a.tanggal_keluar, 'YYYY-MM-DD'),
		       a.status_keanggotaan, a.id_jenis_anggota,
		       ja.nama_jenis, a.id_unit_kerja, uk.nama_unit,
		       i.nama_depan, i.nama_belakang, i.nik, i.tempat_lahir,
		       TO_CHAR(i.tanggal_lahir, 'YYYY-MM-DD'), i.jenis_kelamin, i.status_hidup,
		       i.kota, i.kecamatan, i.desa, i.rt_rw
		FROM anggota a
		JOIN individu i ON i.id_individu = a.id_individu
		JOIN jenis_anggota ja ON ja.id_jenis_anggota = a.id_jenis_anggota
		LEFT JOIN unit_kerja uk ON uk.id_unit_kerja = a.id_unit_kerja
		WHERE a.id_anggota = $1 AND a.id_koperasi = $2
	`, idAnggota, koperasiID).Scan(
		&item.IDAnggota, &item.IDIndividu, &item.NoAnggota, &item.TanggalMasuk,
		&tanggalKeluar, &item.StatusKeanggotaan, &item.IDJenisAnggota,
		&item.NamaJenis, &item.IDUnitKerja, &item.NamaUnit,
		&item.Individu.NamaDepan, &item.Individu.NamaBelakang, &item.Individu.NIK,
		&item.Individu.TempatLahir, &item.Individu.TanggalLahir,
		&item.Individu.JenisKelamin, &item.Individu.StatusHidup,
		&item.Individu.Kota, &item.Individu.Kecamatan, &item.Individu.Desa,
		&item.Individu.RTRW,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	item.TanggalKeluar = tanggalKeluar

	phones, err := r.memberPhones(ctx, item.IDIndividu)
	if err != nil {
		return nil, err
	}
	item.Individu.NoTelepon = phones

	item.Jabatan, err = r.memberPositions(ctx, idAnggota)
	if err != nil {
		return nil, err
	}
	item.Berkas, err = r.memberFiles(ctx, idAnggota)
	if err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *PengurusRepository) memberPhones(ctx context.Context, idIndividu int) ([]string, error) {
	rows, err := r.db.Query(ctx, `
		SELECT no_telepon FROM individu_telepon
		WHERE id_individu = $1 ORDER BY created_at LIMIT 10
	`, idIndividu)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0)
	for rows.Next() {
		var phone string
		if err := rows.Scan(&phone); err != nil {
			return nil, err
		}
		out = append(out, phone)
	}
	return out, rows.Err()
}

func (r *PengurusRepository) memberPositions(
	ctx context.Context, idAnggota int,
) ([]models.BukuAnggotaJabatan, error) {
	rows, err := r.db.Query(ctx, `
		SELECT ja.id_jabatan, j.nama_jabatan,
		       TO_CHAR(ja.periode_mulai, 'YYYY-MM-DD'),
		       TO_CHAR(ja.periode_selesai, 'YYYY-MM-DD'),
		       ja.no_sk, TO_CHAR(ja.tanggal_sk, 'YYYY-MM-DD'), ja.status
		FROM jabatan_anggota ja
		JOIN jabatan j ON j.id_jabatan = ja.id_jabatan
		WHERE ja.id_anggota = $1
		ORDER BY ja.periode_mulai DESC, ja.id_jabatan
	`, idAnggota)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.BukuAnggotaJabatan, 0)
	for rows.Next() {
		var item models.BukuAnggotaJabatan
		if err := rows.Scan(&item.IDJabatan, &item.NamaJabatan, &item.PeriodeMulai,
			&item.PeriodeSelesai, &item.NoSK, &item.TanggalSK, &item.Status); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *PengurusRepository) memberFiles(
	ctx context.Context, idAnggota int,
) ([]models.BukuAnggotaBerkas, error) {
	rows, err := r.db.Query(ctx, `
		SELECT d.id_dokumen, s.nama_berkas, d.nama_file, d.ukuran_byte, d.mime_type
		FROM dokumen d
		JOIN pendaftaran_anggota p ON p.id_pendaftaran = d.id_pendaftaran
		LEFT JOIN syarat_berkas_pendaftaran s ON s.id_syarat = d.id_syarat
		WHERE p.id_anggota = $1 AND d.status_aktif = TRUE
		ORDER BY d.created_at DESC
	`, idAnggota)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.BukuAnggotaBerkas, 0)
	for rows.Next() {
		var item models.BukuAnggotaBerkas
		if err := rows.Scan(&item.IDBerkas, &item.NamaSyarat, &item.NamaFile,
			&item.Ukuran, &item.Mime); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// ----------------------------------------------------------------------------
// Dropdown (#15/#16/#17)
// ----------------------------------------------------------------------------

func (r *PengurusRepository) JenisAnggotaOptions(
	ctx context.Context, koperasiID int,
) ([]models.JenisAnggotaOption, error) {
	rows, err := r.db.Query(ctx, `
		SELECT id_jenis_anggota, nama_jenis
		FROM jenis_anggota
		WHERE id_koperasi = $1 AND status = 'Aktif'
		ORDER BY urutan, id_jenis_anggota
	`, koperasiID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.JenisAnggotaOption, 0)
	for rows.Next() {
		var item models.JenisAnggotaOption
		if err := rows.Scan(&item.IDJenisAnggota, &item.NamaJenis); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *PengurusRepository) UnitKerjaOptions(
	ctx context.Context, koperasiID int,
) ([]models.UnitKerjaOption, error) {
	rows, err := r.db.Query(ctx, `
		SELECT id_unit_kerja, nama_unit
		FROM unit_kerja
		WHERE id_koperasi = $1 AND status = 'Aktif'
		ORDER BY nama_unit
	`, koperasiID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.UnitKerjaOption, 0)
	for rows.Next() {
		var item models.UnitKerjaOption
		if err := rows.Scan(&item.IDUnitKerja, &item.NamaUnit); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *PengurusRepository) JabatanOptions(
	ctx context.Context, koperasiID int,
) ([]models.JabatanOption, error) {
	rows, err := r.db.Query(ctx, `
		SELECT j.id_jabatan, j.nama_jabatan, j.tingkat
		FROM struktural s
		JOIN jabatan j ON j.id_jabatan = s.id_jabatan
		WHERE s.id_koperasi = $1 AND s.status = 'Aktif'
		ORDER BY s.urutan NULLS LAST, j.tingkat, j.id_jabatan
	`, koperasiID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.JabatanOption, 0)
	for rows.Next() {
		var item models.JabatanOption
		if err := rows.Scan(&item.IDJabatan, &item.NamaJabatan, &item.Tingkat); err != nil {
			return nil, err
		}
		item.Kategori = jabatanKategori(item.NamaJabatan)
		out = append(out, item)
	}
	return out, rows.Err()
}

// ----------------------------------------------------------------------------
// Peran anggota (#20/#21)
// ----------------------------------------------------------------------------

func (r *PengurusRepository) PeranOptions(
	ctx context.Context, koperasiID int,
) ([]models.PeranOption, error) {
	rows, err := r.db.Query(ctx, `
		SELECT id_peran, nama_peran, urutan
		FROM peran
		WHERE status = 'Aktif' AND (id_koperasi IS NULL OR id_koperasi = $1)
		ORDER BY urutan, id_peran
	`, koperasiID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.PeranOption, 0)
	for rows.Next() {
		var item models.PeranOption
		var id int
		if err := rows.Scan(&id, &item.NamaPeran, &item.Urutan); err != nil {
			return nil, err
		}
		item.IDPeran = &id
		out = append(out, item)
	}
	// Doc #20: selalu menyertakan "Tanpa Peran" (id_peran null) di akhir.
	out = append(out, models.PeranOption{IDPeran: nil, NamaPeran: "Tanpa Peran", Urutan: 0})
	return out, rows.Err()
}

// PeranExists memvalidasi id_peran berasal dari katalog koperasi/global.
func (r *PengurusRepository) PeranExists(ctx context.Context, koperasiID, idPeran int) (string, error) {
	var nama string
	err := r.db.QueryRow(ctx, `
		SELECT nama_peran FROM peran
		WHERE id_peran = $1 AND status = 'Aktif'
		  AND (id_koperasi IS NULL OR id_koperasi = $2)
	`, idPeran, koperasiID).Scan(&nama)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	return nama, err
}

// MemberRoleState — status anggota dan peran aktif saat ini.
type MemberRoleState struct {
	IDAnggota      int
	Status         string
	IDPeran        *int
	NamaPeran      *string
	PeriodeMulai   *string
	PeriodeSelesai *string
	StatusPeran    *string
	NoSK           *string
	TanggalSK      *string
}

func (r *PengurusRepository) MemberRoleState(
	ctx context.Context, koperasiID, idAnggota int,
) (*MemberRoleState, error) {
	var state MemberRoleState
	err := r.db.QueryRow(ctx, `
		SELECT a.id_anggota, a.status_keanggotaan, a.id_peran, p.nama_peran,
		       TO_CHAR(rp.periode_mulai, 'YYYY-MM-DD'),
		       TO_CHAR(rp.periode_selesai, 'YYYY-MM-DD'),
		       rp.status, rp.no_sk, TO_CHAR(rp.tanggal_sk, 'YYYY-MM-DD')
		FROM anggota a
		LEFT JOIN peran p ON p.id_peran = a.id_peran
		LEFT JOIN LATERAL (
		    SELECT * FROM riwayat_peran_anggota r
		    WHERE r.id_anggota = a.id_anggota AND r.status = 'Aktif'
		    ORDER BY r.periode_mulai DESC, r.id_riwayat_peran DESC
		    LIMIT 1
		) rp ON TRUE
		WHERE a.id_anggota = $1 AND a.id_koperasi = $2
	`, idAnggota, koperasiID).Scan(
		&state.IDAnggota, &state.Status, &state.IDPeran, &state.NamaPeran,
		&state.PeriodeMulai, &state.PeriodeSelesai, &state.StatusPeran,
		&state.NoSK, &state.TanggalSK,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &state, nil
}

func (r *PengurusRepository) MemberRoleHistory(
	ctx context.Context, idAnggota int,
) ([]models.BukuAnggotaRiwayatPeran, error) {
	rows, err := r.db.Query(ctx, `
		SELECT r.id_riwayat_peran, r.id_peran, p.nama_peran,
		       TO_CHAR(r.periode_mulai, 'YYYY-MM-DD'),
		       TO_CHAR(r.periode_selesai, 'YYYY-MM-DD'),
		       r.no_sk, TO_CHAR(r.tanggal_sk, 'YYYY-MM-DD'), r.status
		FROM riwayat_peran_anggota r
		LEFT JOIN peran p ON p.id_peran = r.id_peran
		WHERE r.id_anggota = $1
		ORDER BY r.periode_mulai DESC, r.id_riwayat_peran DESC
	`, idAnggota)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.BukuAnggotaRiwayatPeran, 0)
	for rows.Next() {
		var item models.BukuAnggotaRiwayatPeran
		if err := rows.Scan(&item.IDRiwayatPeran, &item.IDPeran, &item.NamaPeran,
			&item.PeriodeMulai, &item.PeriodeSelesai, &item.NoSK,
			&item.TanggalSK, &item.Status); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// CloseActiveRoles menutup peran aktif pada tanggal tertentu.
func (r *PengurusRepository) CloseActiveRoles(ctx context.Context, idAnggota int, tanggal string) error {
	_, err := r.db.Exec(ctx, `
		UPDATE riwayat_peran_anggota
		SET periode_selesai = $2::date, status = 'Selesai'
		WHERE id_anggota = $1 AND status = 'Aktif' AND periode_selesai IS NULL
	`, idAnggota, tanggal)
	return err
}

// ClearMemberRole melepas cache peran aktif pada baris anggota.
func (r *PengurusRepository) ClearMemberRole(ctx context.Context, idAnggota int) error {
	_, err := r.db.Exec(ctx,
		`UPDATE anggota SET id_peran = NULL, updated_at = NOW() WHERE id_anggota = $1`, idAnggota)
	return err
}

// MemberPositionInKoperasi memvalidasi satu periode jabatan milik anggota pada
// koperasi tertentu (dipakai sebelum update #19).
func (r *PengurusRepository) MemberPositionInKoperasi(
	ctx context.Context, koperasiID, idAnggota, idJabatan int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM jabatan_anggota ja
			JOIN anggota a ON a.id_anggota = ja.id_anggota
			WHERE ja.id_anggota = $1 AND ja.id_jabatan = $2 AND a.id_koperasi = $3
		)
	`, idAnggota, idJabatan, koperasiID).Scan(&exists)
	return exists, err
}

// RecordRoleHistory mencatat peran baru (atau pelepasan peran bila idPeran nil).
func (r *PengurusRepository) RecordRoleHistory(
	ctx context.Context, idAnggota int, idPeran *int, namaPeran string, periodeMulai string,
	noSK, tanggalSK, catatan *string, userID int,
) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO riwayat_peran_anggota
			(id_anggota, id_peran, periode_mulai, no_sk, tanggal_sk, catatan, status, ditetapkan_oleh)
		VALUES ($1, $2, $3::date, $4, $5::date, $6, 'Aktif', $7)
	`, idAnggota, idPeran, periodeMulai, noSK, tanggalSK, catatan, userID)
	if err != nil {
		return err
	}
	// Anggota.id_peran adalah cache peran aktif (maksimal satu).
	_, err = r.db.Exec(ctx, `
		UPDATE anggota SET id_peran = $2, updated_at = NOW() WHERE id_anggota = $1
	`, idAnggota, idPeran)
	return err
}

// CloseActivePositions mengakhiri seluruh jabatan aktif anggota pada tanggal
// tertentu dan mengembalikan jabatan yang diakhiri.
func (r *PengurusRepository) CloseActivePositions(
	ctx context.Context, idAnggota int, tanggal string,
) ([]models.JabatanDiakhiri, error) {
	rows, err := r.db.Query(ctx, `
		UPDATE jabatan_anggota ja
		SET periode_selesai = $2::date, status = 'Selesai', updated_at = NOW()
		WHERE ja.id_anggota = $1
		  AND ja.status = 'Aktif'
		  AND ja.periode_selesai IS NULL
		RETURNING ja.id_jabatan,
		          (SELECT j.nama_jabatan FROM jabatan j WHERE j.id_jabatan = ja.id_jabatan),
		          ja.periode_selesai
	`, idAnggota, tanggal)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.JabatanDiakhiri, 0)
	for rows.Next() {
		var item models.JabatanDiakhiri
		if err := rows.Scan(&item.IDJabatan, &item.NamaJabatan, &item.PeriodeSelesai); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// ----------------------------------------------------------------------------
// Jabatan anggota (#18/#19)
// ----------------------------------------------------------------------------

// JabatanInKoperasi memvalidasi jabatan aktif pada struktur koperasi.
func (r *PengurusRepository) JabatanInKoperasi(ctx context.Context, koperasiID, idJabatan int) error {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM struktural
			WHERE id_koperasi = $1 AND id_jabatan = $2 AND status = 'Aktif'
		)
	`, koperasiID, idJabatan).Scan(&exists)
	if err != nil {
		return err
	}
	if !exists {
		return ErrNotFound
	}
	return nil
}

func (r *PengurusRepository) ActivePositionExists(
	ctx context.Context, idAnggota, idJabatan int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM jabatan_anggota
			WHERE id_anggota = $1 AND id_jabatan = $2
			  AND status = 'Aktif' AND periode_selesai IS NULL
		)
	`, idAnggota, idJabatan).Scan(&exists)
	return exists, err
}

func (r *PengurusRepository) InsertPosition(
	ctx context.Context, idAnggota, idJabatan int, periodeMulai, periodeSelesai, noSK, tanggalSK string,
) error {
	// jabatan_anggota ber-PK (id_anggota, id_jabatan): satu periode per jabatan
	// (docs/api/06 #19). Menambah jabatan yang pernah ditutup berarti
	// mengoreksi/membuka ulang baris yang sama, bukan membuat baris kedua.
	_, err := r.db.Exec(ctx, `
		INSERT INTO jabatan_anggota
			(id_anggota, id_jabatan, periode_mulai, periode_selesai, no_sk, tanggal_sk, status)
		VALUES ($1, $2, $3::date, $4::date, $5, $6::date, $7)
		ON CONFLICT (id_anggota, id_jabatan) DO UPDATE SET
			periode_mulai = EXCLUDED.periode_mulai,
			periode_selesai = EXCLUDED.periode_selesai,
			no_sk = EXCLUDED.no_sk,
			tanggal_sk = EXCLUDED.tanggal_sk,
			status = EXCLUDED.status,
			updated_at = NOW()
	`, idAnggota, idJabatan, periodeMulai, nullIfEmpty(periodeSelesai), noSK, tanggalSK,
		positionStatus(periodeSelesai))
	return err
}

// UpdatePosition — partial update satu periode jabatan.
func (r *PengurusRepository) UpdatePosition(
	ctx context.Context, idAnggota, idJabatan int,
	periodeMulai, periodeSelesai, noSK, tanggalSK, status *string,
) error {
	var currentMulai string
	var currentSelesai, currentStatus *string
	var currentNoSK string
	var currentTanggalSK string
	err := r.db.QueryRow(ctx, `
		SELECT TO_CHAR(periode_mulai, 'YYYY-MM-DD'),
		       TO_CHAR(periode_selesai, 'YYYY-MM-DD'),
		       no_sk, TO_CHAR(tanggal_sk, 'YYYY-MM-DD'), status
		FROM jabatan_anggota WHERE id_anggota = $1 AND id_jabatan = $2
	`, idAnggota, idJabatan).Scan(&currentMulai, &currentSelesai, &currentNoSK,
		&currentTanggalSK, &currentStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}

	mulai := currentMulai
	if periodeMulai != nil {
		mulai = *periodeMulai
	}
	selesai := currentSelesai
	if periodeSelesai != nil {
		selesai = nullIfEmptyPtr(periodeSelesai)
	}
	noSKValue := currentNoSK
	if noSK != nil {
		noSKValue = *noSK
	}
	tanggalSKValue := currentTanggalSK
	if tanggalSK != nil {
		tanggalSKValue = *tanggalSK
	}
	statusValue := ""
	if currentStatus != nil {
		statusValue = *currentStatus
	}
	if status != nil {
		statusValue = *status
	} else if periodeSelesai != nil {
		// Mengisi periode_selesai tanpa status → status menjadi Selesai.
		if selesai == nil {
			statusValue = "Aktif"
		} else {
			statusValue = "Selesai"
		}
	}

	_, err = r.db.Exec(ctx, `
		UPDATE jabatan_anggota
		SET periode_mulai = $3::date, periode_selesai = $4::date, no_sk = $5,
		    tanggal_sk = $6::date, status = $7, updated_at = NOW()
		WHERE id_anggota = $1 AND id_jabatan = $2
	`, idAnggota, idJabatan, mulai, selesai, noSKValue, tanggalSKValue, statusValue)
	return err
}

// ----------------------------------------------------------------------------
// Helper pemetaan status & kategorisasi
// ----------------------------------------------------------------------------

func registrationContractStatus(internal string) string {
	switch internal {
	case "Submitted":
		return "Diajukan"
	case "In_Review", "Revision":
		return "Ditinjau"
	case "Approved":
		return "Disetujui"
	case "Rejected":
		return "Ditolak"
	default:
		return internal
	}
}

func registrationInternalStatus(contract string) string {
	switch contract {
	case "Diajukan":
		return "Submitted"
	case "Ditinjau":
		return "In_Review"
	case "Disetujui":
		return "Approved"
	case "Ditolak":
		return "Rejected"
	default:
		return ""
	}
}

func jabatanKategori(nama string) string {
	if strings.Contains(strings.ToLower(nama), "pengawas") {
		return "Pengawas"
	}
	return "Pengurus"
}

func positionStatus(periodeSelesai string) string {
	if periodeSelesai == "" {
		return "Aktif"
	}
	return "Selesai"
}

func nullIfEmpty(v string) *string {
	if strings.TrimSpace(v) == "" {
		return nil
	}
	return &v
}

func nullIfEmptyPtr(v *string) *string {
	if v == nil || strings.TrimSpace(*v) == "" {
		return nil
	}
	return v
}
