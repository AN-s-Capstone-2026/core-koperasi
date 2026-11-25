package repositories

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

// UserRepository — akses data tabel `users`.
type UserRepository struct {
	db Querier
}

// UserAffiliationDTO merangkum afiliasi aktif yang menentukan role dashboard.
// ID anggota berasal dari keanggotaan aktif; koperasi memakai keanggotaan
// terlebih dahulu lalu penugasan pengelola aktif sebagai fallback.
type UserAffiliationDTO struct {
	IsAnggota   bool
	IsPengelola bool
	IDAnggota   *int
	IDKoperasi  *int
}

// NewUserRepository — constructor.
func NewUserRepository(db *pgxpool.Pool) *UserRepository {
	return &UserRepository{db: db}
}

// WithTx — return repository baru yang terikat ke transaction.
func (r *UserRepository) WithTx(tx pgx.Tx) *UserRepository {
	return &UserRepository{db: tx}
}

// FindAffiliationByIndividu membaca status anggota dan pengelola aktif tanpa
// bergantung pada endpoint mock frontend.
func (r *UserRepository) FindAffiliationByIndividu(ctx context.Context, idIndividu int) (UserAffiliationDTO, error) {
	q := `
	SELECT
		EXISTS(SELECT 1 FROM anggota WHERE id_individu = $1 AND status_keanggotaan = 'Aktif'),
		EXISTS(SELECT 1 FROM pengelola WHERE id_individu = $1 AND status = 'Aktif'),
		(SELECT id_anggota FROM anggota
		 WHERE id_individu = $1 AND status_keanggotaan = 'Aktif'
		 ORDER BY id_anggota LIMIT 1),
		COALESCE(
			(SELECT id_koperasi FROM anggota
			 WHERE id_individu = $1 AND status_keanggotaan = 'Aktif'
			 ORDER BY id_anggota LIMIT 1),
			(SELECT id_koperasi FROM pengelola
			 WHERE id_individu = $1 AND status = 'Aktif'
			 ORDER BY id_karyawan LIMIT 1)
		)`

	var affiliation UserAffiliationDTO
	err := r.db.QueryRow(ctx, q, idIndividu).Scan(
		&affiliation.IsAnggota,
		&affiliation.IsPengelola,
		&affiliation.IDAnggota,
		&affiliation.IDKoperasi,
	)
	return affiliation, err
}

// userCols — daftar kolom yang di-SELECT. Dipakai berulang biar konsisten.
const userCols = `id_user, id_individu, username, email, password,
	email_terverifikasi, status, created_at, updated_at`

// scanUser — helper untuk baca satu baris jadi struct User.
// Kenapa dipisah? Biar tidak duplikat kode Scan di setiap fungsi.
func scanUser(row pgx.Row) (*models.User, error) {
	var u models.User
	err := row.Scan(
		&u.ID, &u.IDIndividu, &u.Username, &u.Email, &u.Password,
		&u.EmailTerverifikasi, &u.Status, &u.CreatedAt, &u.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &u, nil
}

// Create — insert user baru. Set ID, CreatedAt, UpdatedAt di struct.
func (r *UserRepository) Create(ctx context.Context, u *models.User) error {
	q := `INSERT INTO users (id_individu, username, email, password, email_terverifikasi, status)
	      VALUES ($1, $2, $3, $4, $5, $6)
	      RETURNING id_user, created_at, updated_at`

	return r.db.QueryRow(ctx, q,
		u.IDIndividu, u.Username, u.Email, u.Password,
		u.EmailTerverifikasi, u.Status,
	).Scan(&u.ID, &u.CreatedAt, &u.UpdatedAt)
}

// FindByID — cari user by primary key.
func (r *UserRepository) FindByID(ctx context.Context, id int) (*models.User, error) {
	q := `SELECT ` + userCols + ` FROM users WHERE id_user = $1`
	return scanUser(r.db.QueryRow(ctx, q, id))
}

// FindByIdentity — cari user by email ATAU username.
// Dipakai saat login — user boleh masuk pakai email atau username.
func (r *UserRepository) FindByIdentity(ctx context.Context, identity string) (*models.User, error) {
	q := `SELECT ` + userCols + ` FROM users WHERE email = $1 OR username = $1 LIMIT 1`
	return scanUser(r.db.QueryRow(ctx, q, identity))
}

// ExistsByEmail — cek apakah email sudah dipakai user lain.
func (r *UserRepository) ExistsByEmail(ctx context.Context, email string) (bool, error) {
	var exists bool
	err := r.db.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM users WHERE email = $1)`, email,
	).Scan(&exists)
	return exists, err
}

// MarkEmailVerified — tandai email sudah terverifikasi + aktifkan user.
func (r *UserRepository) MarkEmailVerified(ctx context.Context, id int) error {
	_, err := r.db.Exec(ctx,
		`UPDATE users
		 SET email_terverifikasi = TRUE, status = 'Aktif', updated_at = NOW()
		 WHERE id_user = $1`, id)
	return err
}

// UpdatePassword — ganti hash password user.
func (r *UserRepository) UpdatePassword(ctx context.Context, id int, hash string) error {
	_, err := r.db.Exec(ctx,
		`UPDATE users SET password = $1, updated_at = NOW() WHERE id_user = $2`,
		hash, id)
	return err
}

// LinkIndividu — hubungkan user ke individu (setelah isi profil).
func (r *UserRepository) LinkIndividu(ctx context.Context, idUser, idIndividu int) error {
	_, err := r.db.Exec(ctx,
		`UPDATE users SET id_individu = $1, updated_at = NOW() WHERE id_user = $2`,
		idIndividu, idUser)
	return err
}
