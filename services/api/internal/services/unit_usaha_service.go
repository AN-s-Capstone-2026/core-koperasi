package services

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// Modul Unit Usaha & Dana Koperasi (docs/api/07-unit-usaha-endpoints.md).
//
// Seluruh otorisasi melewati ScopeService: koperasi dan unit diturunkan dari
// sesi + database, tidak pernah dari body atau path request.

var (
	ErrUnitUsahaInvalidInput      = errors.New("invalid unit usaha input")
	ErrUnitUsahaNotFound          = errors.New("unit usaha not found")
	ErrUnitUsahaInactive          = errors.New("unit usaha is not active")
	ErrUnitUsahaExists            = errors.New("unit usaha name already used")
	ErrUnitUsahaJenisUnknown      = errors.New("jenis unit usaha unknown")
	ErrUnitUsahaTransaksiNotFound = errors.New("unit usaha transaction not found")
	ErrUnitUsahaAlreadyReversed   = errors.New("transaction already reversed")
	ErrUnitUsahaKategoriUnknown   = errors.New("kategori transaksi unknown")
	ErrUnitUsahaKategoriMismatch  = errors.New("kategori jenis mismatch")
	ErrUnitUsahaAlasanRequired    = errors.New("alasan pembalikan required")
	ErrUnitUsahaForbidden         = errors.New("forbidden for this unit usaha")
	ErrUnitUsahaSaldoTidakCukup   = errors.New("saldo unit usaha tidak cukup")
)

// UnitUsahaTransaksiResult — hasil satu request tulis ber-idempotency.
type UnitUsahaTransaksiResult struct {
	StatusCode int
	Body       []byte
	Replayed   bool
	RetryAfter bool
}

var unitUsahaDateLayout = "2006-01-02"

// UnitUsahaService — logika bisnis unit usaha, ledger, dan dana koperasi.
type UnitUsahaService struct {
	pool  *pgxpool.Pool
	repo  *repositories.UnitUsahaRepository
	scope *ScopeService
	idem  *IdempotencyService
}

func NewUnitUsahaService(
	pool *pgxpool.Pool,
	repo *repositories.UnitUsahaRepository,
	scope *ScopeService,
	idem *IdempotencyService,
) *UnitUsahaService {
	return &UnitUsahaService{pool: pool, repo: repo, scope: scope, idem: idem}
}

// ----------------------------------------------------------------------------
// Helper validasi (murni, dapat diuji tanpa database)

// ----------------------------------------------------------------------------

var unitUsahaAllowedJenis = map[string]struct{}{
	"TOKO_BARANG":         {},
	"SIMPAN_PINJAM":       {},
	"PEMASARAN":           {},
	"PRODUKSI_PENGOLAHAN": {},
	"JASA":                {},
}

var unitUsahaAllowedStatus = map[string]struct{}{
	"Aktif":    {},
	"Nonaktif": {},
}

// validUnitUsahaJenis memvalidasi kode jenis utama terhadap katalog kontrak §F.
func validUnitUsahaJenis(kode string) bool {
	_, ok := unitUsahaAllowedJenis[strings.TrimSpace(kode)]
	return ok
}

// validUnitUsahaStatus membatasi status unit ke Aktif/Nonaktif.
func validUnitUsahaStatus(status string) bool {
	_, ok := unitUsahaAllowedStatus[strings.TrimSpace(status)]
	return ok
}

var unitUsahaModulPattern = regexp.MustCompile(`^[A-Z][A-Z0-9_]{1,39}$`)

// normalizeModulAktif membersihkan daftar modul: trim, buang duplikat, dan
// tolak kode yang tidak berbentuk konstanta modul.
func normalizeModulAktif(values []string) ([]string, error) {
	out := make([]string, 0, len(values))
	seen := make(map[string]struct{}, len(values))
	for _, raw := range values {
		kode := strings.ToUpper(strings.TrimSpace(raw))
		if kode == "" {
			continue
		}
		if !unitUsahaModulPattern.MatchString(kode) {
			return nil, ErrUnitUsahaInvalidInput
		}
		if _, dup := seen[kode]; dup {
			continue
		}
		seen[kode] = struct{}{}
		out = append(out, kode)
	}
	if len(out) > 30 {
		return nil, ErrUnitUsahaInvalidInput
	}
	return out, nil
}

// validUnitUsahaNominal memastikan nominal integer positif (tidak pernah float).
func validUnitUsahaNominal(nominal int64) bool {
	return nominal > 0
}

// validUnitUsahaDate memeriksa format tanggal YYYY-MM-DD secara ketat.
func validUnitUsahaDate(value string) bool {
	parsed, err := time.Parse(unitUsahaDateLayout, strings.TrimSpace(value))
	return err == nil && parsed.Format(unitUsahaDateLayout) == strings.TrimSpace(value)
}

// validUnitUsahaDateRange memvalidasi rentang tanggal (dari <= sampai).
func validUnitUsahaDateRange(dari, sampai string) bool {
	return validUnitUsahaDate(dari) && validUnitUsahaDate(sampai) && dari <= sampai
}

