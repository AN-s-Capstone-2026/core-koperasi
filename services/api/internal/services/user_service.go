package services

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

var (
	ErrNIKTaken         = errors.New("NIK already taken")
	ErrIndividuExists   = errors.New("user already has individu")
	ErrIndividuNotFound = errors.New("individu not found")
)

// UserService — logika bisnis untuk user.
type UserService struct {
	pool         *pgxpool.Pool
	userRepo     *repositories.UserRepository
	individuRepo *repositories.IndividuRepository
	jabatanRepo  *repositories.JabatanRepository
	permSvc      *PermissionService
}

func NewUserService(
	pool *pgxpool.Pool,
	userRepo *repositories.UserRepository,
	individuRepo *repositories.IndividuRepository,
	jabatanRepo *repositories.JabatanRepository,
	permSvc *PermissionService,
) *UserService {
	return &UserService{
		pool:         pool,
		userRepo:     userRepo,
		individuRepo: individuRepo,
		jabatanRepo:  jabatanRepo,
		permSvc:      permSvc,
	}
}

// CreateIndividuInput — data untuk bikin INDIVIDU.
type CreateIndividuInput struct {
	NamaDepan    string
	NamaBelakang *string
	Kota         string
	Kecamatan    string
	Desa         string
	RTRW         string
	NIK          string
	TempatLahir  string
	TanggalLahir time.Time
	JenisKelamin string
	NoTelepon    []string
}

// CreateIndividuForUser — bikin INDIVIDU baru & link ke USER.
func (s *UserService) CreateIndividuForUser(
	ctx context.Context,
	userID int,
	in CreateIndividuInput,
) (*models.Individu, error) {
	// Cek dulu (di luar transaction, tidak apa-apa)
	u, err := s.userRepo.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	if u.IDIndividu != nil {
		return nil, ErrIndividuExists
	}

	exists, err := s.individuRepo.ExistsByNIK(ctx, in.NIK)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, ErrNIKTaken
	}

	// ===== MULAI TRANSACTION =====
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	userRepo := s.userRepo.WithTx(tx)
	individuRepo := s.individuRepo.WithTx(tx)

	// 1. Insert individu
	ind := &models.Individu{
		NamaDepan:    in.NamaDepan,
		NamaBelakang: in.NamaBelakang,
		Kota:         in.Kota,
		Kecamatan:    in.Kecamatan,
		Desa:         in.Desa,
		RTRW:         in.RTRW,
		NIK:          in.NIK,
		TempatLahir:  in.TempatLahir,
		TanggalLahir: in.TanggalLahir,
		JenisKelamin: in.JenisKelamin,
		StatusHidup:  "Hidup",
	}
	if err := individuRepo.Create(ctx, ind); err != nil {
		return nil, err
	}

	// 2. Link user → individu
	if err := userRepo.LinkIndividu(ctx, userID, ind.ID); err != nil {
		return nil, err
	}

	// 3. Simpan no telepon
	if len(in.NoTelepon) > 0 {
		if err := individuRepo.ReplaceTelepon(ctx, ind.ID, in.NoTelepon); err != nil {
			return nil, err
		}
	}

	// ===== COMMIT =====
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return ind, nil
}

// UpdateIndividuInput — field yang boleh diubah.
type UpdateIndividuInput struct {
	Kota      *string
	Kecamatan *string
	Desa      *string
	RTRW      *string
	NoTelepon []string
}

