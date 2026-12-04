package repositories

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

// ----------------------------------------------------------------------------
// Mutasi modul pengurus: keputusan pendaftaran, buku anggota, notifikasi.
//
// Semua query menerima koperasiID supaya isolasi tenant ditegakkan di level
// data, bukan hanya di handler.
// ----------------------------------------------------------------------------

// RegistrationLock — snapshot baris pendaftaran yang dikunci untuk keputusan.
type RegistrationLock struct {
	ID             int
	Nomor          string
	Status         string
	IDIndividu     int
	IDJenisAnggota int
	IDAnggota      *int
}

// LockRegistration mengunci satu formulir milik koperasi.
func (r *PengurusRepository) LockRegistration(
	ctx context.Context, koperasiID, idPendaftaran int,
) (*RegistrationLock, error) {
	var item RegistrationLock
	err := r.db.QueryRow(ctx, `
		SELECT p.id_pendaftaran, p.no_pendaftaran, p.status, p.id_individu,
		       p.id_jenis_anggota, p.id_anggota
		FROM pendaftaran_anggota p
		JOIN jenis_anggota ja ON ja.id_jenis_anggota = p.id_jenis_anggota
		WHERE p.id_pendaftaran = $1 AND ja.id_koperasi = $2
		FOR UPDATE OF p
	`, idPendaftaran, koperasiID).Scan(
		&item.ID, &item.Nomor, &item.Status, &item.IDIndividu,
		&item.IDJenisAnggota, &item.IDAnggota,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// SetRegistrationDecision menulis status keputusan beserta catatan & verifikator.
func (r *PengurusRepository) SetRegistrationDecision(
	ctx context.Context, idPendaftaran int, status string, catatan *string, reviewerID int,
) error {
	_, err := r.db.Exec(ctx, `
		UPDATE pendaftaran_anggota
		SET status = $2, catatan_pengurus = $3, diverifikasi_oleh = $4,
		    tanggal_verifikasi = NOW(), updated_at = NOW()
		WHERE id_pendaftaran = $1
	`, idPendaftaran, status, catatan, reviewerID)
	return err
}

// LinkRegistrationMember menautkan formulir ke anggota yang dibuat.
func (r *PengurusRepository) LinkRegistrationMember(
	ctx context.Context, idPendaftaran, idAnggota int,
) error {
	_, err := r.db.Exec(ctx, `
		UPDATE pendaftaran_anggota SET id_anggota = $2, updated_at = NOW()
		WHERE id_pendaftaran = $1
	`, idPendaftaran, idAnggota)
	return err
}

// NextMemberNumber menghasilkan nomor anggota berikutnya (format A-0001).
func (r *PengurusRepository) NextMemberNumber(ctx context.Context, koperasiID int) (string, error) {
	var next int64
	err := r.db.QueryRow(ctx, `
		SELECT COALESCE(MAX(substring(no_anggota FROM 3)::bigint), 0) + 1
		FROM anggota
		WHERE id_koperasi = $1 AND no_anggota ~ '^A-[0-9]+$'
	`, koperasiID).Scan(&next)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("A-%04d", next), nil
}

// CreateMember menyisipkan anggota baru dan mengembalikan id-nya.
func (r *PengurusRepository) CreateMember(
	ctx context.Context, koperasiID, idIndividu, idJenisAnggota int,
	unitID *int, nomor string, tanggalMasuk time.Time,
) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		INSERT INTO anggota (
			id_koperasi, id_individu, id_jenis_anggota, id_unit_kerja,
			no_anggota, tanggal_masuk, status_keanggotaan
		) VALUES ($1, $2, $3, $4, $5, $6, 'Aktif')
		RETURNING id_anggota
	`, koperasiID, idIndividu, idJenisAnggota, unitID, nomor, tanggalMasuk).Scan(&id)
	return id, err
}

// LockKoperasi menserialkan pembuatan nomor anggota per koperasi.
func (r *PengurusRepository) LockKoperasi(ctx context.Context, koperasiID int) error {
	var id int
	return r.db.QueryRow(ctx,
		`SELECT id_koperasi FROM koperasi WHERE id_koperasi = $1 FOR UPDATE`, koperasiID,
	).Scan(&id)
}

// HasMemberForIndividu menandakan individu sudah menjadi anggota koperasi.
func (r *PengurusRepository) HasMemberForIndividu(
	ctx context.Context, koperasiID, idIndividu int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM anggota
			WHERE id_koperasi = $1 AND id_individu = $2
		)
	`, koperasiID, idIndividu).Scan(&exists)
	return exists, err
}