// normalizeUnitUsahaTransaksi membersihkan input transaksi dan mengembalikan
// salinan yang siap disimpan.
func normalizeUnitUsahaTransaksi(
	in models.UnitUsahaCreateTransaksiInput,
) (models.UnitUsahaCreateTransaksiInput, error) {
	in.Jenis = strings.TrimSpace(in.Jenis)
	if in.Jenis != "Pemasukan" && in.Jenis != "Pengeluaran" {
		return in, ErrUnitUsahaInvalidInput
	}
	if !validUnitUsahaNominal(in.Nominal) {
		return in, ErrUnitUsahaInvalidInput
	}
	if in.IDKategori <= 0 {
		return in, ErrUnitUsahaInvalidInput
	}
	if !validUnitUsahaDate(in.TanggalTransaksi) {
		return in, ErrUnitUsahaInvalidInput
	}
	if in.Metode != "Tunai" && in.Metode != "Transfer" {
		return in, ErrUnitUsahaInvalidInput
	}
	in.Deskripsi = strings.TrimSpace(in.Deskripsi)
	if in.Deskripsi == "" || len([]rune(in.Deskripsi)) > 500 {
		return in, ErrUnitUsahaInvalidInput
	}
	if in.ReferensiEksternal != nil {
		v := strings.TrimSpace(*in.ReferensiEksternal)
		if len([]rune(v)) > 120 {
			return in, ErrUnitUsahaInvalidInput
		}
		if v == "" {
			in.ReferensiEksternal = nil
		} else {
			in.ReferensiEksternal = &v
		}
	}
	return in, nil
}

// validUnitUsahaAlasan memastikan alasan pembalikan terisi.
func validUnitUsahaAlasan(alasan string) error {
	value := strings.TrimSpace(alasan)
	if value == "" || len([]rune(value)) > 500 {
		return ErrUnitUsahaAlasanRequired
	}
	return nil
}

// agregatJenisKategori memastikan jenis transaksi konsisten dengan kategori.
func agregatJenisKategori(jenis, kategoriJenis string) error {
	if jenis != kategoriJenis {
		return ErrUnitUsahaKategoriMismatch
	}
	return nil
}

// unitUsahaActorForbidden menyeragamkan error scope menjadi error modul.
func unitUsahaScopeError(err error) error {
	switch {
	case errors.Is(err, ErrScopeForbidden):
		return ErrUnitUsahaForbidden
	case errors.Is(err, ErrScopeNotFound):
		return ErrUnitUsahaNotFound
	default:
		return err
	}
}

// unitUsahaDefaultPeriod mengembalikan rentang bulan berjalan (Jakarta).
func unitUsahaDefaultPeriod() (string, string) {
	now := jakartaToday()
	start := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())
	return start.Format(unitUsahaDateLayout), now.Format(unitUsahaDateLayout)
}

func unitUsahaReferensiPrefix(tanggal string) string {
	month := strings.ReplaceAll(tanggal[:7], "-", "/")
	return "UUT/" + month + "/"
}

func unitUsahaAsOfTimestamp(asOf string) string {
	loc := jakartaLocation()
	parsed, err := time.ParseInLocation(unitUsahaDateLayout, asOf, loc)
	if err != nil {
		return asOf + "T23:59:59+07:00"
	}
	end := time.Date(parsed.Year(), parsed.Month(), parsed.Day(), 23, 59, 59, 0, loc)
	return end.Format(time.RFC3339)
}

// ----------------------------------------------------------------------------
// Resolusi kewenangan

// ----------------------------------------------------------------------------

// resolveActor memuat konteks kewenangan dan menerjemahkan error scope.
func (s *UnitUsahaService) resolveActor(
	ctx context.Context, userID, koperasiID int,
) (Actor, error) {
	if userID <= 0 || koperasiID <= 0 {
		return Actor{}, ErrUnitUsahaForbidden
	}
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if err != nil {
		return Actor{}, unitUsahaScopeError(err)
	}
	return actor, nil
}

// requireView memastikan pemanggil boleh melihat unit usaha.
func (s *UnitUsahaService) requireView(ctx context.Context, actor Actor) error {
	if err := s.scope.RequirePermission(ctx, actor, "unit_usaha.view"); err != nil {
		return unitUsahaScopeError(err)
	}
	return nil
}

// requireTransaksiView memastikan pemanggil boleh melihat ledger unit.
func (s *UnitUsahaService) requireTransaksiView(ctx context.Context, actor Actor) error {
	if err := s.scope.RequirePermission(ctx, actor, "unit_usaha.transaksi.view"); err != nil {
		return unitUsahaScopeError(err)
	}
	return nil
}

// requireUnitScope menegakkan scope unit: pengurus bebas, pengelola hanya unit
// yang ditetapkan. Unit milik koperasi lain → 404, unit lain → 403.
func (s *UnitUsahaService) requireUnitScope(
	ctx context.Context, actor Actor, unitID int,
) error {
	if err := s.scope.RequireUnit(ctx, actor, unitID); err != nil {
		return unitUsahaScopeError(err)
	}
	return nil
}

// ----------------------------------------------------------------------------
// #1 GET /unit-usaha

// ----------------------------------------------------------------------------