func (s *UserService) UpdateIndividu(
	ctx context.Context,
	userID int,
	in UpdateIndividuInput,
) (*models.Individu, error) {
	u, err := s.userRepo.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	if u.IDIndividu == nil {
		return nil, ErrIndividuNotFound
	}

	ind, err := s.individuRepo.FindByID(ctx, *u.IDIndividu)
	if err != nil {
		return nil, err
	}

	// ===== MULAI TRANSACTION =====
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	individuRepo := s.individuRepo.WithTx(tx)

	// 1. Update field alamat
	if in.Kota != nil {
		ind.Kota = *in.Kota
	}
	if in.Kecamatan != nil {
		ind.Kecamatan = *in.Kecamatan
	}
	if in.Desa != nil {
		ind.Desa = *in.Desa
	}
	if in.RTRW != nil {
		ind.RTRW = *in.RTRW
	}

	if err := individuRepo.Update(ctx, ind); err != nil {
		return nil, err
	}

	// 2. Update no telepon
	if in.NoTelepon != nil {
		if err := individuRepo.ReplaceTelepon(ctx, ind.ID, in.NoTelepon); err != nil {
			return nil, err
		}
	}

	// ===== COMMIT =====
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return ind, nil
}

// IndividuDetail — DTO untuk return data individu + telepon.
type IndividuDetail struct {
	ID           int      `json:"id_individu"`
	NamaDepan    string   `json:"nama_depan"`
	NamaBelakang *string  `json:"nama_belakang,omitempty"`
	NIK          string   `json:"nik"`
	Kota         string   `json:"kota"`
	Kecamatan    string   `json:"kecamatan"`
	Desa         string   `json:"desa"`
	RTRW         string   `json:"rt_rw"`
	NoTelepon    []string `json:"no_telepon"`
}

// GetIndividu — ambil data individu + no telepon.
func (s *UserService) GetIndividu(ctx context.Context, idIndividu int) (*IndividuDetail, error) {
	ind, err := s.individuRepo.FindByID(ctx, idIndividu)
	if err != nil {
		return nil, err
	}
	telepons, err := s.individuRepo.FindTelepon(ctx, idIndividu)
	if err != nil {
		return nil, err
	}
	return &IndividuDetail{
		ID:           ind.ID,
		NamaDepan:    ind.NamaDepan,
		NamaBelakang: ind.NamaBelakang,
		NIK:          ind.NIK,
		Kota:         ind.Kota,
		Kecamatan:    ind.Kecamatan,
		Desa:         ind.Desa,
		RTRW:         ind.RTRW,
		NoTelepon:    telepons,
	}, nil
}

// ============================================================
// MeDetail — response untuk GET /me & login
// ============================================================

type MeDetail struct {
	IDUser             int                            `json:"id_user"`
	Email              *string                        `json:"email"`
	Username           *string                        `json:"username"`
	Nama               *string                        `json:"nama"`
	Status             string                         `json:"status"`
	EmailTerverifikasi bool                           `json:"email_terverifikasi"`
	IsPengurus         bool                           `json:"is_pengurus"`
	IsPengawas         bool                           `json:"is_pengawas"`
	IsAnggota          bool                           `json:"is_anggota"`
	IsPengelola        bool                           `json:"is_pengelola"`
	IDAnggota          *int                           `json:"id_anggota"`
	IDKoperasi         *int                           `json:"id_koperasi"`
	Permissions        []string                       `json:"permissions"`
	Jabatan            []repositories.JabatanAktifDTO `json:"jabatan"`
	Individu           *IndividuMasked                `json:"individu,omitempty"`
}

func deriveUserRoles(affiliation repositories.UserAffiliationDTO, jabatan []repositories.JabatanAktifDTO) (isPengurus, isPengawas bool) {
	if !affiliation.IsAnggota {
		return false, false
	}

	for _, item := range jabatan {
		if strings.Contains(strings.ToLower(item.NamaJabatan), "pengawas") {
			isPengawas = true
		} else {
			isPengurus = true
		}
	}
	return isPengurus, isPengawas
}

type IndividuMasked struct {
	IDIndividu   int      `json:"id_individu"`
	NamaDepan    string   `json:"nama_depan"`
	NamaBelakang *string  `json:"nama_belakang"`
	NIK          string   `json:"nik"`
	TempatLahir  *string  `json:"tempat_lahir,omitempty"`
	TanggalLahir *string  `json:"tanggal_lahir,omitempty"`
	JenisKelamin *string  `json:"jenis_kelamin,omitempty"`
	Kota         *string  `json:"kota,omitempty"`
	Kecamatan    *string  `json:"kecamatan,omitempty"`
	Desa         *string  `json:"desa,omitempty"`
	RTRW         *string  `json:"rt_rw,omitempty"`
	NoTelepon    []string `json:"no_telepon"`
}

