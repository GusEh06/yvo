// Package negocio serves /api/v1/negocios/mio and its monthly summary (issue #77).
package negocio

import (
	"context"
	"errors"
	"net/http"

	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/http/middleware"
	"github.com/GusEh06/yvo/backend/app/http/respond"
	"github.com/GusEh06/yvo/backend/app/services/negocios"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

// Controller maps HTTP to the negocios service.
type Controller struct {
	svc       *negocios.Service
	shipments *shipments.Service
}

// NewController wires PostgreSQL.
func NewController() *Controller {
	return &Controller{svc: negocios.New(), shipments: shipments.New()}
}

// Show is GET /api/v1/negocios/mio.
func (c *Controller) Show(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	found, err := c.svc.Mio(context.Context(ctx), actor)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, found)
}

// Summary is GET /api/v1/negocios/mio/resumen?mes=AAAA-MM.
func (c *Controller) Summary(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	summary, err := c.svc.Resumen(context.Context(ctx), actor, ctx.Request().Query("mes", ""))
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, summary)
}

// actor reads negocio_id and the branches from the database, not the token.
func (c *Controller) actor(ctx contractshttp.Context) (shipments.Actor, error) {
	user, ok := middleware.CurrentUser(ctx)
	if !ok {
		return shipments.Actor{}, &respond.HTTPError{Status: http.StatusUnauthorized, Code: respond.CodigoNoAutenticado, Message: "Inicia sesión para continuar."}
	}
	return c.shipments.ActorDe(context.Context(ctx), user)
}

func writeErr(ctx contractshttp.Context, err error) contractshttp.Response {
	var se *shipments.Error
	if errors.As(err, &se) {
		return respond.Error(ctx, se.Status, se.Code, se.Message, se.Details)
	}
	var httpErr *respond.HTTPError
	if errors.As(err, &httpErr) {
		return respond.Error(ctx, httpErr.Status, httpErr.Code, httpErr.Message, nil)
	}
	if log := facades.Log(); log != nil {
		log.Error("negocios: " + err.Error())
	}
	return respond.Error(ctx, http.StatusInternalServerError, respond.CodigoErrorInterno, "No pudimos completar la operación. Inténtalo de nuevo.", nil)
}
