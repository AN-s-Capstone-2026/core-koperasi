package services

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// Modul retail / unit usaha swalayan — docs/api/09-retail-endpoints.md.
//
// Aturan yang ditegakkan di service (bukan di handler):
//   - isolasi tenant: koperasiID selalu berasal dari Actor hasil ScopeService,
//     unit selalu diverifikasi RequireUnit sebelum query apa pun;
//   - nominal integer Rupiah (int64), kuantitas integer positif;
//   - stok, subtotal, total, HPP, dan laba dihitung server;
//   - Buku Kas append-only: koreksi hanya lewat reversal;
//   - Idempotency-Key diklaim sebelum penulisan pertama.
var (
	// ErrRetailInvalidInput — body/parameter tidak valid (400 VALIDATION_ERROR).
	ErrRetailInvalidInput = errors.New("invalid retail input")

	// ErrRetailBarangNotFound — barang tidak ada pada unit/koperasi.
	ErrRetailBarangNotFound = errors.New("barang not found")
	// ErrRetailBarangExists — kode barang duplikat pada unit.
	ErrRetailBarangExists = errors.New("barang code already exists in unit")
	// ErrRetailBarangNonaktif — barang nonaktif tidak dapat ditransaksikan.
	ErrRetailBarangNonaktif = errors.New("barang is inactive")

	// ErrRetailUnitNotFound — unit bukan milik koperasi atau tidak ada.
	ErrRetailUnitNotFound = errors.New("unit usaha not found")
	// ErrRetailUnitNonaktif — unit nonaktif tidak menerima transaksi baru.
	ErrRetailUnitNonaktif = errors.New("unit usaha is inactive")

	// ErrRetailPembelianNotFound — pembelian tidak ditemukan pada unit.
	ErrRetailPembelianNotFound = errors.New("pembelian not found")
	// ErrRetailPembelianReversed — pembelian sudah dibalik.
	ErrRetailPembelianReversed = errors.New("pembelian already reversed")
	// ErrRetailPenjualanNotFound — penjualan tidak ditemukan pada unit.
	ErrRetailPenjualanNotFound = errors.New("penjualan not found")
	// ErrRetailPenjualanReversed — penjualan sudah dibalik.
	ErrRetailPenjualanReversed = errors.New("penjualan already reversed")

	// ErrRetailPemasokNotFound — master pemasok tidak ditemukan pada koperasi.
	ErrRetailPemasokNotFound = errors.New("pemasok not found")
	// ErrRetailPemasokExists — nama pemasok duplikat pada koperasi.
	ErrRetailPemasokExists = errors.New("pemasok already exists")

	// ErrRetailSaldoTidakCukup — saldo Buku Kas unit < total pembelian.
	ErrRetailSaldoTidakCukup = errors.New("saldo buku kas tidak cukup")
	// ErrRetailStokTidakCukup — stok tidak mencukupi penjualan.
	ErrRetailStokTidakCukup = errors.New("stok tidak cukup")
	// ErrRetailStokTidakCukupReversal — stok tidak cukup untuk reversal pembelian.
	ErrRetailStokTidakCukupReversal = errors.New("stok tidak cukup untuk reversal")
	// ErrRetailDuplicateInvoice — nomor faktur duplikat pada unit.
	ErrRetailDuplicateInvoice = errors.New("duplicate invoice number in unit")

	// ErrRetailAnggotaNotFound — anggota tidak aktif / bukan milik koperasi.
	ErrRetailAnggotaNotFound = errors.New("anggota aktif not found in koperasi")
)

// RetailStokMenipisAmbang — ambang server-side filter stok `menipis`
// (kontrak #5.1: ambang berasal dari konfigurasi backend, bukan frontend).
const RetailStokMenipisAmbang = 5

// RetailHTTPResult — hasil satu request idempoten: status + body tersimpan.
// Handler cukup mengirim StatusCode dan Body apa adanya (replay-safe).
type RetailHTTPResult struct {
	StatusCode int
	Body       []byte
	Replayed   bool
}

// RetailStockErrorDetail — detail terstruktur kegagalan stok.
type RetailStockErrorDetail struct {
	IDBarang   int    `json:"id_barang"`
	KodeBarang string `json:"kode_barang"`
	Diminta    int    `json:"diminta"`
	Tersedia   int    `json:"tersedia"`
}

// RetailSaldoErrorDetail — detail SALDO_BUKU_KAS_TIDAK_CUKUP.
type RetailSaldoErrorDetail struct {
	SaldoSaatIni   int64 `json:"saldo_saat_ini"`
	TotalPembelian int64 `json:"total_pembelian"`
	Kekurangan     int64 `json:"kekurangan"`
}

// RetailOperationError — kegagalan bisnis yang dipetakan ke kode error kontrak.
type RetailOperationError struct {
	HTTPStatus int
	Code       string
	Message    string
	Details    any
}

func (e *RetailOperationError) Error() string { return e.Code + ": " + e.Message }

// Unwrap memetakan operation error to sentinel agar handler bisa errors.Is.
func (e *RetailOperationError) Unwrap() error {
	switch e.Code {
	case "BARANG_NOT_FOUND":
		return ErrRetailBarangNotFound
	case "BARANG_EXISTS":
		return ErrRetailBarangExists
	case "BARANG_NONAKTIF":
		return ErrRetailBarangNonaktif
	case "UNIT_USAHA_NOT_FOUND":
		return ErrRetailUnitNotFound
	case "UNIT_USAHA_NONAKTIF":
		return ErrRetailUnitNonaktif
	case "PEMBELIAN_NOT_FOUND":
		return ErrRetailPembelianNotFound
	case "PEMBELIAN_ALREADY_REVERSED":
		return ErrRetailPembelianReversed
	case "PENJUALAN_NOT_FOUND":
		return ErrRetailPenjualanNotFound
	case "PENJUALAN_ALREADY_REVERSED":
		return ErrRetailPenjualanReversed
	case "PEMASOK_NOT_FOUND":
		return ErrRetailPemasokNotFound
	case "PEMASOK_EXISTS":
		return ErrRetailPemasokExists
	case "SALDO_BUKU_KAS_TIDAK_CUKUP":
		return ErrRetailSaldoTidakCukup
	case "STOK_TIDAK_CUKUP":
		return ErrRetailStokTidakCukup
	case "STOK_TIDAK_CUKUP_UNTUK_REVERSAL":
		return ErrRetailStokTidakCukupReversal
	case "DUPLICATE_INVOICE":
		return ErrRetailDuplicateInvoice
	case "ANGGOTA_NOT_FOUND":
		return ErrRetailAnggotaNotFound
	default:
		return ErrRetailInvalidInput
	}
}

func retailError(status int, code, message string, details any) *RetailOperationError {
	return &RetailOperationError{HTTPStatus: status, Code: code, Message: message, Details: details}
}

// RetailService — logika modul retail.
type RetailService struct {
	pool    *pgxpool.Pool
	repo    *repositories.RetailRepository
	scope   *ScopeService
	idemp   *IdempotencyService
	stokMin int
}

// NewRetailService membuat service retail. scope wajib (otorisasi per endpoint);
// idemp wajib untuk pembelian/penjualan/reversal.
func NewRetailService(
	pool *pgxpool.Pool,
	repo *repositories.RetailRepository,
	scope *ScopeService,
	idemp *IdempotencyService,
) *RetailService {
	return &RetailService{pool: pool, repo: repo, scope: scope, idemp: idemp, stokMin: RetailStokMenipisAmbang}
}

// ----------------------------------------------------------------------------
// Envelope respons sukses (dipakai untuk Complete idempotency: body harus persis)
// ----------------------------------------------------------------------------

type retailEnvelope struct {
	Success bool `json:"success"`
	Data    any  `json:"data,omitempty"`
}

func retailSuccessBody(data any) ([]byte, error) {
	return json.Marshal(retailEnvelope{Success: true, Data: data})
}

// ----------------------------------------------------------------------------
// Helper validasi murni (dapat diuji tanpa database)
// ----------------------------------------------------------------------------

// ValidRetailDate memastikan string berformat YYYY-MM-DD dan merupakan tanggal nyata.
func ValidRetailDate(value string) bool {
	trimmed := strings.TrimSpace(value)
	if len(trimmed) != 10 || trimmed[4] != '-' || trimmed[7] != '-' {
		return false
	}
	parsed, err := time.Parse("2006-01-02", trimmed)
	return err == nil && parsed.Format("2006-01-02") == trimmed
}

