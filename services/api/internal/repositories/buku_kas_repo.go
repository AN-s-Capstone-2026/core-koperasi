package repositories

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

// BukuKasRepository — query baca Buku Kas (docs/api/09-retail-endpoints.md
// #11–#13a).
//
// Buku Kas append-only: repository ini hanya menyediakan operasi baca. Baris
// dibuat oleh modul pemilik sumbernya (simpanan, unit usaha, retail) melalui
// InsertBukuKas pada repository masing-masing.
//
// Invariant `id_sumber_asal`: untuk sumber_jenis = 'Pembalikan', kolom ini
// berisi `buku_kas.id_baris` baris asal sehingga detail pembalikan dapat
// ditelusuri tanpa menebak namespace id transaksi tiap modul.
type BukuKasRepository struct {
	db Querier
}

func NewBukuKasRepository(db *pgxpool.Pool) *BukuKasRepository {
	return &BukuKasRepository{db: db}
}

func (r *BukuKasRepository) WithTx(tx pgx.Tx) *BukuKasRepository {
	return &BukuKasRepository{db: tx}
}

// VersiPerhitunganBukuKas — versi rumus agregat Buku Kas.
const VersiPerhitunganBukuKas = "buku-kas-v1"

// BukuKasWindow — rentang tanggal efektif untuk ringkasan & ledger.
// Start nil berarti tanpa batas awal; End selalu terisi (tanggal Jakarta).
type BukuKasWindow struct {
	Start *string
	End   string
}

// where menyusun klausa filter bersama untuk ringkasan dan ledger. Placeholder
// mulai dari $2 karena $1 selalu id_koperasi.
func bukuKasWhere(
	args *[]any, filter models.BukuKasFilter,
) string {
	where := ""
	add := func(v any) string {
		*args = append(*args, v)
		return "$" + strconv.Itoa(len(*args))
	}
	if filter.IDUnitUsaha != nil {
		where += ` AND bk.id_unit_kerja = ` + add(*filter.IDUnitUsaha)
	}
	// Scope unit Pengelola ditegakkan di query (bukan setelah pagination) agar
	// meta.total tetap benar dan baris unit lain tidak pernah terbaca.
	if filter.UnitIDs != nil {
		if len(filter.UnitIDs) == 0 {
			where += ` AND FALSE`
		} else {
			where += ` AND bk.id_unit_kerja = ANY(` + add(filter.UnitIDs) + `)`
		}
	}
	return where
}

// Ringkasan menghitung saldo awal, total debit, dan total kredit satu jendela.
//
// saldo_awal = saldo berjalan sebelum tanggal awal jendela (0 bila jendela
// tidak dibatasi awal), sehingga selalu berlaku
// saldo_sekarang = saldo_awal + total_debit - total_kredit.
func (r *BukuKasRepository) Ringkasan(
	ctx context.Context, koperasiID int, filter models.BukuKasFilter, window BukuKasWindow,
) (saldoAwal, totalDebit, totalKredit int64, err error) {
	args := []any{koperasiID}
	where := bukuKasWhere(&args, filter)
	args = append(args, window.Start, window.End)
	startArg := "$" + strconv.Itoa(len(args)-1)
	endArg := "$" + strconv.Itoa(len(args))

	err = r.db.QueryRow(ctx, `
		SELECT
		  COALESCE(SUM(bk.debit - bk.kredit)
		           FILTER (WHERE `+startArg+`::date IS NOT NULL AND bk.tanggal < `+startArg+`::date), 0),
		  COALESCE(SUM(bk.debit)
		           FILTER (WHERE (`+startArg+`::date IS NULL OR bk.tanggal >= `+startArg+`::date)
		                     AND bk.tanggal <= `+endArg+`::date), 0),
		  COALESCE(SUM(bk.kredit)
		           FILTER (WHERE (`+startArg+`::date IS NULL OR bk.tanggal >= `+startArg+`::date)
		                     AND bk.tanggal <= `+endArg+`::date), 0)
		FROM buku_kas bk
		WHERE bk.id_koperasi = $1`+where,
		args...).Scan(&saldoAwal, &totalDebit, &totalKredit)
	return saldoAwal, totalDebit, totalKredit, err
}

