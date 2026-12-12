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

const minAlasanPengunduranDiriLen = 10

type PengunduranDiriError struct {
	HTTPStatus int
	Code       string
	Message    string
}

func (e *PengunduranDiriError) Error() string {
	return e.Code + ": " + e.Message
}

func newPengunduranError(status int, code, message string) *PengunduranDiriError {
	return &PengunduranDiriError{HTTPStatus: status, Code: code, Message: message}
}

type PengunduranDiriService struct {
	pool      *pgxpool.Pool
	repo      *repositories.PengunduranDiriRepository
	keputusan *KeputusanService
	perm      *PermissionService
	auth      *AuthService
}

func NewPengunduranDiriService(
	pool *pgxpool.Pool,
	repo *repositories.PengunduranDiriRepository,
	keputusan *KeputusanService,
	perm *PermissionService,
	auth *AuthService,
) *PengunduranDiriService {
	return &PengunduranDiriService{
		pool:      pool,
		repo:      repo,
		keputusan: keputusan,
		perm:      perm,
		auth:      auth,
	}
}

func DefaultKetentuanPengunduranDiri() models.KetentuanPengunduranDiri {
	return models.KetentuanPengunduranDiri{
		IsMock:                       false,
		SumberKetentuan:              "AD/ART Koperasi Bab IV Pasal 12",
		CatatanMasaPemberitahuan:     "Pengajuan diproses pengurus setelah verifikasi dokumen dan catatan keuangan selesai.",
		CatatanPenyelesaianKewajiban: "Seluruh tunggakan simpanan wajib dan kewajiban lain wajib dilunasi sebelum penyusunan Berita Acara dan pencairan simpanan.",
		CatatanPencairanSimpanan:     "Simpanan pokok, simpanan wajib, simpanan sukarela, dan hak SHU yang belum diambil dicairkan berdasarkan Berita Acara Penyelesaian.",
		DokumenWajib: []models.SyaratDokumenPengunduranDiri{
			{
				Kode:           "surat_permohonan",
				Label:          "Surat Permohonan Pengunduran Diri",
				Deskripsi:      "Surat permohonan bertanda tangan anggota.",
				Wajib:          true,
				FormatDiterima: []string{"application/pdf", "image/jpeg", "image/png"},
				MaksUkuranByte: maxDokumenBytes,
			},
			{
				Kode:           "foto_ktp",
				Label:          "Foto / Scan KTP",
				Deskripsi:      "Identitas KTP anggota aktif untuk verifikasi kesesuaian data.",
				Wajib:          true,
				FormatDiterima: []string{"image/jpeg", "image/png", "application/pdf"},
				MaksUkuranByte: maxDokumenBytes,
			},
			{
				Kode:           "bukti_kepemilikan_simpanan",
				Label:          "Bukti Kepemilikan Simpanan / Buku Anggota",
				Deskripsi:      "Bukti kepemilikan simpanan atau buku anggota.",
				Wajib:          true,
				FormatDiterima: []string{"application/pdf", "image/jpeg", "image/png"},
				MaksUkuranByte: maxDokumenBytes,
			},
		},
	}
}

func (s *PengunduranDiriService) resolveKetentuan(ctx context.Context, idKoperasi int) (models.KetentuanPengunduranDiri, error) {
	ketentuan, err := s.repo.GetKetentuan(ctx, idKoperasi)
	if err == nil {
		return *ketentuan, nil
	}
	if errors.Is(err, repositories.ErrNotFound) {
		return DefaultKetentuanPengunduranDiri(), nil
	}
	return models.KetentuanPengunduranDiri{}, err
}

func (s *PengunduranDiriService) MeContext(ctx context.Context, userID int) (*models.KonteksPengunduranDiri, error) {
	if userID <= 0 {
		return nil, newPengunduranError(401, "UNAUTHORIZED", "user tidak terautentikasi")
	}

	member, err := s.repo.MemberByUser(ctx, userID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, newPengunduranError(403, "FORBIDDEN", "akun ini belum terdaftar sebagai anggota koperasi")
	}
	if err != nil {
		return nil, err
	}

	ketentuan, err := s.resolveKetentuan(ctx, member.IDKoperasi)
	if err != nil {
		return nil, err
	}

	today := jakartaTodayTime()
	ringkasan, err := s.repo.BuildRingkasanKeuangan(ctx, member.IDAnggota, today)
	if err != nil {
		return nil, err
	}

	var pengajuanTerkini *models.PengajuanPengunduranDiri
	rec, err := s.repo.FindLatestByAnggota(ctx, member.IDAnggota)
	if err != nil && !errors.Is(err, repositories.ErrNotFound) {
		return nil, err
	}
	if rec != nil {
		dto := toPengajuanModel(rec, ringkasan)
		pengajuanTerkini = &dto
	}

	return &models.KonteksPengunduranDiri{
		Ketentuan:         ketentuan,
		RingkasanKeuangan: *ringkasan,
		PengajuanTerkini:  pengajuanTerkini,
	}, nil
}