func trimOrNil(value *string) *string {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

// ValidateRetailBarangInput memvalidasi body POST /barang.
// Identitas minimum: kode_barang, nama_barang, satuan.
func ValidateRetailBarangInput(in models.RetailBarangInput) error {
	if strings.TrimSpace(in.KodeBarang) == "" || len(in.KodeBarang) > 60 {
		return fmt.Errorf("%w: kode_barang wajib 1-60 karakter", ErrRetailInvalidInput)
	}
	if strings.TrimSpace(in.NamaBarang) == "" || len(in.NamaBarang) > 150 {
		return fmt.Errorf("%w: nama_barang wajib 1-150 karakter", ErrRetailInvalidInput)
	}
	if strings.TrimSpace(in.Satuan) == "" || len(in.Satuan) > 40 {
		return fmt.Errorf("%w: satuan wajib 1-40 karakter", ErrRetailInvalidInput)
	}
	if in.HargaJualAktif != nil && *in.HargaJualAktif < 0 {
		return fmt.Errorf("%w: harga_jual_aktif tidak boleh negatif", ErrRetailInvalidInput)
	}
	return nil
}

// ValidateRetailBarangPatch memvalidasi body PATCH /barang/:idBarang.
// Status hanya Aktif/Nonaktif; penonaktifan tidak menghapus histori.
func ValidateRetailBarangPatch(patch models.RetailBarangPatch) error {
	if patch.KodeBarang != nil {
		if v := strings.TrimSpace(*patch.KodeBarang); v == "" || len(v) > 60 {
			return fmt.Errorf("%w: kode_barang wajib 1-60 karakter", ErrRetailInvalidInput)
		}
	}
	if patch.NamaBarang != nil {
		if v := strings.TrimSpace(*patch.NamaBarang); v == "" || len(v) > 150 {
			return fmt.Errorf("%w: nama_barang wajib 1-150 karakter", ErrRetailInvalidInput)
		}
	}
	if patch.Satuan != nil {
		if v := strings.TrimSpace(*patch.Satuan); v == "" || len(v) > 40 {
			return fmt.Errorf("%w: satuan wajib 1-40 karakter", ErrRetailInvalidInput)
		}
	}
	if patch.HargaJualAktif != nil && *patch.HargaJualAktif < 0 {
		return fmt.Errorf("%w: harga_jual_aktif tidak boleh negatif", ErrRetailInvalidInput)
	}
	if patch.Status != nil && *patch.Status != "Aktif" && *patch.Status != "Nonaktif" {
		return fmt.Errorf("%w: status harus Aktif atau Nonaktif", ErrRetailInvalidInput)
	}
	return nil
}

// ValidateRetailPembelianInput memvalidasi body POST /pembelian. Total dan
// subtotal TIDAK diterima dari klien sehingga tidak pernah divalidasi di sini.
func ValidateRetailPembelianInput(in models.RetailPembelianInput) error {
	if !ValidRetailDate(in.TanggalPembelian) {
		return fmt.Errorf("%w: tanggal_pembelian harus YYYY-MM-DD", ErrRetailInvalidInput)
	}
	if len(in.Items) == 0 {
		return fmt.Errorf("%w: pembelian memerlukan minimal satu item", ErrRetailInvalidInput)
	}
	if in.IDPemasok != nil && *in.IDPemasok <= 0 {
		return fmt.Errorf("%w: id_pemasok harus bilangan positif atau null", ErrRetailInvalidInput)
	}
	for i, item := range in.Items {
		if item.IDBarang <= 0 {
			return fmt.Errorf("%w: items[%d].id_barang harus bilangan positif", ErrRetailInvalidInput, i)
		}
		if item.Jumlah <= 0 {
			return fmt.Errorf("%w: items[%d].jumlah harus bilangan positif", ErrRetailInvalidInput, i)
		}
		if item.HargaBeliPerUnit <= 0 {
			return fmt.Errorf("%w: items[%d].harga_beli_per_unit harus bilangan positif", ErrRetailInvalidInput, i)
		}
		if item.HargaJualBaru != nil && *item.HargaJualBaru < 0 {
			return fmt.Errorf("%w: items[%d].harga_jual_baru tidak boleh negatif", ErrRetailInvalidInput, i)
		}
	}
	if trimOrNil(in.NamaPemasok) == nil && in.IDPemasok == nil {
		return fmt.Errorf("%w: nama_pemasok atau id_pemasok wajib diisi", ErrRetailInvalidInput)
	}
	return nil
}

// ValidateRetailPenjualanInput memvalidasi body POST /penjualan.
//
// Kombinasi jenis_pelanggan + id_anggota tidak pernah dikoersi:
// Anggota wajib id_anggota positif, Umum wajib id_anggota null.
func ValidateRetailPenjualanInput(in models.RetailPenjualanInput) error {
	if !ValidRetailDate(in.TanggalPenjualan) {
		return fmt.Errorf("%w: tanggal_penjualan harus YYYY-MM-DD", ErrRetailInvalidInput)
	}
	if in.Metode != "Tunai" && in.Metode != "Transfer" {
		return fmt.Errorf("%w: metode harus Tunai atau Transfer", ErrRetailInvalidInput)
	}
	switch in.JenisPelanggan {
	case "Anggota":
		if in.IDAnggota == nil || *in.IDAnggota <= 0 {
			return fmt.Errorf("%w: jenis_pelanggan Anggota wajib menyertakan id_anggota", ErrRetailInvalidInput)
		}
	case "Umum":
		if in.IDAnggota != nil {
			return fmt.Errorf("%w: jenis_pelanggan Umum tidak boleh menyertakan id_anggota", ErrRetailInvalidInput)
		}
	default:
		return fmt.Errorf("%w: jenis_pelanggan harus Anggota atau Umum", ErrRetailInvalidInput)
	}
	if len(in.Items) == 0 {
		return fmt.Errorf("%w: penjualan memerlukan minimal satu item", ErrRetailInvalidInput)
	}
	for i, item := range in.Items {
		if item.IDBarang <= 0 || item.Jumlah <= 0 || item.HargaJualPerUnit <= 0 {
			return fmt.Errorf("%w: items[%d] memerlukan id_barang, jumlah, dan harga_jual_per_unit positif",
				ErrRetailInvalidInput, i)
		}
	}
	return nil
}

// ValidateRetailPemasokInput memvalidasi body POST /pemasok.
func ValidateRetailPemasokInput(in models.RetailPemasokInput) error {
	if v := strings.TrimSpace(in.Nama); v == "" || len(v) > 150 {
		return fmt.Errorf("%w: nama pemasok wajib 1-150 karakter", ErrRetailInvalidInput)
	}
	if in.NomorTelepon != nil && len(*in.NomorTelepon) > 30 {
		return fmt.Errorf("%w: nomor_telepon maksimal 30 karakter", ErrRetailInvalidInput)
	}
	return nil
}

// ValidateRetailPemasokPatch memvalidasi body PATCH /pemasok/:idPemasok.
func ValidateRetailPemasokPatch(patch models.RetailPemasokPatch) error {
	if patch.Nama != nil {
		if v := strings.TrimSpace(*patch.Nama); v == "" || len(v) > 150 {
			return fmt.Errorf("%w: nama pemasok wajib 1-150 karakter", ErrRetailInvalidInput)
		}
	}
	if patch.Status != nil && *patch.Status != "Aktif" && *patch.Status != "Nonaktif" {
		return fmt.Errorf("%w: status harus Aktif atau Nonaktif", ErrRetailInvalidInput)
	}
	if patch.NomorTelepon != nil && len(*patch.NomorTelepon) > 30 {
		return fmt.Errorf("%w: nomor_telepon maksimal 30 karakter", ErrRetailInvalidInput)
	}
	return nil
}

// RetailStokStatus menghitung label stok server-side: habis / menipis / tersedia.
func RetailStokStatus(stok, ambang int) string {
	switch {
	case stok <= 0:
		return "habis"
	case stok <= ambang:
		return "menipis"
	default:
		return "tersedia"
	}
}

// ----------------------------------------------------------------------------
// HPP rata-rata tertimbang bergerak
// ----------------------------------------------------------------------------

// RetailLedgerLine — satu baris ledger mutasi stok untuk rekonstruksi HPP.
type RetailLedgerLine struct {
	Jenis        string
	JumlahMasuk  int
	JumlahKeluar int
	HppPerUnit   *int64
}

// RetailAverageHPP merekonstruksi rata-rata tertimbang bergerak dari ledger
// mutasi stok satu barang (kronologis) dan mengembalikan:
//
//	hppPerUnit — HPP per unit yang berlaku saat ini,
//	onHand     — kuantitas sisa menurut ledger,
//	nilai      — nilai persediaan sisa (Rupiah).
//
// Formula (integer, tanpa float):
//
//	Pembelian          : nilai += jumlah_masuk × hpp_per_unit (harga beli)
//	                     onHand += jumlah_masuk
//	Penjualan          : hpp  = round(value / onHand)  [pembulatan setengah ke atas:
//	                     (value + onHand/2) / onHand]
//	                     nilai -= hpp × jumlah_keluar; onHand -= jumlah_keluar
//	Pembalikan Penjualan: nilai += jumlah_masuk × hpp_per_unit (HPP saat dijual)
//	Pembalikan Pembelian: nilai -= jumlah_keluar × hpp_per_unit; nilai dijepit ≥ 0
//
// Rata-rata per unit selalu dibulatkan ke bawah setelah penambahan setengah
// pembagi sehingga hpp_per_unit tetap int64 dan total_hpp = hpp_per_unit × jumlah
// konsisten dengan nilai yang disimpan pada penjualan_item.
// Bila onHand mencapai 0, nilai ikut direset 0 agar sisa pembulatan tidak
// terbawa ke siklus stok berikutnya.
func RetailAverageHPP(lines []RetailLedgerLine) (hppPerUnit int64, onHand int, nilai int64) {
	for _, line := range lines {
		switch line.Jenis {
		case "Pembelian":
			if line.JumlahMasuk > 0 {
				if line.HppPerUnit != nil {
					nilai = retailSafeAdd(nilai, retailMul(line.JumlahMasuk, *line.HppPerUnit))
				}
				onHand += line.JumlahMasuk
			}
		case "Penjualan":
			if line.JumlahKeluar > 0 && onHand > 0 {
				hpp := retailRoundedAverage(nilai, onHand)
				nilai = retailSafeSub(nilai, retailMul(line.JumlahKeluar, hpp))
				onHand -= line.JumlahKeluar
				// Pembulatan setengah ke atas dapat membuat hpp × keluar sedikit
				// melampaui nilai sisa; nilai persediaan tidak boleh negatif.
				if nilai < 0 {
					nilai = 0
				}
				if onHand <= 0 {
					onHand, nilai = 0, 0
				}
			}
		case "Pembalikan Penjualan":
			if line.JumlahMasuk > 0 {
				if line.HppPerUnit != nil {
					nilai = retailSafeAdd(nilai, retailMul(line.JumlahMasuk, *line.HppPerUnit))
				}
				onHand += line.JumlahMasuk
			}
		case "Pembalikan Pembelian":
			if line.JumlahKeluar > 0 {
				if line.HppPerUnit != nil {
					nilai = retailSafeSub(nilai, retailMul(line.JumlahKeluar, *line.HppPerUnit))
				}
				onHand -= line.JumlahKeluar
				if nilai < 0 || onHand <= 0 {
					nilai = 0
				}
				if onHand < 0 {
					onHand = 0
				}
			}
		}
	}
	if onHand <= 0 {
		return 0, 0, 0
	}
	return retailRoundedAverage(nilai, onHand), onHand, nilai
}

// retailRoundedAverage menghitung pembagian integer dengan pembulatan setengah
// ke atas dan tanpa overflow (nilai ≥ 0, pembagi > 0).
func retailRoundedAverage(nilai int64, pembagi int) int64 {
	if pembagi <= 0 || nilai <= 0 {
		return 0
	}
	d := int64(pembagi)
	if nilai > math.MaxInt64-d/2 {
		return nilai / d
	}
	return (nilai + d/2) / d
}

func retailSafeAdd(a, b int64) int64 {
	if b > 0 && a > math.MaxInt64-b {
		return math.MaxInt64
	}
	if b < 0 && a < math.MinInt64-b {
		return math.MinInt64
	}
	return a + b
}

func retailSafeSub(a, b int64) int64 {
	if b > 0 && a < math.MinInt64+b {
		return math.MinInt64
	}
	return a - b
}

// retailSum mengalikan kuantitas dengan harga satuan secara aman.
func retailMul(jumlah int, harga int64) int64 {
	if jumlah <= 0 || harga <= 0 {
		return 0
	}
	if harga > math.MaxInt64/int64(jumlah) {
		return math.MaxInt64
	}
	return int64(jumlah) * harga
}

// ----------------------------------------------------------------------------
// Gerbang otorisasi bersama
// ----------------------------------------------------------------------------

// retailer memastikan actor berwenang pada koperasi + permission + unit.
// Urutan ini menegakkan kontrak: koperasi lain → unit tidak ditemukan,
// pengelola pada unit bukan miliknya → FORBIDDEN.
func (s *RetailService) authorize(
	ctx context.Context, userID, koperasiID, unitID int, permission string,
) (Actor, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if err != nil {
		return Actor{}, err
	}
	if err := s.scope.RequireUnit(ctx, actor, unitID); err != nil {
		return Actor{}, err
	}
	if err := s.scope.RequirePermission(ctx, actor, permission); err != nil {
		return Actor{}, err
	}
	return actor, nil
}

// activeUnit memuat unit + memastikan status Aktif untuk operasi tulis.
func (s *RetailService) activeUnit(
	ctx context.Context, repo *repositories.RetailRepository, koperasiID, unitID int,
) (*repositories.RetailUnitRecord, error) {
	unit, err := repo.Unit(ctx, koperasiID, unitID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, retailError(404, "UNIT_USAHA_NOT_FOUND", "unit usaha tidak ditemukan", nil)
	}
	if err != nil {
		return nil, err
	}
	if unit.Status != "Aktif" {
		return nil, retailError(409, "UNIT_USAHA_NONAKTIF",
			"unit usaha tidak aktif sehingga tidak dapat menerima transaksi baru", nil)
	}
	return unit, nil
}

func scopeRetailError(err error) error {
	switch {
	case errors.Is(err, ErrScopeNotFound):
		return retailError(404, "UNIT_USAHA_NOT_FOUND", "unit usaha tidak ditemukan", nil)
	case errors.Is(err, ErrScopeForbidden):
		return retailError(403, "FORBIDDEN", "tidak berwenang mengakses unit usaha ini", nil)
	default:
		return err
	}
}

// ----------------------------------------------------------------------------
// Barang (#1–#4)
// ----------------------------------------------------------------------------

// ListBarang — GET /barang.
func (s *RetailService) ListBarang(
	ctx context.Context, userID, koperasiID, unitID int,
	query, status, stok *string, page, limit int,
) ([]models.RetailBarang, int, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.barang.view")
	if err != nil {
		return nil, 0, scopeRetailError(err)
	}
	offset, err := retailOffset(page, limit)
	if err != nil {
		return nil, 0, err
	}
	if status != nil && *status != "Aktif" && *status != "Nonaktif" {
		return nil, 0, fmt.Errorf("%w: status harus Aktif atau Nonaktif", ErrRetailInvalidInput)
	}
	if stok != nil && *stok != "tersedia" && *stok != "habis" && *stok != "menipis" {
		return nil, 0, fmt.Errorf("%w: stok harus tersedia, habis, atau menipis", ErrRetailInvalidInput)
	}
	return s.repo.ListBarang(ctx, actor.KoperasiID, unitID, repositories.RetailBarangFilter{
		Query: trimOrNil(query), Status: status, Stok: stok,
		StokMinimal: s.stokMin, Limit: limit, Offset: offset,
	})
}

// CreateBarang — POST /barang (201). Stok selalu 0, stok dari klien ditolak handler.
func (s *RetailService) CreateBarang(
	ctx context.Context, userID, koperasiID, unitID int, in models.RetailBarangInput,
) (*models.RetailBarang, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.barang.manage")
	if err != nil {
		return nil, scopeRetailError(err)
	}
	if err := ValidateRetailBarangInput(in); err != nil {
		return nil, err
	}
	if _, err := s.activeUnit(ctx, s.repo, actor.KoperasiID, unitID); err != nil {
		return nil, err
	}
	in.KodeBarang = strings.TrimSpace(in.KodeBarang)
	in.NamaBarang = strings.TrimSpace(in.NamaBarang)
	in.Satuan = strings.TrimSpace(in.Satuan)
	in.Merek, in.Jenis = trimOrNil(in.Merek), trimOrNil(in.Jenis)
	in.Varian, in.Ukuran = trimOrNil(in.Varian), trimOrNil(in.Ukuran)

	id, err := s.repo.InsertBarang(ctx, actor.KoperasiID, unitID, in, actor.UserID)
	if errors.Is(err, repositories.ErrDuplicate) {
		return nil, retailError(409, "BARANG_EXISTS",
			"kode barang sudah digunakan pada unit usaha ini", nil)
	}
	if err != nil {
		return nil, err
	}
	return s.repo.Barang(ctx, actor.KoperasiID, unitID, id)
}

// BarangDetail — GET /barang/:idBarang.
func (s *RetailService) BarangDetail(
	ctx context.Context, userID, koperasiID, unitID, barangID int,
) (*models.RetailBarangDetail, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.barang.view")
	if err != nil {
		return nil, scopeRetailError(err)
	}
	barang, err := s.repo.Barang(ctx, actor.KoperasiID, unitID, barangID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, retailError(404, "BARANG_NOT_FOUND", "barang tidak ditemukan", nil)
	}
	if err != nil {
		return nil, err
	}
	detail := &models.RetailBarangDetail{RetailBarang: *barang, IDUnitUsaha: unitID}
	mutasi, err := s.repo.LastMutasiStok(ctx, actor.KoperasiID, unitID, barangID)
	if err != nil && !errors.Is(err, repositories.ErrNotFound) {
		return nil, err
	}
	if err == nil {
		detail.MutasiTerakhir = mutasi
	}
	harga, err := s.repo.HargaBarangRiwayat(ctx, barangID)
	if err != nil {
		return nil, err
	}
	detail.RiwayatHarga = harga
	return detail, nil
}

// UpdateBarang — PATCH /barang/:idBarang. Partial; perubahan harga menulis
// baris harga_barang baru dan memperbarui harga_jual_aktif.
func (s *RetailService) UpdateBarang(
	ctx context.Context, userID, koperasiID, unitID, barangID int, patch models.RetailBarangPatch,
) (*models.RetailBarangDetail, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.barang.manage")
	if err != nil {
		return nil, scopeRetailError(err)
	}
	if err := ValidateRetailBarangPatch(patch); err != nil {
		return nil, err
	}
	if _, err := s.repo.Barang(ctx, actor.KoperasiID, unitID, barangID); errors.Is(err, repositories.ErrNotFound) {
		return nil, retailError(404, "BARANG_NOT_FOUND", "barang tidak ditemukan", nil)
	} else if err != nil {
		return nil, err
	}

	if patch.KodeBarang != nil {
		trimmed := strings.TrimSpace(*patch.KodeBarang)
		patch.KodeBarang = &trimmed
		taken, terr := s.repo.KodeBarangTerpakai(ctx, unitID, trimmed, barangID)
		if terr != nil {
			return nil, terr
		}
		if taken {
			return nil, retailError(409, "BARANG_EXISTS",
				"kode barang sudah digunakan pada unit usaha ini", nil)
		}
	}
	if patch.NamaBarang != nil {
		trimmed := strings.TrimSpace(*patch.NamaBarang)
		patch.NamaBarang = &trimmed
	}
	if patch.Satuan != nil {
		trimmed := strings.TrimSpace(*patch.Satuan)
		patch.Satuan = &trimmed
	}
	patch.Merek, patch.Jenis = trimOrNil(patch.Merek), trimOrNil(patch.Jenis)
	patch.Varian, patch.Ukuran = trimOrNil(patch.Varian), trimOrNil(patch.Ukuran)

	err = s.repo.UpdateBarangFields(ctx, actor.KoperasiID, unitID, barangID, patch)
	if errors.Is(err, repositories.ErrDuplicate) {
		return nil, retailError(409, "BARANG_EXISTS",
			"kode barang sudah digunakan pada unit usaha ini", nil)
	}
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, retailError(404, "BARANG_NOT_FOUND", "barang tidak ditemukan", nil)
	}
	if err != nil {
		return nil, err
	}
	if patch.HargaJualAktif != nil {
		if err := s.repo.SetHargaJualAktif(ctx, actor.KoperasiID, unitID, barangID,
			patch.HargaJualAktif); err != nil {
			return nil, err
		}
		if err := s.repo.InsertHargaBarang(ctx, barangID, *patch.HargaJualAktif,
			actor.UserID); err != nil {
			return nil, err
		}
	}
	return s.BarangDetail(ctx, userID, koperasiID, unitID, barangID)
}

