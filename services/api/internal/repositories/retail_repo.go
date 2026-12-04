package repositories

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

// RetailRepository — query modul retail/toko (docs/api/09-retail-endpoints.md,
// tabel pada scripts/10-unit-usaha-retail.sql).
//
// Konvensi:
//   - Setiap method menerima koperasiID dan memfilternya di query, sehingga
//     isolasi tenant tidak bergantung pada handler.
//   - Kolom DATE selalu dikirim lewat TO_CHAR 'YYYY-MM-DD' dan dipindai ke
//     *string/string; kolom TIMESTAMPTZ dipindai ke time.Time lalu
//     diformat ISO-8601 UTC.
//   - Nilai uang BIGINT dipindai ke int64 (integer Rupiah, tanpa float).
type RetailRepository struct{ db Querier }

func NewRetailRepository(db *pgxpool.Pool) *RetailRepository {
	return &RetailRepository{db: db}
}

func (r *RetailRepository) WithTx(tx pgx.Tx) *RetailRepository {
	return &RetailRepository{db: tx}
}

// ----------------------------------------------------------------------------
// Helper
// ----------------------------------------------------------------------------

// IsUniqueViolationOn mendeteksi pelanggaran unique pada index/constraint tertentu.
func IsUniqueViolationOn(err error, constraint string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == constraint
}

// Nama index/constraint yang dipakai modul retail.
const (
	RetailIndexBarangKodeUnit      = "barang_id_unit_kerja_kode_barang_key"
	RetailIndexPembelianFakturUnit = "uq_pembelian_faktur_unit"
	RetailIndexPemasokNama         = "uq_pemasok_koperasi_nama"
	RetailIndexBukuKasSumber       = "uq_buku_kas_sumber"
)

func formatRetailTimestamp(value time.Time) string {
	return value.UTC().Format(time.RFC3339)
}

// ----------------------------------------------------------------------------
// Unit usaha & pelaku
// ----------------------------------------------------------------------------

// RetailUnitRecord — status unit yang dibutuhkan gerbang transaksi.
type RetailUnitRecord struct {
	IDUnitKerja int
	NamaUnit    string
	Status      string
}

// Unit memuat unit usaha milik koperasi (tanpa lock).
func (r *RetailRepository) Unit(
	ctx context.Context, koperasiID, unitID int,
) (*RetailUnitRecord, error) {
	var rec RetailUnitRecord
	err := r.db.QueryRow(ctx, `
		SELECT id_unit_kerja, nama_unit, status
		FROM unit_kerja
		WHERE id_koperasi = $1 AND id_unit_kerja = $2
	`, koperasiID, unitID).Scan(&rec.IDUnitKerja, &rec.NamaUnit, &rec.Status)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &rec, nil
}

// LockUnit mengunci baris unit untuk menserialkan mutasi Buku Kas dan stok
// pada unit tersebut (pembelian, penjualan, reversal).
func (r *RetailRepository) LockUnit(
	ctx context.Context, koperasiID, unitID int,
) (*RetailUnitRecord, error) {
	var rec RetailUnitRecord
	err := r.db.QueryRow(ctx, `
		SELECT id_unit_kerja, nama_unit, status
		FROM unit_kerja
		WHERE id_koperasi = $1 AND id_unit_kerja = $2
		FOR UPDATE
	`, koperasiID, unitID).Scan(&rec.IDUnitKerja, &rec.NamaUnit, &rec.Status)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &rec, nil
}

// ----------------------------------------------------------------------------
// Barang (#1–#4)
// ----------------------------------------------------------------------------

// RetailBarangFilter — filter daftar barang.
type RetailBarangFilter struct {
	Query       *string
	Status      *string
	Stok        *string // tersedia | habis | menipis
	StokMinimal int
	Limit       int
	Offset      int
}

const retailBarangSelect = `
	SELECT b.id_barang, b.kode_barang, b.nama_barang, b.merek, b.jenis, b.varian,
	       b.ukuran, b.satuan, b.harga_jual_aktif, b.stok_saat_ini, b.status, b.updated_at
	FROM barang b
	WHERE b.id_koperasi = $1 AND b.id_unit_kerja = $2`

func retailBarangWhere(
	args []any, filter RetailBarangFilter,
) (string, []any) {
	clause := ""
	if filter.Query != nil {
		args = append(args, "%"+*filter.Query+"%")
		clause += " AND (b.kode_barang ILIKE $" + itoa(len(args)) +
			" OR b.nama_barang ILIKE $" + itoa(len(args)) + ")"
	}
	if filter.Status != nil {
		args = append(args, *filter.Status)
		clause += " AND b.status = $" + itoa(len(args))
	}
	if filter.Stok != nil {
		// Ambil argumen ambang HANYA untuk cabang menipis; cabang lain tidak
		// memakai placeholder sehingga tidak boleh menambah parameter.
		switch *filter.Stok {
		case "habis":
			clause += " AND b.stok_saat_ini = 0"
		case "menipis":
			args = append(args, filter.StokMinimal)
			clause += " AND b.stok_saat_ini > 0 AND b.stok_saat_ini <= $" + itoa(len(args))
		case "tersedia":
			clause += " AND b.stok_saat_ini > 0"
		}
	}
	return clause, args
}

// ListBarang mengembalikan daftar barang beserta total baris.
func (r *RetailRepository) ListBarang(
	ctx context.Context, koperasiID, unitID int, filter RetailBarangFilter,
) ([]models.RetailBarang, int, error) {
	args := []any{koperasiID, unitID}
	clause, args := retailBarangWhere(args, filter)

	var total int
	if err := r.db.QueryRow(ctx,
		`SELECT COUNT(*) FROM barang b WHERE b.id_koperasi = $1 AND b.id_unit_kerja = $2`+clause,
		args...,
	).Scan(&total); err != nil {
		return nil, 0, err
	}

	args = append(args, filter.Limit, filter.Offset)
	rows, err := r.db.Query(ctx, retailBarangSelect+clause+
		" ORDER BY b.nama_barang ASC, b.id_barang ASC LIMIT $"+itoa(len(args)-1)+
		" OFFSET $"+itoa(len(args)), args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]models.RetailBarang, 0)
	for rows.Next() {
		item, err := scanRetailBarang(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, item)
	}
	return out, total, rows.Err()
}

type retailScanner interface {
	Scan(dest ...any) error
}

func scanRetailBarang(row retailScanner) (models.RetailBarang, error) {
	var item models.RetailBarang
	var updatedAt time.Time
	if err := row.Scan(
		&item.IDBarang, &item.KodeBarang, &item.NamaBarang, &item.Merek, &item.Jenis,
		&item.Varian, &item.Ukuran, &item.Satuan, &item.HargaJualAktif,
		&item.StokSaatIni, &item.Status, &updatedAt,
	); err != nil {
		return models.RetailBarang{}, err
	}
	item.UpdatedAt = formatRetailTimestamp(updatedAt)
	return item, nil
}

