package middleware

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// RequirePermission — middleware cek permission.
// Harus dipasang SETELAH AuthRequired (karena butuh user_id dari Locals).
func RequirePermission(permSvc *services.PermissionService, kodePermission string) fiber.Handler {
	return func(c fiber.Ctx) error {
		userID, ok := c.Locals("user_id").(int)
		if !ok || userID == 0 {
			return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
		}

		has, err := permSvc.UserHasPermission(c.Context(), userID, kodePermission)
		if err != nil {
			// Fail open untuk availability — log error, izinkan
			// (bisa diubah ke fail closed kalau security > availability)
			return response.Fail(c, 500, "INTERNAL_ERROR", "gagal cek permission")
		}
		if !has {
			return response.Fail(c, 403, "FORBIDDEN",
				"anda tidak memiliki izin: "+kodePermission)
		}

		return c.Next()
	}
}

// RequireAnyPermission — middleware cek apakah user memiliki minimal satu dari daftar permission.
func RequireAnyPermission(permSvc *services.PermissionService, kodePermissions ...string) fiber.Handler {
	return func(c fiber.Ctx) error {
		userID, ok := c.Locals("user_id").(int)
		if !ok || userID == 0 {
			return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
		}

		for _, kode := range kodePermissions {
			has, err := permSvc.UserHasPermission(c.Context(), userID, kode)
			if err != nil {
				return response.Fail(c, 500, "INTERNAL_ERROR", "gagal cek permission")
			}
			if has {
				return c.Next()
			}
		}

		return response.Fail(c, 403, "FORBIDDEN", "anda tidak memiliki izin yang dibutuhkan")
	}
}
