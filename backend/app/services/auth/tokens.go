package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/models"
)

const tokenIssuer = "yvo-api"

const (
	accessDefaultMinutes  = 60
	refreshDefaultMinutes = 20160
	resetTokenMinutes     = 60
)

// ErrTokenExpired is a contract TOKEN_VENCIDO. Any other parse error is invalid.
var ErrTokenExpired = errors.New("token vencido")

// AccessClaims is the access JWT from specs/api.md. sub is the user id.
type AccessClaims struct {
	Rol         string   `json:"rol"`
	NegocioID   *string  `json:"negocio_id,omitempty"`
	SucursalIDs []string `json:"sucursal_ids,omitempty"`
	jwt.RegisteredClaims
}

func jwtSecret() (string, error) {
	secret := facades.Config().GetString("jwt.secret")
	if secret == "" {
		return "", errors.New("jwt secret is empty")
	}
	return secret, nil
}

func accessTTL() time.Duration {
	minutes := facades.Config().GetInt("jwt.ttl")
	if minutes <= 0 {
		minutes = accessDefaultMinutes
	}
	return time.Duration(minutes) * time.Minute
}

func refreshTTL() time.Duration {
	minutes := facades.Config().GetInt("jwt.refresh_ttl")
	if minutes <= 0 {
		minutes = refreshDefaultMinutes
	}
	return time.Duration(minutes) * time.Minute
}

func expiraEnSegundos() int {
	return int(accessTTL().Seconds())
}

// SignAccess signs an access token that expires at exp. Tests use it to
// forge a vencido token. sucursalIDs is included only for rol sucursal.
func SignAccess(user models.Usuario, sucursalIDs []string, exp time.Time) (string, error) {
	secret, err := jwtSecret()
	if err != nil {
		return "", err
	}
	now := time.Now()
	claims := AccessClaims{
		Rol: user.Rol,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   user.ID.String(),
			Issuer:    tokenIssuer,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(exp),
		},
	}
	if user.Rol == string(domain.RoleNegocio) || user.Rol == string(domain.RoleSucursal) {
		if user.NegocioID != nil {
			id := user.NegocioID.String()
			claims.NegocioID = &id
		}
	}
	if user.Rol == string(domain.RoleSucursal) {
		if sucursalIDs == nil {
			sucursalIDs = []string{}
		}
		claims.SucursalIDs = sucursalIDs
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(secret))
}

// ParseAccess checks the signature, issuer and expiry of an access token.
func ParseAccess(raw string) (*AccessClaims, error) {
	secret, err := jwtSecret()
	if err != nil {
		return nil, err
	}
	claims := &AccessClaims{}
	parsed, err := jwt.ParseWithClaims(raw, claims, func(token *jwt.Token) (any, error) {
		if token.Method != jwt.SigningMethodHS256 {
			return nil, errors.New("algoritmo inesperado")
		}
		return []byte(secret), nil
	}, jwt.WithIssuer(tokenIssuer), jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}))
	if err != nil {
		if errors.Is(err, jwt.ErrTokenExpired) {
			return nil, ErrTokenExpired
		}
		return nil, err
	}
	if parsed == nil || !parsed.Valid {
		return nil, errors.New("token inválido")
	}
	if _, err := uuid.Parse(claims.Subject); err != nil {
		return nil, errors.New("sub inválido")
	}
	return claims, nil
}

func newOpaque() (string, error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
