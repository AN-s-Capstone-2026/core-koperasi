package middleware

import (
	"strings"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/services"
	"koperasi-api/pkg/response"
)

// AuthRequired — middleware yang cek JWT di header Authorization.
func AuthRequired(svc *services.AuthService) fiber.Handler {
	return func(c fiber.Ctx) error {
		// Format header: "Bearer <token>"
		auth := c.Get("Authorization")
		if auth == "" {
			return response.Fail(c, 401, "UNAUTHORIZED", "header Authorization wajib diisi")
		}

		parts := strings.SplitN(auth, " ", 2)
		if len(parts) != 2 || parts[0] != "Bearer" {
			return response.Fail(c, 401, "UNAUTHORIZED", "format header harus 'Bearer <token>'")
		}
		token := parts[1]

		claims, err := svc.ValidateAccessToken(c.Context(), token)
		if err != nil {
			return response.Fail(c, 401, "INVALID_TOKEN", "token tidak valid atau kadaluarsa")
		}

		// Simpan user_id di context, biar handler bisa akses
		c.Locals("user_id", claims.UserID)
		return c.Next()
	}
}
