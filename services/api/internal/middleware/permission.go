package middleware

import (
	"strconv"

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

func RequireCooperativePermission(simpananSvc *services.SimpananService, permission string) fiber.Handler {
	return func(c fiber.Ctx) error {
		userID, ok := c.Locals("user_id").(int)
		if !ok || userID <= 0 {
			return response.Fail(c, 401, "UNAUTHORIZED", "user tidak terautentikasi")
		}
		koperasiID, err := strconv.Atoi(c.Params("idKoperasi"))
		if err != nil || koperasiID <= 0 {
			return response.Fail(c, 400, "VALIDATION_ERROR", "idKoperasi harus berupa bilangan positif")
		}
		allowed, err := simpananSvc.HasCooperativePermission(c.Context(), userID, koperasiID, permission)
		if err != nil {
			return response.Fail(c, 500, "INTERNAL_ERROR", "gagal memeriksa hak akses koperasi")
		}
		if !allowed {
			return response.Fail(c, 403, "FORBIDDEN", "tidak memiliki hak akses simpanan pada koperasi ini")
		}
		return c.Next()
	}
}