// Barang memuat satu barang milik unit (tanpa lock).
func (r *RetailRepository) Barang(
	ctx context.Context, koperasiID, unitID, barangID int,
) (*models.RetailBarang, error) {
	row := r.db.QueryRow(ctx, retailBarangSelect+" AND b.id_barang = $3", koperasiID, unitID, barangID)
	item, err := scanRetailBarang(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// LockBarang mengunci baris barang untuk operasi stok.
func (r *RetailRepository) LockBarang(
	ctx context.Context, koperasiID, unitID, barangID int,
) (*models.RetailBarang, error) {
	row := r.db.QueryRow(ctx,
		retailBarangSelect+" AND b.id_barang = $3 FOR UPDATE", koperasiID, unitID, barangID)
	item, err := scanRetailBarang(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// KodeBarangTerpakai memeriksa keunikan kode barang per unit (kode unik per unit).
func (r *RetailRepository) KodeBarangTerpakai(
	ctx context.Context, unitID int, kode string, exceptID int,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM barang
			WHERE id_unit_kerja = $1 AND LOWER(kode_barang) = LOWER($2) AND id_barang <> $3
		)
	`, unitID, kode, exceptID).Scan(&exists)
	return exists, err
}

// InsertBarang membuat master barang baru dengan stok 0 (stok tidak dari klien).
func (r *RetailRepository) InsertBarang(
	ctx context.Context, koperasiID, unitID int, in models.RetailBarangInput, userID int,
) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		INSERT INTO barang
			(id_koperasi, id_unit_kerja, kode_barang, nama_barang, merek, jenis, varian,
			 ukuran, satuan, harga_jual_aktif, stok_saat_ini, status)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0, 'Aktif')
		RETURNING id_barang
	`, koperasiID, unitID, in.KodeBarang, in.NamaBarang, in.Merek, in.Jenis, in.Varian,
		in.Ukuran, in.Satuan, in.HargaJualAktif).Scan(&id)
	if err != nil {
		if IsUniqueViolationOn(err, RetailIndexBarangKodeUnit) {
			return 0, ErrDuplicate
		}
		return 0, err
	}
	if in.HargaJualAktif != nil {
		if err := r.InsertHargaBarang(ctx, id, *in.HargaJualAktif, userID); err != nil {
			return 0, err
		}
	}
	return id, nil
}

// UpdateBarangFields menerapkan patch parsial master barang.
func (r *RetailRepository) UpdateBarangFields(
	ctx context.Context, koperasiID, unitID, barangID int, patch models.RetailBarangPatch,
) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE barang
		SET kode_barang = COALESCE($4, kode_barang),
		    nama_barang = COALESCE($5, nama_barang),
		    merek = CASE WHEN $6::boolean THEN $7 ELSE merek END,
		    jenis = CASE WHEN $8::boolean THEN $9 ELSE jenis END,
		    varian = CASE WHEN $10::boolean THEN $11 ELSE varian END,
		    ukuran = CASE WHEN $12::boolean THEN $13 ELSE ukuran END,
		    satuan = COALESCE($14, satuan),
		    status = COALESCE($15, status),
		    updated_at = CURRENT_TIMESTAMP
		WHERE id_koperasi = $1 AND id_unit_kerja = $2 AND id_barang = $3
	`, koperasiID, unitID, barangID,
		patch.KodeBarang, patch.NamaBarang,
		patch.Merek != nil, patch.Merek, patch.Jenis != nil, patch.Jenis,
		patch.Varian != nil, patch.Varian, patch.Ukuran != nil, patch.Ukuran,
		patch.Satuan, patch.Status)
	if err != nil {
		if IsUniqueViolationOn(err, RetailIndexBarangKodeUnit) {
			return ErrDuplicate
		}
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// SetHargaJualAktif memperbarui harga jual aktif barang.
func (r *RetailRepository) SetHargaJualAktif(
	ctx context.Context, koperasiID, unitID, barangID int, harga *int64,
) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE barang
		SET harga_jual_aktif = $4, updated_at = CURRENT_TIMESTAMP
		WHERE id_koperasi = $1 AND id_unit_kerja = $2 AND id_barang = $3
	`, koperasiID, unitID, barangID, harga)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// InsertHargaBarang menyimpan satu baris histori harga jual.
func (r *RetailRepository) InsertHargaBarang(
	ctx context.Context, barangID int, harga int64, userID int,
) error {
	var pelaku *int
	if userID > 0 {
		pelaku = &userID
	}
	_, err := r.db.Exec(ctx, `
		INSERT INTO harga_barang (id_barang, harga_jual, ditetapkan_oleh)
		VALUES ($1, $2, $3)
	`, barangID, harga, pelaku)
	return err
}

// HargaBarangRiwayat memuat histori harga jual satu barang (terbaru dulu).
func (r *RetailRepository) HargaBarangRiwayat(
	ctx context.Context, barangID int,
) ([]models.RetailHargaBarang, error) {
	rows, err := r.db.Query(ctx, `
		SELECT h.id_harga, h.harga_jual, h.berlaku_dari,
		       NULLIF(TRIM(concat_ws(' ', i.nama_depan, i.nama_belakang)), '')
		FROM harga_barang h
		LEFT JOIN users u ON u.id_user = h.ditetapkan_oleh
		LEFT JOIN individu i ON i.id_individu = u.id_individu
		WHERE h.id_barang = $1
		ORDER BY h.berlaku_dari DESC, h.id_harga DESC
		LIMIT 50
	`, barangID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.RetailHargaBarang, 0)
	for rows.Next() {
		var item models.RetailHargaBarang
		var berlaku time.Time
		if err := rows.Scan(&item.IDHarga, &item.HargaJual, &berlaku, &item.DitetapkanOleh); err != nil {
			return nil, err
		}
		item.BerlakuDari = formatRetailTimestamp(berlaku)
		out = append(out, item)
	}
	return out, rows.Err()
}

// ----------------------------------------------------------------------------
// Ledger stok (#9, #10)
// ----------------------------------------------------------------------------

// RetailMutasiInput — satu baris mutasi_stok yang akan ditulis.
type RetailMutasiInput struct {
	BarangID        int
	Jenis           string
	JumlahMasuk     int
	JumlahKeluar    int
	StokSetelah     int
	HppPerUnit      *int64
	SumberJenis     string
	SumberID        int64
	SumberReferensi string
	IDSumberAsal    *int64
}

// ApplyStokDelta menambah/mengurangi stok barang secara atomik. Delta negatif
// ditolak oleh klausa WHERE bila stok tidak cukup (tidak boleh negatif).
func (r *RetailRepository) ApplyStokDelta(
	ctx context.Context, koperasiID, unitID, barangID, delta int,
) (int, error) {
	var stok int
	err := r.db.QueryRow(ctx, `
		UPDATE barang
		SET stok_saat_ini = stok_saat_ini + $4, updated_at = CURRENT_TIMESTAMP
		WHERE id_koperasi = $1 AND id_unit_kerja = $2 AND id_barang = $3
		  AND stok_saat_ini + $4 >= 0
		RETURNING stok_saat_ini
	`, koperasiID, unitID, barangID, delta).Scan(&stok)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrInvalidTransition
	}
	if err != nil {
		return 0, err
	}
	return stok, nil
}

// InsertMutasiStok menulis satu baris ledger mutasi stok.
func (r *RetailRepository) InsertMutasiStok(ctx context.Context, in RetailMutasiInput) error {
	if in.HppPerUnit != nil && *in.HppPerUnit < 0 {
		return ErrInvalidTransition
	}
	_, err := r.db.Exec(ctx, `
		INSERT INTO mutasi_stok
			(id_barang, jenis, jumlah_masuk, jumlah_keluar, stok_setelah, hpp_per_unit,
			 sumber_jenis, sumber_id, sumber_referensi, id_sumber_asal)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
	`, in.BarangID, in.Jenis, in.JumlahMasuk, in.JumlahKeluar, in.StokSetelah,
		in.HppPerUnit, in.SumberJenis, in.SumberID, in.SumberReferensi, in.IDSumberAsal)
	return err
}

const retailMutasiSelect = `
	SELECT m.id_mutasi, b.id_barang, b.kode_barang, b.nama_barang, m.jenis,
	       m.jumlah_masuk, m.jumlah_keluar, m.stok_setelah, m.hpp_per_unit,
	       m.sumber_jenis, m.sumber_id, m.sumber_referensi, m.created_at
	FROM mutasi_stok m
	JOIN barang b ON b.id_barang = m.id_barang
	WHERE b.id_koperasi = $1 AND b.id_unit_kerja = $2`

func scanRetailMutasi(row retailScanner) (models.RetailMutasiStok, error) {
	var item models.RetailMutasiStok
	var createdAt time.Time
	if err := row.Scan(
		&item.IDMutasi, &item.Barang.IDBarang, &item.Barang.KodeBarang, &item.Barang.NamaBarang,
		&item.Jenis, &item.JumlahMasuk, &item.JumlahKeluar, &item.StokSetelah, &item.HppPerUnit,
		&item.Sumber.Jenis, &item.Sumber.IDTransaksi, &item.Sumber.NoReferensi, &createdAt,
	); err != nil {
		return models.RetailMutasiStok{}, err
	}
	item.CreatedAt = formatRetailTimestamp(createdAt)
	return item, nil
}

