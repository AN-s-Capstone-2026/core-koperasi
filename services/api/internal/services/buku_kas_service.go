package services

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

// Modul Buku Kas — docs/api/09-retail-endpoints.md #11–#13a.
//
// Buku Kas bersifat append-only dan hanya dibaca di sini; setiap baris dibuat
// oleh transaksi sumbernya (modul Simpanan, Unit Usaha, atau Retail).
//
// Aturan yang ditegakkan di service:
//   - isolasi tenant: koperasiID berasal dari Actor hasil ScopeService;
//   - Pengelola hanya boleh membaca unit yang ditetapkan (path/query bukan
//     bukti kewenangan);
//   - Pengawas selalu read-only tanpa ekspor + watermark;
//   - seluruh angka ringkasan dihitung backend.
var (
	// ErrBukuKasForbidden — pemanggil tidak berwenang pada Buku Kas ini.
	ErrBukuKasForbidden = errors.New("forbidden to read buku kas")
	// ErrBukuKasNotFound — baris Buku Kas tidak ada pada koperasi pemanggil.
	ErrBukuKasNotFound = errors.New("buku kas row not found")
	// ErrBukuKasInvalidInput — parameter filter tidak valid.
	ErrBukuKasInvalidInput = errors.New("invalid buku kas parameter")
)

// BukuKasWatermarkPengawas — teks watermark kontrak #12 untuk Pengawas.
//
// Memakai em dash (U+2014) persis seperti docs/api/09-retail-endpoints.md:384
// dan `access.watermark` pada spec AC29; frontend menampilkan string apa
// adanya, jadi perbedaan karakter akan terlihat sebagai salah teks.
const BukuKasWatermarkPengawas = "PENGAWAS \u2014 HANYA BACA"

// BukuKasService — logika modul Buku Kas.
type BukuKasService struct {
	repo  *repositories.BukuKasRepository
	scope *ScopeService
	// retail & unit dipakai untuk memuat detail sumber pada #13.
	retail *repositories.RetailRepository
	unit   *repositories.UnitUsahaRepository
	simpan *repositories.SimpananRepository
}

// NewBukuKasService membuat service Buku Kas.
func NewBukuKasService(
	pool *pgxpool.Pool,
	repo *repositories.BukuKasRepository,
	scope *ScopeService,
	retail *repositories.RetailRepository,
	unit *repositories.UnitUsahaRepository,
	simpanan *repositories.SimpananRepository,
) *BukuKasService {
	_ = pool
	return &BukuKasService{repo: repo, scope: scope, retail: retail, unit: unit, simpan: simpanan}
}

// ----------------------------------------------------------------------------
// Otorisasi
// ----------------------------------------------------------------------------

// authorize memuat Actor dan menegakkan permission `buku_kas.view`.
//
// Pengawas memegang `buku_kas.view` (lihat scripts/09) sehingga tetap dapat
// membaca; batasan read-only/ekspor diterapkan lewat objek access.
func (s *BukuKasService) authorize(
	ctx context.Context, userID, koperasiID int,
) (Actor, error) {
	actor, err := s.scope.Resolve(ctx, userID, koperasiID)
	if errors.Is(err, ErrScopeNotFound) {
		return Actor{}, ErrBukuKasNotFound
	}
	if err != nil {
		return Actor{}, err
	}
	if err := s.scope.RequirePermission(ctx, actor, "buku_kas.view"); err != nil {
		if errors.Is(err, ErrScopeForbidden) {
			return Actor{}, ErrBukuKasForbidden
		}
		return Actor{}, err
	}
	return actor, nil
}

// access menyusun metadata kontrol akses untuk respons ledger (#12).
func bukuKasAccess(actor Actor) models.BukuKasAkses {
	if actor.Pengawas && !actor.Pengurus {
		watermark := BukuKasWatermarkPengawas
		return models.BukuKasAkses{ReadOnly: true, CanExport: false, Watermark: &watermark}
	}
	return models.BukuKasAkses{ReadOnly: false, CanExport: actor.Pengurus, Watermark: nil}
}

