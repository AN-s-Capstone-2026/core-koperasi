package services

import (
	"context"
	"errors"
	"fmt"
	"log"
	"regexp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
	"koperasi-api/internal/storage"
)

// ----------------------------------------------------------------------------
// PengurusService — logika bisnis modul Dashboard Pengurus.
//
// Isolasi tenant: setiap operasi memvalidasi bahwa target (pendaftaran,
// anggota, unit, pengelola) berada di koperasi yang sama dengan pemanggil.
// Koperasi diambil dari jabatan aktif / keanggotaan user di DB, bukan dari
// body request.
// ----------------------------------------------------------------------------

var (
	ErrPengurusInvalidInput    = errors.New("invalid pengurus input")
	ErrPengurusForbidden       = errors.New("caller has no authority in this koperasi")
	ErrPengurusNoActiveRole    = errors.New("caller has no active position in this koperasi")
	ErrPengurusNotFound        = errors.New("target not found in caller scope")
	ErrPengurusTransition      = errors.New("invalid status transition")
	ErrPengurusAlasanRequired  = errors.New("alasan is required")
	ErrPengurusMemberExists    = errors.New("member already exists")
	ErrPengurusKeluarDate      = errors.New("tanggal keluar invalid")
	ErrPengurusPositionExists  = errors.New("active position duplicate")
	ErrPengurusJabatanNotFound = errors.New("jabatan not found in koperasi structure")
	// ErrPengurusMemberPositionNotFound — periode jabatan anggota yang akan
	// dikoreksi tidak ada (docs/api/06 #19: JABATAN_ANGGOTA_NOT_FOUND).
	ErrPengurusMemberPositionNotFound = errors.New("member position period not found")
	ErrPengurusRoleIncomplete  = errors.New("no_sk/tanggal_sk incomplete")
	ErrPengurusRoleNotFound    = errors.New("peran not found")
	ErrPengurusMemberInactive  = errors.New("member is not active")
	ErrPengurusBerkasForbidden = errors.New("caller may not read this berkas")
)

var periodeDatePattern = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)

type PengurusService struct {
	pool      *pgxpool.Pool
	repo      *repositories.PengurusRepository
	permSvc   *PermissionService
	audit     *AuditService
	storage   *storage.MinIOStorage
}

// SetStorage menyuntikkan object storage untuk menandatangani URL pratinjau
// dokumen pendaftaran pada detail verifikasi (#7). Opsional: bila tidak
// diisi, `dokumen[].url_preview` dibiarkan kosong dan klien memakai
// `GET /berkas/:idBerkas`.
func (s *PengurusService) SetStorage(objectStorage *storage.MinIOStorage) {
	s.storage = objectStorage
}

// NewPengurusService membuat service modul pengurus.
func NewPengurusService(
	pool *pgxpool.Pool,
	repo *repositories.PengurusRepository,
	permSvc *PermissionService,
	audit *AuditService,
) *PengurusService {
	return &PengurusService{pool: pool, repo: repo, permSvc: permSvc, audit: audit}
}

// HasPengurusPermission — permission berbasis jabatan struktural di koperasi.
// Kode `anggota.update` dipakai untuk seluruh mutasi buku anggota sesuai docs.
func (s *PengurusService) HasPengurusPermission(
	ctx context.Context, userID, koperasiID int, permission string,
) (bool, error) {
	today := time.Now().In(time.FixedZone("Asia/Jakarta", 7*3600)).Format("2006-01-02")
	return s.repo.HasKoperasiPermission(ctx, userID, koperasiID, permission, today)
}

// ----------------------------------------------------------------------------
// GET /me/pengurus
// ----------------------------------------------------------------------------

func (s *PengurusService) Positions(ctx context.Context, userID int) ([]models.PengurusPosition, error) {
	return s.repo.PositionsForUser(ctx, userID)
}

// ----------------------------------------------------------------------------
// Konfigurasi pendaftaran #4/#5
// ----------------------------------------------------------------------------

func (s *PengurusService) RegistrationConfiguration(
	ctx context.Context, userID, koperasiID int,
) (*models.PendaftaranConfiguration, error) {
	if err := s.requireActiveRole(ctx, userID, koperasiID); err != nil {
		return nil, err
	}
	return s.repo.RegistrationConfiguration(ctx, koperasiID)
}

