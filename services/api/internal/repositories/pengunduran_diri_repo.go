package repositories

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

type PengunduranDiriRepository struct {
	db Querier
}

func NewPengunduranDiriRepository(db *pgxpool.Pool) *PengunduranDiriRepository {
	return &PengunduranDiriRepository{db: db}
}

func (r *PengunduranDiriRepository) WithTx(tx pgx.Tx) *PengunduranDiriRepository {
	return &PengunduranDiriRepository{db: tx}
}

type PengunduranDiriMember struct {
	IDAnggota     int
	IDKoperasi    int
	IDIndividu    int
	IDUser        *int
	NoAnggota     string
	NamaLengkap   string
	Status        string
	TanggalMasuk  time.Time
	TanggalKeluar *time.Time
}

type EndedJabatan struct {
	IDJabatan   int
	NamaJabatan string
}

type PengunduranDiriRecord struct {
	IDPengajuan            string
	IDKoperasi             int
	IDAnggota              int
	NoAnggota              string
	NamaAnggota            string
	TanggalPengajuan       time.Time
	Alasan                 string
	Status                 string
	PernyataanDisetujui    bool
	Dokumen                []models.BerkasPengunduranDiri
	CatatanPengurus        *string
	AlasanPenolakan        *string
	PemberitahuanKewajiban *string
	BeritaAcaraDibuat      bool
	Penyelesaian           *models.InfoPenyelesaianPengunduranDiri
	DiprosesOleh           *int
	UpdatedAt              time.Time
}

func (r *PengunduranDiriRepository) DefaultKoperasiID(ctx context.Context) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `SELECT id_koperasi FROM koperasi ORDER BY id_koperasi LIMIT 1`).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	return id, err
}

// KoperasiForReviewer menurunkan koperasi tempat user berwenang meninjau
// pengajuan: jabatan struktural aktif lebih dulu, lalu pengelola aktif, lalu
// keanggotaan aktif.
//
// Dipakai `GET /pengunduran-diri` agar daftar yang dilihat pengurus adalah
// koperasi miliknya, bukan koperasi pertama yang ada di database.
func (r *PengunduranDiriRepository) KoperasiForReviewer(ctx context.Context, userID int) (int, error) {
	var id int
	err := r.db.QueryRow(ctx, `
		SELECT koperasi_id FROM (
			SELECT a.id_koperasi AS koperasi_id, 0 AS prioritas
			FROM users u
			JOIN anggota a ON a.id_individu = u.id_individu
			JOIN jabatan_anggota ja ON ja.id_anggota = a.id_anggota
			JOIN struktural st
			  ON st.id_koperasi = a.id_koperasi
			 AND st.id_jabatan = ja.id_jabatan
			 AND st.status = 'Aktif'
			WHERE u.id_user = $1 AND ja.status = 'Aktif'
			UNION ALL
			SELECT p.id_koperasi, 1
			FROM users u
			JOIN pengelola p ON p.id_individu = u.id_individu
			WHERE u.id_user = $1 AND p.status = 'Aktif'
			UNION ALL
			SELECT a.id_koperasi, 2
			FROM users u
			JOIN anggota a ON a.id_individu = u.id_individu
			WHERE u.id_user = $1
		) AS k
		ORDER BY prioritas, koperasi_id
		LIMIT 1
	`, userID).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	return id, err
}

func (r *PengunduranDiriRepository) MemberByUser(ctx context.Context, userID int) (*PengunduranDiriMember, error) {
	return r.findMember(ctx, `
		SELECT a.id_anggota, a.id_koperasi, a.id_individu, u.id_user,
		       a.no_anggota,
		       TRIM(CONCAT(i.nama_depan, ' ', COALESCE(i.nama_belakang, ''))),
		       a.status_keanggotaan, a.tanggal_masuk, a.tanggal_keluar
		FROM users u
		JOIN anggota a ON a.id_individu = u.id_individu
		JOIN individu i ON i.id_individu = a.id_individu
		WHERE u.id_user = $1
		ORDER BY a.created_at DESC
		LIMIT 1`, userID)
}

func (r *PengunduranDiriRepository) MemberByID(ctx context.Context, idAnggota int) (*PengunduranDiriMember, error) {
	return r.findMember(ctx, `
		SELECT a.id_anggota, a.id_koperasi, a.id_individu, u.id_user,
		       a.no_anggota,
		       TRIM(CONCAT(i.nama_depan, ' ', COALESCE(i.nama_belakang, ''))),
		       a.status_keanggotaan, a.tanggal_masuk, a.tanggal_keluar
		FROM anggota a
		JOIN individu i ON i.id_individu = a.id_individu
		LEFT JOIN users u ON u.id_individu = a.id_individu
		WHERE a.id_anggota = $1`, idAnggota)
}

