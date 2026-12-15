package middleware

import (
	"net/http"
	"strings"

	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/http/respond"
)

// RequireRoles allows the request only when the authenticated role is listed.
// Later routes mount it next to Authenticate. Admin is not implicit.
func RequireRoles(roles ...domain.Role) contractshttp.Middleware {
	allowed := append([]domain.Role(nil), roles...)
	return &roleGate{allowed: allowed}
}

type roleGate struct {
	allowed []domain.Role
}

func (g *roleGate) Signature() string {
	names := make([]string, len(g.allowed))
	for i, role := range g.allowed {
		names[i] = string(role)
	}
	return "roles:" + strings.Join(names, ",")
}

func (g *roleGate) Handle(ctx contractshttp.Context) {
	user, ok := CurrentUser(ctx)
	if !ok {
		respond.Abort(ctx, http.StatusUnauthorized, respond.CodigoNoAutenticado, "Inicia sesión para continuar.", nil)
		return
	}
	for _, role := range g.allowed {
		if user.Rol == string(role) {
			ctx.Request().Next()
			return
		}
	}
	respond.Abort(ctx, http.StatusForbidden, respond.CodigoProhibido, "No tienes permiso para esta acción.", nil)
}

// RequireActive blocks a suspended account and a courier that is still pendiente.
// Offer and delivery routes should mount it. /auth/yo does not.
func RequireActive() contractshttp.Middleware {
	return &activeGate{}
}

type activeGate struct{}

func (g *activeGate) Signature() string { return "cuenta-activa" }

func (g *activeGate) Handle(ctx contractshttp.Context) {
	user, ok := CurrentUser(ctx)
	if !ok {
		respond.Abort(ctx, http.StatusUnauthorized, respond.CodigoNoAutenticado, "Inicia sesión para continuar.", nil)
		return
	}
	if user.Estado == domain.EstadoSuspendido {
		respond.Abort(ctx, http.StatusForbidden, respond.CodigoProhibido, "Tu cuenta está suspendida.", nil)
		return
	}
	if user.Rol == string(domain.RoleRepartidor) && user.Estado == domain.EstadoPendiente {
		respond.Abort(ctx, http.StatusForbidden, respond.CodigoCuentaPendiente, "Tu cuenta de repartidor todavía está pendiente.", nil)
		return
	}
	ctx.Request().Next()
}
