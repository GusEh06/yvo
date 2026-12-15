package middleware

import (
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func TestParseBearer(t *testing.T) {
	secret := "test-secret"
	token := sign(t, secret, jwt.MapClaims{
		"sub": "a1000002-0000-4000-8000-000000000002",
		"rol": "persona",
		"iss": "yvo-api",
		"iat": time.Now().Unix(),
		"exp": time.Now().Add(time.Hour).Unix(),
	})
	principal, err := ParseBearer("Bearer "+token, secret)
	if err != nil || principal.Rol != "persona" || principal.UsuarioID == "" {
		t.Fatalf("principal = %+v err %v", principal, err)
	}
	if _, err := ParseBearer("", secret); err == nil {
		t.Fatal("missing header should fail")
	}
	expired := sign(t, secret, jwt.MapClaims{
		"sub": "a1000002-0000-4000-8000-000000000002",
		"rol": "persona",
		"iss": "yvo-api",
		"exp": time.Now().Add(-time.Minute).Unix(),
	})
	if _, err := ParseBearer("Bearer "+expired, secret); err == nil {
		t.Fatal("expired token should fail")
	}
}

func sign(t *testing.T, secret string, claims jwt.MapClaims) string {
	t.Helper()
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString([]byte(secret))
	if err != nil {
		t.Fatal(err)
	}
	return signed
}