// ----------------------------------------------------------------------------
// Stok (#9, #10) — read-only
// ----------------------------------------------------------------------------

// ListStok — GET /stok. Nilai persediaan dihitung server (stok × harga aktif).
//
// Kontrak §5.9 memakai `status=tersedia` pada filter ini, sedangkan form master
// barang memakai `status=Aktif|Nonaktif`. Keduanya diterima tanpa menebak:
// nilai yang dikenal sebagai status stok diperlakukan sebagai filter stok.
func (s *RetailService) ListStok(
	ctx context.Context, userID, koperasiID, unitID int,
	query, status, stok *string, page, limit int,
) ([]models.RetailStokRow, int, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.barang.view")
	if err != nil {
		return nil, 0, scopeRetailError(err)
	}
	offset, err := retailOffset(page, limit)
	if err != nil {
		return nil, 0, err
	}
	barangStatus := status
	if status != nil && isRetailStokLabel(*status) {
		if stok == nil {
			stok = status
		}
		barangStatus = nil
	}
	if barangStatus != nil && *barangStatus != "Aktif" && *barangStatus != "Nonaktif" {
		return nil, 0, fmt.Errorf("%w: status harus Aktif, Nonaktif, tersedia, habis, atau menipis",
			ErrRetailInvalidInput)
	}
	if stok != nil && !isRetailStokLabel(*stok) {
		return nil, 0, fmt.Errorf("%w: stok harus tersedia, habis, atau menipis", ErrRetailInvalidInput)
	}
	return s.repo.ListStok(ctx, actor.KoperasiID, unitID, repositories.RetailStokFilter{
		Query: trimOrNil(query), Status: barangStatus, Stok: stok,
		StokMinimal: s.stokMin, Limit: limit, Offset: offset,
	})
}