func (s *PengunduranDiriService) Submit(ctx context.Context, userID int, req models.SubmitPengunduranDiriRequest) (*models.PengajuanPengunduranDiri, error) {
	if userID <= 0 {
		return nil, newPengunduranError(401, "UNAUTHORIZED", "user tidak terautentikasi")
	}

	member, err := s.repo.MemberByUser(ctx, userID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, newPengunduranError(403, "FORBIDDEN", "hanya anggota aktif yang dapat mengajukan pengunduran diri")
	}
	if err != nil {
		return nil, err
	}
	if member.Status != "Aktif" {
		return nil, newPengunduranError(403, "FORBIDDEN", "hanya anggota dengan status Aktif yang dapat mengajukan pengunduran diri")
	}
	if req.IDAnggota != nil && *req.IDAnggota > 0 && *req.IDAnggota != member.IDAnggota {
		return nil, newPengunduranError(403, "FORBIDDEN", "id_anggota tidak sesuai dengan akun yang login")
	}

	ketentuan, err := s.resolveKetentuan(ctx, member.IDKoperasi)
	if err != nil {
		return nil, err
	}

	today := jakartaTodayTime()
	tanggalPengajuan, cleanDokumen, err := ValidateSubmitPengunduranDiri(req, ketentuan, today)
	if err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	repo := s.repo.WithTx(tx)
	lockedMember, err := repo.LockMember(ctx, member.IDAnggota)
	if err != nil {
		return nil, err
	}
	if lockedMember.Status != "Aktif" {
		return nil, newPengunduranError(403, "FORBIDDEN", "hanya anggota dengan status Aktif yang dapat mengajukan pengunduran diri")
	}

	hasActive, err := repo.HasActivePengajuan(ctx, lockedMember.IDAnggota)
	if err != nil {
		return nil, err
	}
	if hasActive {
		return nil, newPengunduranError(409, "ACTIVE_RESIGNATION_EXISTS", "masih terdapat pengajuan pengunduran diri yang sedang berjalan")
	}

	idPengajuan, err := repo.NextIDForDate(ctx, tanggalPengajuan)
	if err != nil {
		return nil, err
	}

	catatanAwal := "Notifikasi pengajuan telah dikirim ke Pengurus. Menunggu tinjauan Pengurus."
	rec := &repositories.PengunduranDiriRecord{
		IDPengajuan:         idPengajuan,
		IDKoperasi:          lockedMember.IDKoperasi,
		IDAnggota:           lockedMember.IDAnggota,
		NoAnggota:           lockedMember.NoAnggota,
		NamaAnggota:         lockedMember.NamaLengkap,
		TanggalPengajuan:    tanggalPengajuan,
		Alasan:              strings.TrimSpace(req.Alasan),
		Status:              "Diajukan",
		PernyataanDisetujui: true,
		Dokumen:             cleanDokumen,
		CatatanPengurus:     &catatanAwal,
		BeritaAcaraDibuat:   false,
	}

	if err := repo.Create(ctx, rec); err != nil {
		if repositories.IsUniqueViolation(err) {
			return nil, newPengunduranError(409, "ACTIVE_RESIGNATION_EXISTS", "masih terdapat pengajuan pengunduran diri yang sedang berjalan")
		}
		return nil, err
	}

	ringkasan, err := repo.BuildRingkasanKeuangan(ctx, lockedMember.IDAnggota, today)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	out := toPengajuanModel(rec, ringkasan)
	return &out, nil
}

func (s *PengunduranDiriService) Cancel(ctx context.Context, userID int, idPengajuan string) (*models.PengajuanPengunduranDiri, error) {
	if userID <= 0 {
		return nil, newPengunduranError(401, "UNAUTHORIZED", "user tidak terautentikasi")
	}
	idPengajuan = strings.TrimSpace(idPengajuan)
	if idPengajuan == "" {
		return nil, newPengunduranError(400, "VALIDATION_ERROR", "id pengajuan wajib diisi")
	}

	member, err := s.repo.MemberByUser(ctx, userID)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, newPengunduranError(403, "FORBIDDEN", "akses ditolak")
	}
	if err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	repo := s.repo.WithTx(tx)
	rec, err := repo.LockByID(ctx, idPengajuan)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, newPengunduranError(404, "NOT_FOUND", "pengajuan pengunduran diri tidak ditemukan")
	}
	if err != nil {
		return nil, err
	}
	if rec.IDAnggota != member.IDAnggota {
		return nil, newPengunduranError(403, "FORBIDDEN", "anda tidak berhak membatalkan pengajuan milik anggota lain")
	}
	if !CanCancelStatus(rec.Status) {
		return nil, newPengunduranError(409, "CANNOT_CANCEL", "pengajuan tidak dapat dibatalkan karena sudah ditinjau atau selesai diproses oleh Pengurus")
	}

	catatan := "Pengajuan pengunduran diri telah dibatalkan oleh anggota sebelum diproses Pengurus."
	rec.Status = "Dibatalkan"
	rec.CatatanPengurus = &catatan
	if err := repo.Update(ctx, rec); err != nil {
		return nil, err
	}

	ringkasan, err := repo.BuildRingkasanKeuangan(ctx, rec.IDAnggota, jakartaTodayTime())
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	out := toPengajuanModel(rec, ringkasan)
	return &out, nil
}

