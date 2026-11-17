package repositories

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"koperasi-api/internal/models"
)

type IdempotencyRecord struct {
	RequestHash string
	Status      string
	HTTPStatus  *int
	Response    []byte
}

type SimpananMemberRecord struct {
	ID           int
	NoAnggota    string
	Nama         string
	Status       string
	TanggalMasuk time.Time
}

type TransaksiFilter struct {
	MemberID int
	Kind     string
	From     *string
	Through  *string
	Limit    int
	Offset   int
}

func (r *SimpananRepository) ClaimIdempotency(
	ctx context.Context,
	koperasiID int,
	key, requestHash string,
) (bool, *IdempotencyRecord, error) {
	var claimed string
	err := r.db.QueryRow(ctx, `
		INSERT INTO idempotency_key
		  (id_koperasi, kunci, request_hash, status, dibuat_pada, kedaluwarsa)
		VALUES ($1, $2, $3, 'in_progress', NOW(), NOW() + INTERVAL '30 days')
		ON CONFLICT (id_koperasi, kunci) DO UPDATE SET
		  request_hash = EXCLUDED.request_hash,
		  status = 'in_progress',
		  http_status = NULL,
		  response_body = NULL,
		  dibuat_pada = NOW(),
		  kedaluwarsa = NOW() + INTERVAL '30 days'
		WHERE idempotency_key.kedaluwarsa <= NOW()
		RETURNING kunci`,
		koperasiID, key, requestHash,
	).Scan(&claimed)
	if err == nil {
		return true, nil, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return false, nil, err
	}
	var record IdempotencyRecord
	err = r.db.QueryRow(ctx, `
		SELECT request_hash, status, http_status, response_body
		FROM idempotency_key
		WHERE id_koperasi = $1 AND kunci = $2`,
		koperasiID, key,
	).Scan(&record.RequestHash, &record.Status, &record.HTTPStatus, &record.Response)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil, ErrNotFound
	}
	return false, &record, err
}

func (r *SimpananRepository) FinishIdempotency(
	ctx context.Context,
	koperasiID int,
	key, status string,
	httpStatus int,
	response []byte,
) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE idempotency_key
		SET status = $3, http_status = $4, response_body = $5
		WHERE id_koperasi = $1 AND kunci = $2 AND status = 'in_progress'`,
		koperasiID, key, status, httpStatus, response,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("idempotency claim is no longer in progress")
	}
	return nil
}

func (r *SimpananRepository) DeleteIdempotency(
	ctx context.Context,
	koperasiID int,
	key string,
) error {
	_, err := r.db.Exec(ctx,
		`DELETE FROM idempotency_key WHERE id_koperasi = $1 AND kunci = $2 AND status = 'in_progress'`,
		koperasiID, key,
	)
	return err
}

func (r *SimpananRepository) LockMember(
	ctx context.Context,
	koperasiID, memberID int,
) (*SimpananMemberRecord, error) {
	return r.memberRecord(ctx, `
		SELECT a.id_anggota, a.no_anggota, concat_ws(' ', i.nama_depan, i.nama_belakang),
		       a.status_keanggotaan, a.tanggal_masuk
		FROM anggota a
		JOIN individu i ON i.id_individu = a.id_individu
		WHERE a.id_koperasi = $1 AND a.id_anggota = $2
		FOR UPDATE OF a`, koperasiID, memberID)
}

func (r *SimpananRepository) MemberForUser(
	ctx context.Context,
	koperasiID, userID int,
) (*SimpananMemberRecord, error) {
	return r.memberRecord(ctx, `
		SELECT a.id_anggota, a.no_anggota, concat_ws(' ', i.nama_depan, i.nama_belakang),
		       a.status_keanggotaan, a.tanggal_masuk
		FROM anggota a
		JOIN individu i ON i.id_individu = a.id_individu
		JOIN users u ON u.id_individu = a.id_individu
		WHERE a.id_koperasi = $1 AND u.id_user = $2
		ORDER BY a.created_at DESC, a.id_anggota DESC
		LIMIT 1`, koperasiID, userID)
}

func (r *SimpananRepository) memberRecord(
	ctx context.Context,
	query string,
	args ...any,
) (*SimpananMemberRecord, error) {
	var item SimpananMemberRecord
	err := r.db.QueryRow(ctx, query, args...).Scan(
		&item.ID, &item.NoAnggota, &item.Nama, &item.Status, &item.TanggalMasuk,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *SimpananRepository) MemberInvoice(
	ctx context.Context,
	koperasiID, memberID int,
	kind, period string,
	forUpdate bool,
) (*InvoiceForUpdate, error) {
	lock := ""
	if forUpdate {
		lock = " FOR UPDATE OF t"
	}
	query := `
		SELECT t.id_tagihan, t.id_anggota, a.no_anggota, t.jenis_simpanan, t.periode,
		       t.nominal, t.terbayar, t.jatuh_tempo
		FROM tagihan_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		WHERE a.id_koperasi = $1 AND a.id_anggota = $2
		  AND t.jenis_simpanan = $3 AND t.periode = $4` + lock
	var item InvoiceForUpdate
	err := r.db.QueryRow(ctx, query, koperasiID, memberID, kind, period).Scan(
		&item.IDTagihan, &item.IDAnggota, &item.NoAnggota, &item.Jenis, &item.Periode,
		&item.Nominal, &item.Terbayar, &item.DueDate,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *SimpananRepository) InsertMemberInvoice(
	ctx context.Context,
	memberID int,
	number, kind, period string,
	amount int64,
	due time.Time,
) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO tagihan_simpanan
		  (no_tagihan, id_anggota, jenis_simpanan, periode, nominal, jatuh_tempo)
		VALUES ($1, $2, $3, $4, $5, $6)
		ON CONFLICT (id_anggota, jenis_simpanan, periode) DO NOTHING`,
		number, memberID, kind, period, amount, due.Format("2006-01-02"),
	)
	return err
}

