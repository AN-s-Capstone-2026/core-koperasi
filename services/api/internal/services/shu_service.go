package services

import (
	"context"
	"errors"
	"regexp"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// ShuService — informasi dasar SHU (docs/api/10-shu-information-endpoints.md).
//
// Modul ini SENGAJA read-only: cakupannya agregasi periode untuk proses SHU,
// bukan kalkulasi pembagian SHU (§Cakupan, docs/intent/shu-frontend.md).
var (
	// ErrShuInvalidInput — parameter periode/filter tidak valid (400).
	ErrShuInvalidInput = errors.New("invalid shu input")
	// ErrShuForbidden — pemanggil tidak berwenang atas informasi SHU (403).
	ErrShuForbidden = errors.New("caller may not read shu information")
	// ErrShuNotFound — anggota tidak ada pada koperasi pemanggil (404).
	ErrShuNotFound = errors.New("shu resource not found")
)

// ShuVersiPerhitungan — penanda versi algoritma agregat. Naikkan bila definisi
// komponen berubah agar klien dapat mendeteksi perbedaan angka antar versi
// (§Konvensi: setiap agregat membawa versi_perhitungan).
const ShuVersiPerhitungan = "shu-toko-v1"

// ShuZonaWaktu — seluruh periode dievaluasi pada zona ini.
const ShuZonaWaktu = "Asia/Jakarta"

var shuDatePattern = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)

var shuJakartaZone = time.FixedZone(ShuZonaWaktu, 7*3600)

// ShuSortOrders — kunci `urut` yang diterima kontrak (§Query).
var ShuSortOrders = map[string]bool{
	"nama":               true,
	"jumlah_transaksi":   true,
	"total_transaksi":    true,
	"total_simpanan":     true,
	"transaksi_terakhir": true,
}

// ShuService menyatukan otorisasi (ScopeService), agregasi (ShuRepository),
// dan klaim idempoten (IdempotencyService).
//
// IdempotencyService dipertahankan pada konstruktor agar wiring seragam dengan
// modul lain, namun modul ini tidak memakainya: seluruh endpoint bersifat GET
// read-only sehingga tidak ada efek samping yang perlu diklaim.
type ShuService struct {
	pool  *pgxpool.Pool
	repo  *repositories.ShuRepository
	scope *ScopeService
	idem  *IdempotencyService
}

func NewShuService(
	pool *pgxpool.Pool,
	repo *repositories.ShuRepository,
	scope *ScopeService,
	idem *IdempotencyService,
) *ShuService {
	return &ShuService{pool: pool, repo: repo, scope: scope, idem: idem}
}

// ----------------------------------------------------------------------------
// Validasi periode & filter (dipakai handler, murni tanpa DB)
// ----------------------------------------------------------------------------

// ShuPeriodeInput — rentang tanggal mentah dari query string.
type ShuPeriodeInput struct {
	TanggalMulai   string
	TanggalSelesai string
}

// ValidateShuPeriode memvalidasi periode SHU.
//
// Aturan (§Konvensi): kedua tanggal wajib, format `YYYY-MM-DD` ketat, dan
// rentang inklusif sehingga `tanggal_selesai >= tanggal_mulai`.
func ValidateShuPeriode(in ShuPeriodeInput) (models.ShuPeriode, error) {
	mulai := in.TanggalMulai
	selesai := in.TanggalSelesai
	if !shuDatePattern.MatchString(mulai) || !shuDatePattern.MatchString(selesai) {
		return models.ShuPeriode{}, ErrShuInvalidInput
	}
	mulaiDate, err := time.Parse("2006-01-02", mulai)
	if err != nil {
		return models.ShuPeriode{}, ErrShuInvalidInput
	}
	selesaiDate, err := time.Parse("2006-01-02", selesai)
	if err != nil {
		return models.ShuPeriode{}, ErrShuInvalidInput
	}
	if selesaiDate.Before(mulaiDate) {
		return models.ShuPeriode{}, ErrShuInvalidInput
	}
	return models.ShuPeriode{TanggalMulai: mulai, TanggalSelesai: selesai}, nil
}

// ShuFilterInput — parameter daftar kontribusi anggota dari query string.
type ShuFilterInput struct {
	Query string
	Urut  string
	Arah  string
	Page  int
	Limit int
}

