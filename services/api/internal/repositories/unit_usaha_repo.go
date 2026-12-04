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

// UnitUsahaRepository — query modul Unit Usaha & Dana Koperasi
// (docs/api/07-unit-usaha-endpoints.md).
//
// `unit_kerja` adalah entity unit usaha itu sendiri: `id_unit_usaha` pada
// kontrak dipetakan ke `unit_kerja.id_unit_kerja` (kontrak §F). Setiap method
// menerima koperasiID dari actor yang sudah di-resolve agar isolasi tenant
// ditegakkan di query, bukan di handler.
type UnitUsahaRepository struct{ db Querier }

func NewUnitUsahaRepository(db *pgxpool.Pool) *UnitUsahaRepository {
	return &UnitUsahaRepository{db: db}
}

func (r *UnitUsahaRepository) WithTx(tx pgx.Tx) *UnitUsahaRepository {
	return &UnitUsahaRepository{db: tx}
}

// UnitUsahaListFilter — filter daftar unit usaha.
type UnitUsahaListFilter struct {
	Query  *string
	Jenis  *string
	Status *string
	// UnitIDs membatasi hasil ke unit tertentu (scope Pengelola).
	UnitIDs []int
	Limit   int
	Offset  int
}

// unitUsahaColumns — proyeksi kolom unit + agregat saldo & jumlah transaksi.
// Saldo unit = SUM(debit - kredit) seluruh baris buku_kas unit tersebut.
const unitUsahaColumns = `
	uk.id_unit_kerja, uk.nama_unit, uk.jenis_utama, ju.nama,
	uk.modul_aktif, uk.deskripsi, uk.alamat, uk.status,
	COALESCE((SELECT SUM(bk.debit - bk.kredit) FROM buku_kas bk
	          WHERE bk.id_unit_kerja = uk.id_unit_kerja), 0),
	COALESCE((SELECT COUNT(*) FROM transaksi_unit_usaha t
	          WHERE t.id_unit_kerja = uk.id_unit_kerja), 0),
	TO_CHAR(uk.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
`

// ----------------------------------------------------------------------------
// Unit usaha — baca
// ----------------------------------------------------------------------------