// LastMutasiStok memuat mutasi stok terakhir satu barang.
func (r *RetailRepository) LastMutasiStok(
	ctx context.Context, koperasiID, unitID, barangID int,
) (*models.RetailMutasiStok, error) {
	row := r.db.QueryRow(ctx, retailMutasiSelect+
		" AND m.id_barang = $3 ORDER BY m.created_at DESC, m.id_mutasi DESC LIMIT 1",
		koperasiID, unitID, barangID)
	item, err := scanRetailMutasi(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// RetailMutasiFilter — filter ledger mutasi stok.
type RetailMutasiFilter struct {
	BarangID *int
	Jenis    *string
	Dari     *string
	Sampai   *string
	Limit    int
	Offset   int
}

// ListMutasiStok mengembalikan ledger mutasi stok satu unit.
func (r *RetailRepository) ListMutasiStok(
	ctx context.Context, koperasiID, unitID int, filter RetailMutasiFilter,
) ([]models.RetailMutasiStok, int, error) {
	args := []any{koperasiID, unitID}
	clause := ""
	if filter.BarangID != nil {
		args = append(args, *filter.BarangID)
		clause += " AND m.id_barang = $" + itoa(len(args))
	}
	if filter.Jenis != nil {
		args = append(args, *filter.Jenis)
		clause += " AND m.jenis = $" + itoa(len(args))
	}
	if filter.Dari != nil {
		args = append(args, *filter.Dari)
		clause += " AND m.created_at >= $" + itoa(len(args)) + "::date"
	}
	if filter.Sampai != nil {
		args = append(args, *filter.Sampai)
		clause += " AND m.created_at < ($" + itoa(len(args)) + "::date + INTERVAL '1 day')"
	}

	var total int
	if err := r.db.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM mutasi_stok m
		JOIN barang b ON b.id_barang = m.id_barang
		WHERE b.id_koperasi = $1 AND b.id_unit_kerja = $2`+clause, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	args = append(args, filter.Limit, filter.Offset)
	rows, err := r.db.Query(ctx, retailMutasiSelect+clause+
		" ORDER BY m.created_at DESC, m.id_mutasi DESC LIMIT $"+itoa(len(args)-1)+
		" OFFSET $"+itoa(len(args)), args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]models.RetailMutasiStok, 0)
	for rows.Next() {
		item, err := scanRetailMutasi(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, item)
	}
	return out, total, rows.Err()
}

// RetailStokFilter — filter daftar saldo stok.
type RetailStokFilter struct {
	Query       *string
	Status      *string
	Stok        *string
	StokMinimal int
	Limit       int
	Offset      int
}

// ListStok mengembalikan saldo stok per barang beserta nilai persediaan.
func (r *RetailRepository) ListStok(
	ctx context.Context, koperasiID, unitID int, filter RetailStokFilter,
) ([]models.RetailStokRow, int, error) {
	barangFilter := RetailBarangFilter{
		Query: filter.Query, Status: filter.Status, Stok: filter.Stok,
		StokMinimal: filter.StokMinimal,
	}
	args := []any{koperasiID, unitID}
	clause, args := retailBarangWhere(args, barangFilter)

	var total int
	if err := r.db.QueryRow(ctx,
		`SELECT COUNT(*) FROM barang b WHERE b.id_koperasi = $1 AND b.id_unit_kerja = $2`+clause,
		args...,
	).Scan(&total); err != nil {
		return nil, 0, err
	}

	args = append(args, filter.Limit, filter.Offset)
	rows, err := r.db.Query(ctx, `
		SELECT b.id_barang, b.kode_barang, b.nama_barang, b.satuan, b.stok_saat_ini,
		       b.harga_jual_aktif,
		       (b.stok_saat_ini::bigint * COALESCE(b.harga_jual_aktif, 0))::bigint,
		       b.status,
		       (SELECT MAX(m.created_at) FROM mutasi_stok m WHERE m.id_barang = b.id_barang)
		FROM barang b
		WHERE b.id_koperasi = $1 AND b.id_unit_kerja = $2`+clause+
		" ORDER BY b.nama_barang ASC, b.id_barang ASC LIMIT $"+itoa(len(args)-1)+
		" OFFSET $"+itoa(len(args)), args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]models.RetailStokRow, 0)
	for rows.Next() {
		var item models.RetailStokRow
		var lastMutasi *time.Time
		if err := rows.Scan(
			&item.Barang.IDBarang, &item.Barang.KodeBarang, &item.Barang.NamaBarang,
			&item.Satuan, &item.StokSaatIni, &item.HargaJualAktif, &item.NilaiPersediaan,
			&item.Status, &lastMutasi,
		); err != nil {
			return nil, 0, err
		}
		if lastMutasi != nil {
			formatted := formatRetailTimestamp(*lastMutasi)
			item.MutasiTerakhir = &formatted
		}
		out = append(out, item)
	}
	return out, total, rows.Err()
}

// RetailLedgerEntry — potongan ledger mutasi untuk perhitungan HPP rata-rata.
type RetailLedgerEntry struct {
	IDMutasi     int64
	Jenis        string
	JumlahMasuk  int
	JumlahKeluar int
	HppPerUnit   *int64
}

// LedgerBarang memuat seluruh mutasi satu barang secara kronologis untuk
// merekonstruksi rata-rata tertimbang bergerak.
func (r *RetailRepository) LedgerBarang(
	ctx context.Context, koperasiID, unitID, barangID int,
) ([]RetailLedgerEntry, error) {
	rows, err := r.db.Query(ctx, `
		SELECT m.id_mutasi, m.jenis, m.jumlah_masuk, m.jumlah_keluar, m.hpp_per_unit
		FROM mutasi_stok m
		JOIN barang b ON b.id_barang = m.id_barang
		WHERE b.id_koperasi = $1 AND b.id_unit_kerja = $2 AND m.id_barang = $3
		ORDER BY m.created_at ASC, m.id_mutasi ASC
	`, koperasiID, unitID, barangID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]RetailLedgerEntry, 0)
	for rows.Next() {
		var item RetailLedgerEntry
		if err := rows.Scan(
			&item.IDMutasi, &item.Jenis, &item.JumlahMasuk, &item.JumlahKeluar, &item.HppPerUnit,
		); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// ----------------------------------------------------------------------------
// Buku Kas (append-only; baris retail dibuat oleh transaksi sumber)
// ----------------------------------------------------------------------------

// RetailBukuKasInput — satu baris buku_kas baru. saldo_setelah dihitung server
// dari saldo berjalan unit di dalam statement INSERT sehingga tidak dapat
// dipalsukan klien.
type RetailBukuKasInput struct {
	KoperasiID      int
	UnitID          int
	Tanggal         string
	Keterangan      string
	Kategori        string
	IDPelaku        int
	PeranPelaku     *string
	Debit           int64
	Kredit          int64
	SumberJenis     string
	SumberID        int64
	SumberReferensi string
	IDSumberAsal    *int64
	Alasan          *string
}

// SaldoBukuKas menghitung saldo berjalan unit dari seluruh baris buku_kas.
func (r *RetailRepository) SaldoBukuKas(
	ctx context.Context, koperasiID, unitID int,
) (int64, error) {
	var saldo int64
	err := r.db.QueryRow(ctx, `
		SELECT COALESCE(SUM(debit - kredit), 0)
		FROM buku_kas
		WHERE id_koperasi = $1 AND id_unit_kerja = $2
	`, koperasiID, unitID).Scan(&saldo)
	return saldo, err
}

// InsertBukuKas menambah satu baris Buku Kas dan mengembalikan id + saldo_setelah.
func (r *RetailRepository) InsertBukuKas(
	ctx context.Context, in RetailBukuKasInput,
) (int64, int64, error) {
	var id, saldoSetelah int64
	err := r.db.QueryRow(ctx, `
		INSERT INTO buku_kas
			(id_koperasi, id_unit_kerja, tanggal, keterangan, kategori, id_pelaku,
			 peran_pelaku, debit, kredit, saldo_setelah, sumber_jenis, sumber_id,
			 sumber_referensi, id_sumber_asal, alasan_pembalikan)
		VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8::bigint, $9::bigint,
		        COALESCE((SELECT SUM(debit - kredit) FROM buku_kas
		                  WHERE id_koperasi = $1 AND id_unit_kerja = $2), 0) + $8::bigint - $9::bigint,
		        $10, $11, $12, $13, $14)
		RETURNING id_baris, saldo_setelah
	`, in.KoperasiID, in.UnitID, in.Tanggal, in.Keterangan, in.Kategori, in.IDPelaku,
		in.PeranPelaku, in.Debit, in.Kredit, in.SumberJenis, in.SumberID,
		in.SumberReferensi, in.IDSumberAsal, in.Alasan,
	).Scan(&id, &saldoSetelah)
	if err != nil {
		if IsUniqueViolationOn(err, RetailIndexBukuKasSumber) {
			return 0, 0, ErrDuplicate
		}
		return 0, 0, err
	}
	return id, saldoSetelah, nil
}

// BukuKasByTransaksi memuat baris Buku Kas yang ditautkan header transaksi retail
// lewat kolom id_baris_buku_kas. Pendekatan FK ini dipakai (bukan mencari
// sumber_id) karena sumber_id pembelian dan penjualan berada pada namespace id
// yang berbeda sehingga pencarian by sumber_id bisa mengambil baris transaksi lain.
// table dibatasi whitelist agar tidak dapat disuntik dari luar.
func (r *RetailRepository) BukuKasByTransaksi(
	ctx context.Context, table string, id int,
) (*models.RetailBarisBukuKas, error) {
	var query string
	switch table {
	case "pembelian":
		query = `
			SELECT bk.id_baris, TO_CHAR(bk.tanggal, 'YYYY-MM-DD'), bk.keterangan, bk.kategori,
			       bk.debit, bk.kredit, bk.saldo_setelah, bk.status, bk.created_at
			FROM pembelian pb
			JOIN buku_kas bk ON bk.id_baris = pb.id_baris_buku_kas
			WHERE pb.id_pembelian = $1`
	case "penjualan":
		query = `
			SELECT bk.id_baris, TO_CHAR(bk.tanggal, 'YYYY-MM-DD'), bk.keterangan, bk.kategori,
			       bk.debit, bk.kredit, bk.saldo_setelah, bk.status, bk.created_at
			FROM penjualan pj
			JOIN buku_kas bk ON bk.id_baris = pj.id_baris_buku_kas
			WHERE pj.id_penjualan = $1`
	default:
		return nil, ErrInvalidTransition
	}

	var item models.RetailBarisBukuKas
	var createdAt time.Time
	err := r.db.QueryRow(ctx, query, id).Scan(
		&item.IDBaris, &item.Tanggal, &item.Keterangan, &item.Kategori,
		&item.Debit, &item.Kredit, &item.SaldoSetelah, &item.Status, &createdAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	item.CreatedAt = formatRetailTimestamp(createdAt)
	return &item, nil
}

// ----------------------------------------------------------------------------
// Anggota (validasi pelanggan penjualan)
// ----------------------------------------------------------------------------

// RetailAnggotaRecord — identitas anggota untuk snapshot pelanggan.
type RetailAnggotaRecord struct {
	IDAnggota int
	NoAnggota string
	Nama      string
	Status    string
}

// AnggotaAktif memuat anggota aktif milik koperasi yang sama.
func (r *RetailRepository) AnggotaAktif(
	ctx context.Context, koperasiID, anggotaID int,
) (*RetailAnggotaRecord, error) {
	var rec RetailAnggotaRecord
	err := r.db.QueryRow(ctx, `
		SELECT a.id_anggota, a.no_anggota,
		       TRIM(concat_ws(' ', i.nama_depan, i.nama_belakang)), a.status_keanggotaan
		FROM anggota a
		JOIN individu i ON i.id_individu = a.id_individu
		WHERE a.id_koperasi = $1 AND a.id_anggota = $2
	`, koperasiID, anggotaID).Scan(&rec.IDAnggota, &rec.NoAnggota, &rec.Nama, &rec.Status)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &rec, nil
}

// ----------------------------------------------------------------------------
// Pemasok (#18–#20)
// ----------------------------------------------------------------------------

// RetailPemasokFilter — filter daftar pemasok.
type RetailPemasokFilter struct {
	Query  *string
	Status *string
	Limit  int
	Offset int
}

const retailPemasokSelect = `
	SELECT p.id_pemasok, p.nama, p.alamat, p.nomor_telepon, p.status,
	       p.created_at, p.updated_at
	FROM pemasok p
	WHERE p.id_koperasi = $1`

func (r *RetailRepository) ListPemasok(
	ctx context.Context, koperasiID int, filter RetailPemasokFilter,
) ([]models.RetailPemasok, int, error) {
	args := []any{koperasiID}
	clause := ""
	if filter.Query != nil {
		args = append(args, "%"+*filter.Query+"%")
		clause += " AND p.nama ILIKE $" + itoa(len(args))
	}
	if filter.Status != nil {
		args = append(args, *filter.Status)
		clause += " AND p.status = $" + itoa(len(args))
	}

	var total int
	if err := r.db.QueryRow(ctx,
		`SELECT COUNT(*) FROM pemasok p WHERE p.id_koperasi = $1`+clause, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	args = append(args, filter.Limit, filter.Offset)
	rows, err := r.db.Query(ctx, retailPemasokSelect+clause+
		" ORDER BY p.nama ASC, p.id_pemasok ASC LIMIT $"+itoa(len(args)-1)+
		" OFFSET $"+itoa(len(args)), args...)
	if err != nil {
		return nil, 0, err
	}
	out := make([]models.RetailPemasok, 0)
	for rows.Next() {
		var item models.RetailPemasok
		var createdAt, updatedAt time.Time
		if err := rows.Scan(&item.IDPemasok, &item.Nama, &item.Alamat, &item.NomorTelepon,
			&item.Status, &createdAt, &updatedAt); err != nil {
			rows.Close()
			return nil, 0, err
		}
		item.CreatedAt = formatRetailTimestamp(createdAt)
		item.UpdatedAt = formatRetailTimestamp(updatedAt)
		item.UnitUsaha = make([]models.RetailUnitRef, 0)
		out = append(out, item)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	if len(out) == 0 {
		return out, total, nil
	}

	// unit_usaha[] diturunkan HANYA dari pembelian yang mereferensikan
	// id_pemasok; pembelian free-text tidak ditebak sebagai penggunaan master.
	ids := make([]int, 0, len(out))
	for _, item := range out {
		ids = append(ids, item.IDPemasok)
	}
	units, err := r.pemasokUnits(ctx, ids)
	if err != nil {
		return nil, 0, err
	}
	for i := range out {
		if refs, ok := units[out[i].IDPemasok]; ok {
			out[i].UnitUsaha = refs
		}
	}
	return out, total, nil
}

func (r *RetailRepository) pemasokUnits(
	ctx context.Context, pemasokIDs []int,
) (map[int][]models.RetailUnitRef, error) {
	rows, err := r.db.Query(ctx, `
		SELECT DISTINCT pb.id_pemasok, uk.id_unit_kerja, uk.nama_unit
		FROM pembelian pb
		JOIN unit_kerja uk ON uk.id_unit_kerja = pb.id_unit_kerja
		WHERE pb.id_pemasok = ANY($1)
		ORDER BY pb.id_pemasok, uk.nama_unit
	`, pemasokIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make(map[int][]models.RetailUnitRef, len(pemasokIDs))
	for rows.Next() {
		var pemasokID int
		var ref models.RetailUnitRef
		if err := rows.Scan(&pemasokID, &ref.IDUnitUsaha, &ref.NamaUnit); err != nil {
			return nil, err
		}
		out[pemasokID] = append(out[pemasokID], ref)
	}
	return out, rows.Err()
}

// Pemasok memuat satu master pemasok milik koperasi.
func (r *RetailRepository) Pemasok(
	ctx context.Context, koperasiID, pemasokID int,
) (*models.RetailPemasok, error) {
	var item models.RetailPemasok
	var createdAt, updatedAt time.Time
	err := r.db.QueryRow(ctx, retailPemasokSelect+" AND p.id_pemasok = $2", koperasiID, pemasokID).
		Scan(&item.IDPemasok, &item.Nama, &item.Alamat, &item.NomorTelepon, &item.Status,
			&createdAt, &updatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	item.CreatedAt = formatRetailTimestamp(createdAt)
	item.UpdatedAt = formatRetailTimestamp(updatedAt)
	units, err := r.pemasokUnits(ctx, []int{pemasokID})
	if err != nil {
		return nil, err
	}
	item.UnitUsaha = units[pemasokID]
	if item.UnitUsaha == nil {
		item.UnitUsaha = make([]models.RetailUnitRef, 0)
	}
	return &item, nil
}

// InsertPemasok membuat master pemasok baru.
func (r *RetailRepository) InsertPemasok(
	ctx context.Context, koperasiID int, in models.RetailPemasokInput,
) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		INSERT INTO pemasok (id_koperasi, nama, alamat, nomor_telepon, status)
		VALUES ($1, $2, $3, $4, 'Aktif')
		RETURNING id_pemasok
	`, koperasiID, in.Nama, in.Alamat, in.NomorTelepon).Scan(&id)
	if err != nil {
		if IsUniqueViolationOn(err, RetailIndexPemasokNama) {
			return 0, ErrDuplicate
		}
		return 0, err
	}
	return id, nil
}

