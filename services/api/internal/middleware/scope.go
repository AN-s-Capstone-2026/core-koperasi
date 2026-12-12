package middleware

import (
	"context"
	"fmt"
	"strconv"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/pkg/response"
)

// ScopeChecker memvalidasi kewenangan user atas satu koperasi.
// Implementasinya dibungkus service (DB-backed) sehingga middleware tidak
// mengimpor repository langsung.
type ScopeChecker interface {
	// UserMayReadKoperasi — pemanggil boleh membaca data koperasi (memegang
	// jabatan aktif atau keanggotaan aktif/pengelola aktif pada koperasi itu).
	UserMayReadKoperasi(ctx context.Context, userID, koperasiID int) (bool, error)
}

// RequireKoperasiRole memastikan user memegang peran aktif pada koperasi di
// path sebelum handler dijalankan. Semua endpoint ber-scope
// /koperasi/:idKoperasi pada modul baru memakai middleware ini sebagai gerbang
// pertama; validasi lebih halus (permission per aksi) tetap dilakukan service.
func RequireKoperasiRole(scope ScopeChecker) fiber.Handler {
	return func(c fiber.Ctx) error {
		userID, ok := c.Locals("user_id").(int)
		if !ok || userID <= 0 {
			return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
		}
		koperasiID, err := ParamInt(c, "idKoperasi")
		if err != nil {
			return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
		}
		allowed, err := scope.UserMayReadKoperasi(c.Context(), userID, koperasiID)
		if err != nil {
			return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memeriksa hak akses koperasi")
		}
		if !allowed {
			return response.Fail(c, 403, "FORBIDDEN", "tidak memiliki hak akses pada koperasi ini")
		}
		return c.Next()
	}
}

// ParamInt membaca parameter path sebagai bilangan positif.
func ParamInt(c fiber.Ctx, name string) (int, error) {
	value, err := strconv.Atoi(c.Params(name))
	if err != nil || value <= 0 {
		return 0, fmt.Errorf("%s harus berupa bilangan positif", name)
	}
	return value, nil
}

// PermChecker mengecek permission user pada scope koperasi.
type PermChecker interface {
	UserHasKoperasiPermission(ctx context.Context, userID, koperasiID int, permission string) (bool, error)
}

// RequireKoperasiPermission menegakkan permission per aksi pada koperasi di
// path. Kewenangan diturunkan dari jabatan/pengelola di DB, sehingga
// idKoperasi di path tidak pernah menjadi bukti kewenangan.
func RequireKoperasiPermission(scope PermChecker, permission string) fiber.Handler {
	return RequireKoperasiAnyPermission(scope, permission)
}

// RequireKoperasiAnyPermission menegakkan salah satu dari beberapa permission
// pada koperasi di path. Dipakai route yang kontraknya menyebut alternatif,
// mis. `pengelola.view.all` atau `unit_usaha.manage`.
func RequireKoperasiAnyPermission(scope PermChecker, permissions ...string) fiber.Handler {
	return func(c fiber.Ctx) error {
		userID, ok := c.Locals("user_id").(int)
		if !ok || userID <= 0 {
			return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
		}
		koperasiID, err := ParamInt(c, "idKoperasi")
		if err != nil {
			return response.Fail(c, 400, "VALIDATION_ERROR", err.Error())
		}
		for _, permission := range permissions {
			allowed, err := scope.UserHasKoperasiPermission(c.Context(), userID, koperasiID, permission)
			if err != nil {
				return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memeriksa hak akses koperasi")
			}
			if allowed {
				return c.Next()
			}
		}
		label := ""
		if len(permissions) > 0 {
			label = permissions[0]
		}
		return response.Fail(c, 403, "FORBIDDEN", "tidak memiliki izin: "+label)
	}
}
