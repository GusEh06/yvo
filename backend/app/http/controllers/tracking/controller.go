// Package tracking serves the public tracking link (GET /api/v1/rastreo/{token})
// and the WebSocket upgrade (GET /api/v1/ws), issue #12.
package tracking

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/google/uuid"
	contractshttp "github.com/goravel/framework/contracts/http"
	"github.com/gorilla/websocket"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/http/controllers/shipment"
	"github.com/GusEh06/yvo/backend/app/http/respond"
	"github.com/GusEh06/yvo/backend/app/services/auth"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	rastreo "github.com/GusEh06/yvo/backend/app/services/tracking"
)

// Controller maps HTTP to the tracking service.
type Controller struct {
	svc    *rastreo.Servicio
	envios *shipments.Service
}

// NewController uses the process-wide service, the one that listens to the
// shipment changes.
func NewController() *Controller {
	return &Controller{svc: rastreo.Default(), envios: shipments.New()}
}

// upgrader accepts any Origin. The secret travels in the query, never in a
// cookie, so a page that opens the socket from another origin gains nothing
// it did not already have to hold.
var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin:     func(*http.Request) bool { return true },
}

// Show is GET /api/v1/rastreo/{token}: no JWT, the public cut only. It
// accepts no body and no message: there is no way to open a ticket from here.
func (c *Controller) Show(ctx contractshttp.Context) contractshttp.Response {
	token := ctx.Request().Route("token")
	if !rastreo.TokenValido(token) {
		return shipment.EscribirError(ctx, shipments.ErrNoEncontrado())
	}
	if ok, espera := c.svc.Permitir(token); !ok {
		ctx.Response().Header("Retry-After", strconv.Itoa(espera))
		return respond.Error(ctx, http.StatusTooManyRequests, respond.CodigoDemasiadasSolicitudes,
			"Demasiadas consultas a este enlace. Espera un momento.", nil)
	}
	datos, err := c.svc.Rastreo(ctx, token)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	ctx.Response().Header("Cache-Control", "no-store")
	return respond.Data(ctx, http.StatusOK, datos)
}

// Socket is GET /api/v1/ws?access_token=<jwt> or ?token_rastreo=<token>. The
// credentials are checked before the upgrade, so a bad one is a plain HTTP
// error with the usual envelope. It returns no response once the connection
// is hijacked.
func (c *Controller) Socket(ctx contractshttp.Context) contractshttp.Response {
	access := strings.TrimSpace(ctx.Request().Query("access_token", ""))
	publico := strings.TrimSpace(ctx.Request().Query("token_rastreo", ""))
	var (
		ses rastreo.Sesion
		err error
	)
	switch {
	case access != "" && publico != "":
		return respond.Error(ctx, http.StatusUnprocessableEntity, respond.CodigoValidacion,
			"Manda access_token o token_rastreo, no los dos.", nil)
	case access != "":
		ses, err = c.sesionJWT(ctx, access)
	case publico != "":
		ses, err = c.sesionPublica(ctx, publico)
	default:
		return respond.Error(ctx, http.StatusUnauthorized, respond.CodigoNoAutenticado,
			"Manda access_token o token_rastreo.", nil)
	}
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	if !websocket.IsWebSocketUpgrade(ctx.Request().Origin()) {
		return respond.Error(ctx, http.StatusUpgradeRequired, respond.CodigoValidacion,
			"Esta ruta es un WebSocket: abre la conexión con el upgrade.", nil)
	}
	conn, err := upgrader.Upgrade(ctx.Response().Writer(), ctx.Request().Origin(), nil)
	if err != nil {
		// Upgrade already wrote the HTTP error.
		return nil
	}
	c.svc.Servir(conn, ses)
	return nil
}

func (c *Controller) sesionPublica(ctx context.Context, token string) (rastreo.Sesion, error) {
	if !rastreo.TokenValido(token) {
		return rastreo.Sesion{}, shipments.ErrNoEncontrado()
	}
	envio, err := c.envios.PorToken(ctx, token)
	if err != nil {
		return rastreo.Sesion{}, err
	}
	if _, ok := rastreo.Recorte(envio); !ok {
		return rastreo.Sesion{}, shipments.ErrNoEncontrado()
	}
	return rastreo.Sesion{Token: token}, nil
}

func (c *Controller) sesionJWT(ctx context.Context, raw string) (rastreo.Sesion, error) {
	claims, err := auth.ParseAccess(raw)
	if err != nil {
		if errors.Is(err, auth.ErrTokenExpired) {
			return rastreo.Sesion{}, &respond.HTTPError{Status: http.StatusUnauthorized, Code: respond.CodigoTokenVencido, Message: "El token venció. Entra de nuevo."}
		}
		return rastreo.Sesion{}, &respond.HTTPError{Status: http.StatusUnauthorized, Code: respond.CodigoTokenInvalido, Message: "El token no es válido."}
	}
	id, err := uuid.Parse(claims.Subject)
	if err != nil {
		return rastreo.Sesion{}, &respond.HTTPError{Status: http.StatusUnauthorized, Code: respond.CodigoTokenInvalido, Message: "El token no es válido."}
	}
	user, err := auth.NewService().Usuario(id)
	if err != nil {
		var failure *auth.Failure
		if errors.As(err, &failure) {
			return rastreo.Sesion{}, &respond.HTTPError{Status: failure.Status, Code: failure.Codigo, Message: failure.Mensaje}
		}
		return rastreo.Sesion{}, err
	}
	if user.Estado == domain.EstadoSuspendido {
		return rastreo.Sesion{}, &respond.HTTPError{Status: http.StatusForbidden, Code: respond.CodigoProhibido, Message: "Tu cuenta está suspendida."}
	}
	if user.Rol == string(domain.RoleRepartidor) && user.Estado == domain.EstadoPendiente {
		return rastreo.Sesion{}, &respond.HTTPError{Status: http.StatusForbidden, Code: respond.CodigoCuentaPendiente, Message: "Tu cuenta de repartidor todavía está pendiente."}
	}
	actor, err := c.envios.ActorDe(ctx, user)
	if err != nil {
		return rastreo.Sesion{}, err
	}
	return rastreo.Sesion{Actor: &actor}, nil
}