// UpdatePemasok menerapkan patch pemasok; deaktivasi tidak menghapus histori.
func (r *RetailRepository) UpdatePemasok(
	ctx context.Context, koperasiID, pemasokID int, patch models.RetailPemasokPatch,
) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE pemasok
		SET nama = COALESCE($3, nama),
		    alamat = CASE WHEN $4::boolean THEN $5 ELSE alamat END,
		    nomor_telepon = CASE WHEN $6::boolean THEN $7 ELSE nomor_telepon END,
		    status = COALESCE($8, status),
		    updated_at = CURRENT_TIMESTAMP
		WHERE id_koperasi = $1 AND id_pemasok = $2
	`, koperasiID, pemasokID, patch.Nama,
		patch.Alamat != nil, patch.Alamat, patch.NomorTelepon != nil, patch.NomorTelepon,
		patch.Status)
	if err != nil {
		if IsUniqueViolationOn(err, RetailIndexPemasokNama) {
			return ErrDuplicate
		}
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// ----------------------------------------------------------------------------
// Pembelian (#5–#8)
// ----------------------------------------------------------------------------

// RetailPembelianFilter — filter daftar pembelian.
type RetailPembelianFilter struct {
	Dari      *string
	Sampai    *string
	IDPemasok *int
	Query     *string
	Status    *string
	Limit     int
	Offset    int
}

const retailPembelianSelect = `
	SELECT pb.id_pembelian, pb.no_referensi, uk.id_unit_kerja, uk.nama_unit,
	       TO_CHAR(pb.tanggal_pembelian, 'YYYY-MM-DD'), pb.id_pemasok, pb.nama_pemasok,
	       pb.nomor_faktur, pb.total_pembelian, pb.status, pb.dicatat_oleh,
	       COALESCE(NULLIF(TRIM(concat_ws(' ', i.nama_depan, i.nama_belakang)), ''), u.username, ''),
	       CASE
	         WHEN EXISTS (
	           SELECT 1 FROM jabatan_anggota ja
	           JOIN anggota a2 ON a2.id_anggota = ja.id_anggota
	           JOIN users u2 ON u2.id_individu = a2.id_individu
	           WHERE u2.id_user = pb.dicatat_oleh AND ja.status = 'Aktif'
	         ) THEN 'Pengurus'
	         WHEN EXISTS (
	           SELECT 1 FROM pengelola p2
	           JOIN users u2 ON u2.id_individu = p2.id_individu
	           WHERE u2.id_user = pb.dicatat_oleh AND p2.status = 'Aktif'
	         ) THEN 'Pengelola'
	         ELSE NULL
	       END,
	       pb.created_at,
	       (SELECT COUNT(*) FROM pembelian_item pi WHERE pi.id_pembelian = pb.id_pembelian)
	FROM pembelian pb
	JOIN unit_kerja uk ON uk.id_unit_kerja = pb.id_unit_kerja
	LEFT JOIN users u ON u.id_user = pb.dicatat_oleh
	LEFT JOIN individu i ON i.id_individu = u.id_individu
	WHERE pb.id_koperasi = $1 AND pb.id_unit_kerja = $2`

func scanRetailPembelianRow(row retailScanner) (models.RetailPembelianListItem, error) {
	var item models.RetailPembelianListItem
	var createdAt time.Time
	if err := row.Scan(
		&item.IDPembelian, &item.NoReferensi, &item.Unit.IDUnitUsaha, &item.Unit.NamaUnit,
		&item.TanggalPembelian, &item.Pemasok.IDPemasok, &item.Pemasok.Nama,
		&item.NomorFaktur, &item.TotalPembelian, &item.Status, &item.DicatatOleh.IDUser,
		&item.DicatatOleh.Nama, &item.DicatatOleh.Peran, &createdAt, &item.JumlahItem,
	); err != nil {
		return models.RetailPembelianListItem{}, err
	}
	item.CreatedAt = formatRetailTimestamp(createdAt)
	return item, nil
}

func (r *RetailRepository) pembelianWhere(
	args []any, filter RetailPembelianFilter,
) (string, []any) {
	clause := ""
	if filter.Dari != nil {
		args = append(args, *filter.Dari)
		clause += " AND pb.tanggal_pembelian >= $" + itoa(len(args)) + "::date"
	}
	if filter.Sampai != nil {
		args = append(args, *filter.Sampai)
		clause += " AND pb.tanggal_pembelian <= $" + itoa(len(args)) + "::date"
	}
	if filter.IDPemasok != nil {
		args = append(args, *filter.IDPemasok)
		clause += " AND pb.id_pemasok = $" + itoa(len(args))
	}
	if filter.Query != nil {
		args = append(args, "%"+*filter.Query+"%")
		clause += " AND (pb.no_referensi ILIKE $" + itoa(len(args)) +
			" OR COALESCE(pb.nomor_faktur, '') ILIKE $" + itoa(len(args)) +
			" OR pb.nama_pemasok ILIKE $" + itoa(len(args)) + ")"
	}
	if filter.Status != nil {
		args = append(args, *filter.Status)
		clause += " AND pb.status = $" + itoa(len(args))
	}
	return clause, args
}

// ListPembelian mengembalikan riwayat pembelian tanpa rincian item.
func (r *RetailRepository) ListPembelian(
	ctx context.Context, koperasiID, unitID int, filter RetailPembelianFilter,
) ([]models.RetailPembelianListItem, int, error) {
	args := []any{koperasiID, unitID}
	clause, args := r.pembelianWhere(args, filter)

	var total int
	if err := r.db.QueryRow(ctx,
		`SELECT COUNT(*) FROM pembelian pb WHERE pb.id_koperasi = $1 AND pb.id_unit_kerja = $2`+clause,
		args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	args = append(args, filter.Limit, filter.Offset)
	rows, err := r.db.Query(ctx, retailPembelianSelect+clause+
		" ORDER BY pb.tanggal_pembelian DESC, pb.id_pembelian DESC LIMIT $"+itoa(len(args)-1)+
		" OFFSET $"+itoa(len(args)), args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]models.RetailPembelianListItem, 0)
	for rows.Next() {
		item, err := scanRetailPembelianRow(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, item)
	}
	return out, total, rows.Err()
}

// Pembelian memuat header pembelian milik unit (tanpa lock).
func (r *RetailRepository) Pembelian(
	ctx context.Context, koperasiID, unitID, pembelianID int,
) (*models.RetailPembelianListItem, error) {
	row := r.db.QueryRow(ctx, retailPembelianSelect+" AND pb.id_pembelian = $3",
		koperasiID, unitID, pembelianID)
	item, err := scanRetailPembelianRow(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// LockPembelian mengunci header pembelian untuk reversal.
func (r *RetailRepository) LockPembelian(
	ctx context.Context, koperasiID, unitID, pembelianID int,
) (*models.RetailPembelianListItem, error) {
	row := r.db.QueryRow(ctx, retailPembelianSelect+" AND pb.id_pembelian = $3 FOR UPDATE OF pb",
		koperasiID, unitID, pembelianID)
	item, err := scanRetailPembelianRow(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// PembelianItems memuat rincian item pembelian.
func (r *RetailRepository) PembelianItems(
	ctx context.Context, pembelianID int,
) ([]models.RetailPembelianItem, error) {
	rows, err := r.db.Query(ctx, `
		SELECT pi.id_detail, b.id_barang, b.kode_barang, b.nama_barang, pi.jumlah,
		       pi.harga_beli_per_unit, pi.harga_jual_ditetapkan, pi.subtotal
		FROM pembelian_item pi
		JOIN barang b ON b.id_barang = pi.id_barang
		WHERE pi.id_pembelian = $1
		ORDER BY pi.id_detail
	`, pembelianID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.RetailPembelianItem, 0)
	for rows.Next() {
		var item models.RetailPembelianItem
		if err := rows.Scan(
			&item.IDDetail, &item.Barang.IDBarang, &item.Barang.KodeBarang,
			&item.Barang.NamaBarang, &item.Jumlah, &item.HargaBeliPerUnit,
			&item.HargaJualDitetapkan, &item.Subtotal,
		); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// InsertPembelian menyimpan header pembelian baru. ID berasal dari sequence yang
// sudah diambil lebih dulu sehingga nomor referensi bisa dibentuk dari id final.
func (r *RetailRepository) InsertPembelian(
	ctx context.Context, in RetailPembelianHeader,
) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		INSERT INTO pembelian
			(id_pembelian, id_koperasi, id_unit_kerja, no_referensi, tanggal_pembelian,
			 id_pemasok, nama_pemasok, nomor_faktur, total_pembelian, status, dicatat_oleh)
		VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9, 'Tercatat', $10)
		RETURNING id_pembelian
	`, in.IDPembelian, in.KoperasiID, in.UnitID, in.NoReferensi, in.Tanggal, in.IDPemasok,
		in.NamaPemasok, in.NomorFaktur, in.Total, in.DicatatOleh).Scan(&id)
	if err != nil {
		if IsUniqueViolationOn(err, RetailIndexPembelianFakturUnit) {
			return 0, ErrDuplicate
		}
		return 0, err
	}
	return id, nil
}