// unitScope mengembalikan filter unit efektif:
//   - Pengurus/Pengawas: unit yang diminta (boleh kosong = semua unit);
//   - Pengelola: hanya unit yang ditetapkan, dan unit di luar penugasan
//     ditolak 403 (bukan dikembalikan kosong) agar tidak menyamarkan kesalahan.
func (s *BukuKasService) unitScope(
	ctx context.Context, actor Actor, requested *int,
) ([]int, error) {
	if actor.Pengurus || actor.Pengawas {
		return nil, nil
	}
	if !actor.IsPengelola() {
		// Anggota biasa tidak memiliki akses Buku Kas; permission di atas
		// sudah menolak, ini hanya pengaman.
		return []int{}, ErrBukuKasForbidden
	}
	if requested != nil {
		if err := s.scope.RequireUnit(ctx, actor, *requested); err != nil {
			if errors.Is(err, ErrScopeNotFound) {
				return nil, ErrBukuKasNotFound
			}
			return nil, ErrBukuKasForbidden
		}
		return []int{*requested}, nil
	}
	// Tanpa id_unit_usaha: batasi ke seluruh unit penugasan. Pengelola dengan
	// unit kosong tetap mendapat daftar kosong (bukan seluruh koperasi).
	units := append([]int(nil), actor.UnitIDs...)
	return units, nil
}

// ----------------------------------------------------------------------------
// #11 GET /buku-kas/ringkasan
// ----------------------------------------------------------------------------

