package handlers

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/repositories"
	"koperasi-api/pkg/response"
)

// UserHandler — handler untuk endpoint user.
type UserHandler struct {
	userRepo *repositories.UserRepository
}

func NewUserHandler(userRepo *repositories.UserRepository) *UserHandler {
	return &UserHandler{userRepo: userRepo}
}

// Me — GET /me (butuh login)
func (h *UserHandler) Me(c fiber.Ctx) error {
	userID := c.Locals("user_id").(int)

	u, err := h.userRepo.FindByID(c.Context(), userID)
	if err != nil {
		return response.Fail(c, 404, "USER_NOT_FOUND", "user tidak ditemukan")
	}

	return response.OK(c, fiber.Map{
		"id_user":            u.ID,
		"email":              u.Email,
		"username":           u.Username,
		"status":             u.Status,
		"email_terverifikasi": u.EmailTerverifikasi,
	})
}
