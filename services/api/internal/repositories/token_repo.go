package repositories

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"koperasi-api/internal/models"
)

type TokenRepository struct {
	db Querier
}

func NewTokenRepository(db *pgxpool.Pool) *TokenRepository {
	return &TokenRepository{db: db}
}

func (r *TokenRepository) WithTx(tx pgx.Tx) *TokenRepository {
	return &TokenRepository{db: tx}
}

// Create — simpan token baru (hash, bukan token mentah).
func (r *TokenRepository) Create(ctx context.Context, t *models.Token) error {
	q := `INSERT INTO token (id_user, jenis, token_hash, tanggal_kadaluarsa, status, ip_dibuat)
	      VALUES ($1, $2, $3, $4, $5, $6)
	      RETURNING id_token, tanggal_dibuat`

	return r.db.QueryRow(ctx, q,
		t.IDUser, t.Jenis, t.TokenHash, t.TanggalKadaluarsa, t.Status, t.IPDibuat,
	).Scan(&t.ID, &t.TanggalDibuat)
}

// FindValid — cari token yang masih aktif & belum expired.
func (r *TokenRepository) FindValid(ctx context.Context, jenis, hash string) (*models.Token, error) {
	q := `SELECT id_token, id_user, jenis, token_hash, tanggal_dibuat,
	             tanggal_kadaluarsa, tanggal_dipakai, status, ip_dibuat, ip_dipakai
	      FROM token
	      WHERE jenis = $1 AND token_hash = $2
	        AND status = 'Aktif' AND tanggal_kadaluarsa > NOW()
	      LIMIT 1`

	var t models.Token
	err := r.db.QueryRow(ctx, q, jenis, hash).Scan(
		&t.ID, &t.IDUser, &t.Jenis, &t.TokenHash, &t.TanggalDibuat,
		&t.TanggalKadaluarsa, &t.TanggalDipakai, &t.Status,
		&t.IPDibuat, &t.IPDipakai,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &t, nil
}

// MarkUsed — tandai token sudah dipakai (biar tidak bisa dipakai 2x).
func (r *TokenRepository) MarkUsed(ctx context.Context, id int, ip string) error {
	_, err := r.db.Exec(ctx,
		`UPDATE token SET status = 'Dipakai', tanggal_dipakai = NOW(), ip_dipakai = $1
		 WHERE id_token = $2`, ip, id)
	return err
}

// RevokeAllByUser — cabut semua token user dengan jenis tertentu.
// Dipakai saat reset password: cabut semua token reset lama.
func (r *TokenRepository) RevokeAllByUser(ctx context.Context, idUser int, jenis string) error {
	_, err := r.db.Exec(ctx,
		`UPDATE token SET status = 'Dicabut'
		 WHERE id_user = $1 AND jenis = $2 AND status = 'Aktif'`,
		idUser, jenis)
	return err
}
