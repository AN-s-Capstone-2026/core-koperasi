package repositories

import "errors"

// Error standar yang dipakai semua repository.
// Kenapa dipisah? Biar service bisa cek error tanpa tahu database.
var (
	ErrNotFound  = errors.New("record not found")
	ErrDuplicate = errors.New("duplicate record")

	// ErrInvalidTransition — perubahan status/form yang tidak sah
	// (docs/api/06-pengurus-endpoints.md #8: 409 INVALID_STATUS_TRANSITION).
	ErrInvalidTransition = errors.New("invalid status transition")
)