type SaveConfigurationInput struct {
	Status       string
	SyaratBerkas []models.SyaratBerkas
}

func (s *PengurusService) SaveRegistrationConfiguration(
	ctx context.Context, userID, koperasiID int, in SaveConfigurationInput,
) (*models.PendaftaranConfiguration, error) {
	if in.Status != "Open" && in.Status != "Closed" {
		return nil, ErrPengurusInvalidInput
	}
	for _, item := range in.SyaratBerkas {
		if strings.TrimSpace(item.NamaBerkas) == "" || item.MaxSizeKB <= 0 || len(item.TipeFile) == 0 {
			return nil, ErrPengurusInvalidInput
		}
		for _, ext := range item.TipeFile {
			if ext != strings.ToLower(ext) || strings.ContainsAny(ext, "./ ") {
				return nil, ErrPengurusInvalidInput
			}
		}
	}

	if err := s.requireActiveRole(ctx, userID, koperasiID); err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	if err := repo.ReplaceRegistrationConfiguration(ctx, koperasiID, userID, in.Status, in.SyaratBerkas); err != nil {
		return nil, err
	}
	result, err := repo.RegistrationConfiguration(ctx, koperasiID)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return result, nil
}

// requireActiveRole memastikan pemanggil memegang jabatan aktif di koperasi.
// Anggota biasa/pengelola tanpa jabatan struktural tidak boleh mengubah
// konfigurasi pendaftaran (docs/api/06: seluruh path ber-scope koperasi
// mengasumsikan penanggung jawab pengurus).
func (s *PengurusService) requireActiveRole(ctx context.Context, userID, koperasiID int) error {
	allowed, err := s.repo.HasKoperasiPermission(ctx, userID, koperasiID, "anggota.update",
		time.Now().In(time.FixedZone("Asia/Jakarta", 7*3600)).Format("2006-01-02"))
	if err != nil {
		return err
	}
	if !allowed {
		return ErrPengurusNoActiveRole
	}
	return nil
}

// ----------------------------------------------------------------------------
// Verifikasi pendaftaran #6/#7/#8/#9/#10
// ----------------------------------------------------------------------------

func (s *PengurusService) ListRegistrations(
	ctx context.Context, userID, koperasiID int, status, query *string, page, limit int,
) ([]models.PendaftaranReviewItem, int, error) {
	if err := s.requireActiveRole(ctx, userID, koperasiID); err != nil {
		return nil, 0, err
	}
	return s.repo.ListRegistrations(ctx, koperasiID, status, query, limit, (page-1)*limit)
}

func (s *PengurusService) RegistrationDetail(
	ctx context.Context, userID, koperasiID, idPendaftaran int,
) (*models.PendaftaranReviewDetail, error) {
	if err := s.requireActiveRole(ctx, userID, koperasiID); err != nil {
		return nil, err
	}
	detail, err := s.repo.RegistrationDetail(ctx, koperasiID, idPendaftaran)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengurusNotFound
	}
	if err != nil {
		return nil, err
	}

	// Identitas pribadi dimasking sesuai data dictionary (§"Kolom yang Perlu
	// Masking"); kontrak #7 mengizinkan backend mengirim mentah, tetapi
	// kebijakan repo adalah masked-by-default.
	detail.NIK = maskNIK(detail.NIK)
	if detail.NoTelepon != nil && *detail.NoTelepon != "" {
		masked := maskPhone(*detail.NoTelepon)
		detail.NoTelepon = &masked
	}

	dokumen, err := s.repo.RegistrationDocuments(ctx, idPendaftaran)
	if err != nil {
		return nil, err
	}
	if detail.Dokumen == nil {
		detail.Dokumen = dokumen
	}
	for i := range detail.Dokumen {
		if s.storage != nil && detail.Dokumen[i].PathMinIO != "" {
			url, uerr := s.storage.SignedURL(ctx, detail.Dokumen[i].PathMinIO)
			if uerr != nil {
				log.Printf("[PENGURUS] signed url dokumen %d gagal: %v",
					detail.Dokumen[i].IDDokumen, uerr)
			} else {
				detail.Dokumen[i].URLPreview = url
			}
		}
	}
	return detail, nil
}