// List mengembalikan daftar unit usaha ter-paginasi.
func (s *UnitUsahaService) List(
	ctx context.Context, userID, koperasiID int,
	query, jenis, status *string, page, limit int,
) ([]models.UnitUsahaListItem, int, error) {
	if page < 1 || limit < 1 || limit > 100 || (page-1) > int(^uint(0)>>1)/limit {
		return nil, 0, ErrUnitUsahaInvalidInput
	}
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, 0, err
	}
	if err := s.requireView(ctx, actor); err != nil {
		return nil, 0, err
	}

	filter := repositories.UnitUsahaListFilter{
		Limit: limit, Offset: (page - 1) * limit,
	}
	// Pengelola hanya melihat unit yang ditetapkan kepadanya; Pengurus bebas.
	if !actor.Pengurus {
		units := actor.UnitIDs
		if units == nil {
			units = []int{}
		}
		filter.UnitIDs = units
	}
	if query != nil && strings.TrimSpace(*query) != "" {
		filter.Query = query
	}
	if jenis != nil && strings.TrimSpace(*jenis) != "" {
		value := strings.TrimSpace(*jenis)
		if !validUnitUsahaJenis(value) {
			return nil, 0, ErrUnitUsahaInvalidInput
		}
		filter.Jenis = &value
	}
	if status != nil && strings.TrimSpace(*status) != "" {
		value := strings.TrimSpace(*status)
		if !validUnitUsahaStatus(value) {
			return nil, 0, ErrUnitUsahaInvalidInput
		}
		filter.Status = &value
	}

	items, total, err := s.repo.ListUnits(ctx, koperasiID, filter)
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

// ----------------------------------------------------------------------------
// #3 GET /unit-usaha/:idUnit

// ----------------------------------------------------------------------------

// Detail mengembalikan profil unit, Pengelola aktif, dan ringkasan periode
// berjalan.
func (s *UnitUsahaService) Detail(
	ctx context.Context, userID, koperasiID, unitID int,
) (*models.UnitUsahaDetail, error) {
	if unitID <= 0 {
		return nil, ErrUnitUsahaInvalidInput
	}
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.requireView(ctx, actor); err != nil {
		return nil, err
	}
	if err := s.requireUnitScope(ctx, actor, unitID); err != nil {
		return nil, err
	}

	return s.loadDetail(ctx, koperasiID, unitID)
}

// ----------------------------------------------------------------------------
// #5 GET /unit-usaha/:idUnit/ringkasan

// ----------------------------------------------------------------------------

// Ringkasan menghitung ringkasan keuangan unit untuk rentang tanggal tertentu.
func (s *UnitUsahaService) Ringkasan(
	ctx context.Context, userID, koperasiID, unitID int, dari, sampai *string,
) (*models.UnitUsahaRingkasan, error) {
	if unitID <= 0 {
		return nil, ErrUnitUsahaInvalidInput
	}
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.requireView(ctx, actor); err != nil {
		return nil, err
	}
	if err := s.requireUnitScope(ctx, actor, unitID); err != nil {
		return nil, err
	}

	start, end := unitUsahaDefaultPeriod()
	if dari != nil && strings.TrimSpace(*dari) != "" {
		start = strings.TrimSpace(*dari)
	}
	if sampai != nil && strings.TrimSpace(*sampai) != "" {
		end = strings.TrimSpace(*sampai)
	}
	if !validUnitUsahaDateRange(start, end) {
		return nil, ErrUnitUsahaInvalidInput
	}

	if _, err := s.repo.UnitStatus(ctx, koperasiID, unitID); err != nil {
		return nil, unitUsahaRepoError(err)
	}
	ringkasan, err := s.repo.RingkasanUnit(ctx, koperasiID, unitID, start, end)
	if err != nil {
		return nil, err
	}
	return &ringkasan, nil
}

// ----------------------------------------------------------------------------
// #5a GET /jenis-unit-usaha

// ----------------------------------------------------------------------------

// JenisCatalog mengembalikan katalog jenis unit usaha dari server.
// Cukup peran aktif pada koperasi (tanpa permission khusus).
func (s *UnitUsahaService) JenisCatalog(
	ctx context.Context, userID, koperasiID int,
) ([]models.UnitUsahaJenisItem, error) {
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if !actor.Pengurus && !actor.Pengawas && !actor.IsPengelola() {
		return nil, ErrUnitUsahaForbidden
	}
	return s.repo.JenisUnitUsaha(ctx)
}

// ----------------------------------------------------------------------------
// #9 GET /kategori-transaksi

// ----------------------------------------------------------------------------

// KategoriTransaksi mengembalikan kategori non-simpanan untuk form transaksi.
func (s *UnitUsahaService) KategoriTransaksi(
	ctx context.Context, userID, koperasiID int, jenis *string,
) ([]models.UnitUsahaKategoriItem, error) {
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.requireTransaksiView(ctx, actor); err != nil {
		return nil, err
	}
	var value *string
	if jenis != nil && strings.TrimSpace(*jenis) != "" {
		v := strings.TrimSpace(*jenis)
		if v != "Pemasukan" && v != "Pengeluaran" {
			return nil, ErrUnitUsahaInvalidInput
		}
		value = &v
	}
	return s.repo.KategoriTransaksi(ctx, value)
}

// ----------------------------------------------------------------------------
// #10 GET /transaksi (lintas unit, Pengurus)

// ----------------------------------------------------------------------------

// ListAllTransaksi mengembalikan ledger lintas unit. Hanya Pengurus.
func (s *UnitUsahaService) ListAllTransaksi(
	ctx context.Context, userID, koperasiID int, f models.UnitUsahaTransaksiFilter,
) ([]models.UnitUsahaTransaksiRow, int, error) {
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, 0, err
	}
	if err := s.requireTransaksiView(ctx, actor); err != nil {
		return nil, 0, err
	}
	if !actor.Pengurus {
		return nil, 0, ErrUnitUsahaForbidden
	}
	normalized, err := normalizeTransaksiFilter(f)
	if err != nil {
		return nil, 0, err
	}
	return s.repo.ListTransaksi(ctx, koperasiID, normalized)
}

