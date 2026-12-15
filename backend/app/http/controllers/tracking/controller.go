// Package tracking serves the public tracking link (GET /api/v1/rastreo/{token})
// and the WebSocket upgrade (GET /api/v1/ws), issue #12.
package tracking

import (
	"net/http"
	"strconv"

	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/http/controllers/shipment"
	"github.com/GusEh06/yvo/backend/app/http/respond"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	rastreo "github.com/GusEh06/yvo/backend/app/services/tracking"
)

// Controller maps HTTP to the tracking service.
type Controller struct {
	svc *rastreo.Servicio
}

// NewController uses the process-wide service, the one that listens to the
// shipment changes.
func NewController() *Controller {
	return &Controller{svc: rastreo.Default()}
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