func (r *PengunduranDiriRepository) LockMember(ctx context.Context, idAnggota int) (*PengunduranDiriMember, error) {
	var lockedID int
	err := r.db.QueryRow(ctx, `SELECT id_anggota FROM anggota WHERE id_anggota = $1 FOR UPDATE`, idAnggota).Scan(&lockedID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return r.MemberByID(ctx, idAnggota)
}

func (r *PengunduranDiriRepository) findMember(ctx context.Context, query string, arg any) (*PengunduranDiriMember, error) {
	var m PengunduranDiriMember
	err := r.db.QueryRow(ctx, query, arg).Scan(
		&m.IDAnggota, &m.IDKoperasi, &m.IDIndividu, &m.IDUser,
		&m.NoAnggota, &m.NamaLengkap, &m.Status, &m.TanggalMasuk, &m.TanggalKeluar,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &m, nil
}

func (r *PengunduranDiriRepository) GetKetentuan(ctx context.Context, idKoperasi int) (*models.KetentuanPengunduranDiri, error) {
	var k models.KetentuanPengunduranDiri
	var rawDokumen []byte
	err := r.db.QueryRow(ctx, `
		SELECT sumber_ketentuan, catatan_masa_pemberitahuan,
		       catatan_penyelesaian_kewajiban, catatan_pencairan_simpanan,
		       dokumen_wajib
		FROM ketentuan_pengunduran_diri
		WHERE id_koperasi = $1`, idKoperasi,
	).Scan(
		&k.SumberKetentuan, &k.CatatanMasaPemberitahuan,
		&k.CatatanPenyelesaianKewajiban, &k.CatatanPencairanSimpanan,
		&rawDokumen,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	k.IsMock = false
	k.DokumenWajib = []models.SyaratDokumenPengunduranDiri{}
	if len(rawDokumen) > 0 {
		if err := json.Unmarshal(rawDokumen, &k.DokumenWajib); err != nil {
			return nil, fmt.Errorf("unmarshal dokumen_wajib: %w", err)
		}
	}
	return &k, nil
}

func (r *PengunduranDiriRepository) tableExists(ctx context.Context, tableName string) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `SELECT to_regclass($1) IS NOT NULL`, "public."+tableName).Scan(&exists)
	return exists, err
}

func (r *PengunduranDiriRepository) BuildRingkasanKeuangan(ctx context.Context, idAnggota int, today time.Time) (*models.RingkasanKeuanganPengunduranDiri, error) {
	ringkasan := &models.RingkasanKeuanganPengunduranDiri{
		IsMock:           false,
		RincianKewajiban: []models.RincianKewajibanAnggota{},
		JabatanAktif:     []string{},
	}

	hasTagihan, err := r.tableExists(ctx, "tagihan_simpanan")
	if err != nil {
		return nil, err
	}
	if hasTagihan {
		if err := r.db.QueryRow(ctx, `
			SELECT COALESCE(SUM(CASE WHEN jenis_simpanan = 'Pokok' THEN terbayar ELSE 0 END), 0),
			       COALESCE(SUM(CASE WHEN jenis_simpanan = 'Wajib' THEN terbayar ELSE 0 END), 0)
			FROM tagihan_simpanan
			WHERE id_anggota = $1`, idAnggota,
		).Scan(&ringkasan.SimpananPokokTerbayar, &ringkasan.SimpananWajibTerbayar); err != nil {
			return nil, err
		}

		rows, err := r.db.Query(ctx, `
			SELECT id_tagihan, no_tagihan, jenis_simpanan, periode, nominal, terbayar, jatuh_tempo
			FROM tagihan_simpanan
			WHERE id_anggota = $1 AND nominal > terbayar
			ORDER BY periode ASC, id_tagihan ASC`, idAnggota)
		if err != nil {
			return nil, err
		}

		todayDate := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, time.UTC)
		for rows.Next() {
			var idTagihan int64
			var noTagihan, jenis, periode string
			var nominal, terbayar int64
			var jatuhTempo time.Time
			if err := rows.Scan(&idTagihan, &noTagihan, &jenis, &periode, &nominal, &terbayar, &jatuhTempo); err != nil {
				rows.Close()
				return nil, err
			}
			sisa := nominal - terbayar
			if sisa <= 0 {
				continue
			}
			idKewajiban := strings.TrimSpace(noTagihan)
			if idKewajiban == "" {
				idKewajiban = fmt.Sprintf("INV-%s-%s-%d", jenis, periode, idTagihan)
			}
			kategori := "Tunggakan Simpanan Wajib"
			if jenis == "Pokok" {
				kategori = "Simpanan Pokok"
			}
			status := "Belum Dibayar"
			dueDate := time.Date(jatuhTempo.Year(), jatuhTempo.Month(), jatuhTempo.Day(), 0, 0, 0, 0, time.UTC)
			if terbayar > 0 {
				status = "Dibayar Sebagian"
			} else if dueDate.Before(todayDate) {
				status = "Jatuh Tempo"
			}
			periodeCopy := periode
			ringkasan.RincianKewajiban = append(ringkasan.RincianKewajiban, models.RincianKewajibanAnggota{
				IDKewajiban: idKewajiban,
				Kategori:    kategori,
				Deskripsi:   fmt.Sprintf("Simpanan %s — Periode %s", jenis, periode),
				Periode:     &periodeCopy,
				NominalSisa: sisa,
				Status:      status,
			})
			ringkasan.TotalTunggakanSimpanan += sisa
		}
		if err := rows.Err(); err != nil {
			rows.Close()
			return nil, err
		}
		rows.Close()
	}

	hasTransaksi, err := r.tableExists(ctx, "transaksi_simpanan")
	if err != nil {
		return nil, err
	}
	if hasTransaksi {
		if err := r.db.QueryRow(ctx, `
			SELECT COALESCE(SUM(nominal), 0)
			FROM transaksi_simpanan
			WHERE id_anggota = $1 AND jenis_simpanan = 'Sukarela'`, idAnggota,
		).Scan(&ringkasan.SaldoSimpananSukarela); err != nil {
			return nil, err
		}
	}

	posRows, err := r.db.Query(ctx, `
		SELECT j.nama_jabatan
		FROM jabatan_anggota ja
		JOIN jabatan j ON j.id_jabatan = ja.id_jabatan
		WHERE ja.id_anggota = $1 AND ja.status = 'Aktif'
		ORDER BY j.tingkat ASC, j.id_jabatan ASC`, idAnggota)
	if err != nil {
		return nil, err
	}
	defer posRows.Close()

	for posRows.Next() {
		var namaJabatan string
		if err := posRows.Scan(&namaJabatan); err != nil {
			return nil, err
		}
		ringkasan.JabatanAktif = append(ringkasan.JabatanAktif, namaJabatan)
	}
	if err := posRows.Err(); err != nil {
		return nil, err
	}

	ringkasan.TotalSimpananTercatat = ringkasan.SimpananPokokTerbayar + ringkasan.SimpananWajibTerbayar + ringkasan.SaldoSimpananSukarela
	ringkasan.TotalSeluruhKewajiban = ringkasan.TotalTunggakanSimpanan + ringkasan.TotalKewajibanLain
	bersih := ringkasan.TotalSimpananTercatat - ringkasan.TotalSeluruhKewajiban
	if bersih < 0 {
		bersih = 0
	}
	ringkasan.EstimasiHakBersih = bersih

	return ringkasan, nil
}

