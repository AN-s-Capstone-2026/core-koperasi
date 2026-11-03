package repositories

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type AdminUserRepository struct {
	db Querier
}

func NewAdminUserRepository(db *pgxpool.Pool) *AdminUserRepository {
	return &AdminUserRepository{db: db}
}

type UserListDTO struct {
	IDUser             int     `json:"id_user"`
	Email              *string `json:"email"`
	Username           *string `json:"username"`
	NamaLengkap        *string `json:"nama_lengkap"`
	Status             string  `json:"status"`
	EmailTerverifikasi bool    `json:"email_terverifikasi"`
	CreatedAt          string  `json:"created_at"`
}

type UserDetailDTO struct {
	IDUser             int      `json:"id_user"`
	Email              *string  `json:"email"`
	Username           *string  `json:"username"`
	NamaLengkap        *string  `json:"nama_lengkap"`
	Status             string   `json:"status"`
	EmailTerverifikasi bool     `json:"email_terverifikasi"`
	IDIndividu         *int     `json:"id_individu"`
	NIK                *string  `json:"nik"`
	Kota               *string  `json:"kota"`
	NoTelepon          []string `json:"no_telepon"`
	Jabatan            []string `json:"jabatan"`
	CreatedAt          string   `json:"created_at"`
	UpdatedAt          string   `json:"updated_at"`
}

type ListUsersFilter struct {
	Status string // optional
	Search string // optional (email/username/nama)
	Page   int
	Limit  int
}

// List — list user dengan filter & pagination.
func (r *AdminUserRepository) List(ctx context.Context, f ListUsersFilter) ([]UserListDTO, int, error) {
	where := " WHERE 1=1 "
	args := []any{}
	idx := 1

	if f.Status != "" {
		where += " AND u.status = $"
		where += itoa(idx)
		where += " "
		args = append(args, f.Status)
		idx++
	}

	if f.Search != "" {
		where += " AND (LOWER(u.email) LIKE LOWER($" + itoa(idx) + ") OR LOWER(u.username) LIKE LOWER($" + itoa(idx) + ") OR LOWER(i.nama_depan) LIKE LOWER($" + itoa(idx) + ")) "
		args = append(args, "%"+f.Search+"%")
		idx++
	}

	// Count
	countQ := `SELECT COUNT(*) FROM users u LEFT JOIN individu i ON i.id_individu = u.id_individu` + where
	var total int
	if err := r.db.QueryRow(ctx, countQ, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	// Data
	dataQ := `
	SELECT u.id_user, u.email, u.username,
	       CASE WHEN i.id_individu IS NOT NULL
	            THEN TRIM(CONCAT(i.nama_depan, ' ', COALESCE(i.nama_belakang, '')))
	            ELSE NULL END AS nama_lengkap,
	       u.status, u.email_terverifikasi,
	       TO_CHAR(u.created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
	FROM users u
	LEFT JOIN individu i ON i.id_individu = u.id_individu
	` + where + `
	ORDER BY u.id_user DESC
	LIMIT $` + itoa(idx) + ` OFFSET $` + itoa(idx+1)

	args = append(args, f.Limit, (f.Page-1)*f.Limit)

	rows, err := r.db.Query(ctx, dataQ, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	result := []UserListDTO{}
	for rows.Next() {
		var u UserListDTO
		if err := rows.Scan(&u.IDUser, &u.Email, &u.Username, &u.NamaLengkap,
			&u.Status, &u.EmailTerverifikasi, &u.CreatedAt); err != nil {
			return nil, 0, err
		}
		result = append(result, u)
	}
	return result, total, rows.Err()
}

// FindByID — detail user + individu + jabatan.
func (r *AdminUserRepository) FindByID(ctx context.Context, id int) (*UserDetailDTO, error) {
	q := `
	SELECT u.id_user, u.email, u.username,
	       CASE WHEN i.id_individu IS NOT NULL
	            THEN TRIM(CONCAT(i.nama_depan, ' ', COALESCE(i.nama_belakang, '')))
	            ELSE NULL END AS nama_lengkap,
	       u.status, u.email_terverifikasi,
	       u.id_individu, i.nik, i.kota,
	       TO_CHAR(u.created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
	       TO_CHAR(u.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
	FROM users u
	LEFT JOIN individu i ON i.id_individu = u.id_individu
	WHERE u.id_user = $1`

	var u UserDetailDTO
	err := r.db.QueryRow(ctx, q, id).Scan(
		&u.IDUser, &u.Email, &u.Username, &u.NamaLengkap,
		&u.Status, &u.EmailTerverifikasi,
		&u.IDIndividu, &u.NIK, &u.Kota,
		&u.CreatedAt, &u.UpdatedAt,
	)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, ErrNotFound
		}
		return nil, err
	}

	// Telepon (kalau ada individu)
	if u.IDIndividu != nil {
		telepons, _ := (&IndividuRepository{db: r.db}).FindTelepon(ctx, *u.IDIndividu)
		u.NoTelepon = telepons

		// Jabatan aktif
		jabatans, _ := (&JabatanRepository{db: r.db}).ListActiveByIndividu(ctx, *u.IDIndividu)
		for _, j := range jabatans {
			u.Jabatan = append(u.Jabatan, j.NamaJabatan)
		}
	}

	if u.NoTelepon == nil {
		u.NoTelepon = []string{}
	}
	if u.Jabatan == nil {
		u.Jabatan = []string{}
	}
	return &u, nil
}

// UpdateStatus — update status user.
func (r *AdminUserRepository) UpdateStatus(ctx context.Context, id int, status string) error {
	_, err := r.db.Exec(ctx, `UPDATE users SET status = $1, updated_at = NOW() WHERE id_user = $2`, status, id)
	return err
}

// itoa helper (karena file ini tidak import strconv)
func itoa(i int) string {
	if i == 0 {
		return "0"
	}
	neg := i < 0
	if neg {
		i = -i
	}
	var buf [20]byte
	pos := len(buf)
	for i > 0 {
		pos--
		buf[pos] = byte('0' + i%10)
		i /= 10
	}
	if neg {
		pos--
		buf[pos] = '-'
	}
	return string(buf[pos:])
}