func (r *UnitUsahaRepository) ListUnits(
	ctx context.Context, koperasiID int, f UnitUsahaListFilter,
) ([]models.UnitUsahaListItem, int, error) {
	where := ` WHERE uk.id_koperasi = $1`
	args := []any{koperasiID}
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	if f.Query != nil {
		p := add("%" + strings.TrimSpace(*f.Query) + "%")
		where += ` AND (uk.nama_unit ILIKE ` + p + ` OR COALESCE(uk.deskripsi,'') ILIKE ` + p +
			` OR COALESCE(uk.alamat,'') ILIKE ` + p + `)`
	}
	if f.Jenis != nil {
		where += ` AND uk.jenis_utama = ` + add(*f.Jenis)
	}
	if f.Status != nil {
		where += ` AND uk.status = ` + add(*f.Status)
	}
	// Scope unit Pengelola ditegakkan di query, bukan dengan menyaring hasil
	// setelah pagination (agar meta.total tetap benar).
	if f.UnitIDs != nil {
		if len(f.UnitIDs) == 0 {
			where += ` AND FALSE`
		} else {
			where += ` AND uk.id_unit_kerja = ANY(` + add(f.UnitIDs) + `)`
		}
	}

	var total int
	if err := r.db.QueryRow(ctx, `
		SELECT COUNT(*) FROM unit_kerja uk`+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	queryArgs := append(append([]any(nil), args...), f.Limit, f.Offset)
	rows, err := r.db.Query(ctx, `
		SELECT `+unitUsahaColumns+`
		FROM unit_kerja uk
		LEFT JOIN jenis_unit_usaha ju ON ju.kode = uk.jenis_utama`+where+`
		ORDER BY uk.nama_unit, uk.id_unit_kerja
		LIMIT $`+strconv.Itoa(len(args)+1)+` OFFSET $`+strconv.Itoa(len(args)+2), queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	items, err := scanUnitUsahaRows(rows)
	if err != nil {
		return nil, 0, err
	}
	if err := r.attachPengelola(ctx, koperasiID, items); err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (r *UnitUsahaRepository) UnitByID(
	ctx context.Context, koperasiID, unitID int,
) (*models.UnitUsahaListItem, error) {
	rows, err := r.db.Query(ctx, `
		SELECT `+unitUsahaColumns+`
		FROM unit_kerja uk
		LEFT JOIN jenis_unit_usaha ju ON ju.kode = uk.jenis_utama
		WHERE uk.id_koperasi = $1 AND uk.id_unit_kerja = $2`, koperasiID, unitID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items, err := scanUnitUsahaRows(rows)
	if err != nil {
		return nil, err
	}
	if len(items) == 0 {
		return nil, ErrNotFound
	}
	if err := r.attachPengelola(ctx, koperasiID, items); err != nil {
		return nil, err
	}
	return &items[0], nil
}

// UnitStatus mengembalikan status unit milik koperasi (ErrNotFound bila beda
// tenant atau tidak ada).
func (r *UnitUsahaRepository) UnitStatus(
	ctx context.Context, koperasiID, unitID int,
) (string, error) {
	var status string
	err := r.db.QueryRow(ctx, `
		SELECT status FROM unit_kerja
		WHERE id_koperasi = $1 AND id_unit_kerja = $2`, koperasiID, unitID).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	return status, err
}

// SaldoUnit menghitung saldo berjalan unit dari buku kas.
func (r *UnitUsahaRepository) SaldoUnit(
	ctx context.Context, koperasiID, unitID int,
) (int64, error) {
	var saldo int64
	err := r.db.QueryRow(ctx, `
		SELECT COALESCE(SUM(debit - kredit), 0)
		FROM buku_kas
		WHERE id_koperasi = $1 AND id_unit_kerja = $2`, koperasiID, unitID).Scan(&saldo)
	return saldo, err
}

func scanUnitUsahaRows(rows pgx.Rows) ([]models.UnitUsahaListItem, error) {
	out := make([]models.UnitUsahaListItem, 0)
	for rows.Next() {
		var item models.UnitUsahaListItem
		var modul []byte
		if err := rows.Scan(
			&item.IDUnitUsaha, &item.NamaUnit, &item.JenisUtama, &item.JenisLabel,
			&modul, &item.Deskripsi, &item.Alamat, &item.Status,
			&item.SaldoSaatIni, &item.JumlahTransaksi, &item.UpdatedAt,
		); err != nil {
			return nil, err
		}
		item.ModulAktif = decodeStringArray(modul)
		item.Pengelola = []models.UnitUsahaPengelolaItem{}
		out = append(out, item)
	}
	return out, rows.Err()
}

// attachPengelola mengisi daftar Pengelola aktif + permission efektif untuk
// seluruh unit pada satu kueri agar daftar unit tidak menjadi N+1.
func (r *UnitUsahaRepository) attachPengelola(
	ctx context.Context, koperasiID int, items []models.UnitUsahaListItem,
) error {
	if len(items) == 0 {
		return nil
	}
	ids := make([]int, 0, len(items))
	index := make(map[int]int, len(items))
	for i, item := range items {
		ids = append(ids, item.IDUnitUsaha)
		index[item.IDUnitUsaha] = i
	}

	rows, err := r.db.Query(ctx, `
		SELECT p.id_unit_kerja, p.id_karyawan, p.nip,
		       i.nama_depan || ' ' || COALESCE(i.nama_belakang, ''),
		       p.posisi_fungsional, atmpl.code, p.id_template, p.status,
		       COALESCE((
		           SELECT json_agg(x.kode_permission ORDER BY x.kode_permission)
		           FROM (
		               SELECT atp.kode_permission
		               FROM access_template_permission atp
		               WHERE atp.id_template = p.id_template
		               UNION
		               SELECT hap.kode_permission
		               FROM hak_akses_pengelola hap
		               WHERE hap.id_karyawan = p.id_karyawan
		           ) x
		       ), '[]'::json)
		FROM pengelola p
		JOIN individu i ON i.id_individu = p.id_individu
		LEFT JOIN access_template atmpl ON atmpl.id_template = p.id_template
		WHERE p.id_koperasi = $1 AND p.status = 'Aktif'
		  AND p.id_unit_kerja = ANY($2::int[])
		ORDER BY p.id_karyawan`, koperasiID, ids)
	if err != nil {
		return err
	}
	defer rows.Close()

	for rows.Next() {
		var unitID int
		var item models.UnitUsahaPengelolaItem
		var perms []byte
		if err := rows.Scan(
			&unitID, &item.IDPengelola, &item.NIP, &item.Nama,
			&item.PosisiFungsional, &item.RoleUnit, &item.AccessTemplate,
			&item.Status, &perms,
		); err != nil {
			return err
		}
		item.PermissionsEfektif = decodeStringArray(perms)
		if idx, ok := index[unitID]; ok {
			items[idx].Pengelola = append(items[idx].Pengelola, item)
		}
	}
	return rows.Err()
}

// ----------------------------------------------------------------------------
// Unit usaha — tulis
// ----------------------------------------------------------------------------

// InsertUnit membuat unit usaha baru dengan status Aktif.
func (r *UnitUsahaRepository) InsertUnit(
	ctx context.Context, koperasiID int, in models.UnitUsahaCreateInput,
) (int, error) {
	modul, err := encodeStringArray(in.ModulAktif)
	if err != nil {
		return 0, err
	}
	// Kolom `jenis` lama NOT NULL dan dipakai kontrak /unit-kerja; diisi sama
	// dengan jenis_utama agar kontrak lama tetap konsisten.
	var id int
	err = r.db.QueryRow(ctx, `
		INSERT INTO unit_kerja
			(id_koperasi, nama_unit, jenis, jenis_utama, modul_aktif,
			 deskripsi, alamat, status, created_at, updated_at)
		VALUES ($1, $2, $3, $3, $4::jsonb, $5, $6, 'Aktif', NOW(), NOW())
		RETURNING id_unit_kerja`,
		koperasiID, in.NamaUnit, in.JenisUtama, string(modul), in.Deskripsi, in.Alamat,
	).Scan(&id)
	if err != nil {
		if IsUniqueViolation(err) {
			return 0, ErrDuplicate
		}
		return 0, err
	}
	return id, nil
}

// UpdateUnit menerapkan partial update. Nilai nil berarti tidak diubah.
func (r *UnitUsahaRepository) UpdateUnit(
	ctx context.Context, koperasiID, unitID int, in models.UnitUsahaUpdateInput,
) error {
	sets := []string{"updated_at = NOW()"}
	args := []any{koperasiID, unitID}
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	if in.NamaUnit != nil {
		sets = append(sets, "nama_unit = "+add(*in.NamaUnit))
	}
	if in.JenisUtama != nil {
		// `jenis` ikut diselaraskan agar kontrak /unit-kerja tetap terbaca.
		sets = append(sets, "jenis_utama = "+add(*in.JenisUtama), "jenis = $"+strconv.Itoa(len(args)))
	}
	if in.ModulAktif != nil {
		modul, err := encodeStringArray(*in.ModulAktif)
		if err != nil {
			return err
		}
		sets = append(sets, "modul_aktif = "+add(string(modul))+"::jsonb")
	}
	if in.Deskripsi != nil {
		sets = append(sets, "deskripsi = "+add(*in.Deskripsi))
	}
	if in.Alamat != nil {
		sets = append(sets, "alamat = "+add(*in.Alamat))
	}
	if in.Status != nil {
		sets = append(sets, "status = "+add(*in.Status))
	}

	tag, err := r.db.Exec(ctx, `
		UPDATE unit_kerja SET `+strings.Join(sets, ", ")+`
		WHERE id_koperasi = $1 AND id_unit_kerja = $2`, args...)
	if err != nil {
		if IsUniqueViolation(err) {
			return ErrDuplicate
		}
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// NamaUnitTaken memeriksa keunikan nama unit per koperasi (case-insensitive)
// dengan mengecualikan unit yang sedang diubah.
func (r *UnitUsahaRepository) NamaUnitTaken(
	ctx context.Context, koperasiID int, nama string, excludeUnitID int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM unit_kerja
			WHERE id_koperasi = $1 AND LOWER(nama_unit) = LOWER($2)
			  AND id_unit_kerja <> $3
		)`, koperasiID, nama, excludeUnitID).Scan(&exists)
	return exists, err
}

// JenisUtamaExists memvalidasi kode jenis terhadap katalog server-side.
func (r *UnitUsahaRepository) JenisUtamaExists(ctx context.Context, kode string) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (SELECT 1 FROM jenis_unit_usaha WHERE kode = $1 AND status = 'Aktif')
	`, kode).Scan(&exists)
	return exists, err
}

// ----------------------------------------------------------------------------
// Katalog jenis (#5a) & kategori transaksi (#9)
// ----------------------------------------------------------------------------

func (r *UnitUsahaRepository) JenisUnitUsaha(ctx context.Context) ([]models.UnitUsahaJenisItem, error) {
	rows, err := r.db.Query(ctx, `
		SELECT kode, nama, deskripsi, modul_default, status
		FROM jenis_unit_usaha
		ORDER BY nama, kode`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.UnitUsahaJenisItem, 0)
	for rows.Next() {
		var item models.UnitUsahaJenisItem
		var modul []byte
		if err := rows.Scan(&item.Kode, &item.Nama, &item.Deskripsi, &modul, &item.Status); err != nil {
			return nil, err
		}
		item.ModulDefault = decodeStringArray(modul)
		out = append(out, item)
	}
	return out, rows.Err()
}

// KategoriTransaksi mengembalikan kategori yang boleh dipakai form transaksi
// unit. Kategori khusus simpanan selalu dikecualikan (kontrak 07 #9, 09 baris 45).
func (r *UnitUsahaRepository) KategoriTransaksi(
	ctx context.Context, jenis *string,
) ([]models.UnitUsahaKategoriItem, error) {
	args := []any{}
	where := ` WHERE status = 'Aktif' AND khusus_simpanan = FALSE`
	if jenis != nil {
		args = append(args, *jenis)
		where += ` AND jenis = $1`
	}
	rows, err := r.db.Query(ctx, `
		SELECT id_kategori, kode, nama, jenis
		FROM kategori_transaksi_unit`+where+`
		ORDER BY jenis, nama`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.UnitUsahaKategoriItem, 0)
	for rows.Next() {
		var item models.UnitUsahaKategoriItem
		if err := rows.Scan(&item.IDKategori, &item.Kode, &item.Nama, &item.Jenis); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// KategoriAktif mengambil satu kategori non-simpanan beserta jenisnya.
func (r *UnitUsahaRepository) KategoriAktif(
	ctx context.Context, idKategori int,
) (models.UnitUsahaKategoriItem, error) {
	var item models.UnitUsahaKategoriItem
	err := r.db.QueryRow(ctx, `
		SELECT id_kategori, kode, nama, jenis
		FROM kategori_transaksi_unit
		WHERE id_kategori = $1 AND status = 'Aktif' AND khusus_simpanan = FALSE
	`, idKategori).Scan(&item.IDKategori, &item.Kode, &item.Nama, &item.Jenis)
	if errors.Is(err, pgx.ErrNoRows) {
		return item, ErrNotFound
	}
	return item, err
}

// ----------------------------------------------------------------------------
// Ringkasan unit (#5)
// ----------------------------------------------------------------------------

// RingkasanUnit menghitung saldo awal, pemasukan, pengeluaran, dan saldo akhir
// satu unit pada rentang tanggal. Semua angka dihitung server.
func (r *UnitUsahaRepository) RingkasanUnit(
	ctx context.Context, koperasiID, unitID int, dari, sampai string,
) (models.UnitUsahaRingkasan, error) {
	out := models.UnitUsahaRingkasan{
		IDUnitUsaha: unitID, Dari: dari, Sampai: sampai,
	}
	err := r.db.QueryRow(ctx, `
		SELECT
			COALESCE(SUM(CASE WHEN tanggal < $3::date THEN debit - kredit END), 0),
			COALESCE(SUM(CASE WHEN tanggal >= $3::date AND tanggal <= $4::date
			                   THEN debit END), 0),
			COALESCE(SUM(CASE WHEN tanggal >= $3::date AND tanggal <= $4::date
			                   THEN kredit END), 0),
			COALESCE(SUM(debit - kredit), 0)
		FROM buku_kas
		WHERE id_koperasi = $1 AND id_unit_kerja = $2
		  AND tanggal <= $4::date
	`, koperasiID, unitID, dari, sampai).Scan(
		&out.SaldoAwal, &out.TotalPemasukan, &out.TotalPengeluaran, &out.SaldoAkhir,
	)
	if err != nil {
		return out, err
	}
	err = r.db.QueryRow(ctx, `
		SELECT COUNT(*) FROM transaksi_unit_usaha
		WHERE id_koperasi = $1 AND id_unit_kerja = $2
		  AND tanggal_transaksi BETWEEN $3::date AND $4::date
		  AND id_transaksi_asal IS NULL
	`, koperasiID, unitID, dari, sampai).Scan(&out.JumlahTransaksi)
	return out, err
}

// ----------------------------------------------------------------------------
// Transaksi unit (#10–#14)
// ----------------------------------------------------------------------------

const transaksiUnitColumns = `
	t.id_transaksi, t.no_referensi,
	t.id_unit_kerja, uk.nama_unit, t.jenis,
	t.id_kategori, k.nama,
	t.nominal, TO_CHAR(t.tanggal_transaksi, 'YYYY-MM-DD'),
	t.metode, t.referensi_eksternal, t.deskripsi, t.status,
	t.dicatat_oleh, i.nama_depan || ' ' || COALESCE(i.nama_belakang, ''),
	CASE WHEN EXISTS (
		SELECT 1 FROM pengelola p
		WHERE p.id_individu = i.id_individu AND p.id_koperasi = t.id_koperasi
		  AND p.status = 'Aktif'
	) THEN 'Pengelola' ELSE 'Pengurus' END,
	TO_CHAR(t.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
`

const transaksiUnitFrom = `
	FROM transaksi_unit_usaha t
	JOIN unit_kerja uk ON uk.id_unit_kerja = t.id_unit_kerja
	JOIN kategori_transaksi_unit k ON k.id_kategori = t.id_kategori
	JOIN users u ON u.id_user = t.dicatat_oleh
	LEFT JOIN individu i ON i.id_individu = u.id_individu
`

// ListTransaksi mengembalikan ledger lintas unit maupun per unit.
func (r *UnitUsahaRepository) ListTransaksi(
	ctx context.Context, koperasiID int, f models.UnitUsahaTransaksiFilter,
) ([]models.UnitUsahaTransaksiRow, int, error) {
	where := ` WHERE t.id_koperasi = $1`
	args := []any{koperasiID}
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	if f.IDUnitUsaha != nil {
		where += ` AND t.id_unit_kerja = ` + add(*f.IDUnitUsaha)
	}
	if f.Jenis != nil {
		where += ` AND t.jenis = ` + add(*f.Jenis)
	}
	if f.IDKategori != nil {
		where += ` AND t.id_kategori = ` + add(*f.IDKategori)
	}
	if f.Dari != nil {
		where += ` AND t.tanggal_transaksi >= ` + add(*f.Dari) + `::date`
	}
	if f.Sampai != nil {
		where += ` AND t.tanggal_transaksi <= ` + add(*f.Sampai) + `::date`
	}
	if f.Query != nil {
		p := add("%" + strings.TrimSpace(*f.Query) + "%")
		where += ` AND (t.no_referensi ILIKE ` + p + ` OR t.deskripsi ILIKE ` + p +
			` OR COALESCE(t.referensi_eksternal,'') ILIKE ` + p + `)`
	}

	var total int
	if err := r.db.QueryRow(ctx,
		`SELECT COUNT(*) FROM transaksi_unit_usaha t`+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	queryArgs := append(append([]any(nil), args...), f.Limit, f.Offset)
	rows, err := r.db.Query(ctx, `
		SELECT `+transaksiUnitColumns+transaksiUnitFrom+where+`
		ORDER BY t.tanggal_transaksi DESC, t.id_transaksi DESC
		LIMIT $`+strconv.Itoa(len(args)+1)+` OFFSET $`+strconv.Itoa(len(args)+2), queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out, err := scanTransaksiRows(rows)
	return out, total, err
}

// TransaksiByID memuat satu transaksi dalam scope koperasi.
func (r *UnitUsahaRepository) TransaksiByID(
	ctx context.Context, koperasiID, transaksiID int,
) (*models.UnitUsahaTransaksiDetail, error) {
	rows, err := r.db.Query(ctx, `
		SELECT `+transaksiUnitColumns+transaksiUnitFrom+`
		WHERE t.id_koperasi = $1 AND t.id_transaksi = $2`, koperasiID, transaksiID)
	if err != nil {
		return nil, err
	}
	items, err := scanTransaksiRows(rows)
	rows.Close()
	if err != nil {
		return nil, err
	}
	if len(items) == 0 {
		return nil, ErrNotFound
	}

	detail := models.UnitUsahaTransaksiDetail{UnitUsahaTransaksiRow: items[0]}
	reversal, err := r.reversalInfo(ctx, koperasiID, transaksiID)
	if err != nil {
		return nil, err
	}
	detail.Pembalikan = reversal
	return &detail, nil
}

// reversalInfo memuat catatan pembalikan tertaut (bila ada) untuk transaksi asal.
func (r *UnitUsahaRepository) reversalInfo(
	ctx context.Context, koperasiID, transaksiID int,
) (*models.UnitUsahaPembalikan, error) {
	var info models.UnitUsahaPembalikan
	var idTransaksi *int
	var noRef, dibalikPada *string
	var aktorID *int
	var aktorNama, aktorPeran *string
	err := r.db.QueryRow(ctx, `
		SELECT r.id_transaksi, r.no_referensi,
		       COALESCE(r.alasan_pembalikan, ''),
		       r.dibalik_oleh,
		       di.nama_depan || ' ' || COALESCE(di.nama_belakang, ''),
		       CASE WHEN EXISTS (
		           SELECT 1 FROM pengelola p
		           WHERE p.id_individu = di.id_individu AND p.id_koperasi = r.id_koperasi
		             AND p.status = 'Aktif'
		       ) THEN 'Pengelola' ELSE 'Pengurus' END,
		       TO_CHAR(r.dibalik_pada AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
		FROM transaksi_unit_usaha r
		LEFT JOIN users du ON du.id_user = r.dibalik_oleh
		LEFT JOIN individu di ON di.id_individu = du.id_individu
		WHERE r.id_koperasi = $1 AND r.id_transaksi_asal = $2
		LIMIT 1`, koperasiID, transaksiID).Scan(
		&idTransaksi, &noRef, &info.Alasan, &aktorID, &aktorNama, &aktorPeran, &dibalikPada,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	info.IDTransaksi = idTransaksi
	info.NoReferensi = noRef
	info.DibalikPada = dibalikPada
	if aktorID != nil {
		info.Aktor = &models.UnitUsahaTransaksiActorRef{
			IDUser: *aktorID, Nama: derefString(aktorNama), Peran: derefString(aktorPeran),
		}
	}
	return &info, nil
}

func scanTransaksiRows(rows pgx.Rows) ([]models.UnitUsahaTransaksiRow, error) {
	out := make([]models.UnitUsahaTransaksiRow, 0)
	for rows.Next() {
		var item models.UnitUsahaTransaksiRow
		var actorNama, actorPeran string
		if err := rows.Scan(
			&item.IDTransaksi, &item.NoReferensi,
			&item.Unit.IDUnitUsaha, &item.Unit.NamaUnit, &item.Jenis,
			&item.Kategori.IDKategori, &item.Kategori.Nama,
			&item.Nominal, &item.TanggalTransaksi,
			&item.Metode, &item.ReferensiEksternal, &item.Deskripsi, &item.Status,
			&item.DicatatOleh.IDUser, &actorNama, &actorPeran,
			&item.CreatedAt,
		); err != nil {
			return nil, err
		}
		item.DicatatOleh.Nama = actorNama
		item.DicatatOleh.Peran = actorPeran
		out = append(out, item)
	}
	return out, rows.Err()
}

func derefString(v *string) string {
	if v == nil {
		return ""
	}
	return *v
}

// ----------------------------------------------------------------------------
// Transaksi unit — tulis
// ----------------------------------------------------------------------------

// LockUnit mengambil row lock pada unit agar saldo berjalan satu unit
// konsisten saat beberapa transaksi masuk bersamaan.
func (r *UnitUsahaRepository) LockUnit(ctx context.Context, koperasiID, unitID int) (string, error) {
	var status string
	err := r.db.QueryRow(ctx, `
		SELECT status FROM unit_kerja
		WHERE id_koperasi = $1 AND id_unit_kerja = $2
		FOR UPDATE`, koperasiID, unitID).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	return status, err
}

// NextReferensi menghasilkan nomor referensi transaksi unik berurutan per bulan
// dengan advisory lock agar dua request paralel tidak mendapat nomor sama.
func (r *UnitUsahaRepository) NextReferensi(ctx context.Context, prefix string) (int64, error) {
	if _, err := r.db.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, prefix); err != nil {
		return 0, err
	}
	var next int64
	err := r.db.QueryRow(ctx, `
		SELECT COALESCE(MAX(substring(no_referensi FROM '/([0-9]+)$')::BIGINT), 0) + 1
		FROM transaksi_unit_usaha
		WHERE no_referensi LIKE $1 || '%'`, prefix).Scan(&next)
	return next, err
}

// InsertTransaksi menyimpan transaksi unit. Pembalikan mengisi idTransaksiAsal
// dan alasan, sehingga baris pembalikan tertaut ke transaksi asal tanpa
// mengubah baris aslinya (append-only).
func (r *UnitUsahaRepository) InsertTransaksi(
	ctx context.Context, koperasiID, userID int, in models.UnitUsahaCreateTransaksiInput,
	unitID int, noReferensi string, idTransaksiAsal *int, alasan *string,
) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		INSERT INTO transaksi_unit_usaha
			(id_koperasi, id_unit_kerja, no_referensi, jenis, id_kategori, nominal,
			 tanggal_transaksi, metode, referensi_eksternal, deskripsi, status,
			 dicatat_oleh, id_transaksi_asal, alasan_pembalikan)
		VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8, $9, $10, 'Tercatat',
		        $11, $12, $13)
		RETURNING id_transaksi`,
		koperasiID, unitID, noReferensi, in.Jenis, in.IDKategori, in.Nominal,
		in.TanggalTransaksi, in.Metode, in.ReferensiEksternal, in.Deskripsi,
		userID, idTransaksiAsal, alasan,
	).Scan(&id)
	if err != nil && IsUniqueViolation(err) {
		// Unique index uq_transaksi_unit_pembalikan: sudah ada pembalikan.
		return 0, ErrDuplicate
	}
	return id, err
}

// MarkReversed menandai transaksi asal Dibalik tanpa mengubah nominalnya.
// RowsAffected 0 berarti transaksi sudah dibalik atau tidak ada.
func (r *UnitUsahaRepository) MarkReversed(
	ctx context.Context, koperasiID, transaksiID, userID int, alasan string,
) (bool, error) {
	tag, err := r.db.Exec(ctx, `
		UPDATE transaksi_unit_usaha
		SET status = 'Dibalik', alasan_pembalikan = $4,
		    dibalik_oleh = $3, dibalik_pada = NOW()
		WHERE id_koperasi = $1 AND id_transaksi = $2 AND status = 'Tercatat'`,
		koperasiID, transaksiID, userID, alasan)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// TransaksiStatusForUpdate membaca status transaksi dengan row lock.
func (r *UnitUsahaRepository) TransaksiStatusForUpdate(
	ctx context.Context, koperasiID, transaksiID int,
) (string, int, error) {
	var status string
	var unitID int
	err := r.db.QueryRow(ctx, `
		SELECT status, id_unit_kerja FROM transaksi_unit_usaha
		WHERE id_koperasi = $1 AND id_transaksi = $2
		FOR UPDATE`, koperasiID, transaksiID).Scan(&status, &unitID)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", 0, ErrNotFound
	}
	return status, unitID, err
}

// InsertBukuKas menambahkan satu baris ledger buku kas. Saldo berjalan
// dihitung dari saldo unit saat ini agar append-only tetap konsisten.
type UnitUsahaBukuKasInput struct {
	KoperasiID      int
	UnitID          int
	Tanggal         string
	Keterangan      string
	Kategori        string
	IDPelaku        int
	PeranPelaku     string
	Debit           int64
	Kredit          int64
	SumberJenis     string
	SumberID        int64
	SumberReferensi string
	IDSumberAsal    *int64
	Alasan          *string
}

func (r *UnitUsahaRepository) InsertBukuKas(
	ctx context.Context, in UnitUsahaBukuKasInput,
) (int64, int64, error) {
	var id, saldoSetelah int64
	err := r.db.QueryRow(ctx, `
		INSERT INTO buku_kas
			(id_koperasi, id_unit_kerja, tanggal, keterangan, kategori, id_pelaku,
			 peran_pelaku, debit, kredit, saldo_setelah, sumber_jenis, sumber_id,
			 sumber_referensi, id_sumber_asal, alasan_pembalikan)
		VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8::bigint, $9::bigint,
		        COALESCE((SELECT SUM(debit - kredit) FROM buku_kas
		                  WHERE id_unit_kerja = $2), 0) + $8::bigint - $9::bigint,
		        $10, $11, $12, $13, $14)
		RETURNING id_baris, saldo_setelah`,
		in.KoperasiID, in.UnitID, in.Tanggal, in.Keterangan, in.Kategori, in.IDPelaku,
		in.PeranPelaku, in.Debit, in.Kredit, in.SumberJenis, in.SumberID,
		in.SumberReferensi, in.IDSumberAsal, in.Alasan,
	).Scan(&id, &saldoSetelah)
	return id, saldoSetelah, err
}

// BukuKasIDBySumber mencari baris buku kas asal untuk keperluan tautan pembalikan.
func (r *UnitUsahaRepository) BukuKasIDBySumber(
	ctx context.Context, sumberJenis string, sumberID int64,
) (*int64, error) {
	var id int64
	err := r.db.QueryRow(ctx, `
		SELECT id_baris FROM buku_kas
		WHERE sumber_jenis = $1 AND sumber_id = $2
		ORDER BY id_baris LIMIT 1`, sumberJenis, sumberID).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &id, nil
}

// ----------------------------------------------------------------------------
// Dana koperasi (#15)
// ----------------------------------------------------------------------------

// SimpananTotals menjumlahkan transaksi_simpanan per jenis sampai tanggal as_of.
func (r *UnitUsahaRepository) SimpananTotals(
	ctx context.Context, koperasiID int, asOf string,
) (models.UnitUsahaSimpananTotals, error) {
	var out models.UnitUsahaSimpananTotals
	err := r.db.QueryRow(ctx, `
		SELECT
			COALESCE(SUM(ts.nominal), 0),
			COALESCE(SUM(CASE WHEN ts.jenis_simpanan = 'Pokok' THEN ts.nominal END), 0),
			COALESCE(SUM(CASE WHEN ts.jenis_simpanan = 'Wajib' THEN ts.nominal END), 0),
			COALESCE(SUM(CASE WHEN ts.jenis_simpanan = 'Sukarela' THEN ts.nominal END), 0)
		FROM transaksi_simpanan ts
		JOIN anggota a ON a.id_anggota = ts.id_anggota
		WHERE a.id_koperasi = $1 AND ts.tanggal_bayar <= $2::date
	`, koperasiID, asOf).Scan(
		&out.Total, &out.Pokok, &out.Wajib, &out.Sukarela,
	)
	return out, err
}

// SaldoPerUnit menghitung dana operasional tiap unit dari buku kas.
func (r *UnitUsahaRepository) SaldoPerUnit(
	ctx context.Context, koperasiID int, asOf string,
) (models.UnitUsahaDanaOperasional, error) {
	out := models.UnitUsahaDanaOperasional{PerUnit: []models.UnitUsahaSaldoUnit{}}
	rows, err := r.db.Query(ctx, `
		SELECT uk.id_unit_kerja, uk.nama_unit,
		       COALESCE(SUM(bk.debit - bk.kredit), 0)
		FROM unit_kerja uk
		LEFT JOIN buku_kas bk ON bk.id_unit_kerja = uk.id_unit_kerja
		     AND bk.tanggal <= $2::date
		WHERE uk.id_koperasi = $1
		GROUP BY uk.id_unit_kerja, uk.nama_unit
		ORDER BY uk.nama_unit, uk.id_unit_kerja
	`, koperasiID, asOf)
	if err != nil {
		return out, err
	}
	defer rows.Close()

	for rows.Next() {
		var item models.UnitUsahaSaldoUnit
		if err := rows.Scan(&item.IDUnitUsaha, &item.NamaUnit, &item.Saldo); err != nil {
			return out, err
		}
		out.PerUnit = append(out.PerUnit, item)
		out.Total += item.Saldo
	}
	return out, rows.Err()
}