// ----------------------------------------------------------------------------
// #11 GET /unit-usaha/:idUnit/transaksi

// ----------------------------------------------------------------------------

// ListUnitTransaksi mengembalikan ledger satu unit dengan validasi scope unit.
func (s *UnitUsahaService) ListUnitTransaksi(
	ctx context.Context, userID, koperasiID, unitID int, f models.UnitUsahaTransaksiFilter,
) ([]models.UnitUsahaTransaksiRow, int, error) {
	if unitID <= 0 {
		return nil, 0, ErrUnitUsahaInvalidInput
	}
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, 0, err
	}
	if err := s.requireTransaksiView(ctx, actor); err != nil {
		return nil, 0, err
	}
	if err := s.requireUnitScope(ctx, actor, unitID); err != nil {
		return nil, 0, err
	}
	normalized, err := normalizeTransaksiFilter(f)
	if err != nil {
		return nil, 0, err
	}
	normalized.IDUnitUsaha = &unitID
	return s.repo.ListTransaksi(ctx, koperasiID, normalized)
}

// normalizeTransaksiFilter memvalidasi filter ledger.
func normalizeTransaksiFilter(
	f models.UnitUsahaTransaksiFilter,
) (models.UnitUsahaTransaksiFilter, error) {
	if f.Limit < 1 || f.Limit > 100 || f.Offset < 0 {
		return f, ErrUnitUsahaInvalidInput
	}
	if f.Jenis != nil {
		v := strings.TrimSpace(*f.Jenis)
		if v != "Pemasukan" && v != "Pengeluaran" {
			return f, ErrUnitUsahaInvalidInput
		}
		f.Jenis = &v
	}
	if f.IDKategori != nil && *f.IDKategori <= 0 {
		return f, ErrUnitUsahaInvalidInput
	}
	if f.Dari != nil {
		v := strings.TrimSpace(*f.Dari)
		if !validUnitUsahaDate(v) {
			return f, ErrUnitUsahaInvalidInput
		}
		f.Dari = &v
	}
	if f.Sampai != nil {
		v := strings.TrimSpace(*f.Sampai)
		if !validUnitUsahaDate(v) {
			return f, ErrUnitUsahaInvalidInput
		}
		f.Sampai = &v
	}
	if f.Dari != nil && f.Sampai != nil && *f.Dari > *f.Sampai {
		return f, ErrUnitUsahaInvalidInput
	}
	return f, nil
}

// ----------------------------------------------------------------------------
// #13 GET /unit-usaha/:idUnit/transaksi/:idTransaksi

// ----------------------------------------------------------------------------

// TransaksiDetail memuat detail transaksi beserta informasi pembalikan.
func (s *UnitUsahaService) TransaksiDetail(
	ctx context.Context, userID, koperasiID, unitID, transaksiID int,
) (*models.UnitUsahaTransaksiDetail, error) {
	if unitID <= 0 || transaksiID <= 0 {
		return nil, ErrUnitUsahaInvalidInput
	}
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.requireTransaksiView(ctx, actor); err != nil {
		return nil, err
	}
	if err := s.requireUnitScope(ctx, actor, unitID); err != nil {
		return nil, err
	}

	detail, err := s.repo.TransaksiByID(ctx, koperasiID, transaksiID)
	if err != nil {
		return nil, unitUsahaRepoError(err)
	}
	if detail.Unit.IDUnitUsaha != unitID {
		return nil, ErrUnitUsahaTransaksiNotFound
	}
	return detail, nil
}

// unitUsahaRepoError menerjemahkan error repository ke error modul.
func unitUsahaRepoError(err error) error {
	switch {
	case errors.Is(err, repositories.ErrNotFound):
		return ErrUnitUsahaNotFound
	case errors.Is(err, repositories.ErrDuplicate):
		return ErrUnitUsahaExists
	default:
		return err
	}
}

// ----------------------------------------------------------------------------
// Detail transaksi tanpa :idUnit pada path

// ----------------------------------------------------------------------------

// TransaksiDetailByID memuat detail transaksi lintas unit lalu memvalidasi
// scope unit transaksi tersebut dari server. Dipakai varian route
// `/unit-usaha/transaksi/:idTransaksi`.
func (s *UnitUsahaService) TransaksiDetailByID(
	ctx context.Context, userID, koperasiID, transaksiID int,
) (*models.UnitUsahaTransaksiDetail, error) {
	if transaksiID <= 0 {
		return nil, ErrUnitUsahaInvalidInput
	}
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.requireTransaksiView(ctx, actor); err != nil {
		return nil, err
	}
	detail, err := s.repo.TransaksiByID(ctx, koperasiID, transaksiID)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return nil, ErrUnitUsahaTransaksiNotFound
		}
		return nil, err
	}
	if err := s.requireUnitScope(ctx, actor, detail.Unit.IDUnitUsaha); err != nil {
		return nil, err
	}
	return detail, nil
}

// ----------------------------------------------------------------------------
// #2 POST /unit-usaha

// ----------------------------------------------------------------------------

