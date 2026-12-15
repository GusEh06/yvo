package middleware

import (
	"errors"
	"os"
	"strings"

	"github.com/golang-jwt/jwt/v5"
	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/http/respond"
)

type actorKey struct{}

// Principal is the access-token caller. Issue #7 owns registration and refresh.
type Principal struct {
	UsuarioID   string
	Rol         string
	NegocioID   *string
	SucursalIDs []string
}

// Access requires a Bearer access token.
type Access struct{}

// Signature identifies the middleware.
func (Access) Signature() string { return "yvo:access" }

// Handle rejects missing and invalid tokens.
func (Access) Handle(ctx contractshttp.Context) {
	principal, err := ParseBearer(ctx.Request().Header("Authorization", ""), jwtSecret())
	if err != nil {
		var httpErr *respond.HTTPError
		if errors.As(err, &httpErr) {
			respond.Abort(ctx, httpErr.Status, httpErr.Code, httpErr.Message, nil)
			return
		}
		respond.Abort(ctx, 401, "TOKEN_INVALIDO", "El acceso no es válido.", nil)
		return
	}
	ctx.WithValue(actorKey{}, principal)
	ctx.Request().Next()
}

// Current returns the principal stored by Access.
func Current(ctx contractshttp.Context) (Principal, bool) {
	principal, ok := ctx.Value(actorKey{}).(Principal)
	return principal, ok
}

type claims struct {
	Rol         string   `json:"rol"`
	NegocioID   *string  `json:"negocio_id"`
	SucursalIDs []string `json:"sucursal_ids"`
	jwt.RegisteredClaims
}

// ParseBearer validates an Authorization header.
func ParseBearer(header, secret string) (Principal, error) {
	header = strings.TrimSpace(header)
	if header == "" {
		return Principal{}, &respond.HTTPError{Status: 401, Code: "NO_AUTENTICADO", Message: "Inicia sesión para continuar."}
	}
	parts := strings.SplitN(header, " ", 2)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") || strings.TrimSpace(parts[1]) == "" {
		return Principal{}, &respond.HTTPError{Status: 401, Code: "TOKEN_INVALIDO", Message: "El acceso no es válido."}
	}
	if strings.TrimSpace(secret) == "" {
		return Principal{}, &respond.HTTPError{Status: 401, Code: "TOKEN_INVALIDO", Message: "El acceso no es válido."}
	}
	parsed, err := jwt.ParseWithClaims(parts[1], &claims{}, func(token *jwt.Token) (any, error) {
		if token.Method != jwt.SigningMethodHS256 {
			return nil, jwt.ErrTokenSignatureInvalid
		}
		return []byte(secret), nil
	}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}), jwt.WithIssuer("yvo-api"), jwt.WithExpirationRequired())
	if err != nil {
		if errors.Is(err, jwt.ErrTokenExpired) {
			return Principal{}, &respond.HTTPError{Status: 401, Code: "TOKEN_VENCIDO", Message: "Tu sesión venció. Entra de nuevo."}
		}
		return Principal{}, &respond.HTTPError{Status: 401, Code: "TOKEN_INVALIDO", Message: "El acceso no es válido."}
	}
	body, ok := parsed.Claims.(*claims)
	if !ok || strings.TrimSpace(body.Subject) == "" || strings.TrimSpace(body.Rol) == "" {
		return Principal{}, &respond.HTTPError{Status: 401, Code: "TOKEN_INVALIDO", Message: "El acceso no es válido."}
	}
	var negocio *string
	if body.NegocioID != nil && strings.TrimSpace(*body.NegocioID) != "" {
		value := strings.TrimSpace(*body.NegocioID)
		negocio = &value
	}
	return Principal{
		UsuarioID:   body.Subject,
		Rol:         body.Rol,
		NegocioID:   negocio,
		SucursalIDs: body.SucursalIDs,
	}, nil
}

func jwtSecret() string {
	if value := strings.TrimSpace(os.Getenv("JWT_SECRET")); value != "" {
		return value
	}
	cfg := facades.Config()
	if cfg == nil {
		return ""
	}
	return cfg.GetString("jwt.secret")
}