func isRetailStokLabel(value string) bool {
	return value == "tersedia" || value == "habis" || value == "menipis"
}

// ListMutasiStok — GET /stok/mutasi.
func (s *RetailService) ListMutasiStok(
	ctx context.Context, userID, koperasiID, unitID int,
	barangID *int, jenis, dari, sampai *string, page, limit int,
) ([]models.RetailMutasiStok, int, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.barang.view")
	if err != nil {
		return nil, 0, scopeRetailError(err)
	}
	offset, err := retailOffset(page, limit)
	if err != nil {
		return nil, 0, err
	}
	if jenis != nil {
		switch *jenis {
		case "Pembelian", "Penjualan", "Pembalikan Pembelian", "Pembalikan Penjualan":
		default:
			return nil, 0, fmt.Errorf("%w: jenis mutasi tidak dikenal", ErrRetailInvalidInput)
		}
	}
	if err := validateRetailDateRange(dari, sampai); err != nil {
		return nil, 0, err
	}
	return s.repo.ListMutasiStok(ctx, actor.KoperasiID, unitID, repositories.RetailMutasiFilter{
		BarangID: barangID, Jenis: jenis, Dari: dari, Sampai: sampai,
		Limit: limit, Offset: offset,
	})
}

func retailOffset(page, limit int) (int, error) {
	if page < 1 || limit < 1 || limit > 100 {
		return 0, fmt.Errorf("%w: page minimal 1 dan limit antara 1-100", ErrRetailInvalidInput)
	}
	maxInt := int(^uint(0) >> 1)
	if page-1 > maxInt/limit {
		return 0, fmt.Errorf("%w: page terlalu besar", ErrRetailInvalidInput)
	}
	return (page - 1) * limit, nil
}

func validateRetailDateRange(dari, sampai *string) error {
	if dari != nil && !ValidRetailDate(*dari) {
		return fmt.Errorf("%w: dari harus YYYY-MM-DD", ErrRetailInvalidInput)
	}
	if sampai != nil && !ValidRetailDate(*sampai) {
		return fmt.Errorf("%w: sampai harus YYYY-MM-DD", ErrRetailInvalidInput)
	}
	if dari != nil && sampai != nil && *dari > *sampai {
		return fmt.Errorf("%w: dari tidak boleh setelah sampai", ErrRetailInvalidInput)
	}
	return nil
}

// ----------------------------------------------------------------------------
// Idempotency (dipakai pembelian, penjualan, dan reversal)
// ----------------------------------------------------------------------------

// retailWriteFunc menghasilkan (status, data) untuk respons sukses, atau
// RetailOperationError untuk kegagalan bisnis.
type retailWriteFunc func() (int, any, *RetailOperationError, error)

// runIdempotent mengklaim Idempotency-Key SEBELUM penulisan pertama dan
// menyimpan body+status persis untuk replay. Setiap kegagalan (bisnis maupun
// infrastruktur) melepas klaim lewat Release sehingga percobaan berikutnya
// benar-benar dieksekusi ulang, bukan me-replay kegagalan lama.
func (s *RetailService) runIdempotent(
	ctx context.Context, koperasiID int, key, requestHash string, fn retailWriteFunc,
) (*RetailHTTPResult, error) {
	if key == "" {
		return nil, retailError(400, "MISSING_IDEMPOTENCY_KEY", "header Idempotency-Key wajib diisi", nil)
	}
	claim, err := s.idemp.Claim(ctx, koperasiID, key, requestHash)
	switch {
	case errors.Is(err, ErrIdempotencyMissing):
		return nil, retailError(400, "MISSING_IDEMPOTENCY_KEY", "header Idempotency-Key wajib diisi", nil)
	case errors.Is(err, ErrIdempotencyInvalid):
		return nil, retailError(400, "IDEMPOTENCY_KEY_INVALID",
			"Idempotency-Key harus 8-255 karakter [A-Za-z0-9._:-]", nil)
	case errors.Is(err, ErrIdempotencyReused):
		return nil, retailError(422, "IDEMPOTENCY_KEY_REUSED",
			"Idempotency-Key sudah digunakan untuk request yang berbeda", nil)
	case errors.Is(err, ErrIdempotencyInProgress):
		return nil, retailError(409, "REQUEST_IN_PROGRESS",
			"request dengan Idempotency-Key ini masih diproses", nil)
	case err != nil:
		return nil, err
	}
	if claim != nil && claim.Replayed {
		return &RetailHTTPResult{
			StatusCode: claim.HTTPStatus, Body: claim.Body, Replayed: true,
		}, nil
	}

	status, data, opErr, err := fn()
	if err != nil {
		s.idemp.Release(ctx, koperasiID, key)
		return nil, err
	}
	if opErr != nil {
		s.idemp.Release(ctx, koperasiID, key)
		return nil, opErr
	}
	body, err := retailSuccessBody(data)
	if err != nil {
		s.idemp.Release(ctx, koperasiID, key)
		return nil, err
	}
	s.idemp.Complete(ctx, koperasiID, key, status, body)
	return &RetailHTTPResult{StatusCode: status, Body: body}, nil
}

// ----------------------------------------------------------------------------
// Pembelian (#5–#8)
// ----------------------------------------------------------------------------

// ListPembelian — GET /pembelian. Tanpa rincian item lengkap.
func (s *RetailService) ListPembelian(
	ctx context.Context, userID, koperasiID, unitID int,
	dari, sampai, query, status *string, idPemasok *int, page, limit int,
) ([]models.RetailPembelianListItem, int, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.pembelian.view")
	if err != nil {
		return nil, 0, scopeRetailError(err)
	}
	offset, err := retailOffset(page, limit)
	if err != nil {
		return nil, 0, err
	}
	if err := validateRetailDateRange(dari, sampai); err != nil {
		return nil, 0, err
	}
	if status != nil && *status != "Tercatat" && *status != "Dibalik" {
		return nil, 0, fmt.Errorf("%w: status harus Tercatat atau Dibalik", ErrRetailInvalidInput)
	}
	return s.repo.ListPembelian(ctx, actor.KoperasiID, unitID, repositories.RetailPembelianFilter{
		Dari: dari, Sampai: sampai, IDPemasok: idPemasok, Query: trimOrNil(query),
		Status: status, Limit: limit, Offset: offset,
	})
}

// CreatePembelian — POST /pembelian (201) dengan Idempotency-Key wajib.
//
// Sepuluh langkah kontrak dijalankan dalam SATU transaksi:
// validate scope/unit/items → hitung subtotal & total → lock & periksa saldo
// Buku Kas → simpan header + item → tambah stok + mutasi Pembelian →
// simpan harga jual baru bila dikirim → satu baris Buku Kas (debit 0, kredit
// total) → tautkan id_baris_buku_kas → commit. Audit dicatat handler setelah
// service sukses (AuditService memakai koneksi sendiri).
func (s *RetailService) CreatePembelian(
	ctx context.Context, userID, koperasiID, unitID int, key, requestHash string,
	in models.RetailPembelianInput,
) (*RetailHTTPResult, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.pembelian.create")
	if err != nil {
		return nil, scopeRetailError(err)
	}
	if err := ValidateRetailPembelianInput(in); err != nil {
		return nil, err
	}
	return s.runIdempotent(ctx, actor.KoperasiID, key, requestHash,
		func() (int, any, *RetailOperationError, error) {
			result, opErr, err := s.createPembelianTx(ctx, actor, unitID, in)
			return 201, result, opErr, err
		})
}