// Create membuat unit usaha baru dengan status Aktif.
func (s *UnitUsahaService) Create(
	ctx context.Context, userID, koperasiID int, in models.UnitUsahaCreateInput,
) (*models.UnitUsahaDetail, error) {
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.scope.RequirePermission(ctx, actor, "unit_usaha.manage"); err != nil {
		return nil, unitUsahaScopeError(err)
	}

	in.NamaUnit = strings.TrimSpace(in.NamaUnit)
	in.JenisUtama = strings.TrimSpace(in.JenisUtama)
	if in.NamaUnit == "" || len([]rune(in.NamaUnit)) > 100 {
		return nil, ErrUnitUsahaInvalidInput
	}
	if !validUnitUsahaJenis(in.JenisUtama) {
		return nil, ErrUnitUsahaJenisUnknown
	}
	exists, err := s.repo.JenisUtamaExists(ctx, in.JenisUtama)
	if err != nil {
		return nil, err
	}
	if !exists {
		return nil, ErrUnitUsahaJenisUnknown
	}
	modul, err := normalizeModulAktif(in.ModulAktif)
	if err != nil {
		return nil, err
	}
	in.ModulAktif = modul
	in.Deskripsi = normalizeOptionalText(in.Deskripsi)
	in.Alamat = normalizeOptionalText(in.Alamat)

	taken, err := s.repo.NamaUnitTaken(ctx, koperasiID, in.NamaUnit, 0)
	if err != nil {
		return nil, err
	}
	if taken {
		return nil, ErrUnitUsahaExists
	}

	unitID, err := s.repo.InsertUnit(ctx, koperasiID, in)
	if err != nil {
		return nil, unitUsahaRepoError(err)
	}
	return s.loadDetail(ctx, koperasiID, unitID)
}

// ----------------------------------------------------------------------------
// #4 PATCH /unit-usaha/:idUnit

// ----------------------------------------------------------------------------

// Update menerapkan partial update profil/status unit. Menonaktifkan unit
// tidak menyentuh transaksi maupun saldo historis.
func (s *UnitUsahaService) Update(
	ctx context.Context, userID, koperasiID, unitID int, in models.UnitUsahaUpdateInput,
) (*models.UnitUsahaDetail, error) {
	if unitID <= 0 {
		return nil, ErrUnitUsahaInvalidInput
	}
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.scope.RequirePermission(ctx, actor, "unit_usaha.manage"); err != nil {
		return nil, unitUsahaScopeError(err)
	}
	if err := s.requireUnitScope(ctx, actor, unitID); err != nil {
		return nil, err
	}
	if _, err := s.repo.UnitStatus(ctx, koperasiID, unitID); err != nil {
		return nil, unitUsahaRepoError(err)
	}

	if in.NamaUnit != nil {
		value := strings.TrimSpace(*in.NamaUnit)
		if value == "" || len([]rune(value)) > 100 {
			return nil, ErrUnitUsahaInvalidInput
		}
		taken, err := s.repo.NamaUnitTaken(ctx, koperasiID, value, unitID)
		if err != nil {
			return nil, err
		}
		if taken {
			return nil, ErrUnitUsahaExists
		}
		in.NamaUnit = &value
	}
	if in.JenisUtama != nil {
		value := strings.TrimSpace(*in.JenisUtama)
		if !validUnitUsahaJenis(value) {
			return nil, ErrUnitUsahaJenisUnknown
		}
		exists, err := s.repo.JenisUtamaExists(ctx, value)
		if err != nil {
			return nil, err
		}
		if !exists {
			return nil, ErrUnitUsahaJenisUnknown
		}
		in.JenisUtama = &value
	}
	if in.ModulAktif != nil {
		modul, err := normalizeModulAktif(*in.ModulAktif)
		if err != nil {
			return nil, err
		}
		in.ModulAktif = &modul
	}
	if in.Status != nil {
		value := strings.TrimSpace(*in.Status)
		if !validUnitUsahaStatus(value) {
			return nil, ErrUnitUsahaInvalidInput
		}
		in.Status = &value
	}
	in.Deskripsi = normalizeOptionalText(in.Deskripsi)
	in.Alamat = normalizeOptionalText(in.Alamat)

	if err := s.repo.UpdateUnit(ctx, koperasiID, unitID, in); err != nil {
		return nil, unitUsahaRepoError(err)
	}
	return s.loadDetail(ctx, koperasiID, unitID)
}

// loadDetail memuat bentuk respons detail tanpa memeriksa ulang permission:
// pemanggilnya sudah lolos gerbang otorisasi endpoint tulis.
func (s *UnitUsahaService) loadDetail(
	ctx context.Context, koperasiID, unitID int,
) (*models.UnitUsahaDetail, error) {
	unit, err := s.repo.UnitByID(ctx, koperasiID, unitID)
	if err != nil {
		return nil, unitUsahaRepoError(err)
	}
	dari, sampai := unitUsahaDefaultPeriod()
	ringkasan, err := s.repo.RingkasanUnit(ctx, koperasiID, unitID, dari, sampai)
	if err != nil {
		return nil, err
	}
	return &models.UnitUsahaDetail{
		UnitUsahaListItem: *unit,
		Ringkasan:         &ringkasan,
	}, nil
}

