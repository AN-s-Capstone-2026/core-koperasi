package repositories

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

type SimpananRepository struct {
	db Querier
}

func NewSimpananRepository(db *pgxpool.Pool) *SimpananRepository {
	return &SimpananRepository{db: db}
}

func (r *SimpananRepository) WithTx(tx pgx.Tx) *SimpananRepository {
	return &SimpananRepository{db: tx}
}

func (r *SimpananRepository) HasCooperativePermission(
	ctx context.Context,
	userID, koperasiID int,
	permission string,
	today time.Time,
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
		)`,
		userID, koperasiID, permission, today.Format("2006-01-02"),
	).Scan(&allowed)
	return allowed, err
}

func (r *SimpananRepository) LockCooperative(ctx context.Context, koperasiID int) error {
	var id int
	err := r.db.QueryRow(ctx,
		`SELECT id_koperasi FROM koperasi WHERE id_koperasi = $1 FOR UPDATE`,
		koperasiID,
	).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	return err
}

func (r *SimpananRepository) ShareLockCooperative(ctx context.Context, koperasiID int) error {
	var id int
	err := r.db.QueryRow(ctx,
		`SELECT id_koperasi FROM koperasi WHERE id_koperasi = $1 FOR SHARE`,
		koperasiID,
	).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	return err
}

func (r *SimpananRepository) UserName(ctx context.Context, userID int) (string, error) {
	var name string
	err := r.db.QueryRow(ctx, `
		SELECT COALESCE(NULLIF(concat_ws(' ', i.nama_depan, i.nama_belakang), ''),
		                u.username, u.email, 'Pengurus')
		FROM users u LEFT JOIN individu i ON i.id_individu = u.id_individu
		WHERE u.id_user = $1`,
		userID,
	).Scan(&name)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	return name, err
}

func (r *SimpananRepository) ConfigurationHistory(
	ctx context.Context,
	koperasiID int,
) ([]models.RiwayatKonfigurasiSimpanan, error) {
	rows, err := r.db.Query(ctx, `
		SELECT h.id_konfigurasi, h.nominal_pokok, h.nominal_wajib,
		       h.jatuh_tempo_hari, h.berlaku_mulai,
		       COALESCE(NULLIF(concat_ws(' ', i.nama_depan, i.nama_belakang), ''), u.username, u.email, 'Pengurus'),
		       h.diperbarui_pada
		FROM riwayat_konfigurasi_simpanan h
		JOIN users u ON u.id_user = h.diperbarui_oleh
		LEFT JOIN individu i ON i.id_individu = u.id_individu
		WHERE h.id_koperasi = $1
		ORDER BY h.berlaku_mulai`,
		koperasiID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]models.RiwayatKonfigurasiSimpanan, 0)
	for rows.Next() {
		var row models.RiwayatKonfigurasiSimpanan
		var updatedAt time.Time
		if err := rows.Scan(
			&row.IDKonfigurasi, &row.NominalPokok, &row.NominalWajib,
			&row.JatuhTempoHari, &row.BerlakuMulai, &row.DiperbaruiOleh, &updatedAt,
		); err != nil {
			return nil, err
		}
		row.DiperbaruiPada = updatedAt.UTC().Format(time.RFC3339)
		result = append(result, row)
	}
	return result, rows.Err()
}

func (r *SimpananRepository) EffectiveConfiguration(
	ctx context.Context,
	koperasiID int,
	periode string,
) (*models.RiwayatKonfigurasiSimpanan, error) {
	var row models.RiwayatKonfigurasiSimpanan
	var updatedAt time.Time
	err := r.db.QueryRow(ctx, `
		SELECT h.id_konfigurasi, h.nominal_pokok, h.nominal_wajib,
		       h.jatuh_tempo_hari, h.berlaku_mulai,
		       COALESCE(NULLIF(concat_ws(' ', i.nama_depan, i.nama_belakang), ''), u.username, u.email, 'Pengurus'),
		       h.diperbarui_pada
		FROM riwayat_konfigurasi_simpanan h
		JOIN users u ON u.id_user = h.diperbarui_oleh
		LEFT JOIN individu i ON i.id_individu = u.id_individu
		WHERE h.id_koperasi = $1 AND h.berlaku_mulai <= $2
		ORDER BY h.berlaku_mulai DESC
		LIMIT 1`,
		koperasiID, periode,
	).Scan(
		&row.IDKonfigurasi, &row.NominalPokok, &row.NominalWajib,
		&row.JatuhTempoHari, &row.BerlakuMulai, &row.DiperbaruiOleh, &updatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	row.DiperbaruiPada = updatedAt.UTC().Format(time.RFC3339)
	return &row, nil
}

func (r *SimpananRepository) UpsertConfiguration(
	ctx context.Context,
	koperasiID, userID int,
	nominalPokok, nominalWajib int64,
	dueDay int,
	periode string,
) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO riwayat_konfigurasi_simpanan
		  (id_koperasi, nominal_pokok, nominal_wajib, jatuh_tempo_hari,
		   berlaku_mulai, diperbarui_oleh, diperbarui_pada)
		VALUES ($1, $2, $3, $4, $5, $6, NOW())
		ON CONFLICT (id_koperasi, berlaku_mulai) DO UPDATE SET
		  nominal_pokok = EXCLUDED.nominal_pokok,
		  nominal_wajib = EXCLUDED.nominal_wajib,
		  jatuh_tempo_hari = EXCLUDED.jatuh_tempo_hari,
		  diperbarui_oleh = EXCLUDED.diperbarui_oleh,
		  diperbarui_pada = EXCLUDED.diperbarui_pada`,
		koperasiID, nominalPokok, nominalWajib, dueDay, periode, userID,
	)
	return err
}