func (s *RetailService) createPembelianTx(
	ctx context.Context, actor Actor, unitID int, in models.RetailPembelianInput,
) (*models.RetailPembelian, *RetailOperationError, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	unit, opErr, err := s.lockActiveUnit(ctx, repo, actor.KoperasiID, unitID)
	if err != nil {
		return nil, opErr, err
	}

	var pemasokID *int
	namaPemasok := ""
	if in.IDPemasok != nil {
		master, perr := repo.Pemasok(ctx, actor.KoperasiID, *in.IDPemasok)
		if errors.Is(perr, repositories.ErrNotFound) {
			return nil, retailError(404, "PEMASOK_NOT_FOUND",
				"pemasok tidak ditemukan pada koperasi ini", nil), nil
		}
		if perr != nil {
			return nil, nil, perr
		}
		if master.Status != "Aktif" {
			return nil, retailError(409, "PEMASOK_NONAKTIF", "pemasok tidak aktif", nil), nil
		}
		id := master.IDPemasok
		pemasokID = &id
		namaPemasok = master.Nama
	}
	if free := trimOrNil(in.NamaPemasok); free != nil {
		namaPemasok = *free
	}
	if namaPemasok == "" {
		return nil, retailError(400, "VALIDATION_ERROR", "nama_pemasok wajib diisi", nil), nil
	}

	// Subtotal & total dihitung server; nilai dari klien tidak pernah dipakai.
	type pricedItem struct {
		input    models.RetailPembelianItemInput
		subtotal int64
	}
	priced := make([]pricedItem, 0, len(in.Items))
	var total int64
	for i, item := range in.Items {
		barang, berr := repo.LockBarang(ctx, actor.KoperasiID, unitID, item.IDBarang)
		if errors.Is(berr, repositories.ErrNotFound) {
			return nil, retailError(404, "BARANG_NOT_FOUND",
				"barang pada item tidak ditemukan di unit ini",
				map[string]any{"index": i, "id_barang": item.IDBarang}), nil
		}
		if berr != nil {
			return nil, nil, berr
		}
		if barang.Status != "Aktif" {
			return nil, retailError(409, "BARANG_NONAKTIF",
				"barang nonaktif tidak dapat dibeli",
				models.RetailBarangRef{
					IDBarang: barang.IDBarang, KodeBarang: barang.KodeBarang,
					NamaBarang: barang.NamaBarang,
				}), nil
		}
		subtotal := retailMul(item.Jumlah, item.HargaBeliPerUnit)
		if subtotal <= 0 {
			return nil, retailError(400, "VALIDATION_ERROR",
				"subtotal item harus lebih besar dari nol", map[string]any{"index": i}), nil
		}
		total = retailSafeAdd(total, subtotal)
		priced = append(priced, pricedItem{input: item, subtotal: subtotal})
	}
	if total <= 0 {
		return nil, retailError(400, "VALIDATION_ERROR",
			"total pembelian harus lebih besar dari nol", nil), nil
	}

	// Langkah 4 — lock & periksa saldo Buku Kas unit. Saldo negatif bila ada
	// baris koreksi manual juga dianggap tidak cukup.
	saldo, serr := repo.SaldoBukuKas(ctx, actor.KoperasiID, unitID)
	if serr != nil {
		return nil, nil, serr
	}
	if saldo < total {
		return nil, retailError(409, "SALDO_BUKU_KAS_TIDAK_CUKUP",
				"Saldo Buku Kas unit tidak cukup untuk pembelian ini.",
				RetailSaldoErrorDetail{SaldoSaatIni: saldo, TotalPembelian: total, Kekurangan: total - saldo}),
			nil
	}

	nextID, err := repo.NextRetailID(ctx, "pembelian_id_pembelian_seq")
	if err != nil {
		return nil, nil, err
	}
	tanggal := strings.TrimSpace(in.TanggalPembelian)
	// Nomor referensi dibentuk dari id final sehingga BELI/2026/11/0072 konsisten
	// dengan id_pembelian 72.
	noReferensi := retailReferensi("BELI", tanggal, nextID)

	pembelianID, err := repo.InsertPembelian(ctx, repositories.RetailPembelianHeader{
		IDPembelian: nextID,
		KoperasiID:  actor.KoperasiID, UnitID: unitID, NoReferensi: noReferensi,
		Tanggal: tanggal, IDPemasok: pemasokID, NamaPemasok: namaPemasok,
		NomorFaktur: trimOrNil(in.NomorFaktur), Total: total, DicatatOleh: actor.UserID,
	})
	if errors.Is(err, repositories.ErrDuplicate) {
		return nil, retailError(409, "DUPLICATE_INVOICE",
			"nomor faktur sudah digunakan pada unit usaha ini", nil), nil
	}
	if err != nil {
		return nil, nil, err
	}

	peran, err := repo.PeranPelaku(ctx, actor.UserID)
	if err != nil {
		return nil, nil, err
	}

	for _, item := range priced {
		if err := repo.InsertPembelianItem(ctx, pembelianID, item.input.IDBarang,
			item.input.Jumlah, item.input.HargaBeliPerUnit, item.input.HargaJualBaru,
			item.subtotal); err != nil {
			return nil, nil, err
		}
		stokSetelah, derr := repo.ApplyStokDelta(ctx, actor.KoperasiID, unitID,
			item.input.IDBarang, item.input.Jumlah)
		if derr != nil {
			return nil, nil, derr
		}
		hargaBeli := item.input.HargaBeliPerUnit
		if merr := repo.InsertMutasiStok(ctx, repositories.RetailMutasiInput{
			BarangID: item.input.IDBarang, Jenis: "Pembelian",
			JumlahMasuk: item.input.Jumlah, StokSetelah: stokSetelah,
			HppPerUnit: &hargaBeli, SumberJenis: "Pembelian",
			SumberID: int64(pembelianID), SumberReferensi: noReferensi,
		}); merr != nil {
			return nil, nil, merr
		}
		if item.input.HargaJualBaru != nil {
			if err := repo.InsertHargaBarang(ctx, item.input.IDBarang,
				*item.input.HargaJualBaru, actor.UserID); err != nil {
				return nil, nil, err
			}
			if err := repo.SetHargaJualAktif(ctx, actor.KoperasiID, unitID,
				item.input.IDBarang, item.input.HargaJualBaru); err != nil {
				return nil, nil, err
			}
		}
	}

	barisID, _, err := repo.InsertBukuKas(ctx, repositories.RetailBukuKasInput{
		KoperasiID: actor.KoperasiID, UnitID: unitID, Tanggal: tanggal,
		Keterangan: "Pembelian stok " + retailKeteranganFaktur(in.NomorFaktur),
		Kategori:   "Pembelian Stok Unit Usaha", IDPelaku: actor.UserID,
		PeranPelaku: peran, Debit: 0, Kredit: total, SumberJenis: "Pembelian",
		SumberID: int64(pembelianID), SumberReferensi: noReferensi,
	})
	if err != nil {
		return nil, nil, err
	}
	if err := repo.SetPembelianBukuKas(ctx, pembelianID, barisID); err != nil {
		return nil, nil, err
	}

	detail, derr := s.pembelianDetailWith(ctx, repo, actor.KoperasiID, unitID, pembelianID)
	if derr != nil {
		return nil, nil, derr
	}
	detail.Unit = models.RetailUnitRef{IDUnitUsaha: unit.IDUnitKerja, NamaUnit: unit.NamaUnit}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	return detail, nil, nil
}

func (s *RetailService) lockActiveUnit(
	ctx context.Context, repo *repositories.RetailRepository, koperasiID, unitID int,
) (*repositories.RetailUnitRecord, *RetailOperationError, error) {
	unit, err := repo.LockUnit(ctx, koperasiID, unitID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, retailError(404, "UNIT_USAHA_NOT_FOUND", "unit usaha tidak ditemukan", nil), nil
	}
	if err != nil {
		return nil, nil, err
	}
	if unit.Status != "Aktif" {
		return nil, retailError(409, "UNIT_USAHA_NONAKTIF",
			"unit usaha tidak aktif sehingga tidak dapat menerima transaksi baru", nil), nil
	}
	return unit, nil, nil
}

// PembelianDetail — GET /pembelian/:idPembelian.
func (s *RetailService) PembelianDetail(
	ctx context.Context, userID, koperasiID, unitID, pembelianID int,
) (*models.RetailPembelian, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.pembelian.view")
	if err != nil {
		return nil, scopeRetailError(err)
	}
	detail, err := s.pembelianDetailWith(ctx, s.repo, actor.KoperasiID, unitID, pembelianID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, retailError(404, "PEMBELIAN_NOT_FOUND", "pembelian tidak ditemukan", nil)
	}
	if err != nil {
		return nil, err
	}
	return detail, nil
}

func (s *RetailService) pembelianDetailWith(
	ctx context.Context, repo *repositories.RetailRepository,
	koperasiID, unitID, pembelianID int,
) (*models.RetailPembelian, error) {
	header, err := repo.Pembelian(ctx, koperasiID, unitID, pembelianID)
	if err != nil {
		return nil, err
	}
	items, err := repo.PembelianItems(ctx, pembelianID)
	if err != nil {
		return nil, err
	}
	detail := &models.RetailPembelian{RetailPembelianListItem: *header, Items: items}
	baris, err := repo.BukuKasByTransaksi(ctx, "pembelian", pembelianID)
	if err != nil && !errors.Is(err, repositories.ErrNotFound) {
		return nil, err
	}
	if err == nil {
		detail.BarisBukuKas = baris
	}
	// Baris Buku Kas pembalik dicari lewat transaksi pemabalik yang tertaut.
	info, err := repo.PembalikanInfoOrNil(ctx, "pembelian", pembelianID)
	if err != nil {
		return nil, err
	}
	detail.Pembalikan = info
	return detail, nil
}

// ReversePembelian — POST /pembelian/:idPembelian/pembalikan.
func (s *RetailService) ReversePembelian(
	ctx context.Context, userID, koperasiID, unitID, pembelianID int,
	key, requestHash, alasan string,
) (*RetailHTTPResult, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.pembelian.reverse")
	if err != nil {
		return nil, scopeRetailError(err)
	}
	if len([]rune(strings.TrimSpace(alasan))) > 500 {
		return nil, fmt.Errorf("%w: alasan maksimal 500 karakter", ErrRetailInvalidInput)
	}
	return s.runIdempotent(ctx, actor.KoperasiID, key, requestHash,
		func() (int, any, *RetailOperationError, error) {
			result, opErr, err := s.reversePembelianTx(ctx, actor, unitID, pembelianID,
				strings.TrimSpace(alasan))
			return 200, result, opErr, err
		})
}