// normalizeOptionalText menormalkan field teks opsional: string kosong
// dianggap tidak diisi (NULL).
func normalizeOptionalText(value *string) *string {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

// ----------------------------------------------------------------------------
// #12 POST /unit-usaha/:idUnit/transaksi

// ----------------------------------------------------------------------------

// CreateTransaksi mencatat transaksi unit secara idempoten: satu baris
// transaksi_unit_usaha + tepat satu baris buku_kas dalam transaksi DB yang sama.
func (s *UnitUsahaService) CreateTransaksi(
	ctx context.Context, userID, koperasiID, unitID int, key, requestHash string,
	in models.UnitUsahaCreateTransaksiInput,
) (*UnitUsahaTransaksiResult, error) {
	if unitID <= 0 {
		return nil, ErrUnitUsahaInvalidInput
	}
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := s.scope.RequirePermission(ctx, actor, "unit_usaha.transaksi.create"); err != nil {
		return nil, unitUsahaScopeError(err)
	}
	if err := s.requireUnitScope(ctx, actor, unitID); err != nil {
		return nil, err
	}

	early, err := s.claimIdempotency(ctx, koperasiID, key, requestHash)
	if err != nil || early != nil {
		return early, err
	}

	normalized, err := normalizeUnitUsahaTransaksi(in)
	if err != nil {
		s.releaseIdempotency(ctx, koperasiID, key)
		return nil, err
	}
	kategori, err := s.repo.KategoriAktif(ctx, normalized.IDKategori)
	if errors.Is(err, repositories.ErrNotFound) {
		s.releaseIdempotency(ctx, koperasiID, key)
		return nil, ErrUnitUsahaKategoriUnknown
	}
	if err != nil {
		s.releaseIdempotency(ctx, koperasiID, key)
		return nil, err
	}
	if err := agregatJenisKategori(normalized.Jenis, kategori.Jenis); err != nil {
		s.releaseIdempotency(ctx, koperasiID, key)
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		s.releaseIdempotency(ctx, koperasiID, key)
		return nil, err
	}
	defer tx.Rollback(ctx)

	detail, err := s.persistTransaksiTx(ctx, s.repo.WithTx(tx), actor, unitID,
		normalized, kategori, nil, nil, true)
	if err != nil {
		s.releaseIdempotency(ctx, koperasiID, key)
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		s.releaseIdempotency(ctx, koperasiID, key)
		return nil, err
	}
	return s.completeIdempotency(ctx, koperasiID, key, 201, detail)
}

// validasiSaldoPengeluaran memastikan saldo/modal unit mencukupi pengeluaran baru.
func validasiSaldoPengeluaran(saldo, nominal int64) error {
	if saldo < nominal {
		return ErrUnitUsahaSaldoTidakCukup
	}
	return nil
}

// persistTransaksiTx menulis satu transaksi unit beserta satu baris buku kas.
// Semua penulisan terjadi di transaksi DB pemanggil.
func (s *UnitUsahaService) persistTransaksiTx(
	ctx context.Context, repo *repositories.UnitUsahaRepository, actor Actor, unitID int,
	in models.UnitUsahaCreateTransaksiInput, kategori models.UnitUsahaKategoriItem,
	idTransaksiAsal *int, alasan *string, requireActive bool,
) (*models.UnitUsahaTransaksiDetail, error) {
	status, err := repo.LockUnit(ctx, actor.KoperasiID, unitID)
	if err != nil {
		return nil, unitUsahaRepoError(err)
	}
	// Unit nonaktif tidak boleh menerima transaksi baru (kontrak 07 #4/#12).
	// Pembalikan dikecualikan agar riwayat unit nonaktif tetap dapat dikoreksi
	// secara auditabel (kontrak 07 #14 tidak membatasi status unit).
	if requireActive && status != "Aktif" {
		return nil, ErrUnitUsahaInactive
	}
	// Pengeluaran baru tidak boleh melebihi saldo/modal unit berjalan.
	if requireActive && in.Jenis == "Pengeluaran" {
		saldo, err := repo.SaldoUnit(ctx, actor.KoperasiID, unitID)
		if err != nil {
			return nil, err
		}
		if err := validasiSaldoPengeluaran(saldo, in.Nominal); err != nil {
			return nil, err
		}
	}

	prefix := unitUsahaReferensiPrefix(in.TanggalTransaksi)
	seq, err := repo.NextReferensi(ctx, prefix)
	if err != nil {
		return nil, err
	}
	noReferensi := fmt.Sprintf("%s%04d", prefix, seq)

	transaksiID, err := repo.InsertTransaksi(
		ctx, actor.KoperasiID, actor.UserID, in, unitID, noReferensi, idTransaksiAsal, alasan,
	)
	if errors.Is(err, repositories.ErrDuplicate) {
		return nil, ErrUnitUsahaAlreadyReversed
	}
	if err != nil {
		return nil, err
	}

	// Pemasukan menambah saldo (debit), pengeluaran mengurangi (kredit).
	var debit, kredit int64
	if in.Jenis == "Pemasukan" {
		debit = in.Nominal
	} else {
		kredit = in.Nominal
	}
	peran := "Pengurus"
	if actor.IsPengelola() && !actor.Pengurus {
		peran = "Pengelola"
	}
	sumberJenis := "Transaksi Unit"
	var idSumberAsal *int64
	if idTransaksiAsal != nil {
		sumberJenis = "Pembalikan"
		original, err := repo.BukuKasIDBySumber(ctx, "Transaksi Unit", int64(*idTransaksiAsal))
		if err != nil {
			return nil, err
		}
		idSumberAsal = original
	}
	if _, _, err := repo.InsertBukuKas(ctx, repositories.UnitUsahaBukuKasInput{
		KoperasiID:      actor.KoperasiID,
		UnitID:          unitID,
		Tanggal:         in.TanggalTransaksi,
		Keterangan:      in.Deskripsi,
		Kategori:        kategori.Nama,
		IDPelaku:        actor.UserID,
		PeranPelaku:     peran,
		Debit:           debit,
		Kredit:          kredit,
		SumberJenis:     sumberJenis,
		SumberID:        int64(transaksiID),
		SumberReferensi: noReferensi,
		IDSumberAsal:    idSumberAsal,
		Alasan:          alasan,
	}); err != nil {
		return nil, err
	}

	detail, err := repo.TransaksiByID(ctx, actor.KoperasiID, transaksiID)
	if err != nil {
		return nil, unitUsahaRepoError(err)
	}
	return detail, nil
}

// ----------------------------------------------------------------------------
// #14 POST /transaksi/:idTransaksi/pembalikan

// ----------------------------------------------------------------------------

// ReverseTransaksi membuat catatan pembalikan tertaut (append-only) dan
// menandai transaksi asal Dibalik tanpa mengubah nominalnya.
func (s *UnitUsahaService) ReverseTransaksi(
	ctx context.Context, userID, koperasiID, unitID, transaksiID int, key, requestHash string,
	in models.UnitUsahaReverseInput,
) (*UnitUsahaTransaksiResult, error) {
	if unitID <= 0 || transaksiID <= 0 {
		return nil, ErrUnitUsahaInvalidInput
	}
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	// Pembalikan hanya untuk Pengurus (kontrak 07 #14).
	if !actor.Pengurus {
		return nil, ErrUnitUsahaForbidden
	}
	if err := s.scope.RequirePermission(ctx, actor, "unit_usaha.transaksi.reverse"); err != nil {
		return nil, unitUsahaScopeError(err)
	}
	if err := s.requireUnitScope(ctx, actor, unitID); err != nil {
		return nil, err
	}

	early, err := s.claimIdempotency(ctx, koperasiID, key, requestHash)
	if err != nil || early != nil {
		return early, err
	}

	if err := validUnitUsahaAlasan(in.Alasan); err != nil {
		s.releaseIdempotency(ctx, koperasiID, key)
		return nil, err
	}
	alasan := strings.TrimSpace(in.Alasan)

	detail, err := s.persistPembalikan(ctx, actor, unitID, transaksiID, alasan)
	if err != nil {
		s.releaseIdempotency(ctx, koperasiID, key)
		return nil, err
	}
	return s.completeIdempotency(ctx, koperasiID, key, 201, detail)
}

// persistPembalikan menulis baris pembalikan + buku kas kompensasi atomik.
func (s *UnitUsahaService) persistPembalikan(
	ctx context.Context, actor Actor, unitID, transaksiID int, alasan string,
) (*models.UnitUsahaTransaksiDetail, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	originalStatus, originalUnit, err := repo.TransaksiStatusForUpdate(
		ctx, actor.KoperasiID, transaksiID)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return nil, ErrUnitUsahaTransaksiNotFound
		}
		return nil, err
	}
	if originalUnit != unitID {
		return nil, ErrUnitUsahaTransaksiNotFound
	}
	if originalStatus == "Dibalik" {
		return nil, ErrUnitUsahaAlreadyReversed
	}

	original, err := repo.TransaksiByID(ctx, actor.KoperasiID, transaksiID)
	if err != nil {
		return nil, unitUsahaRepoError(err)
	}
	if original.Pembalikan != nil {
		return nil, ErrUnitUsahaAlreadyReversed
	}

	marked, err := repo.MarkReversed(ctx, actor.KoperasiID, transaksiID, actor.UserID, alasan)
	if err != nil {
		return nil, err
	}
	if !marked {
		return nil, ErrUnitUsahaAlreadyReversed
	}

	// Baris pembalikan membalik arah: pemasukan asal → pengeluaran dan
	// sebaliknya. Nominal transaksi asli tidak pernah diubah.
	inverse := models.UnitUsahaCreateTransaksiInput{
		Jenis:              invertJenis(original.Jenis),
		IDKategori:         original.Kategori.IDKategori,
		Nominal:            original.Nominal,
		TanggalTransaksi:   jakartaToday().Format(unitUsahaDateLayout),
		Metode:             original.Metode,
		ReferensiEksternal: original.ReferensiEksternal,
		Deskripsi:          "Pembalikan " + original.NoReferensi + ": " + alasan,
	}
	kategori, err := repo.KategoriAktif(ctx, inverse.IDKategori)
	if err != nil {
		return nil, unitUsahaRepoError(err)
	}

	reversal, err := s.persistTransaksiTx(ctx, repo, actor, unitID, inverse, kategori,
		&transaksiID, &alasan, false)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return reversal, nil
}