// ShuFilterQuery — filter tervalidasi siap dipakai repository.
type ShuFilterQuery struct {
	Query  string
	Urut   string
	Arah   string
	Page   int
	Limit  int
	Offset int
}

// NormalizeShuFilter menerapkan default dan batas kontrak: `page` ≥ 1,
// `limit` 1..100 (default 20), `urut` salah satu kunci kontrak (default
// `nama`), `arah` `asc`/`desc` (default `asc`).
func NormalizeShuFilter(in ShuFilterInput) (ShuFilterQuery, error) {
	page := in.Page
	if page == 0 {
		page = 1
	}
	if page < 1 {
		return ShuFilterQuery{}, ErrShuInvalidInput
	}

	limit := in.Limit
	if limit == 0 {
		limit = 20
	}
	if limit < 1 || limit > 100 {
		return ShuFilterQuery{}, ErrShuInvalidInput
	}

	urut := in.Urut
	if urut == "" {
		urut = "nama"
	}
	if !ShuSortOrders[urut] {
		return ShuFilterQuery{}, ErrShuInvalidInput
	}

	arah := in.Arah
	if arah == "" {
		arah = "asc"
	}
	if arah != "asc" && arah != "desc" {
		return ShuFilterQuery{}, ErrShuInvalidInput
	}

	// offset dihitung int64 lalu dijaga agar tidak melampaui int (page besar).
	offset64 := int64(page-1) * int64(limit)
	maxInt := int64(^uint(0) >> 1)
	if offset64 > maxInt {
		return ShuFilterQuery{}, ErrShuInvalidInput
	}

	return ShuFilterQuery{
		Query: in.Query, Urut: urut, Arah: arah,
		Page: page, Limit: limit, Offset: int(offset64),
	}, nil
}

// ----------------------------------------------------------------------------
// Kalkulasi komponen (murni, deterministik)
// ----------------------------------------------------------------------------

// HitungPenghasilanBersih mengembalikan `pendapatan - hpp - beban`
// (§Definisi agregat: dihitung backend, frontend tidak menurunkannya).
//
// Seluruh operand int64 Rupiah; tidak ada pembagian sehingga tidak ada
// pembulatan dan hasilnya deterministik.
func HitungPenghasilanBersih(totalPendapatan, totalHpp, totalBeban int64) int64 {
	return totalPendapatan - totalHpp - totalBeban
}

// RingkasKomponen menjumlahkan komponen beberapa unit menjadi satu ringkasan.
//
// Penjumlahan memakai satuan int64 Rupiah yang sama, sehingga
// `penghasilan_bersih` ringkasan sama dengan jumlah penghasilan bersih unit
// (sifat asosiatif penjumlahan bilangan bulat): tidak ada sisa pembulatan.
func RingkasKomponen(units []models.ShuPenghasilanUnit) models.ShuKomponenPenghasilan {
	var total models.ShuKomponenPenghasilan
	for _, unit := range units {
		total.TotalPendapatan += unit.TotalPendapatan
		total.TotalHpp += unit.TotalHpp
		total.TotalBeban += unit.TotalBeban
	}
	total.PenghasilanBersih = HitungPenghasilanBersih(
		total.TotalPendapatan, total.TotalHpp, total.TotalBeban)
	return total
}

// shuDihitungPada — timestamp ISO-8601 UTC untuk metadata agregat.
func shuDihitungPada(now time.Time) string {
	return now.UTC().Format(time.RFC3339)
}

// shuMetadataSekarang — metadata perhitungan yang menempel pada setiap agregat.
func shuMetadataSekarang() models.ShuMetadata {
	return models.ShuMetadata{
		DihitungPada:     shuDihitungPada(time.Now()),
		VersiPerhitungan: ShuVersiPerhitungan,
	}
}

// ----------------------------------------------------------------------------
// Otorisasi
// ----------------------------------------------------------------------------