func (s *PengunduranDiriService) List(ctx context.Context, reviewerID int, statusFilter, queryFilter *string) ([]models.PengajuanPengunduranDiri, error) {
	if statusFilter != nil && strings.TrimSpace(*statusFilter) != "" {
		if !ValidPengunduranDiriStatus(strings.TrimSpace(*statusFilter)) {
			return nil, newPengunduranError(400, "VALIDATION_ERROR", "filter status pengunduran diri tidak valid")
		}
	}

	// Daftar pengurus ter-scope ke koperasi tempat reviewer berwenang;
	// sebelumnya memakai koperasi pertama di database sehingga lintas tenant.
	koperasiID, err := s.repo.KoperasiForReviewer(ctx, reviewerID)
	if errors.Is(err, repositories.ErrNotFound) {
		return []models.PengajuanPengunduranDiri{}, nil
	}
	if err != nil {
		return nil, err
	}

	records, err := s.repo.List(ctx, koperasiID, statusFilter, queryFilter)
	if err != nil {
		return nil, err
	}

	today := jakartaTodayTime()
	cache := make(map[int]*models.RingkasanKeuanganPengunduranDiri)
	out := make([]models.PengajuanPengunduranDiri, 0, len(records))
	for i := range records {
		rec := &records[i]
		ringkasan, ok := cache[rec.IDAnggota]
		if !ok {
			ringkasan, err = s.repo.BuildRingkasanKeuangan(ctx, rec.IDAnggota, today)
			if err != nil {
				return nil, err
			}
			cache[rec.IDAnggota] = ringkasan
		}
		out = append(out, toPengajuanModel(rec, ringkasan))
	}
	return out, nil
}

func (s *PengunduranDiriService) Review(ctx context.Context, reviewerID int, idPengajuan string) (*models.PengajuanPengunduranDiri, error) {
	idPengajuan = strings.TrimSpace(idPengajuan)
	if idPengajuan == "" {
		return nil, newPengunduranError(400, "VALIDATION_ERROR", "id pengajuan wajib diisi")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	repo := s.repo.WithTx(tx)
	rec, err := repo.LockByID(ctx, idPengajuan)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, newPengunduranError(404, "NOT_FOUND", "pengajuan pengunduran diri tidak ditemukan")
	}
	if err != nil {
		return nil, err
	}
	if !CanTransitionToDitinjau(rec.Status) {
		return nil, newPengunduranError(409, "INVALID_STATUS", "hanya pengajuan berstatus 'Diajukan' yang dapat mulai ditinjau")
	}

	catatan := "Pengurus sedang meninjau berkas permohonan dan memeriksa catatan keuangan anggota."
	rec.Status = "Ditinjau"
	rec.CatatanPengurus = &catatan
	rec.DiprosesOleh = &reviewerID

	if err := repo.Update(ctx, rec); err != nil {
		return nil, err
	}

	ringkasan, err := repo.BuildRingkasanKeuangan(ctx, rec.IDAnggota, jakartaTodayTime())
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	out := toPengajuanModel(rec, ringkasan)
	return &out, nil
}

func (s *PengunduranDiriService) NotifyObligation(ctx context.Context, reviewerID int, idPengajuan string, req models.KewajibanPengunduranDiriRequest) (*models.PengajuanPengunduranDiri, error) {
	idPengajuan = strings.TrimSpace(idPengajuan)
	if idPengajuan == "" {
		return nil, newPengunduranError(400, "VALIDATION_ERROR", "id pengajuan wajib diisi")
	}
	pesan := strings.TrimSpace(req.PesanPemberitahuan)
	if pesan == "" {
		return nil, newPengunduranError(400, "VALIDATION_ERROR", "pesan_pemberitahuan wajib diisi")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	repo := s.repo.WithTx(tx)
	rec, err := repo.LockByID(ctx, idPengajuan)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, newPengunduranError(404, "NOT_FOUND", "pengajuan pengunduran diri tidak ditemukan")
	}
	if err != nil {
		return nil, err
	}
	if !CanTransitionToMenungguPelunasan(rec.Status) {
		return nil, newPengunduranError(409, "INVALID_STATUS", "pemberitahuan kewajiban hanya dapat dikirim saat status 'Ditinjau' atau 'Menunggu_Pelunasan'")
	}

	catatan := "Pemberitahuan kewajiban beserta rincian tunggakan telah dikirim ke anggota."
	rec.Status = "Menunggu_Pelunasan"
	rec.PemberitahuanKewajiban = &pesan
	rec.CatatanPengurus = &catatan
	rec.DiprosesOleh = &reviewerID

	if err := repo.Update(ctx, rec); err != nil {
		return nil, err
	}

	ringkasan, err := repo.BuildRingkasanKeuangan(ctx, rec.IDAnggota, jakartaTodayTime())
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	out := toPengajuanModel(rec, ringkasan)
	return &out, nil
}

