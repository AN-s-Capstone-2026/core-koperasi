package hash

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strings"

	"golang.org/x/crypto/argon2"
)

var (
	ErrInvalidHash         = errors.New("invalid hash format")
	ErrIncompatibleVersion = errors.New("incompatible argon2 version")
)

// Params menyimpan parameter Argon2id.
type Params struct {
	Memory      uint32 // dalam KB (64*1024 = 64 MB)
	Iterations  uint32
	Parallelism uint8
	SaltLength  uint32
	KeyLength   uint32
}

// DefaultParams
var DefaultParams = &Params{
	Memory:      64 * 1024, // 64 MB
	Iterations:  2,
	Parallelism: 1,
	SaltLength:  16,
	KeyLength:   32,
}

// HashPassword meng-hash password dengan Argon2id.
// Return string dalam format:
//
//	$argon2id$v=19$m=65536,t=2,p=1$<salt>$<hash>
//
// Format ini menyimpan parameter di dalam string, jadi verifikasi tidak
// perlu tahu parameter apa yang dipakai saat hashing.
func HashPassword(password string) (string, error) {
	// 1. Generate salt acak
	salt := make([]byte, DefaultParams.SaltLength)
	if _, err := rand.Read(salt); err != nil {
		return "", fmt.Errorf("generate salt: %w", err)
	}

	// 2. Hash password
	h := argon2.IDKey([]byte(password), salt,
		DefaultParams.Iterations,
		DefaultParams.Memory,
		DefaultParams.Parallelism,
		DefaultParams.KeyLength,
	)

	// 3. Encode ke format standar
	// Format: $argon2id$v=19$m=...,t=...,p=...$<base64-salt>$<base64-hash>
	encoded := fmt.Sprintf(
		"$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s",
		argon2.Version,
		DefaultParams.Memory,
		DefaultParams.Iterations,
		DefaultParams.Parallelism,
		base64.RawStdEncoding.EncodeToString(salt),
		base64.RawStdEncoding.EncodeToString(h),
	)

	return encoded, nil
}

// VerifyPassword membandingkan password dengan hash tersimpan.
// Return true kalau cocok.
func VerifyPassword(password, encoded string) (bool, error) {
	// 1. Parse format
	parts := strings.Split(encoded, "$")
	if len(parts) != 6 || parts[1] != "argon2id" {
		return false, ErrInvalidHash
	}

	// 2. Baca versi
	var version int
	if _, err := fmt.Sscanf(parts[2], "v=%d", &version); err != nil {
		return false, ErrInvalidHash
	}
	if version != argon2.Version {
		return false, ErrIncompatibleVersion
	}

	// 3. Baca parameter (m, t, p)
	p := &Params{}
	if _, err := fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d",
		&p.Memory, &p.Iterations, &p.Parallelism); err != nil {
		return false, ErrInvalidHash
	}

	// 4. Decode salt & hash
	salt, err := base64.RawStdEncoding.DecodeString(parts[4])
	if err != nil || len(salt) == 0 {
		return false, ErrInvalidHash
	}
	storedHash, err := base64.RawStdEncoding.DecodeString(parts[5])
	if err != nil || len(storedHash) == 0 {
		return false, ErrInvalidHash
	}
	if p.Parallelism == 0 || p.Iterations == 0 || p.Memory < 8*uint32(p.Parallelism) {
		return false, ErrInvalidHash
	}
	p.KeyLength = uint32(len(storedHash))

	// 5. Hash ulang password dengan salt & parameter yang sama
	otherHash := argon2.IDKey([]byte(password), salt,
		p.Iterations, p.Memory, p.Parallelism, p.KeyLength)

	// 6. Bandingkan constant-time (cegah timing attack)
	return subtle.ConstantTimeCompare(storedHash, otherHash) == 1, nil
}
