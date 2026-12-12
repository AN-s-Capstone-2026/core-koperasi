package repositories

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

// ShuRepository — agregasi read-only informasi dasar SHU
// (docs/api/10-shu-information-endpoints.md).
//
// Semua query menerima koperasiID dan menapisnya di SQL, sehingga isolasi
// tenant tidak bergantung pada handler. Rentang tanggal selalu inklusif
// (`BETWEEN $n::date AND $m::date`) sesuai §Konvensi.
type ShuRepository struct{ db Querier }

func NewShuRepository(db *pgxpool.Pool) *ShuRepository {
	return &ShuRepository{db: db}
}

func (r *ShuRepository) WithTx(tx pgx.Tx) *ShuRepository {
	return &ShuRepository{db: tx}
}

// ----------------------------------------------------------------------------
// Daftar unit Toko
// ----------------------------------------------------------------------------

// ListUnitToko memuat unit usaha berjenis Toko pada satu koperasi.
//
// Unit dianggap Toko bila `jenis_utama = 'TOKO_BARANG'` atau modul aktifnya
// memuat "PENJUALAN" (scripts/10-unit-usaha-retail.sql).
func (r *ShuRepository) ListUnitToko(
	ctx context.Context, koperasiID int,
) ([]models.ShuPenghasilanUnit, error) {
	rows, err := r.db.Query(ctx, `
		SELECT uk.id_unit_kerja, uk.nama_unit
		FROM unit_kerja uk
		WHERE uk.id_koperasi = $1
		  AND (
		        uk.jenis_utama = 'TOKO_BARANG'
		     OR uk.modul_aktif @> '["PENJUALAN"]'::jsonb
		  )
		ORDER BY uk.nama_unit, uk.id_unit_kerja
	`, koperasiID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]models.ShuPenghasilanUnit, 0)
	for rows.Next() {
		var item models.ShuPenghasilanUnit
		if err := rows.Scan(&item.IDUnitUsaha, &item.NamaUnit); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

// ----------------------------------------------------------------------------
// Agregat pendapatan / HPP / beban
// ----------------------------------------------------------------------------

// ShuAgregatUnit — hasil agregasi satu unit (dipakai internal service).
type ShuAgregatUnit struct {
	JumlahTransaksi int
	TotalPendapatan int64
	TotalHpp        int64
	TotalBeban      int64
}

// AgregatPenjualanPerUnit menjumlahkan penjualan efektif per unit Toko.
//
// Reversal dikecualikan dua lapis: dokumen 09 menandai baris asal
// `status = 'Dibalik'` (disaring), dan baris pembalik tetap berstatus
// 'Tercatat' dengan `id_penjualan_asal` terisi, sehingga baris pembalik
// juga disaring agar penjualan yang sudah dibalik tidak ikut terhitung
// sebagai pendapatan baru (jejak auditnya tetap utuh di tabel).
func (r *ShuRepository) AgregatPenjualanPerUnit(
	ctx context.Context, koperasiID int, tanggalMulai, tanggalSelesai string,
) (map[int]*ShuAgregatUnit, error) {
	rows, err := r.db.Query(ctx, `
		SELECT p.id_unit_kerja,
		       COUNT(*)::int,
		       COALESCE(SUM(p.total_penjualan), 0)::bigint,
		       COALESCE(SUM(p.total_hpp), 0)::bigint
		FROM penjualan p
		WHERE p.id_koperasi = $1
		  AND p.status = 'Tercatat'
		  AND p.id_penjualan_asal IS NULL
		  AND p.tanggal_penjualan BETWEEN $2::date AND $3::date
		GROUP BY p.id_unit_kerja
	`, koperasiID, tanggalMulai, tanggalSelesai)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make(map[int]*ShuAgregatUnit)
	for rows.Next() {
		var unitID int
		var row ShuAgregatUnit
		if err := rows.Scan(&unitID, &row.JumlahTransaksi, &row.TotalPendapatan,
			&row.TotalHpp); err != nil {
			return nil, err
		}
		out[unitID] = &row
	}
	return out, rows.Err()
}

// AgregatBebanPerUnit menjumlahkan beban operasional periode per unit.
//
// Beban = baris Buku Kas `kredit > 0` (kas keluar) yang bukan belanja stok
// (sudah tercermin pada HPP) dan bukan baris pembalik penjualan. Arus simpanan
// anggota dikeluarkan karena bukan beban operasional Toko.
func (r *ShuRepository) AgregatBebanPerUnit(
	ctx context.Context, koperasiID int, tanggalMulai, tanggalSelesai string,
) (map[int]int64, error) {
	rows, err := r.db.Query(ctx, `
		SELECT bk.id_unit_kerja, COALESCE(SUM(bk.kredit), 0)::bigint
		FROM buku_kas bk
		WHERE bk.id_koperasi = $1
		  AND bk.id_unit_kerja IS NOT NULL
		  AND bk.status = 'Tercatat'
		  AND bk.tanggal BETWEEN $2::date AND $3::date
		  AND bk.kredit > 0
		  AND bk.kategori NOT IN ('Pembelian Stok', 'Pembalikan Penjualan')
		  AND bk.sumber_jenis NOT IN ('Simpanan', 'Penarikan')
		GROUP BY bk.id_unit_kerja
	`, koperasiID, tanggalMulai, tanggalSelesai)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make(map[int]int64)
	for rows.Next() {
		var unitID int
		var total int64
		if err := rows.Scan(&unitID, &total); err != nil {
			return nil, err
		}
		out[unitID] = total
	}
	return out, rows.Err()
}

// ----------------------------------------------------------------------------
// Kontribusi anggota
// ----------------------------------------------------------------------------

// ShuFilterAnggota — filter daftar kontribusi anggota (server-side).
type ShuFilterAnggota struct {
	Query  string
	Urut   string
	Arah   string
	Page   int
	Limit  int
	Offset int
}

// shuOrderClause menerjemahkan `urut` kontrak menjadi klausa ORDER BY tetap.
//
// Nilai kolom tidak pernah diambil dari input mentah: hanya lima kunci kontrak
// yang dipetakan ke ekspresi SQL hard-coded, selebihnya jatuh ke `nama`.
func shuOrderClause(urut, arah string) string {
	direction := "ASC"
	if arah == "desc" {
		direction = "DESC"
	}
	column := "nama"
	switch urut {
	case "jumlah_transaksi":
		column = "trx_jumlah"
	case "total_transaksi":
		column = "trx_total"
	case "total_simpanan":
		column = "suk_total"
	case "transaksi_terakhir":
		column = "trx_terakhir"
	}
	// id_anggota sebagai tie-breaker agar urutan deterministik antar halaman.
	return fmt.Sprintf("ORDER BY %s %s NULLS LAST, a.id_anggota ASC", column, direction)
}

const shuKontribusiBase = `
	WITH toko AS (
		SELECT uk.id_unit_kerja
		FROM unit_kerja uk
		WHERE uk.id_koperasi = $1
		  AND (
		        uk.jenis_utama = 'TOKO_BARANG'
		     OR uk.modul_aktif @> '["PENJUALAN"]'::jsonb
		  )
	),
	trx AS (
		SELECT p.id_anggota,
		       COUNT(*)::int AS jumlah,
		       COALESCE(SUM(p.total_penjualan), 0)::bigint AS total,
		       MAX(p.tanggal_penjualan) AS terakhir
		FROM penjualan p
		JOIN toko t ON t.id_unit_kerja = p.id_unit_kerja
		WHERE p.id_koperasi = $1
		  AND p.status = 'Tercatat'
		  AND p.id_penjualan_asal IS NULL
		  AND p.jenis_pelanggan = 'Anggota'
		  AND p.id_anggota IS NOT NULL
		  AND p.tanggal_penjualan BETWEEN $2::date AND $3::date
		GROUP BY p.id_anggota
	),
	suk AS (
		SELECT ts.id_anggota,
		       COUNT(*)::int AS jumlah,
		       COALESCE(SUM(ts.nominal), 0)::bigint AS total,
		       MAX(ts.tanggal_bayar) AS terakhir
		FROM transaksi_simpanan ts
		JOIN anggota ag ON ag.id_anggota = ts.id_anggota
		WHERE ag.id_koperasi = $1
		  AND ts.jenis_simpanan = 'Sukarela'
		  AND ts.tanggal_bayar BETWEEN $2::date AND $3::date
		GROUP BY ts.id_anggota
	),
	baris AS (
		SELECT a.id_anggota, a.no_anggota,
		       TRIM(i.nama_depan || ' ' || COALESCE(i.nama_belakang, '')) AS nama,
		       COALESCE(trx.jumlah, 0)::int AS trx_jumlah,
		       COALESCE(trx.total, 0)::bigint AS trx_total,
		       trx.terakhir AS trx_terakhir,
		       COALESCE(suk.jumlah, 0)::int AS suk_jumlah,
		       COALESCE(suk.total, 0)::bigint AS suk_total,
		       suk.terakhir AS suk_terakhir
		FROM anggota a
		JOIN individu i ON i.id_individu = a.id_individu
		LEFT JOIN trx ON trx.id_anggota = a.id_anggota
		LEFT JOIN suk ON suk.id_anggota = a.id_anggota
		WHERE a.id_koperasi = $1
		  AND (
		        $4 = ''
		     OR a.no_anggota ILIKE '%' || $4 || '%'
		     OR (i.nama_depan || ' ' || COALESCE(i.nama_belakang, '')) ILIKE '%' || $4 || '%'
		  )
	)
`

// ListKontribusiAnggota memuat satu halaman kontribusi anggota beserta total
// baris. Anggota tanpa transaksi tetap muncul dengan angka 0 dan tanggal NULL
// (§Error minimum: respons kosong valid, bukan 404).
func (r *ShuRepository) ListKontribusiAnggota(
	ctx context.Context, koperasiID int, tanggalMulai, tanggalSelesai string,
	filter ShuFilterAnggota,
) ([]models.ShuKontribusiAnggota, int, error) {
	query := shuKontribusiBase + `
		SELECT b.id_anggota, b.no_anggota, b.nama,
		       b.trx_jumlah, b.trx_total,
		       TO_CHAR(b.trx_terakhir, 'YYYY-MM-DD') AS trx_terakhir,
		       b.suk_jumlah, b.suk_total,
		       TO_CHAR(b.suk_terakhir, 'YYYY-MM-DD') AS suk_terakhir,
		       COUNT(*) OVER()::int AS total_baris
		FROM baris b
		` + shuOrderClause(filter.Urut, filter.Arah) + `
		LIMIT $5 OFFSET $6
	`
	rows, err := r.db.Query(ctx, query, koperasiID, tanggalMulai, tanggalSelesai,
		filter.Query, filter.Limit, filter.Offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	items := make([]models.ShuKontribusiAnggota, 0, filter.Limit)
	total := 0
	for rows.Next() {
		var item models.ShuKontribusiAnggota
		if err := rows.Scan(
			&item.IDAnggota, &item.NoAnggota, &item.Nama,
			&item.TransaksiToko.JumlahTransaksi, &item.TransaksiToko.TotalNominal,
			&item.TransaksiToko.TransaksiTerakhir,
			&item.SimpananSukarela.JumlahSetoran, &item.SimpananSukarela.TotalSetoran,
			&item.SimpananSukarela.SetoranTerakhir,
			&total,
		); err != nil {
			return nil, 0, err
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

// DetailKontribusiAnggota memuat satu anggota milik koperasi beserta agregat
// transaksi Toko per unit. Mengembalikan ErrNotFound bila anggota tidak ada
// pada koperasi tersebut (isolasi tenant).
func (r *ShuRepository) DetailKontribusiAnggota(
	ctx context.Context, koperasiID, idAnggota int, tanggalMulai, tanggalSelesai string,
) (*models.ShuDetailKontribusiAnggota, error) {
	var item models.ShuDetailKontribusiAnggota
	err := r.db.QueryRow(ctx, shuKontribusiBase+`
		SELECT b.id_anggota, b.no_anggota, b.nama,
		       b.trx_jumlah, b.trx_total,
		       TO_CHAR(b.trx_terakhir, 'YYYY-MM-DD'),
		       b.suk_jumlah, b.suk_total,
		       TO_CHAR(b.suk_terakhir, 'YYYY-MM-DD')
		FROM baris b
		WHERE b.id_anggota = $5
	`, koperasiID, tanggalMulai, tanggalSelesai, "", idAnggota).Scan(
		&item.IDAnggota, &item.NoAnggota, &item.Nama,
		&item.TransaksiToko.JumlahTransaksi, &item.TransaksiToko.TotalNominal,
		&item.TransaksiToko.TransaksiTerakhir,
		&item.SimpananSukarela.JumlahSetoran, &item.SimpananSukarela.TotalSetoran,
		&item.SimpananSukarela.SetoranTerakhir,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}

	unitRows, err := r.db.Query(ctx, `
		SELECT uk.id_unit_kerja, uk.nama_unit,
		       COUNT(*)::int,
		       COALESCE(SUM(p.total_penjualan), 0)::bigint,
		       TO_CHAR(MAX(p.tanggal_penjualan), 'YYYY-MM-DD')
		FROM penjualan p
		JOIN unit_kerja uk ON uk.id_unit_kerja = p.id_unit_kerja
		WHERE p.id_koperasi = $1
		  AND uk.id_koperasi = $1
		  AND (
		        uk.jenis_utama = 'TOKO_BARANG'
		     OR uk.modul_aktif @> '["PENJUALAN"]'::jsonb
		  )
		  AND p.status = 'Tercatat'
		  AND p.id_penjualan_asal IS NULL
		  AND p.jenis_pelanggan = 'Anggota'
		  AND p.id_anggota = $2
		  AND p.tanggal_penjualan BETWEEN $3::date AND $4::date
		GROUP BY uk.id_unit_kerja, uk.nama_unit
		ORDER BY uk.nama_unit, uk.id_unit_kerja
	`, koperasiID, idAnggota, tanggalMulai, tanggalSelesai)
	if err != nil {
		return nil, err
	}
	defer unitRows.Close()

	item.UnitUsaha = make([]models.ShuKontribusiUnitAnggota, 0)
	for unitRows.Next() {
		var unit models.ShuKontribusiUnitAnggota
		if err := unitRows.Scan(&unit.IDUnitUsaha, &unit.NamaUnit, &unit.JumlahTransaksi,
			&unit.TotalNominal, &unit.TransaksiTerakhir); err != nil {
			return nil, err
		}
		item.UnitUsaha = append(item.UnitUsaha, unit)
	}
	if err := unitRows.Err(); err != nil {
		return nil, err
	}
	return &item, nil
}