func invertJenis(jenis string) string {
	if jenis == "Pemasukan" {
		return "Pengeluaran"
	}
	return "Pemasukan"
}

// ----------------------------------------------------------------------------
// Idempotency

// ----------------------------------------------------------------------------

// claimIdempotency mengklaim key. Bila hasilnya replay/konflik, mengembalikan
// respons siap kirim (early) tanpa menyentuh data bisnis.
func (s *UnitUsahaService) claimIdempotency(
	ctx context.Context, koperasiID int, key, requestHash string,
) (*UnitUsahaTransaksiResult, error) {
	claim, err := s.idem.Claim(ctx, koperasiID, key, requestHash)
	switch {
	case err == nil:
		if claim != nil && claim.Replayed {
			// Replay respons tersimpan apa adanya.
			return &UnitUsahaTransaksiResult{
				StatusCode: claim.HTTPStatus, Body: claim.Body, Replayed: true,
			}, nil
		}
		return nil, nil
	case errors.Is(err, ErrIdempotencyReused):
		return &UnitUsahaTransaksiResult{
			StatusCode: 422,
			Body: unitUsahaErrorBody("IDEMPOTENCY_KEY_REUSED",
				"Idempotency-Key sudah digunakan untuk request berbeda"),
		}, nil
	case errors.Is(err, ErrIdempotencyInProgress):
		return &UnitUsahaTransaksiResult{
			StatusCode: 409,
			Body: unitUsahaErrorBody("REQUEST_IN_PROGRESS",
				"request dengan Idempotency-Key ini masih diproses"),
			RetryAfter: true,
		}, nil
	case errors.Is(err, ErrIdempotencyMissing):
		return nil, ErrUnitUsahaInvalidInput
	case errors.Is(err, ErrIdempotencyInvalid):
		return nil, ErrUnitUsahaInvalidInput
	default:
		return nil, err
	}
}