// bukuKasSelect — proyeksi baris ledger + pelaku + referensi pembalikan.
const bukuKasSelect = `
	SELECT bk.id_baris, TO_CHAR(bk.tanggal, 'YYYY-MM-DD'), bk.keterangan, bk.kategori,
	       COALESCE(bk.id_pelaku, 0),
	       COALESCE(NULLIF(TRIM(concat_ws(' ', i.nama_depan, i.nama_belakang)), ''),
	                u.username, 'Sistem'),
	       bk.peran_pelaku,
	       bk.debit, bk.kredit, bk.saldo_setelah,
	       bk.sumber_jenis, bk.sumber_id, bk.sumber_referensi,
	       asal.sumber_id, asal.sumber_referensi,
	       bk.alasan_pembalikan, bk.status, bk.created_at, bk.id_unit_kerja
	FROM buku_kas bk
	LEFT JOIN users u ON u.id_user = bk.id_pelaku
	LEFT JOIN individu i ON i.id_individu = u.id_individu
	LEFT JOIN buku_kas asal ON asal.id_baris = bk.id_sumber_asal`

// scanBukuKasBaris memindai satu baris proyeksi bukuKasSelect.
func scanBukuKasBaris(row interface{ Scan(...any) error }) (models.BukuKasBaris, *int, error) {
	var item models.BukuKasBaris
	var peran *string
	var sumberIDAsal *int64
	var noReferensiAsal *string
	var alasan *string
	var createdAt time.Time
	var unitID *int

	if err := row.Scan(
		&item.IDBaris, &item.Tanggal, &item.Keterangan, &item.Kategori,
		&item.Pelaku.IDUser, &item.Pelaku.Nama, &peran,
		&item.Debit, &item.Kredit, &item.SaldoSetelah,
		&item.Sumber.Jenis, &item.Sumber.IDTransaksi, &item.Sumber.NoReferensi,
		&sumberIDAsal, &noReferensiAsal,
		&alasan, &item.Status, &createdAt, &unitID,
	); err != nil {
		return item, nil, err
	}

	item.Pelaku.Peran = peran
	item.CreatedAt = formatRetailTimestamp(createdAt)
	if item.Sumber.Jenis == "Pembalikan" {
		// id_sumber_asal menyimpan buku_kas.id_baris baris asal; sumber id &
		// referensi transaksi asal dibaca dari baris tersebut agar namespace id
		// tiap modul tidak perlu ditebak.
		item.Sumber.IDTransaksiAsal = sumberIDAsal
		item.Sumber.NoReferensiAsal = noReferensiAsal
		item.Sumber.Alasan = alasan
		aktor := item.Pelaku
		item.Sumber.DibalikOleh = &aktor
		dibalikPada := item.CreatedAt
		item.Sumber.DibalikPada = &dibalikPada
	}
	return item, unitID, nil
}