// authorise menegakkan isolasi tenant + kewenangan baca informasi SHU.
//
// Kewenangan: pengurus/pengawas dengan permission pada koperasi boleh membaca
// seluruh data; anggota aktif hanya boleh membaca barisnya sendiri.
func (s *ShuService) authorise(
	ctx context.Context, userID, koperasiID, idAnggotaTarget int,
) (Actor, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if errors.Is(err, ErrScopeNotFound) {
		return Actor{}, ErrShuNotFound
	}
	if err != nil {
		return Actor{}, err
	}

	if err := s.scope.RequirePermission(ctx, actor, "shu.view"); err == nil {
		return actor, nil
	} else if !errors.Is(err, ErrScopeForbidden) {
		return Actor{}, err
	}

	// Tanpa permission koperasi: anggota hanya boleh melihat SHU sendiri.
	if actor.IDAnggota != nil && idAnggotaTarget > 0 && *actor.IDAnggota == idAnggotaTarget {
		return actor, nil
	}
	return Actor{}, ErrShuForbidden
}

// ----------------------------------------------------------------------------
// Endpoint
// ----------------------------------------------------------------------------

// Ringkasan — GET /koperasi/:idKoperasi/shu/informasi/ringkasan
func (s *ShuService) Ringkasan(
	ctx context.Context, userID, koperasiID int, in ShuPeriodeInput,
) (*models.ShuRingkasan, error) {
	periode, err := ValidateShuPeriode(in)
	if err != nil {
		return nil, err
	}
	if _, err := s.authorise(ctx, userID, koperasiID, 0); err != nil {
		return nil, err
	}

	units, err := s.buildUnitPenghasilan(ctx, koperasiID, periode)
	if err != nil {
		return nil, err
	}
	komponen := RingkasKomponen(units)

	return &models.ShuRingkasan{
		ShuPeriode:        periode,
		ZonaWaktu:         ShuZonaWaktu,
		ShuMetadata:       shuMetadataSekarang(),
		JumlahUnitToko:    len(units),
		TotalPendapatan:   komponen.TotalPendapatan,
		TotalHpp:          komponen.TotalHpp,
		TotalBeban:        komponen.TotalBeban,
		PenghasilanBersih: komponen.PenghasilanBersih,
	}, nil
}

// UnitUsaha — GET /koperasi/:idKoperasi/shu/informasi/unit-usaha
func (s *ShuService) UnitUsaha(
	ctx context.Context, userID, koperasiID int, in ShuPeriodeInput,
) ([]models.ShuPenghasilanUnit, error) {
	periode, err := ValidateShuPeriode(in)
	if err != nil {
		return nil, err
	}
	if _, err := s.authorise(ctx, userID, koperasiID, 0); err != nil {
		return nil, err
	}
	return s.buildUnitPenghasilan(ctx, koperasiID, periode)
}

// Anggota — GET /koperasi/:idKoperasi/shu/informasi/anggota
func (s *ShuService) Anggota(
	ctx context.Context, userID, koperasiID int, in ShuPeriodeInput, filter ShuFilterInput,
) ([]models.ShuKontribusiAnggota, int, ShuFilterQuery, error) {
	periode, err := ValidateShuPeriode(in)
	if err != nil {
		return nil, 0, ShuFilterQuery{}, err
	}
	normalized, err := NormalizeShuFilter(filter)
	if err != nil {
		return nil, 0, ShuFilterQuery{}, err
	}
	actor, err := s.authorise(ctx, userID, koperasiID, 0)
	if err != nil {
		return nil, 0, ShuFilterQuery{}, err
	}

	// Anggota tanpa kewenangan koperasi hanya melihat barisnya sendiri:
	// paksa filter ke IDAnggota miliknya agar isolasi ditegakkan di query.
	if !s.canReadAll(ctx, actor) {
		return s.listSelf(ctx, actor, periode, normalized)
	}

	items, total, err := s.repo.ListKontribusiAnggota(ctx, koperasiID,
		periode.TanggalMulai, periode.TanggalSelesai, repositories.ShuFilterAnggota{
			Query: normalized.Query, Urut: normalized.Urut, Arah: normalized.Arah,
			Page: normalized.Page, Limit: normalized.Limit, Offset: normalized.Offset,
		})
	if err != nil {
		return nil, 0, ShuFilterQuery{}, err
	}
	// Metadata perhitungan menempel pada setiap baris kontribusi (§Konvensi).
	for i := range items {
		items[i].ShuMetadata = shuMetadataSekarang()
	}
	return items, total, normalized, nil
}