// releaseIdempotency membersihkan klaim agar klien dapat mengulang request.
func (s *UnitUsahaService) releaseIdempotency(ctx context.Context, koperasiID int, key string) {
	if s.idem == nil {
		return
	}
	s.idem.Release(ctx, koperasiID, key)
}

// completeIdempotency menyimpan respons sukses ke klaim lalu mengembalikannya.
func (s *UnitUsahaService) completeIdempotency(
	ctx context.Context, koperasiID int, key string, status int, data any,
) (*UnitUsahaTransaksiResult, error) {
	body, err := json.Marshal(map[string]any{"success": true, "data": data})
	if err != nil {
		s.releaseIdempotency(ctx, koperasiID, key)
		return nil, err
	}
	s.idem.Complete(ctx, koperasiID, key, status, body)
	return &UnitUsahaTransaksiResult{StatusCode: status, Body: body}, nil
}

// unitUsahaErrorBody membentuk envelope error yang konsisten dengan response.Fail.
func unitUsahaErrorBody(code, message string) []byte {
	body, _ := json.Marshal(map[string]any{
		"success": false,
		"error":   map[string]any{"code": code, "message": message},
	})
	return body
}

// DanaKoperasiVersion — versi formula headline dana koperasi (kontrak 07 #15).
const DanaKoperasiVersion = "dana-koperasi-v1"

// DanaRingkasan menghitung total dana koperasi beserta komponennya.
//
// Rekonsiliasi: total = total_simpanan_anggota + dana_operasional_unit_usaha
// - eliminasi_internal. Hanya Pengurus dengan `dana_koperasi.view`.
func (s *UnitUsahaService) DanaRingkasan(
	ctx context.Context, userID, koperasiID int, asOf *string,
) (*models.UnitUsahaDanaRingkasan, error) {
	actor, err := s.resolveActor(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	if !actor.Pengurus {
		return nil, ErrUnitUsahaForbidden
	}
	if err := s.scope.RequirePermission(ctx, actor, "dana_koperasi.view"); err != nil {
		return nil, unitUsahaScopeError(err)
	}

	tanggal := jakartaToday().Format(unitUsahaDateLayout)
	if asOf != nil && strings.TrimSpace(*asOf) != "" {
		value := strings.TrimSpace(*asOf)
		if !validUnitUsahaDate(value) {
			return nil, ErrUnitUsahaInvalidInput
		}
		tanggal = value
	}

	simpanan, err := s.repo.SimpananTotals(ctx, koperasiID, tanggal)
	if err != nil {
		return nil, err
	}
	unit, err := s.repo.SaldoPerUnit(ctx, koperasiID, tanggal)
	if err != nil {
		return nil, err
	}

	// eliminasi_internal = 0.
	//
	// Menurut kontrak, eliminasi mencegah simpanan dihitung dua kali bila dana
	// simpanan anggota juga tercatat sebagai dana unit. Pada skema saat ini
	// transaksi_simpanan dan buku_kas unit adalah dua ledger terpisah dan
	// backend tidak menautkan keduanya (buku_kas.sumber_jenis tidak memiliki
	// nilai 'Simpanan' yang berasal dari transaksi unit — kategori simpanan
	// dikecualikan dari form transaksi unit, lihat kategori khusus_simpanan).
	// Karena tidak ada baris yang benar-benar dobel, eliminasi bernilai 0.
	// Jika nanti unit usaha menyimpan dana anggota, hitung di sini.
	const eliminasi int64 = 0

	return &models.UnitUsahaDanaRingkasan{
		AsOf:                 unitUsahaAsOfTimestamp(tanggal),
		MataUang:             "IDR",
		TotalSimpananAnggota: simpanan,
		DanaOperasionalUnit:  unit,
		EliminasiInternal:    eliminasi,
		TotalDanaKoperasi:    simpanan.Total + unit.Total - eliminasi,
		VersiPerhitungan:     DanaKoperasiVersion,
	}, nil
}