func (s *PengunduranDiriService) SettleObligation(ctx context.Context, reviewerID int, idPengajuan string) (*models.PengajuanPengunduranDiri, error) {
	idPengajuan = strings.TrimSpace(idPengajuan)
	if idPengajuan == "" {
		return nil, newPengunduranError(400, "VALIDATION_ERROR", "id pengajuan wajib diisi")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	repo := s.repo.WithTx(tx)
	rec, err := repo.LockByID(ctx, idPengajuan)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, newPengunduranError(404, "NOT_FOUND", "pengajuan pengunduran diri tidak ditemukan")
	}
	if err != nil {
		return nil, err
	}
	if !CanSettleObligation(rec.Status) {
		return nil, newPengunduranError(409, "INVALID_STATUS", "pelunasan kewajiban hanya dapat dicatat saat status 'Ditinjau' atau 'Menunggu_Pelunasan'")
	}

	today := jakartaTodayTime()
	if err := repo.SettleOutstandingSimpanan(ctx, rec.IDAnggota, reviewerID, rec.IDPengajuan, today); err != nil {
		return nil, err
	}

	catatan := "Pelunasan kewajiban telah dicatat oleh Pengurus (Flow 17). Pemeriksaan keuangan kini bersih."
	rec.Status = "Ditinjau"
	rec.PemberitahuanKewajiban = nil
	rec.CatatanPengurus = &catatan
	rec.DiprosesOleh = &reviewerID

	if err := repo.Update(ctx, rec); err != nil {
		return nil, err
	}

	ringkasan, err := repo.BuildRingkasanKeuangan(ctx, rec.IDAnggota, today)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	out := toPengajuanModel(rec, ringkasan)
	return &out, nil
}

func (s *PengunduranDiriService) EndPositions(ctx context.Context, reviewerID int, idPengajuan string) (*models.PengajuanPengunduranDiri, error) {
	idPengajuan = strings.TrimSpace(idPengajuan)
	if idPengajuan == "" {
		return nil, newPengunduranError(400, "VALIDATION_ERROR", "id pengajuan wajib diisi")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	repo := s.repo.WithTx(tx)
	rec, err := repo.LockByID(ctx, idPengajuan)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, newPengunduranError(404, "NOT_FOUND", "pengajuan pengunduran diri tidak ditemukan")
	}
	if err != nil {
		return nil, err
	}
	if rec.Status != "Ditinjau" && rec.Status != "Menunggu_Pelunasan" {
		return nil, newPengunduranError(409, "INVALID_STATUS", "jabatan aktif hanya dapat diakhiri saat pengajuan sedang ditinjau")
	}

	member, err := repo.MemberByID(ctx, rec.IDAnggota)
	if err != nil {
		return nil, err
	}

	ended, err := repo.EndAllActivePositions(ctx, rec.IDAnggota)
	if err != nil {
		return nil, err
	}

	var endedNames []string
	for _, pos := range ended {
		endedNames = append(endedNames, pos.NamaJabatan)
		if err := s.keputusan.RecordTx(ctx, tx, KeputusanInput{
			Entitas:    "jabatan_anggota",
			IDEntitas:  rec.IDAnggota,
			Jenis:      "copot",
			Dasar:      "pengurus",
			IDPengurus: &reviewerID,
			Status:     "sementara",
			Catatan:    fmt.Sprintf("pengakhiran jabatan %s (%d) terkait pengunduran diri %s", pos.NamaJabatan, pos.IDJabatan, rec.IDPengajuan),
		}); err != nil {
			return nil, err
		}
	}

	labelJabatan := "Pengurus"
	if len(endedNames) > 0 {
		labelJabatan = strings.Join(endedNames, ", ")
	}
	catatan := fmt.Sprintf("Jabatan aktif (%s) telah diakhiri (Flow 12). Siap menyusun Berita Acara Penyelesaian.", labelJabatan)
	rec.CatatanPengurus = &catatan
	rec.DiprosesOleh = &reviewerID

	if err := repo.Update(ctx, rec); err != nil {
		return nil, err
	}

	ringkasan, err := repo.BuildRingkasanKeuangan(ctx, rec.IDAnggota, jakartaTodayTime())
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	if member.IDUser != nil && s.perm != nil {
		_ = s.perm.InvalidateCache(ctx, *member.IDUser)
	}

	out := toPengajuanModel(rec, ringkasan)
	return &out, nil
}