// RetailPembelianHeader — parameter INSERT header pembelian.
type RetailPembelianHeader struct {
	IDPembelian int64
	KoperasiID  int
	UnitID      int
	NoReferensi string
	Tanggal     string
	IDPemasok   *int
	NamaPemasok string
	NomorFaktur *string
	Total       int64
	DicatatOleh int
}

// InsertPembelianItem menyimpan satu baris rincian pembelian.
func (r *RetailRepository) InsertPembelianItem(
	ctx context.Context, pembelianID, barangID, jumlah int, hargaBeli int64,
	hargaJualDitetapkan *int64, subtotal int64,
) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO pembelian_item
			(id_pembelian, id_barang, jumlah, harga_beli_per_unit, harga_jual_ditetapkan, subtotal)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, pembelianID, barangID, jumlah, hargaBeli, hargaJualDitetapkan, subtotal)
	return err
}

// SetPembelianBukuKas menautkan header pembelian ke baris Buku Kas.
func (r *RetailRepository) SetPembelianBukuKas(
	ctx context.Context, pembelianID int, barisID int64,
) error {
	_, err := r.db.Exec(ctx,
		`UPDATE pembelian SET id_baris_buku_kas = $2 WHERE id_pembelian = $1`,
		pembelianID, barisID)
	return err
}

