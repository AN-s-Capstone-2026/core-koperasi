package services

import (
	"context"
	"encoding/json"
	"time"

	"github.com/redis/go-redis/v9"

	"koperasi-api/internal/repositories"
)

// PermissionService — sumber kebenaran permission user dari database.
//
// Redis bersifat opsional: bila klien tidak di-set (mis. uji integrasi murni
// DB, atau Redis tidak tersedia) seluruh operasi tetap berjalan langsung ke
// database tanpa cache. Ini menjaga perilaku "Redis down, tetap jalan" yang
// sudah menjadi asumsi kode ini.
type PermissionService struct {
	permRepo *repositories.PermissionRepository
	rdb      *redis.Client
}

func NewPermissionService(permRepo *repositories.PermissionRepository, rdb *redis.Client) *PermissionService {
	return &PermissionService{permRepo: permRepo, rdb: rdb}
}

// cacheGet mengembalikan nilai cache bila Redis tersedia.
func (s *PermissionService) cacheGet(ctx context.Context, key string) (string, bool) {
	if s.rdb == nil {
		return "", false
	}
	value, err := s.rdb.Get(ctx, key).Result()
	if err != nil {
		return "", false
	}
	return value, true
}

// cacheSet menyimpan nilai cache bila Redis tersedia (kegagalan diabaikan).
func (s *PermissionService) cacheSet(ctx context.Context, key string, value []byte) {
	if s.rdb == nil {
		return
	}
	_ = s.rdb.Set(ctx, key, value, permCacheTTL).Err()
}

const permCacheTTL = 5 * time.Minute

// UserHasPermission — cek apakah user punya permission.
// Cache di Redis untuk performa (TTL 5 menit).
func (s *PermissionService) UserHasPermission(ctx context.Context, idUser int, kodePermission string) (bool, error) {
	cacheKey := "perm:user:" + itoa(idUser)

	// Coba ambil dari cache
	if cached, ok := s.cacheGet(ctx, cacheKey); ok {
		var perms []string
		if json.Unmarshal([]byte(cached), &perms) == nil {
			return contains(perms, kodePermission), nil
		}
	}

	// Cache miss — query DB
	perms, err := s.permRepo.ListUserPermissions(ctx, idUser)
	if err != nil {
		return false, err
	}

	// Simpan ke cache (ignore error — Redis down, tetap jalan)
	if data, err := json.Marshal(perms); err == nil {
		s.cacheSet(ctx, cacheKey, data)
	}

	return contains(perms, kodePermission), nil
}

// ListUserPermissions — semua permission user (untuk /me response).
func (s *PermissionService) ListUserPermissions(ctx context.Context, idUser int) ([]string, error) {
	cacheKey := "perm:user:" + itoa(idUser)

	if cached, err := s.rdb.Get(ctx, cacheKey).Result(); err == nil {
		var perms []string
		if json.Unmarshal([]byte(cached), &perms) == nil {
			return perms, nil
		}
	}

	perms, err := s.permRepo.ListUserPermissions(ctx, idUser)
	if err != nil {
		return nil, err
	}

	if data, err := json.Marshal(perms); err == nil {
		_ = s.rdb.Set(ctx, cacheKey, data, permCacheTTL).Err()
	}
	return perms, nil
}

// InvalidateCache — panggil saat permission user berubah
// (assign jabatan, cabut, ubah jenis anggota, dll).
func (s *PermissionService) InvalidateCache(ctx context.Context, idUser int) error {
	return s.rdb.Del(ctx, "perm:user:"+itoa(idUser)).Err()
}

// InvalidateCacheAll — panggil saat perubahan massal (misal: ubah permission jabatan).
// Hapus semua cache perm:* di Redis.
func (s *PermissionService) InvalidateCacheAll(ctx context.Context) error {
	iter := s.rdb.Scan(ctx, 0, "perm:user:*", 100).Iterator()
	for iter.Next(ctx) {
		_ = s.rdb.Del(ctx, iter.Val()).Err()
	}
	return iter.Err()
}

// Helpers
func itoa(i int) string {
	// Simple int → string, hindari import strconv di sini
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

func contains(arr []string, s string) bool {
	for _, v := range arr {
		if v == s {
			return true
		}
	}
	return false
}
