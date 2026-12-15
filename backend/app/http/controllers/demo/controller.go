// Package demo serves /api/v1/demo/* (issue #52): the published demo route
// and the server-side simulator that walks it.
package demo

import (
	"net/http"

	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/http/controllers/shipment"
	"github.com/GusEh06/yvo/backend/app/http/respond"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/simulator"
)

// Controller maps HTTP to the simulator service.
type Controller struct {
	envios    *shipments.Service
	simulador *simulator.Service
}

// NewController wires PostgreSQL and the process-wide simulator.
func NewController() *Controller {
	return &Controller{envios: shipments.New(), simulador: simulator.Default()}
}

// Route is GET /api/v1/demo/ruta-ciudad-de-panama (any signed-in account).
func (c *Controller) Route(ctx contractshttp.Context) contractshttp.Response {
	return respond.Data(ctx, http.StatusOK, simulator.RutaDemo())
}

// Start is POST /api/v1/demo/simulador/iniciar (admin).
func (c *Controller) Start(ctx contractshttp.Context) contractshttp.Response {
	actor, err := shipment.ActorDe(ctx, c.envios)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	var body simulator.IniciarInput
	if err := shipment.LeerJSON(ctx, &body); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	inicio, err := c.simulador.Iniciar(ctx, actor, body)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusAccepted, inicio)
}

// Stop is POST /api/v1/demo/simulador/detener (admin).
func (c *Controller) Stop(ctx contractshttp.Context) contractshttp.Response {
	var body simulator.DetenerInput
	if err := shipment.LeerJSON(ctx, &body); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	res, err := c.simulador.Detener(ctx, body)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, res)
}

// Show is GET /api/v1/demo/simulador/{envio_id} (admin).
func (c *Controller) Show(ctx contractshttp.Context) contractshttp.Response {
	ses, err := c.simulador.Estado(ctx, ctx.Request().Route("envio_id"))
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, ses)
}