// MoveRegistrationToReview — transisi Diajukan → Ditinjau.
func (s *PengurusService) MoveRegistrationToReview(
	ctx context.Context, userID, koperasiID, idPendaftaran int,
) error {
	if err := s.requireActiveRole(ctx, userID, koperasiID); err != nil {
		return err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	lock, err := repo.LockRegistration(ctx, koperasiID, idPendaftaran)
	if errors.Is(err, repositories.ErrNotFound) {
		return ErrPengurusNotFound
	}
	if err != nil {
		return err
	}
	if lock.Status != "Submitted" {
		return ErrPengurusTransition
	}
	if err := repo.SetRegistrationDecision(ctx, idPendaftaran, "In_Review", nil, userID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// ApproveRegistration — setujui pendaftaran:
//  1. buat baris ANGGOTA (nomor server-side, status Aktif),
//  2. status formulir → Disetujui + taut id_anggota,
//  3. notifikasi in-app ke akun pendaftar.
//
// Re-approve pada formulir yang sudah Disetujui bersifat idempoten (tidak
// membuat anggota kedua) dan tetap membalas 200.
func (s *PengurusService) ApproveRegistration(
	ctx context.Context, userID, koperasiID, idPendaftaran int,
) (*models.PendaftaranApproval, error) {
	if err := s.requireActiveRole(ctx, userID, koperasiID); err != nil {
		return nil, err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	lock, err := repo.LockRegistration(ctx, koperasiID, idPendaftaran)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengurusNotFound
	}
	if err != nil {
		return nil, err
	}

	// Idempoten: formulir sudah ditautkan ke anggota.
	if lock.Status == "Approved" && lock.IDAnggota != nil {
		return &models.PendaftaranApproval{
			IDAnggota:        *lock.IDAnggota,
			StatusRatifikasi: "sementara",
			Catatan:          "pendaftaran sudah disetujui sebelumnya",
		}, nil
	}
	if lock.Status != "In_Review" {
		return nil, ErrPengurusTransition
	}

	if err := repo.LockKoperasi(ctx, koperasiID); err != nil {
		return nil, err
	}
	isMember, err := repo.HasMemberForIndividu(ctx, koperasiID, lock.IDIndividu)
	if err != nil {
		return nil, err
	}
	if isMember {
		return nil, ErrPengurusMemberExists
	}

	number, err := repo.NextMemberNumber(ctx, koperasiID)
	if err != nil {
		return nil, err
	}
	today := time.Now().In(time.FixedZone("Asia/Jakarta", 7*3600))
	memberID, err := repo.CreateMember(
		ctx, koperasiID, lock.IDIndividu, lock.IDJenisAnggota, nil, number, today,
	)
	if err != nil {
		return nil, err
	}
	if err := repo.LinkRegistrationMember(ctx, idPendaftaran, memberID); err != nil {
		return nil, err
	}
	catatan := "Pendaftaran disetujui pengurus"
	if err := repo.SetRegistrationDecision(ctx, idPendaftaran, "Approved", &catatan, userID); err != nil {
		return nil, err
	}
	// docs/api/06 #9: notifikasi dikirim sebagai bagian dari aksi persetujuan.
	// Ditulis dalam transaksi yang sama agar status Disetujui dan notifikasi
	// tidak pernah terpisah.
	if err := s.notify(ctx, repo, koperasiID, lock.IDIndividu, "PENDAFTARAN_DISETUJUI",
		"Pendaftaran Disetujui",
		fmt.Sprintf("Pendaftaran Anda telah disetujui. Nomor anggota: %s.", number),
		"pendaftaran_anggota", fmt.Sprintf("%d", idPendaftaran)); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return &models.PendaftaranApproval{
		IDAnggota:        memberID,
		NomorAnggota:     number,
		StatusRatifikasi: "sementara",
		Catatan:          "menunggu ratifikasi Rapat Anggota",
	}, nil
}

// RejectRegistration menolak pendaftaran dengan alasan wajib.
func (s *PengurusService) RejectRegistration(
	ctx context.Context, userID, koperasiID, idPendaftaran int, alasan string,
) error {
	if strings.TrimSpace(alasan) == "" {
		return ErrPengurusAlasanRequired
	}
	if err := s.requireActiveRole(ctx, userID, koperasiID); err != nil {
		return err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	lock, err := repo.LockRegistration(ctx, koperasiID, idPendaftaran)
	if errors.Is(err, repositories.ErrNotFound) {
		return ErrPengurusNotFound
	}
	if err != nil {
		return err
	}
	if lock.Status == "Rejected" {
		// docs/api/06 #10: hanya transisi Diajukan/Ditinjau → Ditolak yang sah;
		// menolak ulang adalah transisi tidak valid (409), bukan no-op diam-diam.
		return ErrPengurusTransition
	}
	if lock.Status != "Submitted" && lock.Status != "In_Review" {
		return ErrPengurusTransition
	}
	if err := repo.SetRegistrationDecision(ctx, idPendaftaran, "Rejected", &alasan, userID); err != nil {
		return err
	}
	// docs/api/06 #10: notifikasi penolakan ditulis dalam transaksi yang sama
	// dengan perubahan status.
	if err := s.notify(ctx, repo, koperasiID, lock.IDIndividu, "PENDAFTARAN_DITOLAK",
		"Pendaftaran Ditolak",
		"Pendaftaran Anda ditolak. Alasan: "+alasan,
		"pendaftaran_anggota", fmt.Sprintf("%d", idPendaftaran)); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return nil
}

// notify menulis notifikasi in-app untuk pemilik pendaftaran di dalam
// transaksi yang sedang berjalan (docs/api/06 #9/#10).
//
// Kegagalan menulis notifikasi mengembalikan error sehingga transaksi ikut
// dibatalkan: status "Disetujui"/"Ditolak" dan notifikasinya tidak pernah
// terpisah. Satu-satunya kondisi yang bukan kegagalan adalah pendaftar yang
// belum punya akun user — tidak ada penerima in-app yang bisa dijangkau.
func (s *PengurusService) notify(
	ctx context.Context, repo *repositories.PengurusRepository,
	koperasiID, idIndividu int,
	jenis, judul, pesan, entitas, idEntitas string,
) error {
	target, err := repo.UserIDForIndividu(ctx, idIndividu)
	if err != nil {
		return err
	}
	if target == nil {
		log.Printf("[PENGURUS] pendaftar individu %d belum punya akun; notifikasi dilewati", idIndividu)
		return nil
	}
	return repo.InsertNotification(ctx, *target, koperasiID, jenis, judul, pesan, entitas, idEntitas)
}

// ----------------------------------------------------------------------------
// Berkas #11
// ----------------------------------------------------------------------------

// BerkasForDownload memverifikasi hak akses berkas:
// pengurus koperasi pemilik berkas, atau pemilik pendaftaran.
// Kembalikan (path, nama file, mime).
func (s *PengurusService) BerkasForDownload(
	ctx context.Context, userID, idBerkas int,
) (path, namaFile, mime string, err error) {
	berkas, err := s.repo.BerkasForRead(ctx, idBerkas)
	if errors.Is(err, repositories.ErrNotFound) {
		return "", "", "", ErrPengurusNotFound
	}
	if err != nil {
		return "", "", "", err
	}

	// Pemilik pendaftaran?
	idIndividu, err := s.repo.IndividuForUser(ctx, userID)
	if err != nil {
		return "", "", "", err
	}
	if idIndividu != nil && *idIndividu == berkas.IDIndividu {
		return berkas.PathMinIO, berkas.NamaFile, berkas.MIME, nil
	}

	// Pengurus koperasi pemilik?
	if berkas.IDKoperasi != nil {
		allowed, err := s.repo.HasKoperasiPermission(
			ctx, userID, *berkas.IDKoperasi, "anggota.update",
			time.Now().In(time.FixedZone("Asia/Jakarta", 7*3600)).Format("2006-01-02"))
		if err != nil {
			return "", "", "", err
		}
		if allowed {
			return berkas.PathMinIO, berkas.NamaFile, berkas.MIME, nil
		}
	}
	return "", "", "", ErrPengurusBerkasForbidden
}

// ----------------------------------------------------------------------------
// Dropdown #15/#16/#17/#20
// ----------------------------------------------------------------------------

// requireStructureRole memastikan pemanggil memegang jabatan aktif pada
// koperasi atau memiliki izin delegasi `anggota.update`, cukup untuk endpoint baca (dropdown).
func (s *PengurusService) requireStructureRole(ctx context.Context, userID, koperasiID int) error {
	today := time.Now().In(time.FixedZone("Asia/Jakarta", 7*3600)).Format("2006-01-02")
	allowed, err := s.repo.HasCooperativeRole(ctx, userID, koperasiID, today)
	if err != nil {
		return err
	}
	if !allowed {
		allowed, err = s.repo.HasKoperasiPermission(ctx, userID, koperasiID, "anggota.update", today)
		if err != nil {
			return err
		}
	}
	if !allowed {
		return ErrPengurusNoActiveRole
	}
	return nil
}

func (s *PengurusService) JenisAnggotaOptions(
	ctx context.Context, userID, koperasiID int,
) ([]models.JenisAnggotaOption, error) {
	if err := s.requireStructureRole(ctx, userID, koperasiID); err != nil {
		return nil, err
	}
	return s.repo.JenisAnggotaOptions(ctx, koperasiID)
}

func (s *PengurusService) UnitKerjaOptions(
	ctx context.Context, userID, koperasiID int,
) ([]models.UnitKerjaOption, error) {
	if err := s.requireStructureRole(ctx, userID, koperasiID); err != nil {
		return nil, err
	}
	return s.repo.UnitKerjaOptions(ctx, koperasiID)
}

func (s *PengurusService) JabatanOptions(
	ctx context.Context, userID, koperasiID int,
) ([]models.JabatanOption, error) {
	if err := s.requireStructureRole(ctx, userID, koperasiID); err != nil {
		return nil, err
	}
	return s.repo.JabatanOptions(ctx, koperasiID)
}

func (s *PengurusService) PeranOptions(
	ctx context.Context, userID, koperasiID int,
) ([]models.PeranOption, error) {
	if err := s.requireStructureRole(ctx, userID, koperasiID); err != nil {
		return nil, err
	}
	return s.repo.PeranOptions(ctx, koperasiID)
}

// ----------------------------------------------------------------------------
// Buku anggota #12/#13/#14
// ----------------------------------------------------------------------------

// MemberListFilters — filter list anggota.
type MemberListFilters struct {
	Query       *string
	Status      *string
	JenisID     *int
	UnitKerjaID *int
	Page        int
	Limit       int
}

func (s *PengurusService) ListMembers(
	ctx context.Context, userID, koperasiID int, f MemberListFilters,
) ([]models.BukuAnggotaListItem, int, error) {
	if err := s.requireActiveRole(ctx, userID, koperasiID); err != nil {
		return nil, 0, err
	}
	offset := (f.Page - 1) * f.Limit
	items, total, err := s.repo.ListMembers(ctx, koperasiID, repositories.BukuAnggotaFilters{
		Query: f.Query, Status: f.Status, JenisID: f.JenisID,
		UnitKerjaID: f.UnitKerjaID, Limit: f.Limit, Offset: offset,
	})
	return items, total, err
}

func (s *PengurusService) MemberDetail(
	ctx context.Context, userID, koperasiID, idAnggota int,
) (*models.BukuAnggotaDetail, error) {
	if err := s.requireActiveRole(ctx, userID, koperasiID); err != nil {
		return nil, err
	}
	detail, err := s.repo.MemberDetail(ctx, koperasiID, idAnggota)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengurusNotFound
	}
	if err != nil {
		return nil, err
	}
	// docs/api/06 #13: `dapat_mengubah` diturunkan dari permission
	// `anggota.update` milik pemanggil, bukan diasumsikan true.
	dapat, err := s.HasPengurusPermission(ctx, userID, koperasiID, "anggota.update")
	if err != nil {
		return nil, err
	}
	detail.DapatMengubah = dapat
	return detail, nil
}

var memberStatusPattern = regexp.MustCompile(`^(Aktif|Tidak Aktif|Calon|Keluar)$`)
var noAnggotaPattern = regexp.MustCompile(`^[A-Za-z0-9\-/]{1,40}$`)

// UpdateMember menerapkan partial update keanggotaan dan mengembalikan
// data terbaru bentuk #13.
func (s *PengurusService) UpdateMember(
	ctx context.Context, userID, koperasiID, idAnggota int,
	nomor *string, jenisID *int, status *string,
	tanggalMasuk, tanggalKeluar *time.Time, setTanggalKeluar bool,
	unitID *int, setUnit bool,
) (*models.BukuAnggotaDetail, error) {
	if nomor != nil && !noAnggotaPattern.MatchString(*nomor) {
		return nil, ErrPengurusInvalidInput
	}
	if status != nil && !memberStatusPattern.MatchString(*status) {
		return nil, ErrPengurusInvalidInput
	}

	if err := s.requireActiveRole(ctx, userID, koperasiID); err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	before, err := repo.LockMember(ctx, koperasiID, idAnggota)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengurusNotFound
	}
	if err != nil {
		return nil, err
	}

	masuk := before.TanggalMasuk
	if tanggalMasuk != nil {
		masuk = *tanggalMasuk
	}
	statusAkhir := before.Status
	if status != nil {
		statusAkhir = *status
	}
	keluar := before.TanggalKeluar
	if setTanggalKeluar {
		keluar = tanggalKeluar
	}
	if statusAkhir == "Keluar" {
		if keluar == nil {
			return nil, ErrPengurusKeluarDate
		}
		if keluar.Before(masuk) {
			return nil, ErrPengurusKeluarDate
		}
	}
	if tanggalKeluar != nil && tanggalKeluar.Before(masuk) {
		return nil, ErrPengurusKeluarDate
	}
	if jenisID != nil {
		active, err := repo.ActiveJenisAnggota(ctx, koperasiID, *jenisID)
		if err != nil {
			return nil, err
		}
		if !active {
			return nil, ErrPengurusInvalidInput
		}
	}
	if setUnit && unitID != nil {
		active, err := repo.ActiveUnitKerja(ctx, koperasiID, *unitID)
		if err != nil {
			return nil, err
		}
		if !active {
			return nil, ErrPengurusInvalidInput
		}
	}
	// Mencegah anggota keluar sambil masih memegang jabatan aktif.
	if statusAkhir == "Keluar" && before.Status != "Keluar" {
		active, err := repo.MemberHasActivePosition(ctx, idAnggota)
		if err != nil {
			return nil, err
		}
		if active {
			return nil, ErrPengurusPositionExists
		}
		owner, err := repo.MemberOwnerUserID(ctx, idAnggota)
		if err != nil {
			return nil, err
		}
		if owner != nil && *owner == userID {
			return nil, ErrPengurusForbidden
		}
	}

	if err := repo.UpdateMember(ctx, idAnggota, repositories.MemberUpdateInput{
		Nomor: nomor, JenisID: jenisID, Status: status,
		TanggalMasuk: tanggalMasuk,
		TanggalKeluar: tanggalKeluar, SetTanggalKeluar: setTanggalKeluar,
		UnitID: unitID, SetUnit: setUnit,
	}); err != nil {
		if repositories.IsUniqueViolation(err) {
			return nil, ErrPengurusMemberExists
		}
		return nil, err
	}

	detail, err := repo.MemberDetail(ctx, koperasiID, idAnggota)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	// Pemanggil sudah lolos requireActiveRole dengan `anggota.update` pada
	// koperasi ini, jadi bentuk #13 yang dikembalikan konsisten dengan #13.
	detail.DapatMengubah = true
	return detail, nil
}

// ----------------------------------------------------------------------------
// Jabatan anggota #18/#19
// ----------------------------------------------------------------------------

type JabatanPositionInput struct {
	IDJabatan      int
	PeriodeMulai   string
	PeriodeSelesai *string
	NoSK           string
	TanggalSK      string
}

func (s *PengurusService) AddMemberPosition(
	ctx context.Context, userID, koperasiID, idAnggota int, in JabatanPositionInput,
) (*models.BukuAnggotaDetail, error) {
	if in.IDJabatan <= 0 || !periodeDatePattern.MatchString(in.PeriodeMulai) ||
		strings.TrimSpace(in.NoSK) == "" || !periodeDatePattern.MatchString(in.TanggalSK) {
		return nil, ErrPengurusInvalidInput
	}
	if in.PeriodeSelesai != nil && *in.PeriodeSelesai != "" &&
		!periodeDatePattern.MatchString(*in.PeriodeSelesai) {
		return nil, ErrPengurusInvalidInput
	}

	if err := s.requireActiveRole(ctx, userID, koperasiID); err != nil {
		return nil, err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	if _, err := repo.LockMember(ctx, koperasiID, idAnggota); errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengurusNotFound
	} else if err != nil {
		return nil, err
	}

	if err := repo.JabatanInKoperasi(ctx, koperasiID, in.IDJabatan); errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengurusJabatanNotFound
	} else if err != nil {
		return nil, err
	}

	exists, err := repo.ActivePositionExists(ctx, idAnggota, in.IDJabatan)
	if err != nil {
		return nil, err
	}
	if exists && (in.PeriodeSelesai == nil || *in.PeriodeSelesai == "") {
		return nil, ErrPengurusPositionExists
	}

	if err := repo.InsertPosition(ctx, idAnggota, in.IDJabatan,
		in.PeriodeMulai, derefString(in.PeriodeSelesai), in.NoSK, in.TanggalSK); err != nil {
		return nil, err
	}
	detail, err := repo.MemberDetail(ctx, koperasiID, idAnggota)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	// Pemanggil lolos requireActiveRole dengan `anggota.update`, jadi bentuk
	// #13 yang dikembalikan konsisten dengan #13.
	detail.DapatMengubah = true
	return detail, nil
}

type JabatanPositionPatch struct {
	PeriodeMulai   *string
	PeriodeSelesai *string
	NoSK           *string
	TanggalSK      *string
	Status         *string
}

func (s *PengurusService) UpdateMemberPosition(
	ctx context.Context, userID, koperasiID, idAnggota, idJabatan int, patch JabatanPositionPatch,
) (*models.BukuAnggotaDetail, error) {
	if patch.PeriodeMulai != nil && !periodeDatePattern.MatchString(*patch.PeriodeMulai) {
		return nil, ErrPengurusInvalidInput
	}
	if patch.PeriodeSelesai != nil && *patch.PeriodeSelesai != "" &&
		!periodeDatePattern.MatchString(*patch.PeriodeSelesai) {
		return nil, ErrPengurusInvalidInput
	}
	if patch.TanggalSK != nil && *patch.TanggalSK != "" &&
		!periodeDatePattern.MatchString(*patch.TanggalSK) {
		return nil, ErrPengurusInvalidInput
	}

	if err := s.requireActiveRole(ctx, userID, koperasiID); err != nil {
		return nil, err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	if _, err := repo.LockMember(ctx, koperasiID, idAnggota); errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengurusNotFound
	} else if err != nil {
		return nil, err
	}

	// Pastikan periode jabatan memang milik anggota pada koperasi ini.
	exists, err := repo.MemberPositionInKoperasi(ctx, koperasiID, idAnggota, idJabatan)
	if err != nil {
		return nil, err
	}
	if !exists {
		// docs/api/06 #19: periode jabatan yang tidak ada → JABATAN_ANGGOTA_NOT_FOUND
		// (berbeda dari #18 yang memakai JABATAN_NOT_FOUND untuk jabatan yang
		// tidak ada di struktur koperasi).
		return nil, ErrPengurusMemberPositionNotFound
	}

	if err := repo.UpdatePosition(ctx, idAnggota, idJabatan,
		patch.PeriodeMulai, patch.PeriodeSelesai, patch.NoSK, patch.TanggalSK, patch.Status); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return nil, ErrPengurusMemberPositionNotFound
		}
		return nil, err
	}
	detail, err := repo.MemberDetail(ctx, koperasiID, idAnggota)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	detail.DapatMengubah = true
	return detail, nil
}