func (r *SimpananRepository) NextTransactionSequence(
	ctx context.Context,
	prefix string,
) (int64, error) {
	if _, err := r.db.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, prefix); err != nil {
		return 0, err
	}
	var next int64
	err := r.db.QueryRow(ctx, `
		SELECT COALESCE(MAX(substring(no_referensi FROM '/([0-9]+)$')::BIGINT), 0) + 1
		FROM transaksi_simpanan
		WHERE no_referensi LIKE $1 || '%'`,
		prefix,
	).Scan(&next)
	return next, err
}

func (r *SimpananRepository) InsertTransaction(
	ctx context.Context,
	item models.TransaksiSimpanan,
	userID int,
	key string,
) (int64, error) {
	var id int64
	err := r.db.QueryRow(ctx, `
		INSERT INTO transaksi_simpanan
		  (no_referensi, id_anggota, jenis_simpanan, nominal, tanggal_bayar,
		   metode, dicatat_oleh, catatan, saldo_sebelum, saldo_sesudah, idempotency_key)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
		RETURNING id_transaksi`,
		item.NoReferensi, item.IDAnggota, item.JenisSimpanan, item.Nominal,
		item.TanggalBayar, item.Metode, userID, item.Catatan,
		item.SaldoSebelum, item.SaldoSesudah, key,
	).Scan(&id)
	return id, err
}

func (r *SimpananRepository) InsertAllocation(
	ctx context.Context,
	transactionID, invoiceID int64,
	amount int64,
) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO alokasi_pembayaran (id_transaksi, id_tagihan, nominal)
		VALUES ($1, $2, $3)`,
		transactionID, invoiceID, amount,
	)
	return err
}

func (r *SimpananRepository) AddInvoicePaid(
	ctx context.Context,
	invoiceID int64,
	amount int64,
) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE tagihan_simpanan
		SET terbayar = terbayar + $1
		WHERE id_tagihan = $2 AND nominal - terbayar >= $1`,
		amount, invoiceID,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return ErrNotFound
	}
	return nil
}

func (r *SimpananRepository) VoluntaryBalance(
	ctx context.Context,
	memberID int,
) (int64, error) {
	var total int64
	err := r.db.QueryRow(ctx, `
		SELECT COALESCE(SUM(nominal), 0)
		FROM transaksi_simpanan
		WHERE id_anggota = $1 AND jenis_simpanan = 'Sukarela'`,
		memberID,
	).Scan(&total)
	return total, err
}

func (r *SimpananRepository) RecomputeVoluntaryBalances(
	ctx context.Context,
	memberID int,
) error {
	_, err := r.db.Exec(ctx, `
		WITH running AS (
		  SELECT id_transaksi,
		         COALESCE(SUM(nominal) OVER (
		           ORDER BY tanggal_bayar, id_transaksi
		           ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
		         ), 0) AS saldo_sebelum,
		         SUM(nominal) OVER (
		           ORDER BY tanggal_bayar, id_transaksi
		           ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
		         ) AS saldo_sesudah
		  FROM transaksi_simpanan
		  WHERE id_anggota = $1 AND jenis_simpanan = 'Sukarela'
		)
		UPDATE transaksi_simpanan t
		SET saldo_sebelum = running.saldo_sebelum,
		    saldo_sesudah = running.saldo_sesudah
		FROM running
		WHERE t.id_transaksi = running.id_transaksi`,
		memberID,
	)
	return err
}

