package services

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

var (
	ErrSimpananInvalidInput = errors.New("invalid savings input")
	ErrSimpananNotFound     = errors.New("savings resource not found")
	ErrPeriodeNotApplicable = errors.New("period is not applicable")
	ErrNominalBelowPaid     = errors.New("new nominal is below amount already paid")
)

type NominalConflict struct {
	IDAnggota     int    `json:"id_anggota"`
	NoAnggota     string `json:"no_anggota"`
	Periode       string `json:"periode"`
	JenisSimpanan string `json:"jenis_simpanan"`
	Terbayar      int64  `json:"terbayar"`
	NominalBaru   int64  `json:"nominal_baru"`
}

type SimpananConflictError struct {
	Conflicts []NominalConflict
}

func (e *SimpananConflictError) Error() string {
	return ErrNominalBelowPaid.Error()
}

func (e *SimpananConflictError) Is(target error) bool {
	return target == ErrNominalBelowPaid
}

type SimpananService struct {
	pool *pgxpool.Pool
	repo *repositories.SimpananRepository
}

func NewSimpananService(pool *pgxpool.Pool, repo *repositories.SimpananRepository) *SimpananService {
	return &SimpananService{pool: pool, repo: repo}
}

func (s *SimpananService) HasCooperativePermission(
	ctx context.Context,
	userID, koperasiID int,
	permission string,
) (bool, error) {
	return s.repo.HasCooperativePermission(ctx, userID, koperasiID, permission, jakartaToday())
}

func (s *SimpananService) Configuration(
	ctx context.Context,
	koperasiID int,
) (*models.SimpananKonfigurasi, error) {
	if koperasiID <= 0 {
		return nil, ErrSimpananInvalidInput
	}
	period := currentSimpananPeriod()
	effective, err := s.repo.EffectiveConfiguration(ctx, koperasiID, period)
	if err != nil {
		return nil, err
	}
	result := &models.SimpananKonfigurasi{
		IDKoperasi: koperasiID, JatuhTempoHari: 10,
		Riwayat: make([]models.RiwayatKonfigurasiSimpanan, 0),
	}
	if effective != nil {
		result.NominalPokok = effective.NominalPokok
		result.NominalWajib = effective.NominalWajib
		result.JatuhTempoHari = effective.JatuhTempoHari
		result.BerlakuMulai = stringPointer(effective.BerlakuMulai)
		result.DiperbaruiOleh = stringPointer(effective.DiperbaruiOleh)
		result.DiperbaruiPada = stringPointer(effective.DiperbaruiPada)
	}
	result.Riwayat, err = s.repo.ConfigurationHistory(ctx, koperasiID)
	if err != nil {
		return nil, err
	}
	return result, nil
}