func (s *PengunduranDiriService) CreateSettlement(ctx context.Context, reviewerID int, idPengajuan string, req models.BeritaAcaraPengunduranDiriRequest) (*models.PengajuanPengunduranDiri, error) {
	idPengajuan = strings.TrimSpace(idPengajuan)
	if idPengajuan == "" {
		return nil, newPengunduranError(400, "VALIDATION_ERROR", "id pengajuan wajib diisi")
	}

	noBA := strings.TrimSpace(req.NoBeritaAcara)
	if noBA == "" {
		return nil, newPengunduranError(400, "VALIDATION_ERROR", "no_berita_acara wajib diisi")
	}
	if req.SHUBelumDiambil < 0 {
		return nil, newPengunduranError(400, "VALIDATION_ERROR", "shu_belum_diambil tidak boleh negatif")
	}

	today := jakartaTodayTime()
	tglPenyelesaian := today.Format("2006-01-02")
	if strings.TrimSpace(req.TanggalPenyelesaian) != "" {
		parsed, err := parseStrictDate(req.TanggalPenyelesaian)
		if err != nil {
			return nil, newPengunduranError(400, "VALIDATION_ERROR", "tanggal_penyelesaian harus berformat YYYY-MM-DD")
		}
		tglPenyelesaian = parsed.Format("2006-01-02")
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	repo := s.repo.WithTx(tx)
	rec, err := repo.LockByID(ctx, idPengajuan)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, newPengunduranError(404, "NOT_FOUND", "pengajuan pengunduran diri tidak ditemukan")
	}
	if err != nil {
		return nil, err
	}
	if rec.Status != "Ditinjau" {
		return nil, newPengunduranError(409, "INVALID_STATUS", "Berita Acara hanya dapat dibuat saat pengajuan berstatus 'Ditinjau'")
	}

	ringkasan, err := repo.BuildRingkasanKeuangan(ctx, rec.IDAnggota, today)
	if err != nil {
		return nil, err
	}
	if penghambat := EvaluateFlow26Prerequisites(ringkasan, false, false); len(penghambat) > 0 {
		return nil, newPengunduranError(409, "PREREQUISITE_NOT_MET", strings.Join(penghambat, " "))
	}

	settlement := CalculateSettlementFromRingkasan(ringkasan, req.SHUBelumDiambil, noBA, tglPenyelesaian)
	shuCopy := settlement.SHUBelumDiambil
	ringkasan.SHUBelumDiambil = &shuCopy

	catatan := fmt.Sprintf("Berita Acara / Lembar Penyelesaian (%s) telah disusun. Siap untuk keputusan persetujuan dan pencairan simpanan.", noBA)
	rec.BeritaAcaraDibuat = true
	rec.Penyelesaian = &settlement
	rec.CatatanPengurus = &catatan
	rec.DiprosesOleh = &reviewerID

	if err := repo.Update(ctx, rec); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	out := toPengajuanModel(rec, ringkasan)
	return &out, nil
}

func (s *PengunduranDiriService) Approve(ctx context.Context, reviewerID int, idPengajuan string, req models.SetujuiPengunduranDiriRequest) (*models.PengajuanPengunduranDiri, error) {
	idPengajuan = strings.TrimSpace(idPengajuan)
	if idPengajuan == "" {
		return nil, newPengunduranError(400, "VALIDATION_ERROR", "id pengajuan wajib diisi")
	}

	today := jakartaTodayTime()
	tanggalKeluar, err := ValidateApprovePengunduranDiri(req, today)
	if err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	repo := s.repo.WithTx(tx)
	rec, err := repo.LockByID(ctx, idPengajuan)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, newPengunduranError(404, "NOT_FOUND", "pengajuan pengunduran diri tidak ditemukan")
	}
	if err != nil {
		return nil, err
	}
	if rec.Status != "Ditinjau" {
		return nil, newPengunduranError(409, "INVALID_STATUS", "hanya pengajuan berstatus 'Ditinjau' yang dapat disetujui")
	}

	member, err := repo.LockMember(ctx, rec.IDAnggota)
	if err != nil {
		return nil, err
	}
	if member.Status == "Keluar" {
		return nil, newPengunduranError(409, "INVALID_STATUS", "keanggotaan sudah berstatus Keluar")
	}
	if tanggalKeluar.Before(dateOnlyUTC(member.TanggalMasuk)) {
		return nil, newPengunduranError(400, "VALIDATION_ERROR", "tanggal_keluar_resmi tidak boleh sebelum tanggal masuk anggota")
	}

	ringkasan, err := repo.BuildRingkasanKeuangan(ctx, rec.IDAnggota, today)
	if err != nil {
		return nil, err
	}
	if penghambat := EvaluateFlow26Prerequisites(ringkasan, rec.BeritaAcaraDibuat && rec.Penyelesaian != nil, true); len(penghambat) > 0 {
		return nil, newPengunduranError(409, "PREREQUISITE_NOT_MET", strings.Join(penghambat, " "))
	}

	settlement := *rec.Penyelesaian
	shuCopy := settlement.SHUBelumDiambil
	ringkasan.SHUBelumDiambil = &shuCopy

	tglKeluarStr := tanggalKeluar.Format("2006-01-02")
	noBukti := ""
	if req.NoBuktiPencairan != nil {
		noBukti = strings.TrimSpace(*req.NoBuktiPencairan)
	}
	if noBukti == "" {
		noBukti = fmt.Sprintf("KW-CAIR/%s/%04d", tanggalKeluar.Format("20060102"), rec.IDAnggota)
	}
	metode := strings.TrimSpace(req.MetodePencairan)
	namaFileBukti := strings.TrimSpace(req.NamaFileBuktiPencairan)
	catatanBuku := "Dana keluar dicatat di Buku Koperasi (Flow 22), status anggota diperbarui menjadi Keluar pada Buku Daftar Anggota (riwayat tersimpan), peran Anggota dilepas (peran Pengelola dipertahankan bila ada), keputusan & audit log tercatat."

	settlement.MetodePencairan = &metode
	settlement.NoBuktiPencairan = &noBukti
	settlement.NamaFileBuktiPencairan = &namaFileBukti
	settlement.TanggalKeluarResmi = &tglKeluarStr
	settlement.CatatanBukuKoperasi = &catatanBuku

	catatan := fmt.Sprintf("Pengunduran diri disetujui. Simpanan dicairkan melalui %s (%s). Status anggota resmi Keluar per %s.", metode, noBukti, tglKeluarStr)
	if req.CatatanPengurus != nil && strings.TrimSpace(*req.CatatanPengurus) != "" {
		catatan = strings.TrimSpace(*req.CatatanPengurus)
	}

	rec.Status = "Disetujui"
	rec.Penyelesaian = &settlement
	rec.CatatanPengurus = &catatan
	rec.DiprosesOleh = &reviewerID

	if err := repo.Update(ctx, rec); err != nil {
		return nil, err
	}
	if err := repo.MarkAnggotaKeluar(ctx, rec.IDAnggota, tanggalKeluar); err != nil {
		return nil, err
	}
	if err := s.keputusan.RecordTx(ctx, tx, KeputusanInput{
		Entitas:    "anggota",
		IDEntitas:  rec.IDAnggota,
		Jenis:      "berhenti",
		Dasar:      "pengurus",
		IDPengurus: &reviewerID,
		Status:     "sementara",
		Catatan:    fmt.Sprintf("pengunduran diri %s disetujui (%s)", rec.IDPengajuan, noBukti),
	}); err != nil {
		return nil, err
	}

	hasActivePengelola, err := repo.HasActivePengelola(ctx, member.IDIndividu)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	if member.IDUser != nil {
		if s.perm != nil {
			_ = s.perm.InvalidateCache(ctx, *member.IDUser)
		}
		// Pertahankan sesi aktif apabila yang bersangkutan masih menjabat Pengelola aktif.
		if !hasActivePengelola && s.auth != nil {
			_ = s.auth.RevokeAllUserTokens(ctx, *member.IDUser)
		}
	}

	out := toPengajuanModel(rec, ringkasan)
	return &out, nil
}