func (r *SimpananRepository) UpdateConfigurationSnapshot(
	ctx context.Context,
	koperasiID int,
	nowPeriod string,
) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO konfigurasi_simpanan
		  (id_koperasi, nominal_pokok, nominal_wajib, jatuh_tempo_hari,
		   berlaku_mulai, diperbarui_oleh, diperbarui_pada)
		SELECT $1, h.nominal_pokok, h.nominal_wajib, h.jatuh_tempo_hari,
		       h.berlaku_mulai, h.diperbarui_oleh, h.diperbarui_pada
		FROM riwayat_konfigurasi_simpanan h
		WHERE h.id_koperasi = $1 AND h.berlaku_mulai <= $2
		ORDER BY h.berlaku_mulai DESC
		LIMIT 1
		ON CONFLICT (id_koperasi) DO UPDATE SET
		  nominal_pokok = EXCLUDED.nominal_pokok,
		  nominal_wajib = EXCLUDED.nominal_wajib,
		  jatuh_tempo_hari = EXCLUDED.jatuh_tempo_hari,
		  berlaku_mulai = EXCLUDED.berlaku_mulai,
		  diperbarui_oleh = EXCLUDED.diperbarui_oleh,
		  diperbarui_pada = EXCLUDED.diperbarui_pada`,
		koperasiID, nowPeriod,
	)
	return err
}

func (r *SimpananRepository) ListOverrides(
	ctx context.Context,
	koperasiID int,
	from, through *string,
	limit, offset int,
) ([]models.OverrideNominalSimpanan, int, error) {
	clauses := []string{"n.id_koperasi = $1"}
	args := []any{koperasiID}
	if from != nil {
		args = append(args, *from)
		clauses = append(clauses, fmt.Sprintf("n.periode >= $%d", len(args)))
	}
	if through != nil {
		args = append(args, *through)
		clauses = append(clauses, fmt.Sprintf("n.periode <= $%d", len(args)))
	}
	where := strings.Join(clauses, " AND ")
	var total int
	if err := r.db.QueryRow(ctx,
		`SELECT COUNT(*) FROM nominal_simpanan_periode n WHERE `+where,
		args...,
	).Scan(&total); err != nil {
		return nil, 0, err
	}
	args = append(args, limit, offset)
	rows, err := r.db.Query(ctx, fmt.Sprintf(`
		SELECT n.periode, n.nominal_wajib,
		       COALESCE(NULLIF(concat_ws(' ', i.nama_depan, i.nama_belakang), ''), u.username, u.email, 'Pengurus'),
		       n.diubah_pada
		FROM nominal_simpanan_periode n
		JOIN users u ON u.id_user = n.diubah_oleh
		LEFT JOIN individu i ON i.id_individu = u.id_individu
		WHERE %s
		ORDER BY n.periode
		LIMIT $%d OFFSET $%d`, where, len(args)-1, len(args)),
		args...,
	)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	result := make([]models.OverrideNominalSimpanan, 0)
	for rows.Next() {
		var item models.OverrideNominalSimpanan
		var changedAt time.Time
		if err := rows.Scan(&item.Periode, &item.NominalWajib, &item.DiubahOleh, &changedAt); err != nil {
			return nil, 0, err
		}
		item.DiubahPada = changedAt.UTC().Format(time.RFC3339)
		result = append(result, item)
	}
	return result, total, rows.Err()
}

func (r *SimpananRepository) UpsertOverride(
	ctx context.Context,
	koperasiID, userID int,
	periode string,
	nominal int64,
) error {
	if nominal == 0 {
		_, err := r.db.Exec(ctx,
			`DELETE FROM nominal_simpanan_periode WHERE id_koperasi = $1 AND periode = $2`,
			koperasiID, periode,
		)
		return err
	}
	_, err := r.db.Exec(ctx, `
		INSERT INTO nominal_simpanan_periode
		  (id_koperasi, periode, nominal_wajib, diubah_oleh, diubah_pada)
		VALUES ($1, $2, $3, $4, NOW())
		ON CONFLICT (id_koperasi, periode) DO UPDATE SET
		  nominal_wajib = EXCLUDED.nominal_wajib,
		  diubah_oleh = EXCLUDED.diubah_oleh,
		  diubah_pada = EXCLUDED.diubah_pada`,
		koperasiID, periode, nominal, userID,
	)
	return err
}

type SimpananMember struct {
	IDAnggota    int
	NoAnggota    string
	Nama         string
	TanggalMasuk time.Time
}

func (r *SimpananRepository) ActiveMembers(
	ctx context.Context,
	koperasiID int,
) ([]SimpananMember, error) {
	rows, err := r.db.Query(ctx, `
		SELECT a.id_anggota, a.no_anggota, concat_ws(' ', i.nama_depan, i.nama_belakang),
		       a.tanggal_masuk
		FROM anggota a
		JOIN individu i ON i.id_individu = a.id_individu
		WHERE a.id_koperasi = $1 AND a.status_keanggotaan = 'Aktif'
		ORDER BY a.id_anggota`,
		koperasiID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]SimpananMember, 0)
	for rows.Next() {
		var member SimpananMember
		if err := rows.Scan(&member.IDAnggota, &member.NoAnggota, &member.Nama, &member.TanggalMasuk); err != nil {
			return nil, err
		}
		result = append(result, member)
	}
	return result, rows.Err()
}

func (r *SimpananRepository) Overrides(
	ctx context.Context,
	koperasiID int,
) (map[string]int64, error) {
	rows, err := r.db.Query(ctx,
		`SELECT periode, nominal_wajib FROM nominal_simpanan_periode WHERE id_koperasi = $1`,
		koperasiID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make(map[string]int64)
	for rows.Next() {
		var period string
		var amount int64
		if err := rows.Scan(&period, &amount); err != nil {
			return nil, err
		}
		result[period] = amount
	}
	return result, rows.Err()
}

func (r *SimpananRepository) InsertInvoice(
	ctx context.Context,
	memberID int,
	number, kind, period string,
	amount int64,
	due time.Time,
) (bool, error) {
	tag, err := r.db.Exec(ctx, `
		INSERT INTO tagihan_simpanan
		  (no_tagihan, id_anggota, jenis_simpanan, periode, nominal, jatuh_tempo)
		VALUES ($1, $2, $3, $4, $5, $6)
		ON CONFLICT (id_anggota, jenis_simpanan, periode) DO NOTHING`,
		number, memberID, kind, period, amount, due.Format("2006-01-02"),
	)
	return tag.RowsAffected() == 1, err
}

func (r *SimpananRepository) HasInvoiceForMemberType(
	ctx context.Context,
	memberID int,
	kind string,
) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS (
			SELECT 1 FROM tagihan_simpanan
			WHERE id_anggota = $1 AND jenis_simpanan = $2
		)`,
		memberID, kind,
	).Scan(&exists)
	return exists, err
}

