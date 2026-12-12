package response

import "github.com/gofiber/fiber/v3"

//  response sukses.
type successBody struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Message string      `json:"message,omitempty"`
}

//  response error.
type errorBody struct {
	Success bool        `json:"success"`
	Error   errorDetail `json:"error"`
}

//  detail error.
type errorDetail struct {
	Code    string      `json:"code"`
	Message string      `json:"message"`
	Details interface{} `json:"details,omitempty"`
}

// Pub func


// OK mengirim response 200 dengan data.
func OK(c fiber.Ctx, data interface{}) error {
	return c.Status(fiber.StatusOK).JSON(successBody{
		Success: true,
		Data:    data,
	})
}

// Created mengirim response 201 dengan data (untuk POST yang bikin resource baru).
func Created(c fiber.Ctx, data interface{}) error {
	return c.Status(fiber.StatusCreated).JSON(successBody{
		Success: true,
		Data:    data,
	})
}

// Message mengirim response dengan status tertentu tanpa data.
// Contoh: 200 "berhasil logout"
func Message(c fiber.Ctx, status int, msg string) error {
	return c.Status(status).JSON(successBody{
		Success: true,
		Message: msg,
	})
}

// Fail mengirim response error dengan kode & pesan.
func Fail(c fiber.Ctx, status int, code, msg string) error {
	return c.Status(status).JSON(errorBody{
		Success: false,
		Error: errorDetail{
			Code:    code,
			Message: msg,
		},
	})
}

// FailWithDetails sama seperti Fail, tapi bisa kirim detail tambahan.
func FailWithDetails(c fiber.Ctx, status int, code, msg string, details interface{}) error {
	return c.Status(status).JSON(errorBody{
		Success: false,
		Error: errorDetail{
			Code:    code,
			Message: msg,
			Details: details,
		},
	})
}
