package middleware

import (
	"errors"
	"net/http"
	"strings"

	"github.com/google/uuid"
	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/http/respond"
	"github.com/GusEh06/yvo/backend/app/models"
	"github.com/GusEh06/yvo/backend/app/services/auth"
)

type userKey struct{}

// Authenticate requires a Bearer access token and stores the user on the context.
func Authenticate() contractshttp.Middleware {
	return &authenticate{}
}

type authenticate struct{}

func (a *authenticate) Signature() string { return "auth" }

func (a *authenticate) Handle(ctx contractshttp.Context) {
	token := bearerToken(ctx.Request().Header("Authorization", ""))
	if token == "" {
		respond.Abort(ctx, http.StatusUnauthorized, respond.CodigoNoAutenticado, "Inicia sesión para continuar.", nil)
		return
	}
	claims, err := auth.ParseAccess(token)
	if err != nil {
		if errors.Is(err, auth.ErrTokenExpired) {
			respond.Abort(ctx, http.StatusUnauthorized, respond.CodigoTokenVencido, "El token venció. Entra de nuevo.", nil)
			return
		}
		respond.Abort(ctx, http.StatusUnauthorized, respond.CodigoTokenInvalido, "El token no es válido.", nil)
		return
	}
	user, err := auth.NewService().Usuario(uuid.MustParse(claims.Subject))
	if err != nil {
		writeServiceError(ctx, err)
		return
	}
	if user.Estado == domain.EstadoSuspendido {
		respond.Abort(ctx, http.StatusForbidden, respond.CodigoProhibido, "Tu cuenta está suspendida.", nil)
		return
	}
	ctx.WithValue(userKey{}, user)
	ctx.Request().Next()
}

// CurrentUser returns the account stored by Authenticate.
func CurrentUser(ctx contractshttp.Context) (models.Usuario, bool) {
	user, ok := ctx.Value(userKey{}).(models.Usuario)
	return user, ok
}

func bearerToken(header string) string {
	header = strings.TrimSpace(header)
	if header == "" {
		return ""
	}
	if rest, ok := strings.CutPrefix(header, "Bearer "); ok {
		return strings.TrimSpace(rest)
	}
	return header
}

func writeServiceError(ctx contractshttp.Context, err error) {
	var failure *auth.Failure
	if errors.As(err, &failure) {
		respond.Abort(ctx, failure.Status, failure.Codigo, failure.Mensaje, nil)
		return
	}
	respond.Abort(ctx, http.StatusInternalServerError, respond.CodigoErrorInterno, "No pudimos completar la operación. Inténtalo de nuevo.", nil)
}