// MarkPembelianDibalik menandai pembelian asal Dibalik tanpa mengubah nominal.
func (r *RetailRepository) MarkPembelianDibalik(
	ctx context.Context, pembelianID, userID int, alasan string,
) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE pembelian
		SET status = 'Dibalik', alasan_pembalikan = $2, dibalik_oleh = $3,
		    dibalik_pada = CURRENT_TIMESTAMP
		WHERE id_pembelian = $1 AND status = 'Tercatat'
	`, pembelianID, alasan, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrInvalidTransition
	}
	return nil
}

// InsertPembelianPembalikan mencatat baris pembalikan tertaut (transaksi baru)
// yang referensinya menunjuk pembelian asal.
// InsertPembelianPembalikan mencatat baris pembalikan tertaut (transaksi baru)
// yang referensinya menunjuk pembelian asal. Baris ini TIDAK ditandai sebagai
// "dibalik": status Dibalik hanya untuk transaksi asal; alasan disimpan agar
// jejak audit tetap terbaca dari sisi pembalikan.
func (r *RetailRepository) InsertPembelianPembalikan(
	ctx context.Context, asalID, koperasiID, unitID, userID int,
	noReferensi, tanggal, alasan string,
) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		INSERT INTO pembelian
			(id_koperasi, id_unit_kerja, no_referensi, tanggal_pembelian, id_pemasok,
			 nama_pemasok, nomor_faktur, total_pembelian, status, id_pembelian_asal,
			 alasan_pembalikan, dicatat_oleh)
		SELECT pb.id_koperasi, pb.id_unit_kerja, $3, $4::date, pb.id_pemasok, pb.nama_pemasok,
		       NULL, pb.total_pembelian, 'Tercatat', pb.id_pembelian, $5, $6
		FROM pembelian pb
		WHERE pb.id_pembelian = $1 AND pb.id_koperasi = $2 AND pb.id_unit_kerja = $7
		RETURNING id_pembelian
	`, asalID, koperasiID, noReferensi, tanggal, alasan, userID, unitID).Scan(&id)
	if err != nil {
		if IsUniqueViolationOn(err, "uq_pembelian_pembalikan") {
			return 0, ErrInvalidTransition
		}
		return 0, err
	}
	return id, nil
}

// ----------------------------------------------------------------------------
// Penjualan (#14–#17)
// ----------------------------------------------------------------------------

// RetailPenjualanFilter — filter daftar penjualan.
type RetailPenjualanFilter struct {
	Dari           *string
	Sampai         *string
	JenisPelanggan *string
	IDAnggota      *int
	Query          *string
	Status         *string
	Limit          int
	Offset         int
}

const retailPenjualanSelect = `
	SELECT pj.id_penjualan, pj.no_referensi, uk.id_unit_kerja, uk.nama_unit,
	       TO_CHAR(pj.tanggal_penjualan, 'YYYY-MM-DD'), pj.metode, pj.jenis_pelanggan,
	       pj.id_anggota, pj.no_anggota_snapshot, pj.nama_pelanggan_snapshot,
	       pj.referensi_eksternal, pj.total_penjualan, pj.total_hpp, pj.laba, pj.status,
	       pj.dicatat_oleh,
	       COALESCE(NULLIF(TRIM(concat_ws(' ', i.nama_depan, i.nama_belakang)), ''), u.username, ''),
	       CASE
	         WHEN EXISTS (
	           SELECT 1 FROM jabatan_anggota ja
	           JOIN anggota a2 ON a2.id_anggota = ja.id_anggota
	           JOIN users u2 ON u2.id_individu = a2.id_individu
	           WHERE u2.id_user = pj.dicatat_oleh AND ja.status = 'Aktif'
	         ) THEN 'Pengurus'
	         WHEN EXISTS (
	           SELECT 1 FROM pengelola p2
	           JOIN users u2 ON u2.id_individu = p2.id_individu
	           WHERE u2.id_user = pj.dicatat_oleh AND p2.status = 'Aktif'
	         ) THEN 'Pengelola'
	         ELSE NULL
	       END,
	       pj.created_at,
	       (SELECT COUNT(*) FROM penjualan_item pji WHERE pji.id_penjualan = pj.id_penjualan)
	FROM penjualan pj
	JOIN unit_kerja uk ON uk.id_unit_kerja = pj.id_unit_kerja
	LEFT JOIN users u ON u.id_user = pj.dicatat_oleh
	LEFT JOIN individu i ON i.id_individu = u.id_individu
	WHERE pj.id_koperasi = $1 AND pj.id_unit_kerja = $2`