// IndividuExists memvalidasi keberadaan individu.
func (r *PengurusRepository) IndividuExists(ctx context.Context, idIndividu int) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM individu WHERE id_individu = $1)`, idIndividu,
	).Scan(&exists)
	return exists, err
}

// ----------------------------------------------------------------------------
// Notifikasi in-app
// ----------------------------------------------------------------------------

// UserIDForIndividu mengembalikan akun user milik individu (bila ada).
func (r *PengurusRepository) UserIDForIndividu(
	ctx context.Context, idIndividu int,
) (*int, error) {
	var id int
	err := r.db.QueryRow(ctx,
		`SELECT id_user FROM users WHERE id_individu = $1 ORDER BY id_user LIMIT 1`, idIndividu,
	).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &id, nil
}

// InsertNotification menyimpan satu notifikasi in-app untuk user.
func (r *PengurusRepository) InsertNotification(
	ctx context.Context, userID, koperasiID int, jenis, judul, pesan, entitas, idEntitas string,
) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO notifikasi (id_user, id_koperasi, jenis, judul, pesan, entitas, id_entitas)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
	`, userID, koperasiID, jenis, judul, pesan, entitas, idEntitas)
	return err
}

// ----------------------------------------------------------------------------
// Buku anggota: update scoped + validasi
// ----------------------------------------------------------------------------

// MemberUpdateInput — patch data keanggotaan (kolom ANGGOTA saja).
type MemberUpdateInput struct {
	Nomor          *string
	JenisID        *int
	Status         *string
	TanggalMasuk   *time.Time
	TanggalKeluar  *time.Time
	SetTanggalKeluar bool
	UnitID         *int
	SetUnit        bool
}

// MemberSnapshot — state keanggotaan sebelum update.
type MemberSnapshot struct {
	ID           int
	Nomor        string
	Status       string
	TanggalMasuk time.Time
	TanggalKeluar *time.Time
	JenisID      int
	UnitID       *int
	IDIndividu   int
}

// LockMember mengunci baris anggota milik koperasi.
func (r *PengurusRepository) LockMember(
	ctx context.Context, koperasiID, idAnggota int,
) (*MemberSnapshot, error) {
	var item MemberSnapshot
	err := r.db.QueryRow(ctx, `
		SELECT id_anggota, no_anggota, status_keanggotaan,
		       tanggal_masuk, tanggal_keluar, id_jenis_anggota, id_unit_kerja, id_individu
		FROM anggota
		WHERE id_anggota = $1 AND id_koperasi = $2
		FOR UPDATE
	`, idAnggota, koperasiID).Scan(
		&item.ID, &item.Nomor, &item.Status, &item.TanggalMasuk,
		&item.TanggalKeluar, &item.JenisID, &item.UnitID, &item.IDIndividu,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// UpdateMember menulis patch keanggotaan (field nil tidak diubah).
func (r *PengurusRepository) UpdateMember(
	ctx context.Context, idAnggota int, in MemberUpdateInput,
) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE anggota SET
		  no_anggota = COALESCE($2, no_anggota),
		  id_jenis_anggota = COALESCE($3, id_jenis_anggota),
		  status_keanggotaan = COALESCE($4, status_keanggotaan),
		  tanggal_masuk = COALESCE($5, tanggal_masuk),
		  tanggal_keluar = CASE WHEN $6 THEN $7 ELSE tanggal_keluar END,
		  id_unit_kerja = CASE WHEN $8 THEN $9 ELSE id_unit_kerja END,
		  updated_at = NOW()
		WHERE id_anggota = $1
	`, idAnggota, in.Nomor, in.JenisID, in.Status, in.TanggalMasuk,
		in.SetTanggalKeluar, in.TanggalKeluar, in.SetUnit, in.UnitID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// ActiveJenisAnggota memvalidasi jenis anggota aktif pada koperasi.
func (r *PengurusRepository) ActiveJenisAnggota(
	ctx context.Context, koperasiID, idJenis int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM jenis_anggota
			WHERE id_koperasi = $1 AND id_jenis_anggota = $2 AND status = 'Aktif'
		)
	`, koperasiID, idJenis).Scan(&exists)
	return exists, err
}