func (s *RetailService) reversePembelianTx(
	ctx context.Context, actor Actor, unitID, pembelianID int, alasan string,
) (*models.RetailPembelian, *RetailOperationError, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	unit, opErr, err := s.lockActiveUnit(ctx, repo, actor.KoperasiID, unitID)
	if err != nil {
		return nil, opErr, err
	}
	header, err := repo.LockPembelian(ctx, actor.KoperasiID, unitID, pembelianID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, retailError(404, "PEMBELIAN_NOT_FOUND", "pembelian tidak ditemukan", nil), nil
	}
	if err != nil {
		return nil, nil, err
	}
	if header.Status == "Dibalik" {
		return nil, retailError(409, "PEMBELIAN_ALREADY_REVERSED",
			"pembelian ini sudah dibalik", nil), nil
	}

	items, err := repo.PembelianItems(ctx, pembelianID)
	if err != nil {
		return nil, nil, err
	}

	// Refuse negative stock: periksa seluruh item dulu sebelum menulis apa pun.
	for _, item := range items {
		barang, berr := repo.LockBarang(ctx, actor.KoperasiID, unitID, item.Barang.IDBarang)
		if errors.Is(berr, repositories.ErrNotFound) {
			return nil, retailError(404, "BARANG_NOT_FOUND",
				"barang pada pembelian tidak lagi tersedia", nil), nil
		}
		if berr != nil {
			return nil, nil, berr
		}
		if barang.StokSaatIni < item.Jumlah {
			return nil, retailError(409, "STOK_TIDAK_CUKUP_UNTUK_REVERSAL",
				"stok barang tidak cukup untuk membalik pembelian ini",
				RetailStockErrorDetail{
					IDBarang: barang.IDBarang, KodeBarang: barang.KodeBarang,
					Diminta: item.Jumlah, Tersedia: barang.StokSaatIni,
				}), nil
		}
	}

	// Satu pembelian hanya dapat dibalik sekali (unique index uq_pembelian_pembalikan),
	// sehingga nomor referensi pembalik yang diturunkan dari id asal bersifat unik
	// dan deterministik tanpa bergantung pada sequence tambahan.
	tanggal := retailTodayJakarta()
	noReferensi := retailReferensi("BALIK-BELI", tanggal, int64(pembelianID))

	pembalikanID, err := repo.InsertPembelianPembalikan(ctx, pembelianID, actor.KoperasiID,
		unitID, actor.UserID, noReferensi, tanggal, alasan)
	if errors.Is(err, repositories.ErrInvalidTransition) {
		return nil, retailError(409, "PEMBELIAN_ALREADY_REVERSED",
			"pembelian ini sudah dibalik", nil), nil
	}
	if err != nil {
		return nil, nil, err
	}
	if err := repo.SalinPembelianItems(ctx, pembelianID, pembalikanID); err != nil {
		return nil, nil, err
	}

	peran, err := repo.PeranPelaku(ctx, actor.UserID)
	if err != nil {
		return nil, nil, err
	}

	for _, item := range items {
		stokSetelah, derr := repo.ApplyStokDelta(ctx, actor.KoperasiID, unitID,
			item.Barang.IDBarang, -item.Jumlah)
		if derr != nil {
			return nil, retailError(409, "STOK_TIDAK_CUKUP_UNTUK_REVERSAL",
				"stok barang tidak cukup untuk membalik pembelian ini",
				RetailStockErrorDetail{
					IDBarang: item.Barang.IDBarang, KodeBarang: item.Barang.KodeBarang,
					Diminta: item.Jumlah, Tersedia: 0,
				}), nil
		}
		hargaBeli := item.HargaBeliPerUnit
		if merr := repo.InsertMutasiStok(ctx, repositories.RetailMutasiInput{
			BarangID: item.Barang.IDBarang, Jenis: "Pembalikan Pembelian",
			JumlahKeluar: item.Jumlah, StokSetelah: stokSetelah, HppPerUnit: &hargaBeli,
			SumberJenis: "Pembalikan", SumberID: int64(pembalikanID),
			SumberReferensi: noReferensi, IDSumberAsal: retailInt64Ptr(int64(pembelianID)),
		}); merr != nil {
			return nil, nil, merr
		}
	}

	// Baris Buku Kas pembalik: debit = total, kredit = 0 (debit & kredit ditukar
	// dari baris asal, Flow 22 cabang Pembatalan).
	//
	// id_sumber_asal pada buku_kas selalu menunjuk buku_kas.id_baris baris asal
	// (bukan id pembelian) supaya penelusuran pembalikan tidak ambigu antar
	// modul. Mutasi stok memakai konvensi sendiri (id transaksi asal).
	var barisAsalID *int64
	if asal, aerr := repo.BukuKasByTransaksi(ctx, "pembelian", pembelianID); aerr == nil && asal != nil {
		barisAsalID = retailInt64Ptr(asal.IDBaris)
	}
	barisID, _, err := repo.InsertBukuKas(ctx, repositories.RetailBukuKasInput{
		KoperasiID: actor.KoperasiID, UnitID: unitID, Tanggal: tanggal,
		Keterangan: "Pembalikan pembelian " + header.NoReferensi,
		Kategori:   "Pembalikan Pembelian Stok", IDPelaku: actor.UserID,
		PeranPelaku: peran, Debit: header.TotalPembelian, Kredit: 0,
		SumberJenis: "Pembalikan", SumberID: int64(pembalikanID),
		SumberReferensi: noReferensi, IDSumberAsal: barisAsalID,
		Alasan: retailStrPtr(alasan),
	})
	if err != nil {
		return nil, nil, err
	}
	if err := repo.SetPembelianBukuKas(ctx, pembalikanID, barisID); err != nil {
		return nil, nil, err
	}
	if err := repo.MarkPembelianDibalik(ctx, pembelianID, actor.UserID, alasan); err != nil {
		if errors.Is(err, repositories.ErrInvalidTransition) {
			return nil, retailError(409, "PEMBELIAN_ALREADY_REVERSED",
				"pembelian ini sudah dibalik", nil), nil
		}
		return nil, nil, err
	}

	detail, derr := s.pembelianDetailWith(ctx, repo, actor.KoperasiID, unitID, pembalikanID)
	if derr != nil {
		return nil, nil, derr
	}
	detail.Unit = models.RetailUnitRef{IDUnitUsaha: unit.IDUnitKerja, NamaUnit: unit.NamaUnit}
	// Bentuk respons reversal menampilkan data transaksi asal + info pembalikan.
	if info, ierr := repo.PembalikanInfoOrNil(ctx, "pembelian", pembelianID); ierr != nil {
		return nil, nil, ierr
	} else {
		detail.Pembalikan = info
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	return detail, nil, nil
}

// ----------------------------------------------------------------------------
// Penjualan (#14–#17)
// ----------------------------------------------------------------------------

// ListPenjualan — GET /penjualan. Snapshot pelanggan selalu disertakan.
func (s *RetailService) ListPenjualan(
	ctx context.Context, userID, koperasiID, unitID int,
	dari, sampai, query, status, jenisPelanggan *string, idAnggota *int, page, limit int,
) ([]models.RetailPenjualanListItem, int, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.penjualan.view")
	if err != nil {
		return nil, 0, scopeRetailError(err)
	}
	offset, err := retailOffset(page, limit)
	if err != nil {
		return nil, 0, err
	}
	if err := validateRetailDateRange(dari, sampai); err != nil {
		return nil, 0, err
	}
	if jenisPelanggan != nil && *jenisPelanggan != "Anggota" && *jenisPelanggan != "Umum" {
		return nil, 0, fmt.Errorf("%w: jenis_pelanggan harus Anggota atau Umum", ErrRetailInvalidInput)
	}
	if status != nil && *status != "Tercatat" && *status != "Dibalik" {
		return nil, 0, fmt.Errorf("%w: status harus Tercatat atau Dibalik", ErrRetailInvalidInput)
	}
	return s.repo.ListPenjualan(ctx, actor.KoperasiID, unitID, repositories.RetailPenjualanFilter{
		Dari: dari, Sampai: sampai, JenisPelanggan: jenisPelanggan, IDAnggota: idAnggota,
		Query: trimOrNil(query), Status: status, Limit: limit, Offset: offset,
	})
}

// CreatePenjualan — POST /penjualan (201) dengan Idempotency-Key wajib.
//
// HPP memakai rata-rata tertimbang bergerak yang ditangkap saat penjualan
// dicatat (lihat RetailAverageHPP), sehingga pembelian berikutnya tidak
// mengubah HPP/laba historis.
func (s *RetailService) CreatePenjualan(
	ctx context.Context, userID, koperasiID, unitID int, key, requestHash string,
	in models.RetailPenjualanInput,
) (*RetailHTTPResult, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.penjualan.create")
	if err != nil {
		return nil, scopeRetailError(err)
	}
	if err := ValidateRetailPenjualanInput(in); err != nil {
		return nil, err
	}
	return s.runIdempotent(ctx, actor.KoperasiID, key, requestHash,
		func() (int, any, *RetailOperationError, error) {
			result, opErr, err := s.createPenjualanTx(ctx, actor, unitID, in)
			return 201, result, opErr, err
		})
}

func (s *RetailService) createPenjualanTx(
	ctx context.Context, actor Actor, unitID int, in models.RetailPenjualanInput,
) (*models.RetailPenjualan, *RetailOperationError, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	unit, opErr, err := s.lockActiveUnit(ctx, repo, actor.KoperasiID, unitID)
	if err != nil {
		return nil, opErr, err
	}

	// Snapshot pelanggan diambil dari data otoritatif server, bukan dari body.
	var anggotaID *int
	var noAnggota, namaPelanggan *string
	if in.JenisPelanggan == "Anggota" {
		anggota, aerr := repo.AnggotaAktif(ctx, actor.KoperasiID, *in.IDAnggota)
		if errors.Is(aerr, repositories.ErrNotFound) {
			return nil, retailError(404, "ANGGOTA_NOT_FOUND",
				"anggota tidak ditemukan pada koperasi ini", nil), nil
		}
		if aerr != nil {
			return nil, nil, aerr
		}
		if anggota.Status != "Aktif" {
			return nil, retailError(409, "ANGGOTA_TIDAK_AKTIF",
				"penjualan anggota hanya untuk anggota aktif", nil), nil
		}
		id := anggota.IDAnggota
		anggotaID = &id
		no, nama := anggota.NoAnggota, anggota.Nama
		noAnggota, namaPelanggan = &no, &nama
	}

	type saleLine struct {
		input      models.RetailPenjualanItemInput
		subtotal   int64
		hppPerUnit int64
	}
	lines := make([]saleLine, 0, len(in.Items))
	var totalPenjualan, totalHpp int64

	for i, item := range in.Items {
		barang, berr := repo.LockBarang(ctx, actor.KoperasiID, unitID, item.IDBarang)
		if errors.Is(berr, repositories.ErrNotFound) {
			return nil, retailError(404, "BARANG_NOT_FOUND",
				"barang pada item tidak ditemukan di unit ini",
				map[string]any{"index": i, "id_barang": item.IDBarang}), nil
		}
		if berr != nil {
			return nil, nil, berr
		}
		if barang.Status != "Aktif" {
			return nil, retailError(409, "BARANG_NONAKTIF",
				"barang nonaktif tidak dapat dijual",
				models.RetailBarangRef{
					IDBarang: barang.IDBarang, KodeBarang: barang.KodeBarang,
					NamaBarang: barang.NamaBarang,
				}), nil
		}
		if barang.StokSaatIni < item.Jumlah {
			return nil, retailError(409, "STOK_TIDAK_CUKUP",
				"stok barang tidak mencukupi penjualan ini",
				RetailStockErrorDetail{
					IDBarang: barang.IDBarang, KodeBarang: barang.KodeBarang,
					Diminta: item.Jumlah, Tersedia: barang.StokSaatIni,
				}), nil
		}
		ledger, lerr := repo.LedgerBarang(ctx, actor.KoperasiID, unitID, item.IDBarang)
		if lerr != nil {
			return nil, nil, lerr
		}
		hppPerUnit, _, _ := RetailAverageHPP(toRetailLedgerLines(ledger))
		subtotal := retailMul(item.Jumlah, item.HargaJualPerUnit)
		if subtotal <= 0 {
			return nil, retailError(400, "VALIDATION_ERROR",
				"subtotal item harus lebih besar dari nol", map[string]any{"index": i}), nil
		}
		totalPenjualan = retailSafeAdd(totalPenjualan, subtotal)
		totalHpp = retailSafeAdd(totalHpp, retailMul(item.Jumlah, hppPerUnit))
		lines = append(lines, saleLine{input: item, subtotal: subtotal, hppPerUnit: hppPerUnit})
	}
	if totalPenjualan <= 0 {
		return nil, retailError(400, "VALIDATION_ERROR",
			"total penjualan harus lebih besar dari nol", nil), nil
	}

	nextID, err := repo.NextRetailID(ctx, "penjualan_id_penjualan_seq")
	if err != nil {
		return nil, nil, err
	}
	tanggal := strings.TrimSpace(in.TanggalPenjualan)
	noReferensi := retailReferensi("JUAL", tanggal, nextID)

	penjualanID, err := repo.InsertPenjualan(ctx, repositories.RetailPenjualanHeader{
		IDPenjualan: nextID,
		KoperasiID:  actor.KoperasiID, UnitID: unitID, NoReferensi: noReferensi,
		Tanggal: tanggal, Metode: in.Metode, JenisPelanggan: in.JenisPelanggan,
		IDAnggota: anggotaID, NoAnggotaSnapshot: noAnggota, NamaSnapshot: namaPelanggan,
		ReferensiEksternal: trimOrNil(in.ReferensiEksternal),
		TotalPenjualan:     totalPenjualan, TotalHpp: totalHpp,
		Laba: totalPenjualan - totalHpp, DicatatOleh: actor.UserID,
	})
	if err != nil {
		return nil, nil, err
	}

	peran, err := repo.PeranPelaku(ctx, actor.UserID)
	if err != nil {
		return nil, nil, err
	}

	for _, line := range lines {
		if err := repo.InsertPenjualanItem(ctx, penjualanID, line.input.IDBarang,
			line.input.Jumlah, line.input.HargaJualPerUnit, line.hppPerUnit,
			line.subtotal, retailMul(line.input.Jumlah, line.hppPerUnit)); err != nil {
			return nil, nil, err
		}
		stokSetelah, derr := repo.ApplyStokDelta(ctx, actor.KoperasiID, unitID,
			line.input.IDBarang, -line.input.Jumlah)
		if derr != nil {
			return nil, retailError(409, "STOK_TIDAK_CUKUP",
				"stok barang tidak mencukupi penjualan ini", nil), nil
		}
		hpp := line.hppPerUnit
		if merr := repo.InsertMutasiStok(ctx, repositories.RetailMutasiInput{
			BarangID: line.input.IDBarang, Jenis: "Penjualan",
			JumlahKeluar: line.input.Jumlah, StokSetelah: stokSetelah, HppPerUnit: &hpp,
			SumberJenis: "Penjualan", SumberID: int64(penjualanID),
			SumberReferensi: noReferensi,
		}); merr != nil {
			return nil, nil, merr
		}
	}

	barisID, _, err := repo.InsertBukuKas(ctx, repositories.RetailBukuKasInput{
		KoperasiID: actor.KoperasiID, UnitID: unitID, Tanggal: tanggal,
		Keterangan: "Penjualan " + noReferensi, Kategori: "Penjualan Unit Usaha",
		IDPelaku: actor.UserID, PeranPelaku: peran, Debit: totalPenjualan, Kredit: 0,
		SumberJenis: "Penjualan", SumberID: int64(penjualanID), SumberReferensi: noReferensi,
	})
	if err != nil {
		return nil, nil, err
	}
	if err := repo.SetPenjualanBukuKas(ctx, penjualanID, barisID); err != nil {
		return nil, nil, err
	}

	detail, derr := s.penjualanDetailWith(ctx, repo, actor.KoperasiID, unitID, penjualanID)
	if derr != nil {
		return nil, nil, derr
	}
	detail.Unit = models.RetailUnitRef{IDUnitUsaha: unit.IDUnitKerja, NamaUnit: unit.NamaUnit}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	return detail, nil, nil
}

func toRetailLedgerLines(entries []repositories.RetailLedgerEntry) []RetailLedgerLine {
	out := make([]RetailLedgerLine, 0, len(entries))
	for _, e := range entries {
		out = append(out, RetailLedgerLine{
			Jenis: e.Jenis, JumlahMasuk: e.JumlahMasuk,
			JumlahKeluar: e.JumlahKeluar, HppPerUnit: e.HppPerUnit,
		})
	}
	return out
}

// PenjualanDetail — GET /penjualan/:idPenjualan.
func (s *RetailService) PenjualanDetail(
	ctx context.Context, userID, koperasiID, unitID, penjualanID int,
) (*models.RetailPenjualan, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.penjualan.view")
	if err != nil {
		return nil, scopeRetailError(err)
	}
	detail, err := s.penjualanDetailWith(ctx, s.repo, actor.KoperasiID, unitID, penjualanID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, retailError(404, "PENJUALAN_NOT_FOUND", "penjualan tidak ditemukan", nil)
	}
	if err != nil {
		return nil, err
	}
	return detail, nil
}

func (s *RetailService) penjualanDetailWith(
	ctx context.Context, repo *repositories.RetailRepository,
	koperasiID, unitID, penjualanID int,
) (*models.RetailPenjualan, error) {
	header, err := repo.Penjualan(ctx, koperasiID, unitID, penjualanID)
	if err != nil {
		return nil, err
	}
	items, err := repo.PenjualanItems(ctx, penjualanID)
	if err != nil {
		return nil, err
	}
	detail := &models.RetailPenjualan{RetailPenjualanListItem: *header, Items: items}
	baris, err := repo.BukuKasByTransaksi(ctx, "penjualan", penjualanID)
	if err != nil && !errors.Is(err, repositories.ErrNotFound) {
		return nil, err
	}
	if err == nil {
		detail.BarisBukuKas = baris
	}
	info, err := repo.PembalikanInfoOrNil(ctx, "penjualan", penjualanID)
	if err != nil {
		return nil, err
	}
	detail.Pembalikan = info
	return detail, nil
}

// ReversePenjualan — POST /penjualan/:idPenjualan/pembalikan.
func (s *RetailService) ReversePenjualan(
	ctx context.Context, userID, koperasiID, unitID, penjualanID int,
	key, requestHash, alasan string,
) (*RetailHTTPResult, error) {
	actor, err := s.authorize(ctx, userID, koperasiID, unitID, "unit_usaha.penjualan.reverse")
	if err != nil {
		return nil, scopeRetailError(err)
	}
	if len([]rune(strings.TrimSpace(alasan))) > 500 {
		return nil, fmt.Errorf("%w: alasan maksimal 500 karakter", ErrRetailInvalidInput)
	}
	return s.runIdempotent(ctx, actor.KoperasiID, key, requestHash,
		func() (int, any, *RetailOperationError, error) {
			result, opErr, err := s.reversePenjualanTx(ctx, actor, unitID, penjualanID,
				strings.TrimSpace(alasan))
			return 200, result, opErr, err
		})
}

func (s *RetailService) reversePenjualanTx(
	ctx context.Context, actor Actor, unitID, penjualanID int, alasan string,
) (*models.RetailPenjualan, *RetailOperationError, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	unit, opErr, err := s.lockActiveUnit(ctx, repo, actor.KoperasiID, unitID)
	if err != nil {
		return nil, opErr, err
	}
	header, err := repo.LockPenjualan(ctx, actor.KoperasiID, unitID, penjualanID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, retailError(404, "PENJUALAN_NOT_FOUND", "penjualan tidak ditemukan", nil), nil
	}
	if err != nil {
		return nil, nil, err
	}
	if header.Status == "Dibalik" {
		return nil, retailError(409, "PENJUALAN_ALREADY_REVERSED",
			"penjualan ini sudah dibalik", nil), nil
	}
	items, err := repo.PenjualanItems(ctx, penjualanID)
	if err != nil {
		return nil, nil, err
	}

	// Satu penjualan hanya dapat dibalik sekali (unique index uq_penjualan_pembalikan),
	// sehingga nomor referensi pembalik unik bila diturunkan dari id asal.
	tanggal := retailTodayJakarta()
	noReferensi := retailReferensi("BALIK-JUAL", tanggal, int64(penjualanID))

	// Snapshot pelanggan dipertahankan; transaksi asal tidak diubah isinya.
	pembalikanID, err := repo.InsertPenjualanPembalikan(ctx, penjualanID, actor.KoperasiID,
		unitID, actor.UserID, noReferensi, tanggal, alasan)
	if errors.Is(err, repositories.ErrInvalidTransition) {
		return nil, retailError(409, "PENJUALAN_ALREADY_REVERSED",
			"penjualan ini sudah dibalik", nil), nil
	}
	if err != nil {
		return nil, nil, err
	}
	if err := repo.SalinPenjualanItems(ctx, penjualanID, pembalikanID); err != nil {
		return nil, nil, err
	}

	peran, err := repo.PeranPelaku(ctx, actor.UserID)
	if err != nil {
		return nil, nil, err
	}

	for _, item := range items {
		stokSetelah, derr := repo.ApplyStokDelta(ctx, actor.KoperasiID, unitID,
			item.Barang.IDBarang, item.Jumlah)
		if derr != nil {
			return nil, nil, derr
		}
		hpp := item.HppPerUnit
		if merr := repo.InsertMutasiStok(ctx, repositories.RetailMutasiInput{
			BarangID: item.Barang.IDBarang, Jenis: "Pembalikan Penjualan",
			JumlahMasuk: item.Jumlah, StokSetelah: stokSetelah, HppPerUnit: &hpp,
			SumberJenis: "Pembalikan", SumberID: int64(pembalikanID),
			SumberReferensi: noReferensi, IDSumberAsal: retailInt64Ptr(int64(penjualanID)),
		}); merr != nil {
			return nil, nil, merr
		}
	}

	// id_sumber_asal menunjuk buku_kas.id_baris baris penjualan asal (konvensi
	// sama dengan unit usaha); mutasi stok tetap memakai id transaksi asal.
	var barisAsalID *int64
	if asal, aerr := repo.BukuKasByTransaksi(ctx, "penjualan", penjualanID); aerr == nil && asal != nil {
		barisAsalID = retailInt64Ptr(asal.IDBaris)
	}
	barisID, _, err := repo.InsertBukuKas(ctx, repositories.RetailBukuKasInput{
		KoperasiID: actor.KoperasiID, UnitID: unitID, Tanggal: tanggal,
		Keterangan: "Pembalikan penjualan " + header.NoReferensi,
		Kategori:   "Pembalikan Penjualan Unit Usaha", IDPelaku: actor.UserID,
		PeranPelaku: peran, Debit: 0, Kredit: header.TotalPenjualan,
		SumberJenis: "Pembalikan", SumberID: int64(pembalikanID),
		SumberReferensi: noReferensi, IDSumberAsal: barisAsalID,
		Alasan: retailStrPtr(alasan),
	})
	if err != nil {
		return nil, nil, err
	}
	if err := repo.SetPenjualanBukuKas(ctx, pembalikanID, barisID); err != nil {
		return nil, nil, err
	}
	if err := repo.MarkPenjualanDibalik(ctx, penjualanID, actor.UserID, alasan); err != nil {
		if errors.Is(err, repositories.ErrInvalidTransition) {
			return nil, retailError(409, "PENJUALAN_ALREADY_REVERSED",
				"penjualan ini sudah dibalik", nil), nil
		}
		return nil, nil, err
	}

	detail, derr := s.penjualanDetailWith(ctx, repo, actor.KoperasiID, unitID, pembalikanID)
	if derr != nil {
		return nil, nil, derr
	}
	detail.Unit = models.RetailUnitRef{IDUnitUsaha: unit.IDUnitKerja, NamaUnit: unit.NamaUnit}
	if info, ierr := repo.PembalikanInfoOrNil(ctx, "penjualan", penjualanID); ierr != nil {
		return nil, nil, ierr
	} else {
		detail.Pembalikan = info
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	return detail, nil, nil
}

// ----------------------------------------------------------------------------
// Pemasok (#18–#20)
// ----------------------------------------------------------------------------

// ListPemasok — GET /pemasok (scope koperasi, tanpa idUnit pada path).
func (s *RetailService) ListPemasok(
	ctx context.Context, userID, koperasiID int, query, status *string, page, limit int,
) ([]models.RetailPemasok, int, error) {
	actor, err := s.resolveKoperasi(ctx, userID, koperasiID, "pemasok.manage")
	if err != nil {
		return nil, 0, err
	}
	offset, err := retailOffset(page, limit)
	if err != nil {
		return nil, 0, err
	}
	if status != nil && *status != "Aktif" && *status != "Nonaktif" {
		return nil, 0, fmt.Errorf("%w: status harus Aktif atau Nonaktif", ErrRetailInvalidInput)
	}
	return s.repo.ListPemasok(ctx, actor.KoperasiID, repositories.RetailPemasokFilter{
		Query: trimOrNil(query), Status: status, Limit: limit, Offset: offset,
	})
}

// CreatePemasok — POST /pemasok (201).
func (s *RetailService) CreatePemasok(
	ctx context.Context, userID, koperasiID int, in models.RetailPemasokInput,
) (*models.RetailPemasok, error) {
	actor, err := s.resolveKoperasi(ctx, userID, koperasiID, "pemasok.manage")
	if err != nil {
		return nil, err
	}
	if err := ValidateRetailPemasokInput(in); err != nil {
		return nil, err
	}
	in.Nama = strings.TrimSpace(in.Nama)
	in.Alamat, in.NomorTelepon = trimOrNil(in.Alamat), trimOrNil(in.NomorTelepon)
	id, err := s.repo.InsertPemasok(ctx, actor.KoperasiID, in)
	if errors.Is(err, repositories.ErrDuplicate) {
		return nil, retailError(409, "PEMASOK_EXISTS",
			"nama pemasok sudah digunakan pada koperasi ini", nil)
	}
	if err != nil {
		return nil, err
	}
	return s.repo.Pemasok(ctx, actor.KoperasiID, id)
}

// UpdatePemasok — PATCH /pemasok/:idPemasok. Deaktivasi tidak menghapus histori.
func (s *RetailService) UpdatePemasok(
	ctx context.Context, userID, koperasiID, pemasokID int, patch models.RetailPemasokPatch,
) (*models.RetailPemasok, error) {
	actor, err := s.resolveKoperasi(ctx, userID, koperasiID, "pemasok.manage")
	if err != nil {
		return nil, err
	}
	if err := ValidateRetailPemasokPatch(patch); err != nil {
		return nil, err
	}
	if patch.Nama != nil {
		trimmed := strings.TrimSpace(*patch.Nama)
		patch.Nama = &trimmed
	}
	patch.Alamat, patch.NomorTelepon = trimOrNil(patch.Alamat), trimOrNil(patch.NomorTelepon)
	err = s.repo.UpdatePemasok(ctx, actor.KoperasiID, pemasokID, patch)
	if errors.Is(err, repositories.ErrDuplicate) {
		return nil, retailError(409, "PEMASOK_EXISTS",
			"nama pemasok sudah digunakan pada koperasi ini", nil)
	}
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, retailError(404, "PEMASOK_NOT_FOUND", "pemasok tidak ditemukan", nil)
	}
	if err != nil {
		return nil, err
	}
	result, err := s.repo.Pemasok(ctx, actor.KoperasiID, pemasokID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, retailError(404, "PEMASOK_NOT_FOUND", "pemasok tidak ditemukan", nil)
	}
	return result, err
}

// resolveKoperasi menegakkan scope koperasi + permission untuk endpoint yang
// tidak memiliki idUnit pada path (master pemasok).
func (s *RetailService) resolveKoperasi(
	ctx context.Context, userID, koperasiID int, permission string,
) (Actor, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if err != nil {
		if errors.Is(err, ErrScopeNotFound) {
			return Actor{}, retailError(404, "NOT_FOUND", "koperasi tidak ditemukan", nil)
		}
		return Actor{}, retailError(403, "FORBIDDEN",
			"tidak memiliki hak akses pada koperasi ini", nil)
	}
	if err := s.scope.RequirePermission(ctx, actor, permission); err != nil {
		if errors.Is(err, ErrScopeForbidden) {
			return Actor{}, retailError(403, "FORBIDDEN", "tidak memiliki izin: "+permission, nil)
		}
		return Actor{}, err
	}
	return actor, nil
}

// ----------------------------------------------------------------------------
// Helper format
// ----------------------------------------------------------------------------

// retailReferensi membentuk nomor referensi "PREFIX/2026/11/0072".
func retailReferensi(prefix, tanggal string, urut int64) string {
	periode := strings.ReplaceAll(tanggal, "-", "/")
	parsed, err := time.Parse("2006-01-02", tanggal)
	if err == nil {
		periode = parsed.Format("2006/01")
	}
	return fmt.Sprintf("%s/%s/%04d", prefix, periode, urut)
}

func retailKeteranganFaktur(nomor *string) string {
	if trim := trimOrNil(nomor); trim != nil {
		return *trim
	}
	return "tanpa faktur"
}

func retailTodayJakarta() string {
	return time.Now().In(time.FixedZone("Asia/Jakarta", 7*3600)).Format("2006-01-02")
}

func retailInt64Ptr(v int64) *int64 { return &v }

func retailStrPtr(v string) *string { return &v }
