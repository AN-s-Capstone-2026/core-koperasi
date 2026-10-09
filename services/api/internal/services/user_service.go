package services

import (
	"context"
	"errors"
	"time"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

var (
	ErrNIKTaken       = errors.New("NIK already taken")
	ErrIndividuExists = errors.New("user already has individu")
)

// UserService — logika bisnis untuk user.
type UserService struct {
	userRepo     *repositories.UserRepository
	individuRepo *repositories.IndividuRepository
}

func NewUserService(
	userRepo *repositories.UserRepository,
	individuRepo *repositories.IndividuRepository,
) *UserService {
	return &UserService{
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
}

// CreateIndividuForUser — bikin INDIVIDU baru & link ke USER.
//
// Alur:
//  1. Cek user sudah punya INDIVIDU belum
//  2. Cek NIK sudah dipakai orang lain belum
//  3. Insert INDIVIDU baru
//  4. Update USER.id_individu
func (s *UserService) CreateIndividuForUser(
	ctx context.Context,
	userID int,
	in CreateIndividuInput,
) (*models.Individu, error) {
	// 1. Cek user sudah punya INDIVIDU?
	u, err := s.userRepo.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	if u.IDIndividu != nil {
		return nil, ErrIndividuExists
	}

	// 2. Cek NIK duplikat
	exists, err := s.individuRepo.ExistsByNIK(ctx, in.NIK)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, ErrNIKTaken
	}

	// 3. Insert INDIVIDU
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
		StatusHidup:  "Hidup", // default
	}
	if err := s.individuRepo.Create(ctx, ind); err != nil {
		return nil, err
	}

	// 4. Link USER → INDIVIDU
	if err := s.userRepo.LinkIndividu(ctx, userID, ind.ID); err != nil {
		return nil, err
	}

	return ind, nil
}