func (s *PengunduranDiriService) Reject(ctx context.Context, reviewerID int, idPengajuan string, req models.TolakPengunduranDiriRequest) (*models.PengajuanPengunduranDiri, error) {
	idPengajuan = strings.TrimSpace(idPengajuan)
	if idPengajuan == "" {
		return nil, newPengunduranError(400, "VALIDATION_ERROR", "id pengajuan wajib diisi")
	}
	alasanPenolakan, err := ValidateRejectPengunduranDiri(req)
	if err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	repo := s.repo.WithTx(tx)
	rec, err := repo.LockByID(ctx, idPengajuan)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, newPengunduranError(404, "NOT_FOUND", "pengajuan pengunduran diri tidak ditemukan")
	}
	if err != nil {
		return nil, err
	}
	if !CanRejectStatus(rec.Status) {
		return nil, newPengunduranError(409, "INVALID_STATUS", "pengajuan yang sudah selesai atau dibatalkan tidak dapat ditolak")
	}

	catatan := "Pengajuan pengunduran diri ditolak oleh Pengurus. Notifikasi beserta alasan penolakan telah dikirim ke anggota."
	rec.Status = "Ditolak"
	rec.AlasanPenolakan = &alasanPenolakan
	rec.CatatanPengurus = &catatan
	rec.DiprosesOleh = &reviewerID

	if err := repo.Update(ctx, rec); err != nil {
		return nil, err
	}

	ringkasan, err := repo.BuildRingkasanKeuangan(ctx, rec.IDAnggota, jakartaTodayTime())
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	out := toPengajuanModel(rec, ringkasan)
	return &out, nil
}

func ValidateSubmitPengunduranDiri(
	req models.SubmitPengunduranDiriRequest,
	ketentuan models.KetentuanPengunduranDiri,
	today time.Time,
) (time.Time, []models.BerkasPengunduranDiri, error) {
	alasan := strings.TrimSpace(req.Alasan)
	if alasan == "" {
		return time.Time{}, nil, newPengunduranError(400, "VALIDATION_ERROR", "alasan pengunduran diri wajib diisi")
	}
	if len([]rune(alasan)) < minAlasanPengunduranDiriLen {
		return time.Time{}, nil, newPengunduranError(400, "VALIDATION_ERROR", fmt.Sprintf("alasan pengunduran diri minimal %d karakter", minAlasanPengunduranDiriLen))
	}
	if !req.PernyataanDisetujui {
		return time.Time{}, nil, newPengunduranError(400, "VALIDATION_ERROR", "pernyataan_disetujui wajib dicentang")
	}

	tanggalPengajuan := today
	if strings.TrimSpace(req.TanggalPengajuan) != "" {
		parsed, err := parseStrictDate(req.TanggalPengajuan)
		if err != nil {
			return time.Time{}, nil, newPengunduranError(400, "VALIDATION_ERROR", "tanggal_pengajuan harus berformat YYYY-MM-DD")
		}
		if parsed.After(today) {
			return time.Time{}, nil, newPengunduranError(400, "VALIDATION_ERROR", "tanggal_pengajuan tidak boleh melebihi hari ini")
		}
		tanggalPengajuan = parsed
	}

	byKode := make(map[string]models.BerkasPengunduranDiri, len(req.Dokumen))
	for _, doc := range req.Dokumen {
		kode := strings.TrimSpace(doc.KodeDokumen)
		if kode == "" {
			continue
		}
		byKode[kode] = doc
	}

	syaratByKode := make(map[string]models.SyaratDokumenPengunduranDiri, len(ketentuan.DokumenWajib))
	for _, syarat := range ketentuan.DokumenWajib {
		syaratByKode[syarat.Kode] = syarat
		berkas, ok := byKode[syarat.Kode]
		if !ok {
			if syarat.Wajib {
				return time.Time{}, nil, newPengunduranError(400, "VALIDATION_ERROR", fmt.Sprintf("dokumen wajib '%s' belum diunggah", syarat.Label))
			}
			continue
		}
		if err := validateBerkasAgainstSyarat(berkas, syarat); err != nil {
			return time.Time{}, nil, err
		}
	}

	cleaned := make([]models.BerkasPengunduranDiri, 0, len(req.Dokumen))
	for _, doc := range req.Dokumen {
		kode := strings.TrimSpace(doc.KodeDokumen)
		if kode == "" {
			return time.Time{}, nil, newPengunduranError(400, "VALIDATION_ERROR", "kode_dokumen pada dokumen tidak boleh kosong")
		}
		if syarat, known := syaratByKode[kode]; known {
			if strings.TrimSpace(doc.NamaSyarat) == "" {
				doc.NamaSyarat = syarat.Label
			}
		} else {
			if strings.TrimSpace(doc.NamaFile) == "" || doc.UkuranByte <= 0 || strings.TrimSpace(doc.MIMEType) == "" {
				return time.Time{}, nil, newPengunduranError(400, "VALIDATION_ERROR", "metadata dokumen tidak lengkap")
			}
		}
		if strings.TrimSpace(doc.DiunggahPada) == "" {
			doc.DiunggahPada = time.Now().UTC().Format(time.RFC3339)
		}
		cleaned = append(cleaned, doc)
	}

	return tanggalPengajuan, cleaned, nil
}