// DetailAnggota — GET /koperasi/:idKoperasi/shu/informasi/anggota/:idAnggota
func (s *ShuService) DetailAnggota(
	ctx context.Context, userID, koperasiID, idAnggota int, in ShuPeriodeInput,
) (*models.ShuDetailKontribusiAnggota, error) {
	periode, err := ValidateShuPeriode(in)
	if err != nil {
		return nil, err
	}
	if idAnggota <= 0 {
		return nil, ErrShuInvalidInput
	}
	if _, err := s.authorise(ctx, userID, koperasiID, idAnggota); err != nil {
		return nil, err
	}

	detail, err := s.repo.DetailKontribusiAnggota(ctx, koperasiID, idAnggota,
		periode.TanggalMulai, periode.TanggalSelesai)
	if err != nil {
		return nil, err
	}
	detail.Periode = periode
	detail.ShuMetadata = shuMetadataSekarang()
	return detail, nil
}

// ----------------------------------------------------------------------------
// Internal
// ----------------------------------------------------------------------------

// buildUnitPenghasilan menyusun komponen per unit Toko.
//
// Rumus per unit (§Definisi agregat):
//
//	total_pendapatan = SUM(penjualan.total_penjualan) efektif dalam periode
//	total_hpp        = SUM(penjualan.total_hpp)       efektif dalam periode
//	total_beban      = SUM(buku_kas.kredit) beban operasional periode
//	penghasilan_bersih = total_pendapatan - total_hpp - total_beban
//
// Semua nilai int64 Rupiah; tidak ada pembagian maupun pembulatan, sehingga
// hasil deterministik terhadap data yang sama.
func (s *ShuService) buildUnitPenghasilan(
	ctx context.Context, koperasiID int, periode models.ShuPeriode,
) ([]models.ShuPenghasilanUnit, error) {
	units, err := s.repo.ListUnitToko(ctx, koperasiID)
	if err != nil {
		return nil, err
	}
	penjualan, err := s.repo.AgregatPenjualanPerUnit(ctx, koperasiID,
		periode.TanggalMulai, periode.TanggalSelesai)
	if err != nil {
		return nil, err
	}
	beban, err := s.repo.AgregatBebanPerUnit(ctx, koperasiID,
		periode.TanggalMulai, periode.TanggalSelesai)
	if err != nil {
		return nil, err
	}

	for i := range units {
		unit := &units[i]
		if agg, ok := penjualan[unit.IDUnitUsaha]; ok {
			unit.JumlahTransaksi = agg.JumlahTransaksi
			unit.TotalPendapatan = agg.TotalPendapatan
			unit.TotalHpp = agg.TotalHpp
		}
		unit.TotalBeban = beban[unit.IDUnitUsaha]
		unit.PenghasilanBersih = HitungPenghasilanBersih(
			unit.TotalPendapatan, unit.TotalHpp, unit.TotalBeban)
		// Setiap baris agregat membawa metadata perhitungan (§Konvensi).
		unit.ShuMetadata = shuMetadataSekarang()
	}
	return units, nil
}

// canReadAll menyatakan apakah actor boleh membaca kontribusi semua anggota.
func (s *ShuService) canReadAll(ctx context.Context, actor Actor) bool {
	err := s.scope.RequirePermission(ctx, actor, "shu.view")
	return err == nil
}

// listSelf mengembalikan hanya baris anggota milik actor.
func (s *ShuService) listSelf(
	ctx context.Context, actor Actor, periode models.ShuPeriode, filter ShuFilterQuery,
) ([]models.ShuKontribusiAnggota, int, ShuFilterQuery, error) {
	if actor.IDAnggota == nil {
		return nil, 0, ShuFilterQuery{}, ErrShuForbidden
	}
	detail, err := s.repo.DetailKontribusiAnggota(ctx, actor.KoperasiID, *actor.IDAnggota,
		periode.TanggalMulai, periode.TanggalSelesai)
	if err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return []models.ShuKontribusiAnggota{}, 0, filter, nil
		}
		return nil, 0, ShuFilterQuery{}, err
	}
	detail.ShuMetadata = shuMetadataSekarang()
	return []models.ShuKontribusiAnggota{detail.ShuKontribusiAnggota}, 1, filter, nil
}
