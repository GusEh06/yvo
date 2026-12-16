// Package pago serves /api/v1/pagos and the Stripe webhook (issue #20).
package pago

import (
	"io"
	"net/http"

	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/http/controllers/shipment"
	"github.com/GusEh06/yvo/backend/app/http/respond"
	"github.com/GusEh06/yvo/backend/app/services/payments"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

// Controller maps HTTP to the payments service.
type Controller struct {
	svc    *payments.Service
	envios *shipments.Service
}

// NewController wires PostgreSQL and Stripe.
func NewController() *Controller {
	return &Controller{svc: payments.New(), envios: shipments.New()}
}

// Intent is POST /api/v1/pagos/intencion: 201 with a new pago, 200 with the
// pago that already existed and a fresh client_secret. Repeating it is
// already idempotent, so it does not store the answer (it has the secret).
func (c *Controller) Intent(ctx contractshttp.Context) contractshttp.Response {
	actor, err := shipment.ActorDe(ctx, c.envios)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	var body struct {
		EnvioID string `json:"envio_id"`
	}
	if err := shipment.LeerJSON(ctx, &body); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	pago, nuevo, err := c.svc.Intencion(ctx, actor, body.EnvioID)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	status := http.StatusOK
	if nuevo {
		status = http.StatusCreated
	}
	return respond.Data(ctx, status, pago)
}

// Show is GET /api/v1/pagos/{pago_id}, without client_secret.
func (c *Controller) Show(ctx contractshttp.Context) contractshttp.Response {
	actor, err := shipment.ActorDe(ctx, c.envios)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	pago, err := c.svc.Ver(ctx, actor, ctx.Request().Route("pago_id"))
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, pago)
}

// Webhook is POST /api/v1/webhooks/stripe: no JWT, the Stripe-Signature
// header over the raw body instead.
func (c *Controller) Webhook(ctx contractshttp.Context) contractshttp.Response {
	var raw []byte
	if origin := ctx.Request().Origin(); origin != nil && origin.Body != nil {
		body, err := io.ReadAll(io.LimitReader(origin.Body, 1<<20))
		if err != nil {
			return shipment.EscribirError(ctx, shipment.Campo("cuerpo", "No pudimos leer el cuerpo."))
		}
		raw = body
	}
	if err := c.svc.Webhook(ctx, raw, ctx.Request().Header("Stripe-Signature", "")); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, map[string]bool{"recibido": true})
}