func scanRetailPenjualanRow(row retailScanner) (models.RetailPenjualanListItem, error) {
	var item models.RetailPenjualanListItem
	var createdAt time.Time
	if err := row.Scan(
		&item.IDPenjualan, &item.NoReferensi, &item.Unit.IDUnitUsaha, &item.Unit.NamaUnit,
		&item.TanggalPenjualan, &item.Metode, &item.Pelanggan.Jenis,
		&item.Pelanggan.IDAnggota, &item.Pelanggan.NoAnggota, &item.Pelanggan.Nama,
		&item.ReferensiEksternal, &item.TotalPenjualan, &item.TotalHpp, &item.Laba,
		&item.Status, &item.DicatatOleh.IDUser, &item.DicatatOleh.Nama, &item.DicatatOleh.Peran,
		&createdAt, &item.JumlahItem,
	); err != nil {
		return models.RetailPenjualanListItem{}, err
	}
	item.CreatedAt = formatRetailTimestamp(createdAt)
	return item, nil
}

func (r *RetailRepository) penjualanWhere(
	args []any, filter RetailPenjualanFilter,
) (string, []any) {
	clause := ""
	if filter.Dari != nil {
		args = append(args, *filter.Dari)
		clause += " AND pj.tanggal_penjualan >= $" + itoa(len(args)) + "::date"
	}
	if filter.Sampai != nil {
		args = append(args, *filter.Sampai)
		clause += " AND pj.tanggal_penjualan <= $" + itoa(len(args)) + "::date"
	}
	if filter.JenisPelanggan != nil {
		args = append(args, *filter.JenisPelanggan)
		clause += " AND pj.jenis_pelanggan = $" + itoa(len(args))
	}
	if filter.IDAnggota != nil {
		args = append(args, *filter.IDAnggota)
		clause += " AND pj.id_anggota = $" + itoa(len(args))
	}
	if filter.Query != nil {
		args = append(args, "%"+*filter.Query+"%")
		clause += " AND (pj.no_referensi ILIKE $" + itoa(len(args)) +
			" OR COALESCE(pj.no_anggota_snapshot, '') ILIKE $" + itoa(len(args)) +
			" OR COALESCE(pj.nama_pelanggan_snapshot, '') ILIKE $" + itoa(len(args)) +
			" OR COALESCE(pj.referensi_eksternal, '') ILIKE $" + itoa(len(args)) + ")"
	}
	if filter.Status != nil {
		args = append(args, *filter.Status)
		clause += " AND pj.status = $" + itoa(len(args))
	}
	return clause, args
}

// ListPenjualan mengembalikan riwayat penjualan tanpa rincian item.
func (r *RetailRepository) ListPenjualan(
	ctx context.Context, koperasiID, unitID int, filter RetailPenjualanFilter,
) ([]models.RetailPenjualanListItem, int, error) {
	args := []any{koperasiID, unitID}
	clause, args := r.penjualanWhere(args, filter)

	var total int
	if err := r.db.QueryRow(ctx,
		`SELECT COUNT(*) FROM penjualan pj WHERE pj.id_koperasi = $1 AND pj.id_unit_kerja = $2`+clause,
		args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	args = append(args, filter.Limit, filter.Offset)
	rows, err := r.db.Query(ctx, retailPenjualanSelect+clause+
		" ORDER BY pj.tanggal_penjualan DESC, pj.id_penjualan DESC LIMIT $"+itoa(len(args)-1)+
		" OFFSET $"+itoa(len(args)), args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]models.RetailPenjualanListItem, 0)
	for rows.Next() {
		item, err := scanRetailPenjualanRow(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, item)
	}
	return out, total, rows.Err()
}