// ----------------------------------------------------------------------------
// Peran anggota #20/#21
// ----------------------------------------------------------------------------

type PeranChangeInput struct {
	IDPeran      *int // nil = lepas peran
	PeriodeMulai string
	NoSK         *string
	TanggalSK    *string
	Catatan      *string
}

// ChangeMemberRole mengganti peran anggota secara eksklusif dan idempoten.
// Peran baru dicatat mulai periode_mulai; peran lama dan seluruh jabatan
// aktif ditutup pada tanggal yang sama bila peran benar-benar berganti.
func (s *PengurusService) ChangeMemberRole(
	ctx context.Context, userID, koperasiID, idAnggota int, in PeranChangeInput,
) (*models.PeranGantiResult, error) {
	if !periodeDatePattern.MatchString(in.PeriodeMulai) {
		return nil, ErrPengurusInvalidInput
	}
	if err := s.requireActiveRole(ctx, userID, koperasiID); err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)

	state, err := repo.MemberRoleState(ctx, koperasiID, idAnggota)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, ErrPengurusNotFound
	}
	if err != nil {
		return nil, err
	}

	// Validasi peran target ada di katalog (404 PERAN_NOT_FOUND).
	namaPeranBaru := ""
	if in.IDPeran != nil {
		nama, err := repo.PeranExists(ctx, koperasiID, *in.IDPeran)
		if errors.Is(err, repositories.ErrNotFound) {
			return nil, ErrPengurusRoleNotFound
		}
		if err != nil {
			return nil, err
		}
		namaPeranBaru = nama
	}

	// Idempoten: peran sama → tidak ada perubahan.
	sama := false
	if state.IDPeran == nil && in.IDPeran == nil {
		sama = true
	} else if state.IDPeran != nil && in.IDPeran != nil && *state.IDPeran == *in.IDPeran {
		sama = true
	}
	if sama {
		detail, err := repo.MemberDetail(ctx, koperasiID, idAnggota)
		if err != nil {
			return nil, err
		}
		// Pemanggil lolos requireActiveRole dengan `anggota.update`.
		detail.DapatMengubah = true
		result := &models.PeranGantiResult{Berubah: false, Anggota: models.PeranGantiAnggota{
			IDAnggota: idAnggota,
			Peran:     peranAktif(state),
		}}
		result.BukuAnggotaDetail = *detail
		riwayat, err := repo.MemberRoleHistory(ctx, idAnggota)
		if err != nil {
			return nil, err
		}
		result.RiwayatPeran = riwayat
		if err := tx.Commit(ctx); err != nil {
			return nil, err
		}
		return result, nil
	}

	// Validasi kelengkapan SK saat mengganti peran (bukan melepas).
	if in.IDPeran != nil {
		if in.NoSK == nil || strings.TrimSpace(*in.NoSK) == "" ||
			in.TanggalSK == nil || strings.TrimSpace(*in.TanggalSK) == "" {
			return nil, ErrPengurusRoleIncomplete
		}
		if *in.TanggalSK > in.PeriodeMulai {
			return nil, ErrPengurusRoleIncomplete
		}
	}

	// Anggota non-aktif tidak boleh diberi peran baru.
	if in.IDPeran != nil && state.Status != "Aktif" {
		return nil, ErrPengurusMemberInactive
	}

	diakhiri, err := repo.CloseActivePositions(ctx, idAnggota, in.PeriodeMulai)
	if err != nil {
		return nil, err
	}
	if err := repo.CloseActiveRoles(ctx, idAnggota, in.PeriodeMulai); err != nil {
		return nil, err
	}
	if in.IDPeran != nil {
		if err := repo.RecordRoleHistory(ctx, idAnggota, in.IDPeran, namaPeranBaru,
			in.PeriodeMulai, in.NoSK, in.TanggalSK, in.Catatan, userID); err != nil {
			return nil, err
		}
	} else {
		// Lepas peran: cache id_peran di anggota dikosongkan.
		if err := repo.ClearMemberRole(ctx, idAnggota); err != nil {
			return nil, err
		}
	}

	detail, err := repo.MemberDetail(ctx, koperasiID, idAnggota)
	if err != nil {
		return nil, err
	}
	riwayat, err := repo.MemberRoleHistory(ctx, idAnggota)
	if err != nil {
		return nil, err
	}
	// Peran aktif setelah perubahan — bentuk objek `peran` pada contoh #21.
	setelah, err := repo.MemberRoleState(ctx, koperasiID, idAnggota)
	if err != nil {
		return nil, err
	}
	// Pemanggil lolos requireActiveRole dengan `anggota.update`.
	detail.DapatMengubah = true

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	result := &models.PeranGantiResult{
		Berubah: true,
		Anggota: models.PeranGantiAnggota{
			IDAnggota:       idAnggota,
			Peran:           peranAktif(setelah),
			JabatanDiakhiri: diakhiri,
		},
		RiwayatPeran: riwayat,
	}
	result.BukuAnggotaDetail = *detail
	return result, nil
}

// peranAktif menyusun objek `peran` pada respons #21 dari status peran aktif.
// `nil` berarti anggota kini tanpa peran (pelepasan peran).
func peranAktif(state *repositories.MemberRoleState) *models.BukuAnggotaPeran {
	if state == nil || state.IDPeran == nil {
		return nil
	}
	return &models.BukuAnggotaPeran{
		IDPeran:        state.IDPeran,
		NamaPeran:      state.NamaPeran,
		PeriodeMulai:   derefString(state.PeriodeMulai),
		PeriodeSelesai: state.PeriodeSelesai,
		Status:         derefString(state.StatusPeran),
		NoSK:           state.NoSK,
		TanggalSK:      state.TanggalSK,
	}
}

func derefString(v *string) string {
	if v == nil {
		return ""
	}
	return *v
}