func (s *SimpananService) SaveConfiguration(
	ctx context.Context,
	koperasiID, userID int,
	nominalPokok, nominalWajib int64,
	dueDay int,
	period string,
) (*models.SimpananKonfigurasi, error) {
	if koperasiID <= 0 || userID <= 0 || nominalPokok < 0 || nominalWajib < 0 ||
		dueDay < 1 || dueDay > 28 || !validSimpananPeriod(period) {
		return nil, ErrSimpananInvalidInput
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	if err := repo.LockCooperative(ctx, koperasiID); err != nil {
		return nil, err
	}
	nowPeriod := currentSimpananPeriod()
	if err := repo.UpsertConfiguration(ctx, koperasiID, userID, nominalPokok, nominalWajib, dueDay, period); err != nil {
		return nil, err
	}
	if err := repo.UpdateConfigurationSnapshot(ctx, koperasiID, nowPeriod); err != nil {
		return nil, err
	}
	configs, err := repo.ConfigurationHistory(ctx, koperasiID)
	if err != nil {
		return nil, err
	}
	nextPeriod, err := repo.NextConfigurationPeriod(ctx, koperasiID, period)
	if err != nil {
		return nil, err
	}
	end := nowPeriod
	if nextPeriod != nil {
		previous := previousSimpananPeriod(*nextPeriod)
		if previous < end {
			end = previous
		}
	}
	impact := &models.DampakKonfigurasiSimpanan{
		PeriodeBerlaku: period, DapatDisimpan: true,
	}
	if nextPeriod != nil {
		previous := previousSimpananPeriod(*nextPeriod)
		impact.PeriodeSelesai = &previous
	}
	affected := make(map[int]struct{})
	if period <= end {
		overrides, err := repo.Overrides(ctx, koperasiID)
		if err != nil {
			return nil, err
		}
		invoices, err := repo.InvoicesForRecalculation(ctx, koperasiID, period, end)
		if err != nil {
			return nil, err
		}
		for _, invoice := range invoices {
			config := effectiveConfigFor(configs, invoice.Periode)
			if config == nil {
				impact.TagihanTetap++
				continue
			}
			amount := config.NominalPokok
			if invoice.Jenis == "Wajib" {
				amount = config.NominalWajib
				if override, ok := overrides[invoice.Periode]; ok {
					amount = override
				}
			}
			// Nominal 0 hanya menghentikan pembuatan tagihan baru (A4); tagihan
			// lama tidak pernah dihitung ulang menjadi Rp0. Tagihan yang sudah
			// `Lunas` tetap dihitung ulang (Q3/B3): `terbayar` tidak berubah,
			// sehingga nominal baru > terbayar membuatnya outstanding lagi.
			if amount <= 0 {
				impact.TagihanTetap++
				continue
			}
			if invoice.Terbayar > amount {
				impact.KonflikTerbayar++
				impact.DapatDisimpan = false
				continue
			}
			due := dueDate(invoice.Periode, config.JatuhTempoHari)
			if amount != invoice.Nominal ||
				due.Format("2006-01-02") != invoice.DueDate.Format("2006-01-02") {
				if err := repo.UpdateInvoice(ctx, invoice.IDTagihan, amount, due); err != nil {
					return nil, err
				}
				impact.TagihanDihitungUlang++
				affected[invoice.IDAnggota] = struct{}{}
			} else {
				impact.TagihanTetap++
			}
		}
		if impact.KonflikTerbayar > 0 {
			conflicts := make([]NominalConflict, 0, impact.KonflikTerbayar)
			for _, invoice := range invoices {
				config := effectiveConfigFor(configs, invoice.Periode)
				if config == nil {
					continue
				}
				amount := config.NominalPokok
				if invoice.Jenis == "Wajib" {
					amount = config.NominalWajib
					if override, ok := overrides[invoice.Periode]; ok {
						amount = override
					}
				}
				if amount > 0 && invoice.Terbayar > amount {
					conflicts = append(conflicts, NominalConflict{
						IDAnggota: invoice.IDAnggota, NoAnggota: invoice.NoAnggota,
						Periode: invoice.Periode, JenisSimpanan: invoice.Jenis,
						Terbayar: invoice.Terbayar, NominalBaru: amount,
					})
				}
			}
			return nil, &SimpananConflictError{Conflicts: conflicts}
		}
	}
	created, _, generatedMembers, err := generateInvoicesFrom(ctx, repo, koperasiID, period, nowPeriod, "")
	if err != nil {
		return nil, err
	}
	impact.TagihanDibuat = created
	for memberID := range generatedMembers {
		affected[memberID] = struct{}{}
	}
	impact.AnggotaTerdampak = len(affected)
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	result, err := s.Configuration(ctx, koperasiID)
	if err != nil {
		return nil, err
	}
	result.Dampak = impact
	return result, nil
}

func (s *SimpananService) ListOverrides(
	ctx context.Context,
	koperasiID int,
	from, through *string,
	page, limit int,
) ([]models.OverrideNominalSimpanan, int, error) {
	if koperasiID <= 0 || page < 1 || limit < 1 || limit > 100 ||
		(from != nil && !validSimpananPeriod(*from)) ||
		(through != nil && !validSimpananPeriod(*through)) ||
		(from != nil && through != nil && *from > *through) {
		return nil, 0, ErrSimpananInvalidInput
	}
	maxInt := int(^uint(0) >> 1)
	if page-1 > maxInt/limit {
		return nil, 0, ErrSimpananInvalidInput
	}
	return s.repo.ListOverrides(ctx, koperasiID, from, through, limit, (page-1)*limit)
}

func (s *SimpananService) SavePeriodOverride(
	ctx context.Context,
	koperasiID, userID int,
	period string,
	amount int64,
) (*models.OverrideNominalSimpanan, error) {
	if koperasiID <= 0 || userID <= 0 || amount < 0 || !validSimpananPeriod(period) {
		return nil, ErrSimpananInvalidInput
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	if err := repo.LockCooperative(ctx, koperasiID); err != nil {
		return nil, err
	}
	first, err := repo.FirstConfigurationPeriod(ctx, koperasiID)
	if err != nil {
		return nil, err
	}
	if first == nil || period < *first {
		return nil, ErrPeriodeNotApplicable
	}
	if err := repo.UpsertOverride(ctx, koperasiID, userID, period, amount); err != nil {
		return nil, err
	}
	configs, err := repo.ConfigurationHistory(ctx, koperasiID)
	if err != nil {
		return nil, err
	}
	config := effectiveConfigFor(configs, period)
	if config == nil {
		return nil, ErrPeriodeNotApplicable
	}
	target := int64(0)
	if config != nil {
		target = config.NominalWajib
	}
	if amount > 0 {
		target = amount
	}
	invoices, err := repo.InvoicesForRecalculation(ctx, koperasiID, period, period)
	if err != nil {
		return nil, err
	}
	conflicts := make([]NominalConflict, 0)
	for _, invoice := range invoices {
		// Tagihan `Lunas` tetap dihitung ulang ke nominal efektif baru;
		// `terbayar` tidak pernah diturunkan (Q3/B3, docs 06 §S4).
		if invoice.Jenis != "Wajib" || target <= 0 {
			continue
		}
		if invoice.Terbayar > target {
			conflicts = append(conflicts, NominalConflict{
				IDAnggota: invoice.IDAnggota, NoAnggota: invoice.NoAnggota,
				Periode: period, JenisSimpanan: "Wajib",
				Terbayar: invoice.Terbayar, NominalBaru: target,
			})
			continue
		}
		if err := repo.UpdateInvoice(ctx, invoice.IDTagihan, target, dueDate(period, config.JatuhTempoHari)); err != nil {
			return nil, err
		}
	}
	if len(conflicts) > 0 {
		return nil, &SimpananConflictError{Conflicts: conflicts}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	name, err := s.repo.UserName(ctx, userID)
	if err != nil {
		return nil, err
	}
	changedAt := time.Now().UTC().Format(time.RFC3339)
	return &models.OverrideNominalSimpanan{
		Periode: period, NominalWajib: target,
		DiubahOleh: name, DiubahPada: changedAt,
	}, nil
}

func (s *SimpananService) ListInvoices(
	ctx context.Context,
	koperasiID int,
	kind, period, status, search, orderBy, direction string,
	page, limit int,
) ([]models.TagihanSimpanan, int, error) {
	if !validInvoiceFilters(kind, period, status, orderBy, direction) {
		return nil, 0, ErrSimpananInvalidInput
	}
	if page < 1 || limit < 1 || limit > 100 {
		return nil, 0, ErrSimpananInvalidInput
	}
	maxInt := int(^uint(0) >> 1)
	if page-1 > maxInt/limit {
		return nil, 0, ErrSimpananInvalidInput
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, 0, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	if err := repo.LockCooperative(ctx, koperasiID); err != nil {
		return nil, 0, err
	}
	if _, _, _, err := generateInvoices(ctx, repo, koperasiID, currentSimpananPeriod(), kind); err != nil {
		return nil, 0, err
	}
	result, total, err := repo.ListInvoices(
		ctx, koperasiID, kind, period, status, search, orderBy, direction,
		jakartaToday(), limit, (page-1)*limit,
	)
	if err != nil {
		return nil, 0, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, 0, err
	}
	return result, total, nil
}

func (s *SimpananService) InvoiceSummary(
	ctx context.Context,
	koperasiID int,
	period string,
) (*models.RingkasanTagihanSimpanan, error) {
	if period == "" {
		period = currentSimpananPeriod()
	}
	if !validSimpananPeriod(period) {
		return nil, ErrSimpananInvalidInput
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	if err := repo.LockCooperative(ctx, koperasiID); err != nil {
		return nil, err
	}
	if _, _, _, err := generateInvoices(ctx, repo, koperasiID, currentSimpananPeriod(), ""); err != nil {
		return nil, err
	}
	result, err := repo.InvoiceSummary(ctx, koperasiID, period, jakartaToday())
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return result, nil
}

func (s *SimpananService) Matrix(
	ctx context.Context,
	koperasiID, year int,
	kind string,
	page, limit int,
) (*models.MatriksTagihanSimpanan, int, error) {
	if koperasiID <= 0 || year < 1 || year > 9999 ||
		(kind != "Pokok" && kind != "Wajib") || page < 1 || limit < 1 || limit > 100 {
		return nil, 0, ErrSimpananInvalidInput
	}
	maxInt := int(^uint(0) >> 1)
	if page-1 > maxInt/limit {
		return nil, 0, ErrSimpananInvalidInput
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, 0, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	if err := repo.LockCooperative(ctx, koperasiID); err != nil {
		return nil, 0, err
	}
	if _, _, _, err := generateInvoices(ctx, repo, koperasiID, currentSimpananPeriod(), kind); err != nil {
		return nil, 0, err
	}
	rows, total, err := repo.MatrixInvoices(
		ctx, koperasiID, year, kind, jakartaToday(), limit, (page-1)*limit,
	)
	if err != nil {
		return nil, 0, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, 0, err
	}
	matrix := &models.MatriksTagihanSimpanan{
		Tahun: year, JenisSimpanan: kind,
		Kolom: make([]string, 12), Baris: make([]models.BarisMatriksSimpanan, 0),
	}
	for month := 1; month <= 12; month++ {
		matrix.Kolom[month-1] = fmt.Sprintf("%04d-%02d", year, month)
	}
	indexByMember := make(map[int]int)
	for _, row := range rows {
		index, ok := indexByMember[row.IDAnggota]
		if !ok {
			cells := make([]models.SelMatriksSimpanan, 12)
			for month, column := range matrix.Kolom {
				cells[month] = models.SelMatriksSimpanan{Periode: column}
			}
			matrix.Baris = append(matrix.Baris, models.BarisMatriksSimpanan{
				IDAnggota: row.IDAnggota, NoAnggota: row.NoAnggota,
				Nama: row.Nama, Sel: cells,
			})
			index = len(matrix.Baris) - 1
			indexByMember[row.IDAnggota] = index
		}
		if row.IDTagihan == nil || row.Periode == nil {
			continue
		}
		month := 0
		parsed, err := time.Parse("2006-01", *row.Periode)
		if err != nil {
			continue
		}
		month = int(parsed.Month())
		if month < 1 || month > 12 {
			continue
		}
		cell := models.SelMatriksSimpanan{
			Periode: *row.Periode, IDTagihan: row.IDTagihan,
			Nominal: row.Nominal, Terbayar: row.Terbayar, Sisa: row.Sisa,
			Status: row.Status,
		}
		if row.Due != nil {
			due := row.Due.Format("2006-01-02")
			cell.JatuhTempo = &due
		}
		memberRow := &matrix.Baris[index]
		memberRow.Sel[month-1] = cell
		if row.Sisa != nil {
			memberRow.TotalSisa += *row.Sisa
		}
	}
	return matrix, total, nil
}

func (s *SimpananService) Generate(
	ctx context.Context,
	koperasiID int,
	through, kind string,
) (int, int, error) {
	if koperasiID <= 0 || !validSimpananPeriod(through) || through > currentSimpananPeriod() ||
		(kind != "" && kind != "Pokok" && kind != "Wajib") {
		return 0, 0, ErrSimpananInvalidInput
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return 0, 0, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	if err := repo.LockCooperative(ctx, koperasiID); err != nil {
		return 0, 0, err
	}
	created, skipped, _, err := generateInvoices(ctx, repo, koperasiID, through, kind)
	if err != nil {
		return 0, 0, err
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, 0, err
	}
	return created, skipped, nil
}

func generateInvoices(
	ctx context.Context,
	repo *repositories.SimpananRepository,
	koperasiID int,
	through, kind string,
) (int, int, map[int]struct{}, error) {
	return generateInvoicesFrom(ctx, repo, koperasiID, "", through, kind)
}

func generateInvoicesFrom(
	ctx context.Context,
	repo *repositories.SimpananRepository,
	koperasiID int,
	from, through, kind string,
) (int, int, map[int]struct{}, error) {
	configs, err := repo.ConfigurationHistory(ctx, koperasiID)
	if err != nil {
		return 0, 0, nil, err
	}
	if len(configs) == 0 {
		return 0, 0, make(map[int]struct{}), nil
	}
	overrides, err := repo.Overrides(ctx, koperasiID)
	if err != nil {
		return 0, 0, nil, err
	}
	members, err := repo.ActiveMembers(ctx, koperasiID)
	if err != nil {
		return 0, 0, nil, err
	}
	firstPeriod := configs[0].BerlakuMulai
	created, skipped := 0, 0
	createdMembers := make(map[int]struct{})
	for _, member := range members {
		start := monthPeriod(member.TanggalMasuk)
		if start < firstPeriod {
			start = firstPeriod
		}
		if from != "" && start < from {
			start = from
		}
		if start > through {
			continue
		}
		pokokExists := false
		if kind == "" || kind == "Pokok" {
			pokokExists, err = repo.HasInvoiceForMemberType(ctx, member.IDAnggota, "Pokok")
			if err != nil {
				return 0, 0, nil, err
			}
		}
		pokokSkipCounted := false
		for period := start; period <= through; period = nextSimpananPeriod(period) {
			config := effectiveConfigFor(configs, period)
			if config == nil {
				continue
			}
			if kind == "" || kind == "Pokok" {
				if !pokokExists && config.NominalPokok > 0 {
					number := invoiceNumber("Pokok", period, member.NoAnggota)
					inserted, err := repo.InsertInvoice(ctx, member.IDAnggota, number, "Pokok", period,
						config.NominalPokok, dueDate(period, config.JatuhTempoHari))
					if err != nil {
						return 0, 0, nil, err
					}
					if inserted {
						created++
						createdMembers[member.IDAnggota] = struct{}{}
					} else {
						skipped++
					}
					pokokExists = true
				} else if pokokExists && !pokokSkipCounted && config.NominalPokok > 0 {
					skipped++
					pokokSkipCounted = true
				}
			}
			if kind == "" || kind == "Wajib" {
				amount := config.NominalWajib
				if override, ok := overrides[period]; ok {
					amount = override
				}
				if amount <= 0 {
					continue
				}
				inserted, err := repo.InsertInvoice(
					ctx, member.IDAnggota, invoiceNumber("Wajib", period, member.NoAnggota),
					"Wajib", period, amount, dueDate(period, config.JatuhTempoHari),
				)
				if err != nil {
					return 0, 0, nil, err
				}
				if inserted {
					created++
					createdMembers[member.IDAnggota] = struct{}{}
				} else {
					skipped++
				}
			}
		}
	}
	return created, skipped, createdMembers, nil
}

func invoiceNumber(kind, period, memberNumber string) string {
	prefix := "SW"
	if kind == "Pokok" {
		prefix = "SP"
	}
	return fmt.Sprintf("INV/%s/%s/%s", prefix, strings.ReplaceAll(period, "-", "/"), memberNumber)
}

func effectiveConfigFor(configs []models.RiwayatKonfigurasiSimpanan, period string) *models.RiwayatKonfigurasiSimpanan {
	var found *models.RiwayatKonfigurasiSimpanan
	for i := range configs {
		if configs[i].BerlakuMulai <= period {
			found = &configs[i]
		} else {
			break
		}
	}
	return found
}

func validInvoiceFilters(kind, period, status, orderBy, direction string) bool {
	if kind != "" && kind != "Pokok" && kind != "Wajib" {
		return false
	}
	if period != "" && !validSimpananPeriod(period) {
		return false
	}
	switch status {
	case "", "Belum Dibayar", "Dibayar Sebagian", "Jatuh Tempo", "Lunas":
	default:
		return false
	}
	switch orderBy {
	case "periode", "nama", "sisa", "jatuh_tempo":
	default:
		return false
	}
	return direction == "asc" || direction == "desc"
}

func validSimpananPeriod(period string) bool {
	if len(period) != 7 || period[4] != '-' {
		return false
	}
	for i, char := range period {
		if i == 4 {
			continue
		}
		if char < '0' || char > '9' {
			return false
		}
	}
	month := 0
	_, err := fmt.Sscanf(period[5:], "%d", &month)
	return err == nil && month >= 1 && month <= 12
}

func currentSimpananPeriod() string {
	return jakartaToday().Format("2006-01")
}

func jakartaToday() time.Time {
	location := jakartaLocation()
	now := time.Now().In(location)
	return time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, location)
}

func monthPeriod(value time.Time) string {
	return value.Format("2006-01")
}

func nextSimpananPeriod(period string) string {
	parsed, err := time.Parse("2006-01", period)
	if err != nil {
		return period
	}
	return parsed.AddDate(0, 1, 0).Format("2006-01")
}

func previousSimpananPeriod(period string) string {
	parsed, err := time.Parse("2006-01", period)
	if err != nil {
		return period
	}
	return parsed.AddDate(0, -1, 0).Format("2006-01")
}

func dueDate(period string, day int) time.Time {
	parsed, _ := time.Parse("2006-01", period)
	return time.Date(parsed.Year(), parsed.Month(), day, 0, 0, 0, 0, jakartaLocation())
}

func jakartaLocation() *time.Location {
	return time.FixedZone("Asia/Jakarta", 7*60*60)
}

func stringPointer(value string) *string {
	return &value
}
