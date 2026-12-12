package hash

import (
	"errors"
	"strconv"
	"strings"
	"testing"

	"golang.org/x/crypto/argon2"
)

func TestHashPasswordAndVerifyPassword(t *testing.T) {
	const password = "test-password-123"
	encoded, err := HashPassword(password)
	if err != nil {
		t.Fatalf("HashPassword() error = %v", err)
	}
	if !strings.HasPrefix(encoded, "$argon2id$v=19$") {
		t.Fatalf("hash has unexpected algorithm/version prefix: %q", encoded)
	}

	matches, err := VerifyPassword(password, encoded)
	if err != nil || !matches {
		t.Fatalf("VerifyPassword(correct) = (%v, %v), want (true, nil)", matches, err)
	}
	matches, err = VerifyPassword("wrong-password", encoded)
	if err != nil || matches {
		t.Fatalf("VerifyPassword(wrong) = (%v, %v), want (false, nil)", matches, err)
	}
}

func TestHashPasswordUsesUniqueSalts(t *testing.T) {
	first, err := HashPassword("same-password")
	if err != nil {
		t.Fatal(err)
	}
	second, err := HashPassword("same-password")
	if err != nil {
		t.Fatal(err)
	}
	if first == second {
		t.Fatal("hashes of same password should differ because each hash uses a random salt")
	}
}

func TestVerifyPasswordRejectsMalformedHash(t *testing.T) {
	for _, encoded := range []string{"", "not-a-hash", "$argon2i$v=19$m=1,t=1,p=1$c2FsdA$aGFzaA", "$argon2id$v=x$m=1,t=1,p=1$c2FsdA$aGFzaA"} {
		t.Run(encoded, func(t *testing.T) {
			_, err := VerifyPassword("password", encoded)
			if !errors.Is(err, ErrInvalidHash) {
				t.Fatalf("VerifyPassword() error = %v, want ErrInvalidHash", err)
			}
		})
	}
}

func TestVerifyPasswordRejectsIncompatibleVersion(t *testing.T) {
	encoded := "$argon2id$v=18$m=1,t=1,p=1$c2FsdA$aGFzaA"
	_, err := VerifyPassword("password", encoded)
	if !errors.Is(err, ErrIncompatibleVersion) {
		t.Fatalf("VerifyPassword() error = %v, want ErrIncompatibleVersion", err)
	}
}

func TestVerifyPasswordRejectsMalformedEncodedData(t *testing.T) {
	for _, encoded := range []string{
		"$argon2id$v=19$m=1,t=1,p=1$%%%$aGFzaA",
		"$argon2id$v=19$m=1,t=1,p=1$c2FsdA$%%%",
	} {
		_, err := VerifyPassword("password", encoded)
		if !errors.Is(err, ErrInvalidHash) {
			t.Errorf("VerifyPassword(%q) error = %v, want ErrInvalidHash", encoded, err)
		}
	}
}

func TestVerifyPasswordRejectsEmptyDecodedHash(t *testing.T) {
	// Keep the encoded parameters deliberately small; this tests parsing without
	// allocating the production Argon2 memory cost.
	encoded := "$argon2id$v=" + strconv.Itoa(argon2.Version) + "$m=8,t=1,p=1$c2FsdA$"
	if _, err := VerifyPassword("password", encoded); !errors.Is(err, ErrInvalidHash) {
		t.Fatalf("VerifyPassword() error = %v, want ErrInvalidHash", err)
	}
}

func TestVerifyPasswordRejectsUnsafeArgon2Parameters(t *testing.T) {
	for _, parameters := range []string{"m=1,t=1,p=1", "m=8,t=0,p=1", "m=8,t=1,p=0"} {
		encoded := "$argon2id$v=19$" + parameters + "$c2FsdA$aGFzaA"
		if _, err := VerifyPassword("password", encoded); !errors.Is(err, ErrInvalidHash) {
			t.Errorf("VerifyPassword(%q) error = %v, want ErrInvalidHash", parameters, err)
		}
	}
}
