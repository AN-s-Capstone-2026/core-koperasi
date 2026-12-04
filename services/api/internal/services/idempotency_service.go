package services

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Idempotency kontrak bersama (docs/api/06-simpanan S9, 07 #12/#14,
// 09 #6/#8/#15/#17, 11 A3–A7, 12 R3):
//
//   - header `Idempotency-Key` wajib, 8–255 karakter, charset [A-Za-z0-9._:-]
//   - key baru            → klaim in_progress, eksekusi dilanjutkan
//   - key sama + body sama + selesai  → replay respons tersimpan
//   - key sama + body beda            → 422 IDEMPOTENCY_KEY_REUSED
//   - key masih in_progress            → 409 REQUEST_IN_PROGRESS + Retry-After
//   - retensi ≥ 30 hari

var (
	ErrIdempotencyMissing    = errors.New("idempotency key missing")
	ErrIdempotencyInvalid    = errors.New("idempotency key invalid")
	ErrIdempotencyReused     = errors.New("idempotency key reused with different payload")
	ErrIdempotencyInProgress = errors.New("idempotency request in progress")
)

// IdempotencyService menyimpan klaim key di tabel idempotency_key.
type IdempotencyService struct {
	pool *pgxpool.Pool
}

func NewIdempotencyService(pool *pgxpool.Pool) *IdempotencyService {
	return &IdempotencyService{pool: pool}
}

// ValidIdempotencyKey dan CanonicalRequestHash sudah didefinisikan pada
// simpanan_transaksi_service.go dan dipakai bersama di sini.

// HashIdempotentRequest menghitung SHA-256 kanonik dari body JSON sehingga
// key yang sama dengan payload berbeda dapat dideteksi. Urutan kunci objek
// dinormalkan karena klien sah boleh mengirim urutan berbeda.
func HashIdempotentRequest(body []byte) string {
	var value any
	if err := json.Unmarshal(body, &value); err != nil {
		sum := sha256.Sum256(body)
		return hex.EncodeToString(sum[:])
	}
	canonical := canonicalize(value)
	sum := sha256.Sum256([]byte(canonical))
	return hex.EncodeToString(sum[:])
}

func canonicalize(value any) string {
	switch v := value.(type) {
	case nil:
		return "null"
	case bool:
		if v {
			return "true"
		}
		return "false"
	case string:
		encoded, _ := json.Marshal(v)
		return string(encoded)
	case float64:
		encoded, _ := json.Marshal(v)
		return string(encoded)
	case []any:
		parts := make([]string, len(v))
		for i, item := range v {
			parts[i] = canonicalize(item)
		}
		return "[" + strings.Join(parts, ",") + "]"
	case map[string]any:
		keys := make([]string, 0, len(v))
		for k := range v {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		parts := make([]string, 0, len(keys))
		for _, k := range keys {
			encoded, _ := json.Marshal(k)
			parts = append(parts, string(encoded)+":"+canonicalize(v[k]))
		}
		return "{" + strings.Join(parts, ",") + "}"
	default:
		encoded, _ := json.Marshal(v)
		return string(encoded)
	}
}

// IdempotencyClaim — hasil klaim satu key.
type IdempotencyClaim struct {
	// Replayed true berarti respons tersimpan dikembalikan apa adanya.
	Replayed   bool
	HTTPStatus int
	Body       []byte
}

// Complete menyimpan hasil eksekusi pada key yang sudah diklaim.
func (s *IdempotencyService) Complete(
	ctx context.Context, koperasiID int, key string, httpStatus int, body []byte,
) {
	_, _ = s.pool.Exec(ctx, `
		UPDATE idempotency_key
		SET status = 'selesai', http_status = $3, response_body = $4::jsonb
		WHERE id_koperasi = $1 AND kunci = $2
	`, koperasiID, key, httpStatus, string(body))
}

// Release menghapus klaim agar klien bisa mengulang setelah kegagalan.
func (s *IdempotencyService) Release(ctx context.Context, koperasiID int, key string) {
	_, _ = s.pool.Exec(ctx, `
		DELETE FROM idempotency_key
		WHERE id_koperasi = $1 AND kunci = $2 AND status = 'in_progress'
	`, koperasiID, key)
}

// Claim mencoba mengklaim key. Bila key sudah dipakai dengan payload sama,
// hasilnya Replayed dengan respons tersimpan.
func (s *IdempotencyService) Claim(
	ctx context.Context, koperasiID int, key, requestHash string,
) (*IdempotencyClaim, error) {
	if key == "" {
		return nil, ErrIdempotencyMissing
	}
	if !ValidIdempotencyKey(key) {
		return nil, ErrIdempotencyInvalid
	}

	_, err := s.pool.Exec(ctx, `
		INSERT INTO idempotency_key
			(id_koperasi, kunci, request_hash, status, dibuat_pada, kedaluwarsa)
		VALUES ($1, $2, $3, 'in_progress', NOW(), NOW() + INTERVAL '30 days')
	`, koperasiID, key, requestHash)
	if err == nil {
		return &IdempotencyClaim{}, nil
	}

	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "23505" {
		return nil, err
	}

	var status, storedHash string
	var httpStatus *int
	var body []byte
	scanErr := s.pool.QueryRow(ctx, `
		SELECT status, request_hash, http_status, response_body
		FROM idempotency_key
		WHERE id_koperasi = $1 AND kunci = $2 AND kedaluwarsa > NOW()
	`, koperasiID, key).Scan(&status, &storedHash, &httpStatus, &body)
	if errors.Is(scanErr, pgx.ErrNoRows) {
		// Key kedaluwarsa: bersihkan lalu klaim ulang.
		if _, delErr := s.pool.Exec(ctx, `
			DELETE FROM idempotency_key WHERE id_koperasi = $1 AND kunci = $2
		`, koperasiID, key); delErr != nil {
			return nil, delErr
		}
		return s.Claim(ctx, koperasiID, key, requestHash)
	}
	if scanErr != nil {
		return nil, scanErr
	}

	if storedHash != requestHash {
		return nil, ErrIdempotencyReused
	}

	switch status {
	case "in_progress":
		return nil, ErrIdempotencyInProgress
	case "selesai":
		if httpStatus == nil {
			return nil, ErrIdempotencyInProgress
		}
		return &IdempotencyClaim{Replayed: true, HTTPStatus: *httpStatus, Body: body}, nil
	default:
		if _, delErr := s.pool.Exec(ctx, `
			DELETE FROM idempotency_key WHERE id_koperasi = $1 AND kunci = $2
		`, koperasiID, key); delErr != nil {
			return nil, delErr
		}
		return s.Claim(ctx, koperasiID, key, requestHash)
	}
}
