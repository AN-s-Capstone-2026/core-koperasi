package services

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

var (
	ErrNIKTaken       = errors.New("NIK already taken")
	ErrIndividuExists = errors.New("user already has individu")
	ErrIndividuNotFound = errors.New("individu not found")
)

// UserService — logika bisnis untuk user.
type UserService struct {
	pool         *pgxpool.Pool
	userRepo     *repositories.UserRepository
	individuRepo *repositories.IndividuRepository
}

func NewUserService(
	pool *pgxpool.Pool,
	userRepo *repositories.UserRepository,
	individuRepo *repositories.IndividuRepository,
) *UserService {
	return &UserService{
		pool:         pool,
		userRepo:     userRepo,
		individuRepo: individuRepo,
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
	NoTelepon []string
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
