package jwt

import (
	"errors"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

var (
	ErrInvalidToken = errors.New("invalid token")
	ErrExpiredToken = errors.New("expired token")
)

// TokenType membedakan access vs refresh.
type TokenType string

const (
	AccessToken  TokenType = "access"
	RefreshToken TokenType = "refresh"
)

// Claims adalah payload JWT kita.
// Embed jwt.RegisteredClaims untuk dapat field standar (exp, iat, jti, dll).
type Claims struct {
	UserID int       `json:"uid"`
	Type   TokenType `json:"typ"`
	jwt.RegisteredClaims
}

// Manager mengelola generation & verification JWT.
type Manager struct {
	secret     []byte
	accessTTL  time.Duration
	refreshTTL time.Duration
}

// NewManager bikin instance Manager.
func NewManager(secret string, accessTTL, refreshTTL time.Duration) *Manager {
	return &Manager{
		secret:     []byte(secret),
		accessTTL:  accessTTL,
		refreshTTL: refreshTTL,
	}
}

// GenerateAccessToken bikin access token.
// Return: token string, jti (untuk disimpan di Redis), error.
func (m *Manager) GenerateAccessToken(userID int) (string, string, error) {
	return m.generate(userID, AccessToken, m.accessTTL)
}

// GenerateRefreshToken bikin refresh token.
func (m *Manager) GenerateRefreshToken(userID int) (string, string, error) {
	return m.generate(userID, RefreshToken, m.refreshTTL)
}

// generate adalah internal helper untuk bikin token.
func (m *Manager) generate(userID int, typ TokenType, ttl time.Duration) (string, string, error) {
	jti := uuid.NewString() // generate ID unik
	now := time.Now()

	claims := Claims{
		UserID: userID,
		Type:   typ,
		RegisteredClaims: jwt.RegisteredClaims{
			ID:        jti,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(ttl)),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString(m.secret)
	if err != nil {
		return "", "", err
	}
	return signed, jti, nil
}

// Verify memvalidasi token & return claims.
func (m *Manager) Verify(tokenString string) (*Claims, error) {
	token, err := jwt.ParseWithClaims(tokenString, &Claims{}, func(t *jwt.Token) (interface{}, error) {
		// Pastikan algoritma yang dipakai HMAC (HS256)
		// Ini cegah "alg=none" attack
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, ErrInvalidToken
		}
		return m.secret, nil
	})

	if err != nil {
		if errors.Is(err, jwt.ErrTokenExpired) {
			return nil, ErrExpiredToken
		}
		return nil, ErrInvalidToken
	}

	claims, ok := token.Claims.(*Claims)
	if !ok || !token.Valid {
		return nil, ErrInvalidToken
	}
	return claims, nil
}