func validateBerkasAgainstSyarat(berkas models.BerkasPengunduranDiri, syarat models.SyaratDokumenPengunduranDiri) error {
	if strings.TrimSpace(berkas.NamaFile) == "" {
		return newPengunduranError(400, "VALIDATION_ERROR", fmt.Sprintf("nama file untuk '%s' wajib diisi", syarat.Label))
	}
	if berkas.UkuranByte <= 0 {
		return newPengunduranError(400, "VALIDATION_ERROR", fmt.Sprintf("berkas '%s' kosong atau tidak valid", syarat.Label))
	}
	if syarat.MaksUkuranByte > 0 && berkas.UkuranByte > syarat.MaksUkuranByte {
		return newPengunduranError(400, "VALIDATION_ERROR", fmt.Sprintf("ukuran berkas '%s' melebihi batas maksimal %d byte", syarat.Label, syarat.MaksUkuranByte))
	}
	if len(syarat.FormatDiterima) > 0 && !containsString(syarat.FormatDiterima, strings.TrimSpace(berkas.MIMEType)) {
		return newPengunduranError(400, "VALIDATION_ERROR", fmt.Sprintf("format berkas '%s' tidak didukung", syarat.Label))
	}
	return nil
}

func ValidateApprovePengunduranDiri(req models.SetujuiPengunduranDiriRequest, today time.Time) (time.Time, error) {
	metode := strings.TrimSpace(req.MetodePencairan)
	if metode != "Tunai" && metode != "Transfer" {
		return time.Time{}, newPengunduranError(400, "VALIDATION_ERROR", "metode_pencairan harus 'Tunai' atau 'Transfer'")
	}
	if strings.TrimSpace(req.NamaFileBuktiPencairan) == "" {
		return time.Time{}, newPengunduranError(400, "VALIDATION_ERROR", "nama_file_bukti_pencairan wajib diisi sebelum menyetujui")
	}
	tanggalKeluar := today
	if req.TanggalKeluarResmi != nil && strings.TrimSpace(*req.TanggalKeluarResmi) != "" {
		parsed, err := parseStrictDate(*req.TanggalKeluarResmi)
		if err != nil {
			return time.Time{}, newPengunduranError(400, "VALIDATION_ERROR", "tanggal_keluar_resmi harus berformat YYYY-MM-DD")
		}
		if parsed.After(today) {
			return time.Time{}, newPengunduranError(400, "VALIDATION_ERROR", "tanggal_keluar_resmi tidak boleh melebihi hari ini")
		}
		tanggalKeluar = parsed
	}
	return tanggalKeluar, nil
}

func ValidateRejectPengunduranDiri(req models.TolakPengunduranDiriRequest) (string, error) {
	alasan := strings.TrimSpace(req.AlasanPenolakan)
	if alasan == "" {
		return "", newPengunduranError(400, "VALIDATION_ERROR", "alasan_penolakan wajib diisi")
	}
	if len([]rune(alasan)) < minAlasanPengunduranDiriLen {
		return "", newPengunduranError(400, "VALIDATION_ERROR", fmt.Sprintf("alasan_penolakan minimal %d karakter", minAlasanPengunduranDiriLen))
	}
	return alasan, nil
}

func EvaluateFlow26Prerequisites(ringkasan *models.RingkasanKeuanganPengunduranDiri, beritaAcaraDibuat, requireBeritaAcara bool) []string {
	var penghambat []string
	if ringkasan == nil {
		return []string{"Ringkasan keuangan anggota belum tersedia."}
	}
	if ringkasan.TotalSeluruhKewajiban > 0 {
		penghambat = append(penghambat, "Masih terdapat tunggakan simpanan wajib atau kewajiban lain yang belum lunas.")
	}
	if len(ringkasan.JabatanAktif) > 0 {
		penghambat = append(penghambat, fmt.Sprintf("Anggota masih memegang jabatan aktif (%s) yang harus diakhiri terlebih dahulu (Flow 12).", strings.Join(ringkasan.JabatanAktif, ", ")))
	}
	if requireBeritaAcara && !beritaAcaraDibuat {
		penghambat = append(penghambat, "Berita Acara / Lembar Penyelesaian (settlement) wajib dibuat terlebih dahulu sebelum menyetujui.")
	}
	return penghambat
}

