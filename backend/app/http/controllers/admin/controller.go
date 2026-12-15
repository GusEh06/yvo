// Package admin serves the account routes of the admin area:
// GET and POST /api/v1/admin/usuarios and PATCH /api/v1/admin/repartidores/{usuario_id}.
// The routes mount Authenticate, RequireActive and RequireRoles(admin).
package admin

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/http/controllers/shipment"
	"github.com/GusEh06/yvo/backend/app/http/middleware"
	"github.com/GusEh06/yvo/backend/app/http/respond"
	"github.com/GusEh06/yvo/backend/app/repositories/tariffstore"
	"github.com/GusEh06/yvo/backend/app/services/assignment"
	authsvc "github.com/GusEh06/yvo/backend/app/services/auth"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

const rutaCrear = "POST /api/v1/admin/usuarios"

// Controller maps HTTP to the auth service and the courier profile.
type Controller struct {
	svc         *authsvc.Service
	asignacion  *assignment.Service
	idempotency func() tariff.Store
	now         func() time.Time
}

func NewController() *Controller {
	return &Controller{
		svc:         authsvc.NewService(),
		asignacion:  assignment.New(),
		idempotency: func() tariff.Store { return tariffstore.New() },
		now:         time.Now,
	}
}

type meta struct {
	Pagina    int `json:"pagina"`
	PorPagina int `json:"por_pagina"`
	Total     int `json:"total"`
	Paginas   int `json:"paginas"`
}

// Index is GET /api/v1/admin/usuarios.
func (c *Controller) Index(ctx contractshttp.Context) contractshttp.Response {
	filtro, err := authsvc.ParseFiltroUsuarios(func(key string) string { return ctx.Request().Query(key, "") })
	if err != nil {
		return writeErr(ctx, err)
	}
	items, total, err := c.svc.ListarUsuarios(filtro)
	if err != nil {
		return writeErr(ctx, err)
	}
	paginas := 0
	if total > 0 {
		paginas = (total + filtro.PorPagina - 1) / filtro.PorPagina
	}
	return respond.List(ctx, items, meta{Pagina: filtro.Pagina, PorPagina: filtro.PorPagina, Total: total, Paginas: paginas})
}

// Store is POST /api/v1/admin/usuarios. It honors Idempotency-Key for 24 hours.
func (c *Controller) Store(ctx contractshttp.Context) contractshttp.Response {
	actor, ok := middleware.CurrentUser(ctx)
	if !ok {
		return respond.Error(ctx, http.StatusUnauthorized, respond.CodigoNoAutenticado, "Inicia sesión para continuar.", nil)
	}
	raw, err := readBody(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	key := strings.TrimSpace(ctx.Request().Header("Idempotency-Key", ""))
	sum := sha256.Sum256(raw)
	hash := hex.EncodeToString(sum[:])
	store := c.idempotency()
	usuarioID := actor.ID.String()
	if key != "" {
		if len(key) > 200 {
			return respond.Validacion(ctx, []authsvc.Campo{{Campo: "Idempotency-Key", Mensaje: "La clave de idempotencia es demasiado larga."}})
		}
		rec, found, err := store.FindIdempotency(ctx, usuarioID, key, rutaCrear, c.now())
		if err != nil {
			return writeErr(ctx, err)
		}
		if found {
			if rec.Hash != hash {
				return respond.Error(ctx, http.StatusConflict, "IDEMPOTENCIA_EN_CONFLICTO", "Esa clave ya se usó con otro cuerpo.", nil)
			}
			return respond.Raw(ctx, rec.Status, rec.Body)
		}
	}
	var in authsvc.CrearUsuarioInput
	if err := jsonDe(raw, &in); err != nil {
		return writeErr(ctx, err)
	}
	usuario, err := c.svc.CrearUsuario(in)
	if err != nil {
		return writeErr(ctx, err)
	}
	payload, err := marshalDatos(usuario)
	if err != nil {
		return writeErr(ctx, err)
	}
	if key != "" {
		if err := store.SaveIdempotency(ctx, tariff.Idempotency{
			UsuarioID: usuarioID, Clave: key, Ruta: rutaCrear, Hash: hash,
			Status: http.StatusCreated, Body: payload, Vence: c.now().Add(24 * time.Hour),
		}); err != nil {
			return writeErr(ctx, err)
		}
	}
	return respond.Raw(ctx, http.StatusCreated, payload)
}

// Approve is PATCH /api/v1/admin/repartidores/{usuario_id}: answers the courier profile.
func (c *Controller) Approve(ctx contractshttp.Context) contractshttp.Response {
	id := ctx.Request().Route("usuario_id")
	raw, err := readBody(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	var in authsvc.AprobarRepartidorInput
	if err := jsonDe(raw, &in); err != nil {
		return writeErr(ctx, err)
	}
	if err := c.svc.AprobarRepartidor(id, in); err != nil {
		return writeErr(ctx, err)
	}
	perfil, err := c.asignacion.Perfil(context.Context(ctx), id)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, perfil)
}

func readBody(ctx contractshttp.Context) ([]byte, error) {
	origin := ctx.Request().Origin()
	if origin == nil || origin.Body == nil {
		return []byte("{}"), nil
	}
	raw, err := io.ReadAll(io.LimitReader(origin.Body, 1<<20))
	if err != nil {
		return nil, shipment.Campo("cuerpo", "No pudimos leer el cuerpo.")
	}
	if strings.TrimSpace(string(raw)) == "" {
		return []byte("{}"), nil
	}
	return raw, nil
}

// writeErr writes a contract error from the auth service; the shared writer
// handles the courier profile and the tariff store, and logs anything else as 500.
func writeErr(ctx contractshttp.Context, err error) contractshttp.Response {
	var failure *authsvc.Failure
	if errors.As(err, &failure) {
		if len(failure.Campos) > 0 {
			return respond.Validacion(ctx, failure.Campos)
		}
		return respond.Error(ctx, failure.Status, failure.Codigo, failure.Mensaje, failure.Detalles)
	}
	return shipment.EscribirError(ctx, err)
}