type InvoiceForUpdate struct {
	IDTagihan int64
	IDAnggota int
	NoAnggota string
	Jenis     string
	Periode   string
	Nominal   int64
	Terbayar  int64
	DueDate   time.Time
}

func (r *SimpananRepository) InvoicesForRecalculation(
	ctx context.Context,
	koperasiID int,
	start, end string,
) ([]InvoiceForUpdate, error) {
	rows, err := r.db.Query(ctx, `
		SELECT t.id_tagihan, t.id_anggota, a.no_anggota, t.jenis_simpanan, t.periode,
		       t.nominal, t.terbayar, t.jatuh_tempo
		FROM tagihan_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		WHERE a.id_koperasi = $1 AND t.periode >= $2 AND t.periode <= $3
		FOR UPDATE OF t`,
		koperasiID, start, end,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]InvoiceForUpdate, 0)
	for rows.Next() {
		var item InvoiceForUpdate
		if err := rows.Scan(
			&item.IDTagihan, &item.IDAnggota, &item.NoAnggota, &item.Jenis, &item.Periode,
			&item.Nominal, &item.Terbayar, &item.DueDate,
		); err != nil {
			return nil, err
		}
		result = append(result, item)
	}
	return result, rows.Err()
}

func (r *SimpananRepository) ExistingInvoiceKeys(
	ctx context.Context,
	koperasiID int,
	start, end string,
) (map[string]struct{}, error) {
	rows, err := r.db.Query(ctx, `
		SELECT t.id_anggota, t.jenis_simpanan, t.periode
		FROM tagihan_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		WHERE a.id_koperasi = $1 AND t.periode >= $2 AND t.periode <= $3`,
		koperasiID, start, end,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make(map[string]struct{})
	for rows.Next() {
		var memberID int
		var kind, period string
		if err := rows.Scan(&memberID, &kind, &period); err != nil {
			return nil, err
		}
		result[fmt.Sprintf("%d:%s:%s", memberID, kind, period)] = struct{}{}
	}
	return result, rows.Err()
}

func (r *SimpananRepository) UpdateInvoice(
	ctx context.Context,
	id int64,
	amount int64,
	due time.Time,
) error {
	_, err := r.db.Exec(ctx,
		`UPDATE tagihan_simpanan SET nominal = $1, jatuh_tempo = $2 WHERE id_tagihan = $3`,
		amount, due.Format("2006-01-02"), id,
	)
	return err
}

func (r *SimpananRepository) ListInvoices(
	ctx context.Context,
	koperasiID int,
	kind, period, status, search, orderBy, direction string,
	today time.Time,
	limit, offset int,
) ([]models.TagihanSimpanan, int, error) {
	conditions := []string{"a.id_koperasi = $1"}
	args := []any{koperasiID}
	if kind != "" {
		args = append(args, kind)
		conditions = append(conditions, fmt.Sprintf("t.jenis_simpanan = $%d", len(args)))
	}
	if period != "" {
		args = append(args, period)
		conditions = append(conditions, fmt.Sprintf("t.periode = $%d", len(args)))
	}
	if status != "" {
		args = append(args, today.Format("2006-01-02"))
		statusArg := fmt.Sprintf("$%d", len(args))
		conditions = append(conditions, "("+derivedStatusSQL(statusArg)+fmt.Sprintf(") = $%d", len(args)+1))
		args = append(args, status)
	}
	if search != "" {
		args = append(args, "%"+search+"%")
		searchArg := fmt.Sprintf("$%d", len(args))
		conditions = append(conditions, fmt.Sprintf(
			"(concat_ws(' ', i.nama_depan, i.nama_belakang) ILIKE %s OR a.no_anggota ILIKE %s OR t.no_tagihan ILIKE %s)",
			searchArg, searchArg, searchArg,
		))
	}
	where := strings.Join(conditions, " AND ")
	var total int
	countQuery := `SELECT COUNT(*) FROM tagihan_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		JOIN individu i ON i.id_individu = a.id_individu WHERE ` + where
	if err := r.db.QueryRow(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	sortColumns := map[string]string{
		"periode":     "t.periode",
		"nama":        "lower(concat_ws(' ', i.nama_depan, i.nama_belakang))",
		"sisa":        "(t.nominal - t.terbayar)",
		"jatuh_tempo": "t.jatuh_tempo",
	}
	sort := sortColumns[orderBy]
	baseArgCount := len(args)
	queryArgs := append(append([]any(nil), args...), today.Format("2006-01-02"), limit, offset)
	query := fmt.Sprintf(`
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
		WHERE %s
		ORDER BY %s %s, t.periode %s, a.id_anggota
		LIMIT $%d OFFSET $%d`,
		derivedStatusSQL(fmt.Sprintf("$%d", baseArgCount+1)), where,
		sort, strings.ToUpper(direction), strings.ToUpper(direction),
		baseArgCount+2, baseArgCount+3,
	)
	rows, err := r.db.Query(ctx, query, queryArgs...)
	if err != nil {
		return nil, 0, err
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
			return nil, 0, err
		}
		item.JatuhTempo = due.Format("2006-01-02")
		if lastPaid != nil {
			paid := lastPaid.Format("2006-01-02")
			item.TanggalBayarTerakhir = &paid
		}
		result = append(result, item)
	}
	return result, total, rows.Err()
}

func derivedStatusSQL(todayArg string) string {
	return fmt.Sprintf(`CASE
		WHEN t.nominal - t.terbayar <= 0 THEN 'Lunas'
		WHEN %s::date > t.jatuh_tempo THEN 'Jatuh Tempo'
		WHEN t.terbayar > 0 THEN 'Dibayar Sebagian'
		ELSE 'Belum Dibayar' END`, todayArg)
}

func (r *SimpananRepository) InvoiceSummary(
	ctx context.Context,
	koperasiID int,
	period string,
	today time.Time,
) (*models.RingkasanTagihanSimpanan, error) {
	result := &models.RingkasanTagihanSimpanan{PeriodeBerjalan: period}
	err := r.db.QueryRow(ctx, `
		SELECT
		  COALESCE(SUM(t.nominal - t.terbayar)
		    FILTER (WHERE t.nominal > t.terbayar AND t.jatuh_tempo < $2::date), 0),
		  COUNT(DISTINCT a.id_anggota)
		    FILTER (WHERE t.nominal > t.terbayar AND t.jatuh_tempo < $2::date),
		  COUNT(*) FILTER (
		    WHERE t.periode <= $3 AND t.nominal > t.terbayar AND t.jatuh_tempo < $2::date
		  ),
		  -- docs/api/06 S6: total_terbayar_bulan_ini = SUM(alokasi) dari
		  -- transaksi dengan tanggal_bayar di bulan periode_berjalan, bukan
		  -- cache terbayar tagihan yang periodenya bulan itu.
		  COALESCE((
		    SELECT SUM(ap.nominal)
		    FROM alokasi_pembayaran ap
		    JOIN transaksi_simpanan tx ON tx.id_transaksi = ap.id_transaksi
		    JOIN anggota ax ON ax.id_anggota = tx.id_anggota
		    WHERE ax.id_koperasi = $1
		      AND tx.tanggal_bayar >= ($3 || '-01')::date
		      AND tx.tanggal_bayar < (($3 || '-01')::date + INTERVAL '1 month')
		  ), 0)
		FROM tagihan_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		WHERE a.id_koperasi = $1`,
		koperasiID, today.Format("2006-01-02"), period,
	).Scan(
		&result.TotalTunggakan, &result.JumlahAnggotaMenunggak,
		&result.JumlahTagihanJatuhTempo, &result.TotalTerbayarBulanIni,
	)
	return result, err
}

type MatrixInvoice struct {
	IDAnggota int
	NoAnggota string
	Nama      string
	IDTagihan *int64
	Periode   *string
	Nominal   *int64
	Terbayar  *int64
	Sisa      *int64
	Due       *time.Time
	Status    *string
}

func (r *SimpananRepository) MatrixInvoices(
	ctx context.Context,
	koperasiID, year int,
	kind string,
	today time.Time,
	limit, offset int,
) ([]MatrixInvoice, int, error) {
	start, end := fmt.Sprintf("%04d-01", year), fmt.Sprintf("%04d-12", year)
	var total int
	if err := r.db.QueryRow(ctx, `
		SELECT COUNT(DISTINCT a.id_anggota)
		FROM tagihan_simpanan t
		JOIN anggota a ON a.id_anggota = t.id_anggota
		WHERE a.id_koperasi = $1 AND t.jenis_simpanan = $2
		  AND t.periode >= $3 AND t.periode <= $4`,
		koperasiID, kind, start, end,
	).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := r.db.Query(ctx, `
		WITH anggota_terpilih AS (
		  SELECT DISTINCT a.id_anggota, a.no_anggota,
		         concat_ws(' ', i.nama_depan, i.nama_belakang) AS nama
		  FROM tagihan_simpanan t
		  JOIN anggota a ON a.id_anggota = t.id_anggota
		  JOIN individu i ON i.id_individu = a.id_individu
		  WHERE a.id_koperasi = $1 AND t.jenis_simpanan = $2
		    AND t.periode >= $3 AND t.periode <= $4
		), halaman AS (
		  SELECT * FROM anggota_terpilih ORDER BY lower(nama), id_anggota
		  LIMIT $5 OFFSET $6
		)
		SELECT h.id_anggota, h.no_anggota, h.nama,
		       t.id_tagihan, t.periode, t.nominal, t.terbayar,
		       CASE WHEN t.id_tagihan IS NULL THEN NULL ELSE t.nominal - t.terbayar END,
		       t.jatuh_tempo,
		       CASE WHEN t.id_tagihan IS NULL THEN NULL ELSE `+derivedStatusSQL("$7")+` END
		FROM halaman h
		LEFT JOIN tagihan_simpanan t
		  ON t.id_anggota = h.id_anggota AND t.jenis_simpanan = $2
		 AND t.periode >= $3 AND t.periode <= $4
		ORDER BY lower(h.nama), h.id_anggota, t.periode`,
		koperasiID, kind, start, end, limit, offset, today.Format("2006-01-02"),
	)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	result := make([]MatrixInvoice, 0)
	for rows.Next() {
		var item MatrixInvoice
		if err := rows.Scan(
			&item.IDAnggota, &item.NoAnggota, &item.Nama, &item.IDTagihan,
			&item.Periode, &item.Nominal, &item.Terbayar, &item.Sisa,
			&item.Due, &item.Status,
		); err != nil {
			return nil, 0, err
		}
		result = append(result, item)
	}
	return result, total, rows.Err()
}

func (r *SimpananRepository) FirstConfigurationPeriod(
	ctx context.Context,
	koperasiID int,
) (*string, error) {
	var period string
	err := r.db.QueryRow(ctx,
		`SELECT berlaku_mulai FROM riwayat_konfigurasi_simpanan
		 WHERE id_koperasi = $1 ORDER BY berlaku_mulai LIMIT 1`,
		koperasiID,
	).Scan(&period)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &period, nil
}

func (r *SimpananRepository) NextConfigurationPeriod(
	ctx context.Context,
	koperasiID int,
	period string,
) (*string, error) {
	var next string
	err := r.db.QueryRow(ctx,
		`SELECT berlaku_mulai FROM riwayat_konfigurasi_simpanan
		 WHERE id_koperasi = $1 AND berlaku_mulai > $2
		 ORDER BY berlaku_mulai LIMIT 1`,
		koperasiID, period,
	).Scan(&next)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &next, nil
}