// List mengembalikan baris ledger ter-paginasi dengan urutan deterministik
// `tanggal ASC`, lalu `created_at ASC`, lalu `id_baris ASC` (kontrak #12).
func (r *BukuKasRepository) List(
	ctx context.Context, koperasiID int, filter models.BukuKasFilter, window BukuKasWindow,
) ([]models.BukuKasBaris, int, error) {
	args := []any{koperasiID}
	where := bukuKasWhere(&args, filter)
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	if window.Start != nil {
		where += ` AND bk.tanggal >= ` + add(*window.Start) + `::date`
	}
	where += ` AND bk.tanggal <= ` + add(window.End) + `::date`
	if filter.Kategori != nil {
		where += ` AND bk.kategori = ` + add(*filter.Kategori)
	}
	if filter.Sisi != nil {
		if *filter.Sisi == "Debit" {
			where += ` AND bk.debit > 0`
		} else {
			where += ` AND bk.kredit > 0`
		}
	}
	if filter.IDPelaku != nil {
		where += ` AND bk.id_pelaku = ` + add(*filter.IDPelaku)
	}
	if filter.Query != nil {
		p := add("%" + strings.TrimSpace(*filter.Query) + "%")
		where += ` AND (bk.keterangan ILIKE ` + p + ` OR bk.sumber_referensi ILIKE ` + p + `)`
	}

	var total int
	if err := r.db.QueryRow(ctx,
		`SELECT COUNT(*) FROM buku_kas bk WHERE bk.id_koperasi = $1`+where, args...,
	).Scan(&total); err != nil {
		return nil, 0, err
	}

	queryArgs := append(append([]any(nil), args...), filter.Limit, filter.Offset)
	rows, err := r.db.Query(ctx, bukuKasSelect+`
		WHERE bk.id_koperasi = $1`+where+`
		ORDER BY bk.tanggal ASC, bk.created_at ASC, bk.id_baris ASC
		LIMIT $`+strconv.Itoa(len(args)+1)+` OFFSET $`+strconv.Itoa(len(args)+2),
		queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]models.BukuKasBaris, 0)
	for rows.Next() {
		item, _, serr := scanBukuKasBaris(rows)
		if serr != nil {
			return nil, 0, serr
		}
		out = append(out, item)
	}
	return out, total, rows.Err()
}

// Baris memuat satu baris Buku Kas milik koperasi beserta id unit-nya.
func (r *BukuKasRepository) Baris(
	ctx context.Context, koperasiID int, idBaris int64,
) (*models.BukuKasBaris, *int, error) {
	row := r.db.QueryRow(ctx, bukuKasSelect+`
		WHERE bk.id_koperasi = $1 AND bk.id_baris = $2`, koperasiID, idBaris)
	item, unitID, err := scanBukuKasBaris(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil, ErrNotFound
	}
	if err != nil {
		return nil, nil, err
	}
	return &item, unitID, nil
}

// Pelaku mengembalikan opsi filter pelaku Buku Kas (#13a): pasangan id internal
// dan nama, dibatasi unit tertentu bila diminta.
func (r *BukuKasRepository) Pelaku(
	ctx context.Context, koperasiID int, filter models.BukuKasFilter,
) ([]models.RetailActor, error) {
	args := []any{koperasiID}
	where := ` AND bk.id_pelaku IS NOT NULL`
	if filter.IDUnitUsaha != nil {
		args = append(args, *filter.IDUnitUsaha)
		where += ` AND bk.id_unit_kerja = $` + strconv.Itoa(len(args))
	}
	if filter.UnitIDs != nil {
		if len(filter.UnitIDs) == 0 {
			where += ` AND FALSE`
		} else {
			args = append(args, filter.UnitIDs)
			where += ` AND bk.id_unit_kerja = ANY($` + strconv.Itoa(len(args)) + `)`
		}
	}

	rows, err := r.db.Query(ctx, `
		SELECT DISTINCT ON (bk.id_pelaku)
		       bk.id_pelaku,
		       COALESCE(NULLIF(TRIM(concat_ws(' ', i.nama_depan, i.nama_belakang)), ''),
		                u.username, 'Pengguna'),
		       bk.peran_pelaku
		FROM buku_kas bk
		JOIN users u ON u.id_user = bk.id_pelaku
		LEFT JOIN individu i ON i.id_individu = u.id_individu
		WHERE bk.id_koperasi = $1`+where+`
		ORDER BY bk.id_pelaku`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.RetailActor, 0)
	for rows.Next() {
		var item models.RetailActor
		if err := rows.Scan(&item.IDUser, &item.Nama, &item.Peran); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	// Urutkan menurut nama agar opsi dropdown stabil antar pemanggilan.
	sortActorsByName(out)
	return out, nil
}

func sortActorsByName(items []models.RetailActor) {
	for i := 1; i < len(items); i++ {
		for j := i; j > 0 && strings.ToLower(items[j].Nama) < strings.ToLower(items[j-1].Nama); j-- {
			items[j], items[j-1] = items[j-1], items[j]
		}
	}
}
