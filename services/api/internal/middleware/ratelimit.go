package middleware

import (
	"fmt"
	"time"
	"encoding/json"

	"github.com/gofiber/fiber/v3"
	"github.com/redis/go-redis/v9"

	"koperasi-api/pkg/response"
)

// RateLimitConfig .
type RateLimitConfig struct {
	Prefix string        // prefix key di Redis, misal "ratelimit:login"
	Max    int           // maksimal request
	Window time.Duration // periode window
	KeyFn  func(c fiber.Ctx) string // fungsi untuk generate key
}

// RateLimit — middleware rate limiting berbasis Redis (Fixed Window).
func RateLimit(rdb *redis.Client, cfg RateLimitConfig) fiber.Handler {
	return func(c fiber.Ctx) error {
		key := fmt.Sprintf("%s:%s", cfg.Prefix, cfg.KeyFn(c))

		// INCR — tambah counter, return nilai setelah increment
		count, err := rdb.Incr(c.Context(), key).Result()
		if err != nil {
			// Kalau Redis error, jangan block request — fail open
			return c.Next()
		}

		// Kalau ini request pertama, set TTL
		if count == 1 {
			rdb.Expire(c.Context(), key, cfg.Window)
		}

		// Cek apakah sudah melebihi limit
		if count > int64(cfg.Max) {
			ttl, _ := rdb.TTL(c.Context(), key).Result()
			return response.Fail(c, 429, "RATE_LIMIT_EXCEEDED",
				fmt.Sprintf("terlalu banyak percobaan. Coba lagi dalam %d detik", int(ttl.Seconds())))
		}

		return c.Next()
	}
}

// RateLimitLogin — rate limit khusus login.
// Key = IP + identity (dari body), biar:
//   - Per IP: cegah satu IP brute force banyak akun
//   - Per identity: cegah satu akun di-brute force dari banyak IP
func RateLimitLogin(rdb *redis.Client, max int, window time.Duration) fiber.Handler {
	return func(c fiber.Ctx) error {
		identity := extractIdentity(c)
		key := fmt.Sprintf("ratelimit:login:%s:%s", c.IP(), identity)

		count, err := rdb.Incr(c.Context(), key).Result()
		if err != nil {
			return c.Next() // fail open
		}

		if count == 1 {
			rdb.Expire(c.Context(), key, window)
		}

		if count > int64(max) {
			ttl, _ := rdb.TTL(c.Context(), key).Result()
			return response.Fail(c, 429, "RATE_LIMIT_EXCEEDED",
				fmt.Sprintf("terlalu banyak percobaan login. Coba lagi dalam %d detik", int(ttl.Seconds())))
		}

		return c.Next()
	}
}

// PENTING: pakai c.Body() (bukan c.Bind().Body()).
func extractIdentity(c fiber.Ctx) string {
	body := c.Body()
	if len(body) == 0 {
		return "unknown"
	}

	var payload struct {
		Identity string `json:"identity"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return "unknown"
	}
	if payload.Identity == "" {
		return "unknown"
	}
	return payload.Identity
}
