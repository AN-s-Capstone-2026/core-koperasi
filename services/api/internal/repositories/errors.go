package repositories

import "errors"

// Error standar yang dipakai semua repository.
// Kenapa dipisah? Biar service bisa cek error tanpa tahu database.
var (
	ErrNotFound  = errors.New("record not found")
	ErrDuplicate = errors.New("duplicate record")
)
