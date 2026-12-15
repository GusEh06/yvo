// Package ticket serves the help tickets: /api/v1/envios/{id}/ayuda and
// /api/v1/tickets (issue #19).
package ticket

import (
	"bytes"
	"encoding/json"
	"net/http"

	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/http/controllers/shipment"
	"github.com/GusEh06/yvo/backend/app/http/respond"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tickets"
)

// Controller maps HTTP to the tickets service.
type Controller struct {
	svc    *tickets.Service
	envios *shipments.Service
}

// NewController wires PostgreSQL.
func NewController() *Controller {
	envios := shipments.New()
	return &Controller{svc: tickets.NewService(envios), envios: envios}
}

type meta struct {
	Pagina    int `json:"pagina"`
	PorPagina int `json:"por_pagina"`
	Total     int `json:"total"`
	Paginas   int `json:"paginas"`
}

// Help is POST /api/v1/envios/{envio_id}/ayuda: 201 for a new ticket, 200 for
// the one the shipment already had open.
func (c *Controller) Help(ctx contractshttp.Context) contractshttp.Response {
	actor, err := shipment.ActorDe(ctx, c.envios)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	var body tickets.AyudaInput
	if err := shipment.LeerJSON(ctx, &body); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	ticket, creado, err := c.svc.PedirAyuda(ctx, actor, ctx.Request().Route("envio_id"), body)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	status := http.StatusOK
	if creado {
		status = http.StatusCreated
	}
	return respond.Data(ctx, status, ticket)
}

// Index is GET /api/v1/tickets, scoped by role.
func (c *Controller) Index(ctx contractshttp.Context) contractshttp.Response {
	actor, err := shipment.ActorDe(ctx, c.envios)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	filtro, err := tickets.ParseFiltro(func(key string) string { return ctx.Request().Query(key, "") })
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	items, total, err := c.svc.Listar(ctx, actor, filtro)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	paginas := 0
	if total > 0 {
		paginas = (total + filtro.PorPagina - 1) / filtro.PorPagina
	}
	return respond.List(ctx, items, meta{Pagina: filtro.Pagina, PorPagina: filtro.PorPagina, Total: total, Paginas: paginas})
}

// Show is GET /api/v1/tickets/{ticket_id}.
func (c *Controller) Show(ctx contractshttp.Context) contractshttp.Response {
	actor, err := shipment.ActorDe(ctx, c.envios)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	ticket, err := c.svc.Ver(ctx, actor, ctx.Request().Route("ticket_id"))
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, ticket)
}

// Message is POST /api/v1/tickets/{ticket_id}/mensajes: 201 with the message.
// The client reads the ticket again to see the state.
func (c *Controller) Message(ctx contractshttp.Context) contractshttp.Response {
	actor, err := shipment.ActorDe(ctx, c.envios)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	var body tickets.MensajeInput
	if err := shipment.LeerJSON(ctx, &body); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	msg, err := c.svc.Escribir(ctx, actor, ctx.Request().Route("ticket_id"), body)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusCreated, msg)
}

// Update is PATCH /api/v1/tickets/{ticket_id}: soporte and admin. It answers
// the whole updated ticket.
func (c *Controller) Update(ctx contractshttp.Context) contractshttp.Response {
	actor, err := shipment.ActorDe(ctx, c.envios)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	// Permission first: a participant that sends a field that does not exist is
	// 403, not 422.
	if err := c.svc.PuedeCambiar(actor); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	var fields map[string]json.RawMessage
	if err := shipment.LeerJSON(ctx, &fields); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	var in tickets.ParcheInput
	for key, value := range fields {
		switch key {
		case "estado":
			in.Estado = new(string)
			if err := json.Unmarshal(value, in.Estado); err != nil {
				return shipment.EscribirError(ctx, shipment.Campo(key, "Tiene que ser texto."))
			}
		case "prioridad":
			in.Prioridad = new(string)
			if err := json.Unmarshal(value, in.Prioridad); err != nil {
				return shipment.EscribirError(ctx, shipment.Campo(key, "Tiene que ser texto."))
			}
		case "asignado_a":
			in.AsignadoEnviado = true
			if !bytes.Equal(bytes.TrimSpace(value), []byte("null")) {
				in.AsignadoA = new(string)
				if err := json.Unmarshal(value, in.AsignadoA); err != nil {
					return shipment.EscribirError(ctx, shipment.Campo(key, "Tiene que ser el id de un usuario o null."))
				}
			}
		default:
			return shipment.EscribirError(ctx, shipment.Campo(key, "Ese campo no se puede cambiar."))
		}
	}
	ticket, err := c.svc.Cambiar(ctx, actor, ctx.Request().Route("ticket_id"), in)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, ticket)
}