// GetMeDetail — compose data lengkap user untuk /me & login response.
func (s *UserService) GetMeDetail(ctx context.Context, userID int) (*MeDetail, error) {
	u, err := s.userRepo.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}

	detail := &MeDetail{
		IDUser:             u.ID,
		Email:              u.Email,
		Username:           u.Username,
		Status:             u.Status,
		EmailTerverifikasi: u.EmailTerverifikasi,
		Jabatan:            []repositories.JabatanAktifDTO{},
		Permissions:        []string{},
	}

	// Permissions (dari 4 jalur)
	if perms, err := s.permSvc.ListUserPermissions(ctx, userID); err == nil {
		detail.Permissions = perms
	}

	// Kalau user punya individu
	if u.IDIndividu != nil {
		affiliation, affiliationErr := s.userRepo.FindAffiliationByIndividu(ctx, *u.IDIndividu)
		if affiliationErr == nil {
			detail.IsAnggota = affiliation.IsAnggota
			detail.IsPengelola = affiliation.IsPengelola
			detail.IDAnggota = affiliation.IDAnggota
			detail.IDKoperasi = affiliation.IDKoperasi
		}

		ind, err := s.individuRepo.FindByID(ctx, *u.IDIndividu)
		if err == nil {
			// Nama lengkap
			nama := ind.NamaDepan
			if ind.NamaBelakang != nil && *ind.NamaBelakang != "" {
				nama = nama + " " + *ind.NamaBelakang
			}
			detail.Nama = &nama

			// Telepon (masked)
			telepons, _ := s.individuRepo.FindTelepon(ctx, *u.IDIndividu)
			maskedTelepons := make([]string, len(telepons))
			for i, p := range telepons {
				maskedTelepons[i] = maskPhone(p)
			}

			// Masked individu
			tglLahir := ""
			if !ind.TanggalLahir.IsZero() {
				tglLahir = ind.TanggalLahir.Format("2006-01-02")
			}
			jk := ind.JenisKelamin

			detail.Individu = &IndividuMasked{
				IDIndividu:   ind.ID,
				NamaDepan:    ind.NamaDepan,
				NamaBelakang: ind.NamaBelakang,
				NIK:          maskNIK(ind.NIK),
				TempatLahir:  strPtrIfNotEmpty(ind.TempatLahir),
				TanggalLahir: strPtrIfNotEmpty(tglLahir),
				JenisKelamin: strPtrIfNotEmpty(jk),
				Kota:         strPtrIfNotEmpty(ind.Kota),
				Kecamatan:    strPtrIfNotEmpty(ind.Kecamatan),
				Desa:         strPtrIfNotEmpty(ind.Desa),
				RTRW:         strPtrIfNotEmpty(ind.RTRW),
				NoTelepon:    maskedTelepons,
			}
		}

		// Jabatan aktif tetap dimuat meski data opsional individu kosong/gagal dibaca.
		if jabatan, err := s.jabatanRepo.ListActiveByIndividu(ctx, *u.IDIndividu); err == nil {
			detail.Jabatan = jabatan
			detail.IsPengurus, detail.IsPengawas = deriveUserRoles(affiliation, jabatan)
		}
	}

	return detail, nil
}

// ============================================================
// Private helpers (duplikasi dari handlers, karena beda package)
// ============================================================

func maskNIK(nik string) string {
	if len(nik) < 8 {
		return "***"
	}
	return nik[:4] + "********" + nik[len(nik)-4:]
}

func maskPhone(phone string) string {
	if len(phone) < 8 {
		return "***"
	}
	return phone[:6] + "****" + phone[len(phone)-4:]
}

func strPtrIfNotEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}