func (r *SimpananRepository) ListTransactions(
	ctx context.Context,
	koperasiID int,
	filter TransaksiFilter,
) ([]models.TransaksiSimpanan, int, error) {
	conditions := []string{"a.id_koperasi = $1"}
	args := []any{koperasiID}
	add := func(value any, condition string) {
		args = append(args, value)
		conditions = append(conditions, fmt.Sprintf(condition, len(args)))
	}
	if filter.MemberID > 0 {
		add(filter.MemberID, "a.id_anggota = $%d")
	}
	if filter.Kind != "" {
		add(filter.Kind, "t.jenis_simpanan = $%d")
	}
	if filter.From != nil {
		add(*filter.From, "t.tanggal_bayar >= $%d::date")
	}
	if filter.Through != nil {
		add(*filter.Through, "t.tanggal_bayar <= $%d::date")
	}
	where := strings.Join(conditions, " AND ")
	var total int
	countQuery := `SELECT COUNT(*) FROM transaksi_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota WHERE ` + where
	if err := r.db.QueryRow(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	queryArgs := append(append([]any(nil), args...), filter.Limit, filter.Offset)
	rows, err := r.db.Query(ctx, fmt.Sprintf(`
		SELECT t.id_transaksi, t.no_referensi, a.id_anggota, a.no_anggota,
		       concat_ws(' ', i.nama_depan, i.nama_belakang), t.jenis_simpanan,
		       t.nominal, t.tanggal_bayar, t.metode,
		       COALESCE(NULLIF(concat_ws(' ', du.nama_depan, du.nama_belakang), ''),
		                recorder.username, recorder.email, 'Pengurus'),
		       t.catatan, t.saldo_sebelum, t.saldo_sesudah,
		       COALESCE((
		         SELECT json_agg(json_build_object(
		           'id_tagihan', ap.id_tagihan, 'periode', ts.periode, 'nominal', ap.nominal
		         ) ORDER BY ts.periode)
		         FROM alokasi_pembayaran ap
		         JOIN tagihan_simpanan ts ON ts.id_tagihan = ap.id_tagihan
		         WHERE ap.id_transaksi = t.id_transaksi
		       ), '[]'::json)
		FROM transaksi_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		JOIN individu i ON i.id_individu = a.id_individu
		JOIN users recorder ON recorder.id_user = t.dicatat_oleh
		LEFT JOIN individu du ON du.id_individu = recorder.id_individu
		WHERE %s
		ORDER BY t.tanggal_bayar DESC, t.id_transaksi DESC
		LIMIT $%d OFFSET $%d`,
		where, len(args)+1, len(args)+2,
	), queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	result := make([]models.TransaksiSimpanan, 0)
	for rows.Next() {
		item, err := scanTransaction(rows)
		if err != nil {
			return nil, 0, err
		}
		result = append(result, item)
	}
	return result, total, rows.Err()
}

func (r *SimpananRepository) TransactionByID(
	ctx context.Context,
	koperasiID int,
	transactionID int64,
) (*models.TransaksiSimpanan, error) {
	rows, err := r.db.Query(ctx, `
		SELECT t.id_transaksi, t.no_referensi, a.id_anggota, a.no_anggota,
		       concat_ws(' ', i.nama_depan, i.nama_belakang), t.jenis_simpanan,
		       t.nominal, t.tanggal_bayar, t.metode,
		       COALESCE(NULLIF(concat_ws(' ', du.nama_depan, du.nama_belakang), ''),
		                recorder.username, recorder.email, 'Pengurus'),
		       t.catatan, t.saldo_sebelum, t.saldo_sesudah,
		       COALESCE((
		         SELECT json_agg(json_build_object(
		           'id_tagihan', ap.id_tagihan, 'periode', ts.periode, 'nominal', ap.nominal
		         ) ORDER BY ts.periode)
		         FROM alokasi_pembayaran ap
		         JOIN tagihan_simpanan ts ON ts.id_tagihan = ap.id_tagihan
		         WHERE ap.id_transaksi = t.id_transaksi
		       ), '[]'::json)
		FROM transaksi_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		JOIN individu i ON i.id_individu = a.id_individu
		JOIN users recorder ON recorder.id_user = t.dicatat_oleh
		LEFT JOIN individu du ON du.id_individu = recorder.id_individu
		WHERE a.id_koperasi = $1 AND t.id_transaksi = $2`,
		koperasiID, transactionID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	if !rows.Next() {
		if err := rows.Err(); err != nil {
			return nil, err
		}
		return nil, ErrNotFound
	}
	item, err := scanTransaction(rows)
	if err != nil {
		return nil, err
	}
	return &item, rows.Err()
}

func scanTransaction(row interface{ Scan(...any) error }) (models.TransaksiSimpanan, error) {
	var item models.TransaksiSimpanan
	var paidAt time.Time
	var allocations []byte
	if err := row.Scan(
		&item.IDTransaksi, &item.NoReferensi, &item.IDAnggota, &item.NoAnggota,
		&item.Nama, &item.JenisSimpanan, &item.Nominal, &paidAt, &item.Metode,
		&item.DicatatOleh, &item.Catatan, &item.SaldoSebelum, &item.SaldoSesudah,
		&allocations,
	); err != nil {
		return item, err
	}
	item.TanggalBayar = paidAt.Format("2006-01-02")
	item.Alokasi = make([]models.AlokasiSimpanan, 0)
	if err := json.Unmarshal(allocations, &item.Alokasi); err != nil {
		return item, err
	}
	return item, nil
}

func (r *SimpananRepository) MemberSavingsInfo(
	ctx context.Context,
	koperasiID, memberID int,
) (*SimpananMemberRecord, error) {
	return r.memberRecord(ctx, `
		SELECT a.id_anggota, a.no_anggota, concat_ws(' ', i.nama_depan, i.nama_belakang),
		       a.status_keanggotaan, a.tanggal_masuk
		FROM anggota a JOIN individu i ON i.id_individu = a.id_individu
		WHERE a.id_koperasi = $1 AND a.id_anggota = $2`,
		koperasiID, memberID)
}

func (r *SimpananRepository) MemberInvoices(
	ctx context.Context,
	memberID int,
	today time.Time,
	outstandingOnly bool,
	ascending bool,
) ([]models.TagihanSimpanan, error) {
	order := "DESC"
	if ascending {
		order = "ASC"
	}
	outstanding := ""
	if outstandingOnly {
		outstanding = " AND t.nominal > t.terbayar"
	}
	rows, err := r.db.Query(ctx, fmt.Sprintf(`
		SELECT t.id_tagihan, t.no_tagihan, a.id_anggota, a.no_anggota,
		       concat_ws(' ', i.nama_depan, i.nama_belakang), t.jenis_simpanan,
		       t.periode, t.nominal, t.terbayar, t.nominal - t.terbayar,
		       t.jatuh_tempo, %s, (
		         SELECT MAX(tx.tanggal_bayar)
		         FROM alokasi_pembayaran ap
		         JOIN transaksi_simpanan tx ON tx.id_transaksi = ap.id_transaksi
		         WHERE ap.id_tagihan = t.id_tagihan
		       )
		FROM tagihan_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		JOIN individu i ON i.id_individu = a.id_individu
		WHERE a.id_anggota = $1%s
		ORDER BY t.periode %s, t.id_tagihan %s`,
		derivedStatusSQL("$2"), outstanding, order, order,
	), memberID, today.Format("2006-01-02"))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]models.TagihanSimpanan, 0)
	for rows.Next() {
		var item models.TagihanSimpanan
		var due time.Time
		var lastPaid *time.Time
		if err := rows.Scan(
			&item.IDTagihan, &item.NoTagihan, &item.IDAnggota, &item.NoAnggota,
			&item.Nama, &item.JenisSimpanan, &item.Periode, &item.Nominal,
			&item.Terbayar, &item.Sisa, &due, &item.Status, &lastPaid,
		); err != nil {
			return nil, err
		}
		item.JatuhTempo = due.Format("2006-01-02")
		if lastPaid != nil {
			date := lastPaid.Format("2006-01-02")
			item.TanggalBayarTerakhir = &date
		}
		result = append(result, item)
	}
	return result, rows.Err()
}

func (r *SimpananRepository) MemberOverdueTotal(
	ctx context.Context,
	memberID int,
	today time.Time,
) (int64, error) {
	var total int64
	err := r.db.QueryRow(ctx, `
		SELECT COALESCE(SUM(nominal - terbayar), 0)
		FROM tagihan_simpanan
		WHERE id_anggota = $1 AND nominal > terbayar AND jatuh_tempo < $2::date`,
		memberID, today.Format("2006-01-02"),
	).Scan(&total)
	return total, err
}

func (r *SimpananRepository) EffectiveConfigurationFilled(
	ctx context.Context,
	koperasiID int,
	period string,
) (bool, error) {
	var filled bool
	err := r.db.QueryRow(ctx, `
		SELECT COALESCE((
		  SELECT nominal_pokok > 0 OR nominal_wajib > 0
		  FROM riwayat_konfigurasi_simpanan
		  WHERE id_koperasi = $1 AND berlaku_mulai <= $2
		  ORDER BY berlaku_mulai DESC LIMIT 1
		), FALSE)`,
		koperasiID, period,
	).Scan(&filled)
	return filled, err
}