// ActiveUnitKerja memvalidasi unit kerja aktif pada koperasi.
func (r *PengurusRepository) ActiveUnitKerja(
	ctx context.Context, koperasiID, idUnit int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM unit_kerja
			WHERE id_koperasi = $1 AND id_unit_kerja = $2 AND status = 'Aktif'
		)
	`, koperasiID, idUnit).Scan(&exists)
	return exists, err
}

// MemberHasActivePosition memeriksa jabatan aktif sebelum status menjadi Keluar.
func (r *PengurusRepository) MemberHasActivePosition(
	ctx context.Context, idAnggota int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM jabatan_anggota
			WHERE id_anggota = $1 AND status = 'Aktif'
		)
	`, idAnggota).Scan(&exists)
	return exists, err
}

// MemberOwnerUserID mengembalikan akun user pemilik keanggotaan.
func (r *PengurusRepository) MemberOwnerUserID(
	ctx context.Context, idAnggota int,
) (*int, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		SELECT u.id_user
		FROM anggota a JOIN users u ON u.id_individu = a.id_individu
		WHERE a.id_anggota = $1
		ORDER BY u.id_user LIMIT 1
	`, idAnggota).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &id, nil
}

// ----------------------------------------------------------------------------
// Berkas
// ----------------------------------------------------------------------------

// BerkasAccess — data minimal untuk otorisasi unduhan berkas.
type BerkasAccess struct {
	IDDokumen   int
	PathMinIO   string
	NamaFile    string
	MIME        string
	IDIndividu  int
	IDKoperasi  *int
	IDPendaftaran *int
}

// BerkasForRead memuat metadata berkas + koperasi pemiliknya.
func (r *PengurusRepository) BerkasForRead(
	ctx context.Context, idBerkas int,
) (*BerkasAccess, error) {
	var item BerkasAccess
	err := r.db.QueryRow(ctx, `
		SELECT d.id_dokumen, d.path_minio, d.nama_file, d.mime_type, d.id_individu,
		       ja.id_koperasi, d.id_pendaftaran
		FROM dokumen d
		LEFT JOIN pendaftaran_anggota p ON p.id_pendaftaran = d.id_pendaftaran
		LEFT JOIN jenis_anggota ja ON ja.id_jenis_anggota = p.id_jenis_anggota
		WHERE d.id_dokumen = $1 AND d.status_aktif = TRUE
	`, idBerkas).Scan(
		&item.IDDokumen, &item.PathMinIO, &item.NamaFile, &item.MIME,
		&item.IDIndividu, &item.IDKoperasi, &item.IDPendaftaran,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// IndividuForUser mengembalikan id_individu milik user (bila ada).
func (r *PengurusRepository) IndividuForUser(
	ctx context.Context, userID int,
) (*int, error) {
	var id int
	err := r.db.QueryRow(ctx,
		`SELECT id_individu FROM users WHERE id_user = $1 AND id_individu IS NOT NULL`, userID,
	).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &id, nil
}

// ----------------------------------------------------------------------------
// Pengelola list (dipakai modul 07-usulan-pengelola)
// ----------------------------------------------------------------------------

// PengelolaListFilters — filter daftar pengelola ber-scope koperasi.
type PengelolaListFilters struct {
	Query        *string
	Status       *string
	IDUnitUsaha  *int
	TanpaUnit    bool
	IDIndividu   *int
	Limit        int
	Offset       int
}

// PengelolaRow — satu baris daftar pengelola.
type PengelolaRow struct {
	IDPengelola      int
	NIP              string
	Nama             string
	Email            *string
	Status           string
	PosisiFungsional string
	IDUnitUsaha      *int
	NamaUnit         *string
	IDIndividu       int
	IDAnggota        *int
	IDTemplate       *string
}

func (r *PengurusRepository) ListPengelola(
	ctx context.Context, koperasiID int, f PengelolaListFilters,
) ([]PengelolaRow, int, error) {
	where := ` WHERE p.id_koperasi = $1`
	args := []any{koperasiID}
	add := func(v any) string {
		args = append(args, v)
		return "$" + itoaArg(len(args))
	}
	if f.Query != nil {
		p := add("%" + *f.Query + "%")
		where += ` AND (p.nip ILIKE ` + p + ` OR i.nama_depan || ' ' || COALESCE(i.nama_belakang,'') ILIKE ` + p + `)`
	}
	if f.Status != nil {
		where += ` AND p.status = ` + add(*f.Status)
	}
	if f.IDUnitUsaha != nil {
		where += ` AND p.id_unit_kerja = ` + add(*f.IDUnitUsaha)
	}
	if f.TanpaUnit {
		where += ` AND p.id_unit_kerja IS NULL`
	}
	if f.IDIndividu != nil {
		where += ` AND p.id_individu = ` + add(*f.IDIndividu)
	}

	var total int
	if err := r.db.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM pengelola p
		JOIN individu i ON i.id_individu = p.id_individu
	`+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	queryArgs := append(append([]any(nil), args...), f.Limit, f.Offset)
	rows, err := r.db.Query(ctx, `
		SELECT p.id_karyawan, p.nip,
		       i.nama_depan || ' ' || COALESCE(i.nama_belakang,''),
		       u.email, p.status, p.posisi_fungsional,
		       p.id_unit_kerja, uk.nama_unit, p.id_individu,
		       (SELECT a.id_anggota FROM anggota a
		        WHERE a.id_koperasi = p.id_koperasi AND a.id_individu = p.id_individu
		          AND a.status_keanggotaan = 'Aktif'
		        ORDER BY a.id_anggota LIMIT 1),
		       p.id_template
		FROM pengelola p
		JOIN individu i ON i.id_individu = p.id_individu
		LEFT JOIN users u ON u.id_individu = p.id_individu
		LEFT JOIN unit_kerja uk ON uk.id_unit_kerja = p.id_unit_kerja
	`+where+`
		ORDER BY p.id_karyawan DESC
		LIMIT $`+itoaArg(len(args)+1)+` OFFSET $`+itoaArg(len(args)+2), queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]PengelolaRow, 0)
	for rows.Next() {
		var item PengelolaRow
		if err := rows.Scan(&item.IDPengelola, &item.NIP, &item.Nama, &item.Email,
			&item.Status, &item.PosisiFungsional, &item.IDUnitUsaha, &item.NamaUnit,
			&item.IDIndividu, &item.IDAnggota, &item.IDTemplate); err != nil {
			return nil, 0, err
		}
		out = append(out, item)
	}
	return out, total, rows.Err()
}

func itoaArg(v int) string {
	if v == 0 {
		return "0"
	}
	neg := v < 0
	if neg {
		v = -v
	}
	var buf [20]byte
	i := len(buf)
	for v > 0 {
		i--
		buf[i] = byte('0' + v%10)
		v /= 10
	}
	if neg {
		i--
		buf[i] = '-'
	}
	return string(buf[i:])
}