const pengunduranDiriSelectColumns = `
	SELECT p.id_pengajuan, p.id_koperasi, p.id_anggota, a.no_anggota,
	       TRIM(CONCAT(i.nama_depan, ' ', COALESCE(i.nama_belakang, ''))),
	       p.tanggal_pengajuan, p.alasan, p.status, p.pernyataan_disetujui,
	       p.dokumen, p.catatan_pengurus, p.alasan_penolakan,
	       p.pemberitahuan_kewajiban, p.berita_acara_dibuat,
	       p.penyelesaian, p.diproses_oleh, p.updated_at
	FROM pengunduran_diri_anggota p
	JOIN anggota a ON a.id_anggota = p.id_anggota
	JOIN individu i ON i.id_individu = a.id_individu`

func scanPengunduranDiriRow(row pgx.Row) (*PengunduranDiriRecord, error) {
	var rec PengunduranDiriRecord
	var rawDokumen, rawPenyelesaian []byte
	err := row.Scan(
		&rec.IDPengajuan, &rec.IDKoperasi, &rec.IDAnggota, &rec.NoAnggota, &rec.NamaAnggota,
		&rec.TanggalPengajuan, &rec.Alasan, &rec.Status, &rec.PernyataanDisetujui,
		&rawDokumen, &rec.CatatanPengurus, &rec.AlasanPenolakan,
		&rec.PemberitahuanKewajiban, &rec.BeritaAcaraDibuat,
		&rawPenyelesaian, &rec.DiprosesOleh, &rec.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	rec.Dokumen = []models.BerkasPengunduranDiri{}
	if len(rawDokumen) > 0 {
		if err := json.Unmarshal(rawDokumen, &rec.Dokumen); err != nil {
			return nil, fmt.Errorf("unmarshal dokumen: %w", err)
		}
	}
	if len(rawPenyelesaian) > 0 && string(rawPenyelesaian) != "null" {
		var p models.InfoPenyelesaianPengunduranDiri
		if err := json.Unmarshal(rawPenyelesaian, &p); err != nil {
			return nil, fmt.Errorf("unmarshal penyelesaian: %w", err)
		}
		rec.Penyelesaian = &p
	}
	return &rec, nil
}

func (r *PengunduranDiriRepository) FindLatestByAnggota(ctx context.Context, idAnggota int) (*PengunduranDiriRecord, error) {
	q := pengunduranDiriSelectColumns + `
		WHERE p.id_anggota = $1
		ORDER BY
			CASE WHEN p.status IN ('Diajukan', 'Ditinjau', 'Menunggu_Pelunasan') THEN 0 ELSE 1 END,
			p.created_at DESC,
			p.updated_at DESC
		LIMIT 1`
	return scanPengunduranDiriRow(r.db.QueryRow(ctx, q, idAnggota))
}

func (r *PengunduranDiriRepository) FindByID(ctx context.Context, idPengajuan string) (*PengunduranDiriRecord, error) {
	q := pengunduranDiriSelectColumns + ` WHERE p.id_pengajuan = $1`
	return scanPengunduranDiriRow(r.db.QueryRow(ctx, q, idPengajuan))
}

func (r *PengunduranDiriRepository) LockByID(ctx context.Context, idPengajuan string) (*PengunduranDiriRecord, error) {
	var lockedID string
	err := r.db.QueryRow(ctx, `SELECT id_pengajuan FROM pengunduran_diri_anggota WHERE id_pengajuan = $1 FOR UPDATE`, idPengajuan).Scan(&lockedID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return r.FindByID(ctx, idPengajuan)
}

func (r *PengunduranDiriRepository) List(ctx context.Context, idKoperasi int, statusFilter, queryFilter *string) ([]PengunduranDiriRecord, error) {
	where := ` WHERE p.id_koperasi = $1`
	args := []any{idKoperasi}
	addArg := func(v any) string {
		args = append(args, v)
		return fmt.Sprintf("$%d", len(args))
	}
	if statusFilter != nil && strings.TrimSpace(*statusFilter) != "" {
		where += ` AND p.status = ` + addArg(strings.TrimSpace(*statusFilter))
	}
	if queryFilter != nil && strings.TrimSpace(*queryFilter) != "" {
		pattern := addArg("%" + strings.TrimSpace(*queryFilter) + "%")
		where += ` AND (p.id_pengajuan ILIKE ` + pattern +
			` OR a.no_anggota ILIKE ` + pattern +
			` OR TRIM(CONCAT(i.nama_depan, ' ', COALESCE(i.nama_belakang, ''))) ILIKE ` + pattern + `)`
	}

	q := pengunduranDiriSelectColumns + where + `
		ORDER BY
			CASE p.status
				WHEN 'Diajukan' THEN 0
				WHEN 'Ditinjau' THEN 1
				WHEN 'Menunggu_Pelunasan' THEN 2
				ELSE 3
			END,
			p.updated_at DESC`

	rows, err := r.db.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []PengunduranDiriRecord{}
	for rows.Next() {
		rec, err := scanPengunduranDiriRow(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, *rec)
	}
	return items, rows.Err()
}

func (r *PengunduranDiriRepository) HasActivePengajuan(ctx context.Context, idAnggota int) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM pengunduran_diri_anggota
			WHERE id_anggota = $1
			  AND status IN ('Diajukan', 'Ditinjau', 'Menunggu_Pelunasan')
		)`, idAnggota).Scan(&exists)
	return exists, err
}

func (r *PengunduranDiriRepository) NextIDForDate(ctx context.Context, tanggal time.Time) (string, error) {
	dateDigits := tanggal.Format("20060102")
	prefix := "RESIGN-" + dateDigits + "-"
	var nextSeq int
	err := r.db.QueryRow(ctx, `
		SELECT COALESCE(MAX(CAST(RIGHT(id_pengajuan, 4) AS INT)), 0) + 1
		FROM pengunduran_diri_anggota
		WHERE id_pengajuan LIKE $1
		  AND LENGTH(id_pengajuan) = $2
		  AND RIGHT(id_pengajuan, 4) ~ '^[0-9]{4}$'`,
		prefix+"%", len(prefix)+4,
	).Scan(&nextSeq)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%s%04d", prefix, nextSeq), nil
}

func (r *PengunduranDiriRepository) Create(ctx context.Context, rec *PengunduranDiriRecord) error {
	rawDokumen, err := json.Marshal(rec.Dokumen)
	if err != nil {
		return fmt.Errorf("marshal dokumen: %w", err)
	}
	var rawPenyelesaian []byte
	if rec.Penyelesaian != nil {
		rawPenyelesaian, err = json.Marshal(rec.Penyelesaian)
		if err != nil {
			return fmt.Errorf("marshal penyelesaian: %w", err)
		}
	}

	return r.db.QueryRow(ctx, `
		INSERT INTO pengunduran_diri_anggota (
			id_pengajuan, id_koperasi, id_anggota, tanggal_pengajuan,
			alasan, status, pernyataan_disetujui, dokumen,
			catatan_pengurus, alasan_penolakan, pemberitahuan_kewajiban,
			berita_acara_dibuat, penyelesaian, diproses_oleh
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
		RETURNING updated_at`,
		rec.IDPengajuan, rec.IDKoperasi, rec.IDAnggota, rec.TanggalPengajuan,
		rec.Alasan, rec.Status, rec.PernyataanDisetujui, rawDokumen,
		rec.CatatanPengurus, rec.AlasanPenolakan, rec.PemberitahuanKewajiban,
		rec.BeritaAcaraDibuat, rawPenyelesaian, rec.DiprosesOleh,
	).Scan(&rec.UpdatedAt)
}

func (r *PengunduranDiriRepository) Update(ctx context.Context, rec *PengunduranDiriRecord) error {
	var rawPenyelesaian []byte
	var err error
	if rec.Penyelesaian != nil {
		rawPenyelesaian, err = json.Marshal(rec.Penyelesaian)
		if err != nil {
			return fmt.Errorf("marshal penyelesaian: %w", err)
		}
	}

	err = r.db.QueryRow(ctx, `
		UPDATE pengunduran_diri_anggota SET
			status = $2,
			catatan_pengurus = $3,
			alasan_penolakan = $4,
			pemberitahuan_kewajiban = $5,
			berita_acara_dibuat = $6,
			penyelesaian = $7,
			diproses_oleh = $8,
			updated_at = NOW()
		WHERE id_pengajuan = $1
		RETURNING updated_at`,
		rec.IDPengajuan, rec.Status, rec.CatatanPengurus, rec.AlasanPenolakan,
		rec.PemberitahuanKewajiban, rec.BeritaAcaraDibuat, rawPenyelesaian, rec.DiprosesOleh,
	).Scan(&rec.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	return err
}

func (r *PengunduranDiriRepository) SettleOutstandingSimpanan(ctx context.Context, idAnggota, reviewerID int, idPengajuan string, today time.Time) error {
	hasTagihan, err := r.tableExists(ctx, "tagihan_simpanan")
	if err != nil {
		return err
	}
	hasTransaksi, err := r.tableExists(ctx, "transaksi_simpanan")
	if err != nil {
		return err
	}
	hasAlokasi, err := r.tableExists(ctx, "alokasi_pembayaran")
	if err != nil {
		return err
	}
	if !hasTagihan || !hasTransaksi || !hasAlokasi {
		return nil
	}

	type unpaidInvoice struct {
		id    int64
		jenis string
		sisa  int64
	}
	rows, err := r.db.Query(ctx, `
		SELECT id_tagihan, jenis_simpanan, nominal - terbayar AS sisa
		FROM tagihan_simpanan
		WHERE id_anggota = $1 AND nominal > terbayar
		ORDER BY periode ASC, id_tagihan ASC
		FOR UPDATE`, idAnggota)
	if err != nil {
		return err
	}
	var invoices []unpaidInvoice
	totalsByKind := map[string]int64{}
	for rows.Next() {
		var inv unpaidInvoice
		if err := rows.Scan(&inv.id, &inv.jenis, &inv.sisa); err != nil {
			rows.Close()
			return err
		}
		if inv.sisa > 0 {
			invoices = append(invoices, inv)
			totalsByKind[inv.jenis] += inv.sisa
		}
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()

	if len(invoices) == 0 {
		return nil
	}

	payDate := today.Format("2006-01-02")
	txIDByKind := map[string]int64{}
	for _, jenis := range []string{"Pokok", "Wajib"} {
		total := totalsByKind[jenis]
		if total <= 0 {
			continue
		}
		suffix := strings.ToUpper(strings.ReplaceAll(uuid.NewString(), "-", "")[:8])
		kindCode := "SW"
		if jenis == "Pokok" {
			kindCode = "SP"
		}
		noRef := fmt.Sprintf("%s-RESIGN-%s-%s", kindCode, today.Format("20060102"), suffix)
		catatan := fmt.Sprintf("Pelunasan kewajiban pengunduran diri (%s)", idPengajuan)
		idemKey := fmt.Sprintf("resign-settle:%s:%s:%s", idPengajuan, jenis, suffix)

		var txID int64
		if err := r.db.QueryRow(ctx, `
			INSERT INTO transaksi_simpanan (
				no_referensi, id_anggota, jenis_simpanan, nominal,
				tanggal_bayar, metode, dicatat_oleh, catatan,
				saldo_sebelum, saldo_sesudah, idempotency_key
			) VALUES ($1,$2,$3,$4,$5,'Tunai',$6,$7,NULL,NULL,$8)
			RETURNING id_transaksi`,
			noRef, idAnggota, jenis, total, payDate, reviewerID, catatan, idemKey,
		).Scan(&txID); err != nil {
			return err
		}
		txIDByKind[jenis] = txID
	}

	for _, inv := range invoices {
		txID := txIDByKind[inv.jenis]
		if _, err := r.db.Exec(ctx, `
			INSERT INTO alokasi_pembayaran (id_transaksi, id_tagihan, nominal)
			VALUES ($1, $2, $3)`, txID, inv.id, inv.sisa); err != nil {
			return err
		}
		if _, err := r.db.Exec(ctx, `
			UPDATE tagihan_simpanan
			SET terbayar = nominal
			WHERE id_tagihan = $1`, inv.id); err != nil {
			return err
		}
	}

	return nil
}

func (r *PengunduranDiriRepository) EndAllActivePositions(ctx context.Context, idAnggota int) ([]EndedJabatan, error) {
	rows, err := r.db.Query(ctx, `
		SELECT ja.id_jabatan, j.nama_jabatan
		FROM jabatan_anggota ja
		JOIN jabatan j ON j.id_jabatan = ja.id_jabatan
		WHERE ja.id_anggota = $1 AND ja.status = 'Aktif'
		ORDER BY j.tingkat ASC, j.id_jabatan ASC
		FOR UPDATE OF ja`, idAnggota)
	if err != nil {
		return nil, err
	}
	var ended []EndedJabatan
	for rows.Next() {
		var item EndedJabatan
		if err := rows.Scan(&item.IDJabatan, &item.NamaJabatan); err != nil {
			rows.Close()
			return nil, err
		}
		ended = append(ended, item)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()

	if len(ended) == 0 {
		return ended, nil
	}

	if _, err := r.db.Exec(ctx, `
		UPDATE jabatan_anggota
		SET status = 'Selesai',
		    periode_selesai = CURRENT_DATE,
		    updated_at = NOW()
		WHERE id_anggota = $1 AND status = 'Aktif'`, idAnggota); err != nil {
		return nil, err
	}

	return ended, nil
}

func (r *PengunduranDiriRepository) HasActivePengelola(ctx context.Context, idIndividu int) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM pengelola
			WHERE id_individu = $1 AND status = 'Aktif'
		)`, idIndividu).Scan(&exists)
	return exists, err
}

func (r *PengunduranDiriRepository) MarkAnggotaKeluar(ctx context.Context, idAnggota int, tanggalKeluar time.Time) error {
	tag, err := r.db.Exec(ctx, `
		UPDATE anggota
		SET status_keanggotaan = 'Keluar',
		    tanggal_keluar = $2,
		    updated_at = NOW()
		WHERE id_anggota = $1`, idAnggota, tanggalKeluar)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}