// Penjualan memuat header penjualan milik unit.
func (r *RetailRepository) Penjualan(
	ctx context.Context, koperasiID, unitID, penjualanID int,
) (*models.RetailPenjualanListItem, error) {
	row := r.db.QueryRow(ctx, retailPenjualanSelect+" AND pj.id_penjualan = $3",
		koperasiID, unitID, penjualanID)
	item, err := scanRetailPenjualanRow(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// LockPenjualan mengunci header penjualan untuk reversal.
func (r *RetailRepository) LockPenjualan(
	ctx context.Context, koperasiID, unitID, penjualanID int,
) (*models.RetailPenjualanListItem, error) {
	row := r.db.QueryRow(ctx, retailPenjualanSelect+" AND pj.id_penjualan = $3 FOR UPDATE OF pj",
		koperasiID, unitID, penjualanID)
	item, err := scanRetailPenjualanRow(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

// PenjualanItems memuat rincian item penjualan beserta HPP dan laba.
func (r *RetailRepository) PenjualanItems(
	ctx context.Context, penjualanID int,
) ([]models.RetailPenjualanItem, error) {
	rows, err := r.db.Query(ctx, `
		SELECT pji.id_detail, b.id_barang, b.kode_barang, b.nama_barang, pji.jumlah,
		       pji.harga_jual_per_unit, pji.subtotal, pji.hpp_per_unit, pji.total_hpp, pji.laba
		FROM penjualan_item pji
		JOIN barang b ON b.id_barang = pji.id_barang
		WHERE pji.id_penjualan = $1
		ORDER BY pji.id_detail
	`, penjualanID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.RetailPenjualanItem, 0)
	for rows.Next() {
		var item models.RetailPenjualanItem
		if err := rows.Scan(
			&item.IDDetail, &item.Barang.IDBarang, &item.Barang.KodeBarang,
			&item.Barang.NamaBarang, &item.Jumlah, &item.HargaJualPerUnit, &item.Subtotal,
			&item.HppPerUnit, &item.TotalHpp, &item.Laba,
		); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// RetailPenjualanHeader — parameter INSERT header penjualan.
type RetailPenjualanHeader struct {
	IDPenjualan        int64
	KoperasiID         int
	UnitID             int
	NoReferensi        string
	Tanggal            string
	Metode             string
	JenisPelanggan     string
	IDAnggota          *int
	NoAnggotaSnapshot  *string
	NamaSnapshot       *string
	ReferensiEksternal *string
	TotalPenjualan     int64
	TotalHpp           int64
	Laba               int64
	DicatatOleh        int
}

// InsertPenjualan menyimpan header penjualan baru.
func (r *RetailRepository) InsertPenjualan(
	ctx context.Context, in RetailPenjualanHeader,
) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		INSERT INTO penjualan
			(id_penjualan, id_koperasi, id_unit_kerja, no_referensi, tanggal_penjualan,
			 metode, jenis_pelanggan, id_anggota, no_anggota_snapshot,
			 nama_pelanggan_snapshot, referensi_eksternal, total_penjualan, total_hpp,
			 laba, status, dicatat_oleh)
		VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9, $10, $11, $12, $13, $14,
		        'Tercatat', $15)
		RETURNING id_penjualan
	`, in.IDPenjualan, in.KoperasiID, in.UnitID, in.NoReferensi, in.Tanggal, in.Metode,
		in.JenisPelanggan, in.IDAnggota, in.NoAnggotaSnapshot, in.NamaSnapshot,
		in.ReferensiEksternal, in.TotalPenjualan, in.TotalHpp, in.Laba, in.DicatatOleh).Scan(&id)
	if err != nil {
		return 0, err
	}
	return id, nil
}

// InsertPenjualanItem menyimpan satu baris rincian penjualan. subtotal/totalHpp
// dihitung service (satu sumber kebenaran aritmetika) sehingga tidak dihitung
// ulang di sini dan tidak bisa berbeda dari total header.
func (r *RetailRepository) InsertPenjualanItem(
	ctx context.Context, penjualanID, barangID, jumlah int, hargaJual, hppPerUnit,
	subtotal, totalHpp int64,
) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO penjualan_item
			(id_penjualan, id_barang, jumlah, harga_jual_per_unit, subtotal,
			 hpp_per_unit, total_hpp, laba)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
	`, penjualanID, barangID, jumlah, hargaJual, subtotal, hppPerUnit, totalHpp,
		subtotal-totalHpp)
	return err
}

// SetPenjualanBukuKas menautkan header penjualan ke baris Buku Kas.
func (r *RetailRepository) SetPenjualanBukuKas(
	ctx context.Context, penjualanID int, barisID int64,
) error {
	_, err := r.db.Exec(ctx,
		`UPDATE penjualan SET id_baris_buku_kas = $2 WHERE id_penjualan = $1`,
		penjualanID, barisID)
	return err
}

// MarkPenjualanDibalik menandai penjualan asal Dibalik tanpa mengubah snapshot.
func (r *RetailRepository) MarkPenjualanDibalik(
	ctx context.Context, penjualanID, userID int, alasan string,
) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE penjualan
		SET status = 'Dibalik', alasan_pembalikan = $2, dibalik_oleh = $3,
		    dibalik_pada = CURRENT_TIMESTAMP
		WHERE id_penjualan = $1 AND status = 'Tercatat'
	`, penjualanID, alasan, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrInvalidTransition
	}
	return nil
}

// InsertPenjualanPembalikan mencatat baris pembalikan tertaut yang mempertahankan
// snapshot pelanggan dari transaksi asal. Seperti pembelian, baris pembalik tidak
// ditandai "dibalik"; hanya transaksi asal yang berstatus Dibalik.
func (r *RetailRepository) InsertPenjualanPembalikan(
	ctx context.Context, asalID, koperasiID, unitID, userID int,
	noReferensi, tanggal, alasan string,
) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		INSERT INTO penjualan
			(id_koperasi, id_unit_kerja, no_referensi, tanggal_penjualan, metode,
			 jenis_pelanggan, id_anggota, no_anggota_snapshot, nama_pelanggan_snapshot,
			 referensi_eksternal, total_penjualan, total_hpp, laba, status,
			 id_penjualan_asal, alasan_pembalikan, dicatat_oleh)
		SELECT pj.id_koperasi, pj.id_unit_kerja, $3, $4::date, pj.metode,
		       pj.jenis_pelanggan, pj.id_anggota, pj.no_anggota_snapshot,
		       pj.nama_pelanggan_snapshot, NULL, pj.total_penjualan, pj.total_hpp,
		       pj.laba, 'Tercatat', pj.id_penjualan, $5, $6
		FROM penjualan pj
		WHERE pj.id_penjualan = $1 AND pj.id_koperasi = $2 AND pj.id_unit_kerja = $7
		RETURNING id_penjualan
	`, asalID, koperasiID, noReferensi, tanggal, alasan, userID, unitID).Scan(&id)
	if err != nil {
		if IsUniqueViolationOn(err, "uq_penjualan_pembalikan") {
			return 0, ErrInvalidTransition
		}
		return 0, err
	}
	return id, nil
}

// SalinPenjualanItems menyalin rincian item (termasuk HPP historis) ke transaksi
// pembalikan agar jejak HPP penjualan asal tidak berubah.
func (r *RetailRepository) SalinPenjualanItems(
	ctx context.Context, asalID, tujuanID int,
) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO penjualan_item
			(id_penjualan, id_barang, jumlah, harga_jual_per_unit, subtotal,
			 hpp_per_unit, total_hpp, laba)
		SELECT $2, id_barang, jumlah, harga_jual_per_unit, subtotal,
		       hpp_per_unit, total_hpp, laba
		FROM penjualan_item
		WHERE id_penjualan = $1
		ORDER BY id_detail
	`, asalID, tujuanID)
	return err
}

// ----------------------------------------------------------------------------
// Nomor referensi & data pembalikan
// ----------------------------------------------------------------------------

// NextRetailID mengambil id berikutnya dari sequence retail. Nomor referensi
// final dibentuk dari id ini sehingga BELI/2026/11/0072 selalu konsisten dengan
// id_pembelian 72 (tidak ada referensi yang mendahului id baris).
func (r *RetailRepository) NextRetailID(ctx context.Context, sequence string) (int64, error) {
	if !isRetailSequence(sequence) {
		return 0, ErrInvalidTransition
	}
	var id int64
	err := r.db.QueryRow(ctx, `SELECT nextval('`+sequence+`')`).Scan(&id)
	return id, err
}

func isRetailSequence(name string) bool {
	switch name {
	case "pembelian_id_pembelian_seq", "penjualan_id_penjualan_seq":
		return true
	}
	return false
}

// PembalikanInfo memuat data reversal tertaut pembelian/penjualan asal.
// table hanya menerima "pembelian" atau "penjualan".
func (r *RetailRepository) PembalikanInfo(
	ctx context.Context, table string, asalID int,
) (*models.RetailPembalikan, error) {
	var query string
	switch table {
	case "pembelian":
		query = `
			SELECT pb.id_pembelian_asal, pb.no_referensi, pb.alasan_pembalikan,
			       pb.dibalik_oleh,
			       COALESCE(NULLIF(TRIM(concat_ws(' ', i.nama_depan, i.nama_belakang)), ''), u.username),
			       pb.dibalik_pada
			FROM pembelian pb
			LEFT JOIN users u ON u.id_user = pb.dibalik_oleh
			LEFT JOIN individu i ON i.id_individu = u.id_individu
			WHERE pb.id_pembelian_asal = $1`
	case "penjualan":
		query = `
			SELECT pj.id_penjualan_asal, pj.no_referensi, pj.alasan_pembalikan,
			       pj.dibalik_oleh,
			       COALESCE(NULLIF(TRIM(concat_ws(' ', i.nama_depan, i.nama_belakang)), ''), u.username),
			       pj.dibalik_pada
			FROM penjualan pj
			LEFT JOIN users u ON u.id_user = pj.dibalik_oleh
			LEFT JOIN individu i ON i.id_individu = u.id_individu
			WHERE pj.id_penjualan_asal = $1`
	default:
		return nil, ErrInvalidTransition
	}

	var info models.RetailPembalikan
	var aktorID *int
	var aktorNama *string
	var pada *time.Time
	err := r.db.QueryRow(ctx, query, asalID).Scan(
		&info.IDTransaksiAsal, &info.NoReferensiAsal, &info.Alasan,
		&aktorID, &aktorNama, &pada)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if aktorID != nil {
		nama := ""
		if aktorNama != nil {
			nama = *aktorNama
		}
		info.Aktor = &models.RetailActor{IDUser: *aktorID, Nama: nama}
	}
	if pada != nil {
		formatted := formatRetailTimestamp(*pada)
		info.DibalikPada = &formatted
	}
	return &info, nil
}

// PembalikanInfoOrNil seperti PembalikanInfo tetapi mengembalikan nil bila belum
// ada reversal (dipakai pada bentuk detail).
func (r *RetailRepository) PembalikanInfoOrNil(
	ctx context.Context, table string, asalID int,
) (*models.RetailPembalikan, error) {
	info, err := r.PembalikanInfo(ctx, table, asalID)
	if errors.Is(err, ErrNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return info, nil
}

// ----------------------------------------------------------------------------
// Atribut pelaku (peran) untuk baris Buku Kas
// ----------------------------------------------------------------------------

// PeranPelaku Retail menurunkan label peran dari status pengurus/pengelola.
func (r *RetailRepository) PeranPelaku(ctx context.Context, userID int) (*string, error) {
	var peran *string
	err := r.db.QueryRow(ctx, `
		SELECT CASE
		         WHEN EXISTS (
		           SELECT 1
		           FROM users u
		           JOIN anggota a ON a.id_individu = u.id_individu
		           JOIN jabatan_anggota ja ON ja.id_anggota = a.id_anggota
		           JOIN jabatan j ON j.id_jabatan = ja.id_jabatan
		           WHERE u.id_user = $1 AND ja.status = 'Aktif'
		         ) THEN 'Pengurus'
		         WHEN EXISTS (
		           SELECT 1 FROM pengelola p
		           JOIN users u ON u.id_individu = p.id_individu
		           WHERE u.id_user = $1 AND p.status = 'Aktif'
		         ) THEN 'Pengelola'
		         ELSE NULL
		       END
	`, userID).Scan(&peran)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return peran, err
}

// SalinPembelianItems menyalin rincian item pembelian asal ke baris pembalikan.
func (r *RetailRepository) SalinPembelianItems(ctx context.Context, asalID, tujuanID int) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO pembelian_item
			(id_pembelian, id_barang, jumlah, harga_beli_per_unit, harga_jual_ditetapkan, subtotal)
		SELECT $2, id_barang, jumlah, harga_beli_per_unit, harga_jual_ditetapkan, subtotal
		FROM pembelian_item WHERE id_pembelian = $1 ORDER BY id_detail
	`, asalID, tujuanID)
	return err
}