// Ringkasan menghitung saldo awal, total debit, total kredit, dan saldo
// sekarang untuk satu jendela tanggal.
func (s *BukuKasService) Ringkasan(
	ctx context.Context, userID, koperasiID int, filter models.BukuKasFilter, asOf *string,
) (*models.BukuKasRingkasan, error) {
	actor, err := s.authorize(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	units, err := s.unitScope(ctx, actor, filter.IDUnitUsaha)
	if err != nil {
		return nil, err
	}

	window, err := bukuKasWindow(filter.Dari, filter.Sampai, asOf)
	if err != nil {
		return nil, err
	}

	scoped := filter
	scoped.UnitIDs = units
	saldoAwal, totalDebit, totalKredit, err := s.repo.Ringkasan(ctx, actor.KoperasiID, scoped, window)
	if err != nil {
		return nil, err
	}

	return &models.BukuKasRingkasan{
		AsOf:             window.End + "T23:59:59+07:00",
		SaldoAwal:        saldoAwal,
		TotalDebit:       totalDebit,
		TotalKredit:      totalKredit,
		SaldoSekarang:    saldoAwal + totalDebit - totalKredit,
		VersiPerhitungan: repositories.VersiPerhitunganBukuKas,
	}, nil
}

// ----------------------------------------------------------------------------
// #12 GET /buku-kas
// ----------------------------------------------------------------------------

// BukuKasList — hasil ledger + metadata akses + total baris.
type BukuKasList struct {
	Items  []models.BukuKasBaris
	Total  int
	Access models.BukuKasAkses
}

// List mengembalikan ledger ter-paginasi dengan urutan deterministik.
func (s *BukuKasService) List(
	ctx context.Context, userID, koperasiID int, filter models.BukuKasFilter, asOf *string,
) (*BukuKasList, error) {
	actor, err := s.authorize(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	units, err := s.unitScope(ctx, actor, filter.IDUnitUsaha)
	if err != nil {
		return nil, err
	}

	window, err := bukuKasWindow(filter.Dari, filter.Sampai, asOf)
	if err != nil {
		return nil, err
	}
	if err := bukuKasValidateSisi(filter.Sisi); err != nil {
		return nil, err
	}
	if filter.Limit < 1 || filter.Limit > 100 || filter.Offset < 0 {
		return nil, fmt.Errorf("%w: limit harus antara 1 dan 100", ErrBukuKasInvalidInput)
	}

	scoped := filter
	scoped.UnitIDs = units
	items, total, err := s.repo.List(ctx, actor.KoperasiID, scoped, window)
	if err != nil {
		return nil, err
	}
	return &BukuKasList{Items: items, Total: total, Access: bukuKasAccess(actor)}, nil
}

// ----------------------------------------------------------------------------
// #13 GET /buku-kas/:idBaris
// ----------------------------------------------------------------------------

// Detail mengembalikan baris Buku Kas dan satu objek detail sesuai
// `sumber.jenis` (Simpanan, Penarikan, Pembelian, Penjualan, Pembalikan,
// Transaksi Unit).
func (s *BukuKasService) Detail(
	ctx context.Context, userID, koperasiID int, idBaris int64,
) (*models.BukuKasDetail, error) {
	actor, err := s.authorize(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	baris, unitID, err := s.repo.Baris(ctx, actor.KoperasiID, idBaris)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrBukuKasNotFound
	}
	if err != nil {
		return nil, err
	}

	// Scope unit Pengelola juga berlaku untuk detail: id baris tidak menjadi
	// bukti kewenangan.
	if !actor.Pengurus && !actor.Pengawas {
		if unitID == nil || !actor.UnitAllowed(*unitID) {
			return nil, ErrBukuKasForbidden
		}
	}

	detail := &models.BukuKasDetail{BukuKasBaris: *baris}
	branch, err := s.detailSumber(ctx, actor, baris, unitID)
	if err != nil {
		return nil, err
	}
	detail.Detail = branch
	return detail, nil
}

// detailSumber memuat detail sesuai sumber.jenis. Kegagalan memuat detail
// sumber tidak membatalkan baris ledger yang sudah sah: cabang yang tidak
// ditemukan (mis. data sumber terhapus) tetap mengembalikan baris tanpa
// objek detail agar audit tidak gagal total.
func (s *BukuKasService) detailSumber(
	ctx context.Context, actor Actor, baris *models.BukuKasBaris, unitID *int,
) (models.BukuKasDetailSumber, error) {
	unit := 0
	if unitID != nil {
		unit = *unitID
	}
	switch baris.Sumber.Jenis {
	case "Simpanan", "Penarikan":
		branch := models.BukuKasDetailSumber{Jenis: baris.Sumber.Jenis}
		if s.simpan != nil {
			transaksi, err := s.simpan.TransactionByID(ctx, actor.KoperasiID, baris.Sumber.IDTransaksi)
			if err != nil && !errors.Is(err, repositories.ErrNotFound) {
				return branch, err
			}
			branch.Simpanan = transaksi
			if transaksi != nil {
				kwitansi := transaksi.NoReferensi
				branch.Kwitansi = &kwitansi
			}
		}
		return branch, nil

	case "Pembelian":
		branch := models.BukuKasDetailSumber{Jenis: baris.Sumber.Jenis}
		if s.retail == nil || unit == 0 {
			return branch, nil
		}
		header, err := s.retail.Pembelian(ctx, actor.KoperasiID, unit, int(baris.Sumber.IDTransaksi))
		if errors.Is(err, repositories.ErrNotFound) {
			return branch, nil
		}
		if err != nil {
			return branch, err
		}
		items, err := s.retail.PembelianItems(ctx, header.IDPembelian)
		if err != nil {
			return branch, err
		}
		branch.Pembelian = &models.RetailPembelian{
			RetailPembelianListItem: *header, Items: items,
		}
		return branch, nil

	case "Penjualan":
		branch := models.BukuKasDetailSumber{Jenis: baris.Sumber.Jenis}
		if s.retail == nil || unit == 0 {
			return branch, nil
		}
		header, err := s.retail.Penjualan(ctx, actor.KoperasiID, unit, int(baris.Sumber.IDTransaksi))
		if errors.Is(err, repositories.ErrNotFound) {
			return branch, nil
		}
		if err != nil {
			return branch, err
		}
		items, err := s.retail.PenjualanItems(ctx, int(header.IDPenjualan))
		if err != nil {
			return branch, err
		}
		branch.Penjualan = &models.RetailPenjualan{
			RetailPenjualanListItem: *header, Items: items,
		}
		return branch, nil

	case "Transaksi Unit":
		branch := models.BukuKasDetailSumber{Jenis: baris.Sumber.Jenis}
		if s.unit == nil {
			return branch, nil
		}
		detail, err := s.unit.TransaksiByID(ctx, actor.KoperasiID, int(baris.Sumber.IDTransaksi))
		if errors.Is(err, repositories.ErrNotFound) {
			return branch, nil
		}
		if err != nil {
			return branch, err
		}
		branch.TransaksiUnit = detail
		return branch, nil

	case "Pembalikan":
		branch := models.BukuKasDetailSumber{Jenis: baris.Sumber.Jenis}
		pembalikan := &models.BukuKasPembalikan{
			IDTransaksiAsal: baris.Sumber.IDTransaksi,
			NoReferensiAsal: baris.Sumber.NoReferensi,
			Alasan:          baris.Sumber.Alasan,
			Aktor:           baris.Sumber.DibalikOleh,
			DibalikPada:     baris.Sumber.DibalikPada,
		}
		if baris.Sumber.IDTransaksiAsal != nil {
			pembalikan.IDTransaksiAsal = *baris.Sumber.IDTransaksiAsal
		}
		if baris.Sumber.NoReferensiAsal != nil {
			pembalikan.NoReferensiAsal = *baris.Sumber.NoReferensiAsal
		}
		if unit != 0 {
			if jenisAsal, err := s.pembalikanJenisAsal(ctx, actor.KoperasiID, unit,
				baris.Sumber.IDTransaksi); err == nil {
				pembalikan.JenisAsal = jenisAsal
			} else if !errors.Is(err, repositories.ErrNotFound) {
				return branch, err
			}
		}
		branch.Pembalikan = pembalikan
		return branch, nil

	default:
		return models.BukuKasDetailSumber{Jenis: baris.Sumber.Jenis}, nil
	}
}

// pembalikanJenisAsal menebak modul asal sebuah baris pembalik dari keberadaan
// transaksi pembalik pada tabel sumbernya. Baris pembalik menyimpan id
// transaksi pembalik pada sumber_id, sehingga pencarian dilakukan di sana.
func (s *BukuKasService) pembalikanJenisAsal(
	ctx context.Context, koperasiID, unitID int, pembalikanID int64,
) (string, error) {
	if s.retail != nil {
		if _, err := s.retail.Pembelian(ctx, koperasiID, unitID, int(pembalikanID)); err == nil {
			return "Pembelian", nil
		} else if !errors.Is(err, repositories.ErrNotFound) {
			return "", err
		}
		if _, err := s.retail.Penjualan(ctx, koperasiID, unitID, int(pembalikanID)); err == nil {
			return "Penjualan", nil
		} else if !errors.Is(err, repositories.ErrNotFound) {
			return "", err
		}
	}
	if s.unit != nil {
		if _, err := s.unit.TransaksiByID(ctx, koperasiID, int(pembalikanID)); err == nil {
			return "Transaksi Unit", nil
		} else if !errors.Is(err, repositories.ErrNotFound) {
			return "", err
		}
	}
	return "", repositories.ErrNotFound
}

// ----------------------------------------------------------------------------
// #13a GET /buku-kas/pelaku
// ----------------------------------------------------------------------------

// Pelaku mengembalikan opsi filter pelaku (id internal + nama), dibatasi unit
// tertentu bila diminta.
func (s *BukuKasService) Pelaku(
	ctx context.Context, userID, koperasiID int, unitID *int,
) ([]models.RetailActor, error) {
	actor, err := s.authorize(ctx, userID, koperasiID)
	if err != nil {
		return nil, err
	}
	units, err := s.unitScope(ctx, actor, unitID)
	if err != nil {
		return nil, err
	}
	return s.repo.Pelaku(ctx, actor.KoperasiID,
		models.BukuKasFilter{IDUnitUsaha: unitID, UnitIDs: units})
}

// ----------------------------------------------------------------------------
// Helper
// ----------------------------------------------------------------------------

// bukuKasWindow menentukan rentang tanggal efektif (inklusif, zona Asia/Jakarta).
//
// Aturan:
//   - `sampai` eksplisit menang atas `as_of`;
//   - tanpa keduanya, `as_of` default = hari ini (Jakarta);
//   - `dari` > `sampai` ditolak VALIDATION_ERROR.
func bukuKasWindow(dari, sampai, asOf *string) (repositories.BukuKasWindow, error) {
	end := jakartaTodayString()
	if asOf != nil {
		if !ValidRetailDate(*asOf) {
			return repositories.BukuKasWindow{}, fmt.Errorf(
				"%w: as_of harus berformat YYYY-MM-DD", ErrBukuKasInvalidInput)
		}
		end = *asOf
	}
	if sampai != nil {
		if !ValidRetailDate(*sampai) {
			return repositories.BukuKasWindow{}, fmt.Errorf(
				"%w: sampai harus berformat YYYY-MM-DD", ErrBukuKasInvalidInput)
		}
		end = *sampai
	}
	window := repositories.BukuKasWindow{End: end}
	if dari != nil {
		if !ValidRetailDate(*dari) {
			return repositories.BukuKasWindow{}, fmt.Errorf(
				"%w: dari harus berformat YYYY-MM-DD", ErrBukuKasInvalidInput)
		}
		if *dari > end {
			return repositories.BukuKasWindow{}, fmt.Errorf(
				"%w: dari tidak boleh melewati sampai", ErrBukuKasInvalidInput)
		}
		start := *dari
		window.Start = &start
	}
	return window, nil
}

// bukuKasValidateSisi memvalidasi filter `sisi`.
func bukuKasValidateSisi(sisi *string) error {
	if sisi == nil {
		return nil
	}
	value := strings.TrimSpace(*sisi)
	if value == "" {
		return nil
	}
	if value != "Debit" && value != "Kredit" {
		return fmt.Errorf("%w: sisi harus Debit atau Kredit", ErrBukuKasInvalidInput)
	}
	return nil
}

// bukuKasParseID mengubah query opsional menjadi id positif.
func BukuKasParseID(raw string) (*int, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil, nil
	}
	id, err := strconv.Atoi(trimmed)
	if err != nil || id <= 0 {
		return nil, fmt.Errorf("%w: parameter harus berupa bilangan positif", ErrBukuKasInvalidInput)
	}
	return &id, nil
}

// bukuKasJakartaLocation — dipakai test untuk membuktikan batas tanggal.
func bukuKasJakartaLocation() *time.Location {
	return jakartaLocation()
}
