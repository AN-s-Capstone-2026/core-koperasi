package jwt

import (
	"errors"
	"testing"
	"time"

	stdjwt "github.com/golang-jwt/jwt/v5"
)

func TestManagerGeneratesAndVerifiesAccessAndRefreshTokens(t *testing.T) {
	manager := NewManager("test-secret", time.Minute, time.Hour)
	for _, test := range []struct {
		name string
		make func(int) (string, string, error)
		typ  TokenType
	}{
		{name: "access", make: manager.GenerateAccessToken, typ: AccessToken},
		{name: "refresh", make: manager.GenerateRefreshToken, typ: RefreshToken},
	} {
		t.Run(test.name, func(t *testing.T) {
			token, jti, err := test.make(42)
			if err != nil {
				t.Fatalf("generate token: %v", err)
			}
			claims, err := manager.Verify(token)
			if err != nil {
				t.Fatalf("Verify() error = %v", err)
			}
			if claims.UserID != 42 || claims.Type != test.typ || claims.ID != jti {
				t.Fatalf("claims = %+v, generated jti = %q", claims, jti)
			}
			if claims.ExpiresAt == nil || claims.IssuedAt == nil {
				t.Fatalf("expected issued-at and expiry claims, got %+v", claims.RegisteredClaims)
			}
		})
	}
}

func TestManagerVerifyRejectsWrongSecretAndMalformedToken(t *testing.T) {
	source := NewManager("source-secret", time.Minute, time.Hour)
	token, _, err := source.GenerateAccessToken(7)
	if err != nil {
		t.Fatal(err)
	}

	for name, manager := range map[string]*Manager{
		"wrong secret": NewManager("different-secret", time.Minute, time.Hour),
		"malformed":    NewManager("source-secret", time.Minute, time.Hour),
	} {
		t.Run(name, func(t *testing.T) {
			value := token
			if name == "malformed" {
				value = "not-a-jwt"
			}
			if _, err := manager.Verify(value); !errors.Is(err, ErrInvalidToken) {
				t.Fatalf("Verify() error = %v, want ErrInvalidToken", err)
			}
		})
	}
}

func TestManagerVerifyDistinguishesExpiredToken(t *testing.T) {
	manager := NewManager("test-secret", -time.Second, time.Hour)
	token, _, err := manager.GenerateAccessToken(7)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := manager.Verify(token); !errors.Is(err, ErrExpiredToken) {
		t.Fatalf("Verify() error = %v, want ErrExpiredToken", err)
	}
}

func TestManagerVerifyRejectsNonHMACSigningMethod(t *testing.T) {
	claims := Claims{
		UserID: 1,
		Type:   AccessToken,
		RegisteredClaims: stdjwt.RegisteredClaims{
			ExpiresAt: stdjwt.NewNumericDate(time.Now().Add(time.Minute)),
		},
	}
	token := stdjwt.NewWithClaims(stdjwt.SigningMethodNone, claims)
	signed, err := token.SignedString(stdjwt.UnsafeAllowNoneSignatureType)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := NewManager("test-secret", time.Minute, time.Hour).Verify(signed); !errors.Is(err, ErrInvalidToken) {
		t.Fatalf("Verify() error = %v, want ErrInvalidToken", err)
	}
}