func CalculateSettlementFromRingkasan(
	ringkasan *models.RingkasanKeuanganPengunduranDiri,
	shuBelumDiambil int64,
	noBeritaAcara, tanggalPenyelesaian string,
) models.InfoPenyelesaianPengunduranDiri {
	pokok := maxInt64(0, ringkasan.SimpananPokokTerbayar)
	wajib := maxInt64(0, ringkasan.SimpananWajibTerbayar)
	sukarela := maxInt64(0, ringkasan.SaldoSimpananSukarela)
	shu := maxInt64(0, shuBelumDiambil)
	totalHak := pokok + wajib + sukarela + shu
	potongan := maxInt64(0, ringkasan.TotalSeluruhKewajiban)
	bersih := maxInt64(0, totalHak-potongan)
	noBA := strings.TrimSpace(noBeritaAcara)
	tgl := strings.TrimSpace(tanggalPenyelesaian)

	return models.InfoPenyelesaianPengunduranDiri{
		NoBeritaAcara:          &noBA,
		TanggalPenyelesaian:    &tgl,
		SimpananPokok:          pokok,
		SimpananWajib:          wajib,
		SimpananSukarela:       sukarela,
		SHUBelumDiambil:        shu,
		TotalHakSimpanan:       totalHak,
		TotalPotonganKewajiban: potongan,
		NominalPencairanBersih: bersih,
	}
}

func ValidPengunduranDiriStatus(status string) bool {
	switch status {
	case "Diajukan", "Ditinjau", "Menunggu_Pelunasan", "Disetujui", "Ditolak", "Dibatalkan":
		return true
	default:
		return false
	}
}

func CanCancelStatus(status string) bool {
	return status == "Diajukan"
}

func CanTransitionToDitinjau(status string) bool {
	return status == "Diajukan"
}

func CanTransitionToMenungguPelunasan(status string) bool {
	return status == "Ditinjau" || status == "Menunggu_Pelunasan"
}

func CanSettleObligation(status string) bool {
	return status == "Ditinjau" || status == "Menunggu_Pelunasan"
}

func CanRejectStatus(status string) bool {
	return status == "Diajukan" || status == "Ditinjau" || status == "Menunggu_Pelunasan"
}

func toPengajuanModel(rec *repositories.PengunduranDiriRecord, ringkasan *models.RingkasanKeuanganPengunduranDiri) models.PengajuanPengunduranDiri {
	dokumen := rec.Dokumen
	if dokumen == nil {
		dokumen = []models.BerkasPengunduranDiri{}
	}
	var ringkasanCopy *models.RingkasanKeuanganPengunduranDiri
	if ringkasan != nil {
		copied := *ringkasan
		if rec.Penyelesaian != nil && copied.SHUBelumDiambil == nil {
			shu := rec.Penyelesaian.SHUBelumDiambil
			copied.SHUBelumDiambil = &shu
		}
		ringkasanCopy = &copied
	}
	return models.PengajuanPengunduranDiri{
		IDPengajuan:            rec.IDPengajuan,
		IDAnggota:              rec.IDAnggota,
		NoAnggota:              rec.NoAnggota,
		NamaAnggota:            rec.NamaAnggota,
		TanggalPengajuan:       rec.TanggalPengajuan.Format("2006-01-02"),
		Alasan:                 rec.Alasan,
		Status:                 rec.Status,
		PernyataanDisetujui:    rec.PernyataanDisetujui,
		Dokumen:                dokumen,
		RingkasanKeuangan:      ringkasanCopy,
		CatatanPengurus:        rec.CatatanPengurus,
		AlasanPenolakan:        rec.AlasanPenolakan,
		PemberitahuanKewajiban: rec.PemberitahuanKewajiban,
		BeritaAcaraDibuat:      rec.BeritaAcaraDibuat,
		Penyelesaian:           rec.Penyelesaian,
		DiperbaruiPada:         rec.UpdatedAt.UTC().Format(time.RFC3339),
		IsMock:                 false,
	}
}

func jakartaTodayTime() time.Time {
	loc, err := time.LoadLocation("Asia/Jakarta")
	if err != nil {
		loc = time.FixedZone("WIB", 7*3600)
	}
	now := time.Now().In(loc)
	return time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
}

func parseStrictDate(value string) (time.Time, error) {
	trimmed := strings.TrimSpace(value)
	parsed, err := time.Parse("2006-01-02", trimmed)
	if err != nil || parsed.Format("2006-01-02") != trimmed {
		return time.Time{}, errors.New("invalid date")
	}
	return parsed, nil
}

func dateOnlyUTC(t time.Time) time.Time {
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
}

func containsString(items []string, target string) bool {
	for _, item := range items {
		if item == target {
			return true
		}
	}
	return false
}

func maxInt64(a, b int64) int64 {
	if a > b {
		return a
	}
	return b
}
