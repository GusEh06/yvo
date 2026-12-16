// Package shipment serves /api/v1/envios (issue #9).
package shipment

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/http/middleware"
	"github.com/GusEh06/yvo/backend/app/http/respond"
	"github.com/GusEh06/yvo/backend/app/repositories/tariffstore"
	"github.com/GusEh06/yvo/backend/app/services/assignment"
	"github.com/GusEh06/yvo/backend/app/services/payments"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

const rutaCrear = "POST /api/v1/envios"

// Controller maps HTTP to the shipments service.
type Controller struct {
	svc         *shipments.Service
	idempotency func() tariff.Store
	now         func() time.Time
	vencer      func(ctx context.Context)
	pagos       *payments.Service
}

// NewController wires PostgreSQL.
func NewController() *Controller {
	return &Controller{
		svc:         shipments.New(),
		pagos:       payments.New(),
		idempotency: func() tariff.Store { return tariffstore.New() },
		now:         time.Now,
		vencer: func(ctx context.Context) {
			// Expired offers are withdrawn before anyone reads a shipment (#10).
			if _, err := assignment.New().VencerOfertas(ctx, ""); err != nil {
				if log := facades.Log(); log != nil {
					log.Error("ofertas: " + err.Error())
				}
			}
		},
	}
}

type meta struct {
	Pagina    int `json:"pagina"`
	PorPagina int `json:"por_pagina"`
	Total     int `json:"total"`
	Paginas   int `json:"paginas"`
}

// Store is POST /api/v1/envios. It honors Idempotency-Key for 24 hours.
func (c *Controller) Store(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	raw, err := readBody(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	key := strings.TrimSpace(ctx.Request().Header("Idempotency-Key", ""))
	sum := sha256.Sum256(raw)
	hash := hex.EncodeToString(sum[:])
	store := c.idempotency()
	if key != "" {
		if len(key) > 200 {
			return writeErr(ctx, campo("Idempotency-Key", "La clave de idempotencia es demasiado larga."))
		}
		rec, found, err := store.FindIdempotency(ctx, actor.UsuarioID, key, rutaCrear, c.now())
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
	var body shipments.CrearInput
	if err := json.Unmarshal(raw, &body); err != nil {
		return writeErr(ctx, campo("cuerpo", "El cuerpo tiene que ser JSON."))
	}
	envio, err := c.svc.Crear(ctx, actor, body)
	if err != nil {
		return writeErr(ctx, err)
	}
	payload, err := json.Marshal(map[string]any{"datos": envio})
	if err != nil {
		return writeErr(ctx, err)
	}
	if key != "" {
		if err := store.SaveIdempotency(ctx, tariff.Idempotency{
			UsuarioID: actor.UsuarioID, Clave: key, Ruta: rutaCrear, Hash: hash,
			Status: http.StatusCreated, Body: payload, Vence: c.now().Add(24 * time.Hour),
		}); err != nil {
			return writeErr(ctx, err)
		}
	}
	return respond.Raw(ctx, http.StatusCreated, payload)
}

// Index is GET /api/v1/envios, scoped by role.
func (c *Controller) Index(ctx contractshttp.Context) contractshttp.Response {
	return c.list(ctx, false)
}

// AdminIndex is GET /api/v1/admin/envios: the same list without visibility.
func (c *Controller) AdminIndex(ctx contractshttp.Context) contractshttp.Response {
	return c.list(ctx, true)
}

func (c *Controller) list(ctx contractshttp.Context, todos bool) contractshttp.Response {
	c.vencer(ctx)
	actor, err := c.actor(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	filtro, err := shipments.ParseFiltro(func(key string) string { return ctx.Request().Query(key, "") })
	if err != nil {
		return writeErr(ctx, err)
	}
	items, total, err := c.svc.Listar(ctx, actor, filtro, todos)
	if err != nil {
		return writeErr(ctx, err)
	}
	paginas := 0
	if total > 0 {
		paginas = (total + filtro.PorPagina - 1) / filtro.PorPagina
	}
	return respond.List(ctx, items, meta{Pagina: filtro.Pagina, PorPagina: filtro.PorPagina, Total: total, Paginas: paginas})
}

// Show is GET /api/v1/envios/{envio_id}.
func (c *Controller) Show(ctx contractshttp.Context) contractshttp.Response {
	c.vencer(ctx)
	actor, err := c.actor(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	envio, err := c.svc.Ver(ctx, actor, ctx.Request().Route("envio_id"))
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, envio)
}

// Update is PATCH /api/v1/envios/{envio_id}.
func (c *Controller) Update(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	raw, err := readBody(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(raw, &fields); err != nil {
		return writeErr(ctx, campo("cuerpo", "El cuerpo tiene que ser JSON."))
	}
	var in shipments.ParcheInput
	for key, value := range fields {
		switch key {
		case "destinatario_nombre":
			in.DestinatarioNombre = new(string)
			if err := json.Unmarshal(value, in.DestinatarioNombre); err != nil {
				return writeErr(ctx, campo(key, "Tiene que ser texto."))
			}
		case "destinatario_telefono":
			in.DestinatarioTelefono = new(string)
			if err := json.Unmarshal(value, in.DestinatarioTelefono); err != nil {
				return writeErr(ctx, campo(key, "Tiene que ser texto."))
			}
		case "contenido":
			in.Contenido = new(string)
			if err := json.Unmarshal(value, in.Contenido); err != nil {
				return writeErr(ctx, campo(key, "Tiene que ser texto."))
			}
		case "notas":
			in.NotasEnviada = true
			if err := json.Unmarshal(value, &in.Notas); err != nil {
				return writeErr(ctx, campo(key, "Tiene que ser texto o null."))
			}
		case "origen", "destino", "tamano", "valor_declarado", "quiere_seguro", "cotizacion_id":
			return writeErr(ctx, campo(key, "Eso no se cambia aquí: manda otra cotización a /cotizar."))
		default:
			return writeErr(ctx, campo(key, "Ese campo no se puede cambiar."))
		}
	}
	envio, err := c.svc.Parchar(ctx, actor, ctx.Request().Route("envio_id"), in)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, envio)
}

// Quote is POST /api/v1/envios/{envio_id}/cotizar.
func (c *Controller) Quote(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	var body struct {
		CotizacionID string `json:"cotizacion_id"`
	}
	if err := decode(ctx, &body); err != nil {
		return writeErr(ctx, err)
	}
	envio, err := c.svc.Cotizar(ctx, actor, ctx.Request().Route("envio_id"), body.CotizacionID)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, envio)
}

// Confirm is POST /api/v1/envios/{envio_id}/confirmar. The PIN goes out once.
func (c *Controller) Confirm(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	id := ctx.Request().Route("envio_id")
	result, err := c.svc.Confirmar(ctx, actor, id)
	if errors.Is(err, shipments.ErrPagoPendiente) && c.pagos != nil {
		// Stripe (#20): either Stripe already took the money and confirmar
		// runs again, or the answer is 402 with the PaymentIntent.
		pago, pagado, perr := c.pagos.Cobro(ctx, actor, id)
		if perr != nil {
			return writeErr(ctx, perr)
		}
		if !pagado {
			return writeErr(ctx, payments.PagoRequerido(pago))
		}
		result, err = c.svc.Confirmar(ctx, actor, id)
	}
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, result)
}

// Cancel is POST /api/v1/envios/{envio_id}/cancelar.
func (c *Controller) Cancel(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	var body struct {
		Motivo string `json:"motivo"`
	}
	if err := decode(ctx, &body); err != nil {
		return writeErr(ctx, err)
	}
	envio, err := c.svc.Cancelar(ctx, actor, ctx.Request().Route("envio_id"), body.Motivo)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, envio)
}

// Timeline is GET /api/v1/envios/{envio_id}/linea-de-tiempo.
func (c *Controller) Timeline(ctx contractshttp.Context) contractshttp.Response {
	c.vencer(ctx)
	actor, err := c.actor(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	eventos, err := c.svc.LineaDeTiempo(ctx, actor, ctx.Request().Route("envio_id"))
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, eventos)
}

func (c *Controller) actor(ctx contractshttp.Context) (shipments.Actor, error) {
	user, ok := middleware.CurrentUser(ctx)
	if !ok {
		return shipments.Actor{}, &respond.HTTPError{Status: http.StatusUnauthorized, Code: respond.CodigoNoAutenticado, Message: "Inicia sesión para continuar."}
	}
	return c.svc.ActorDe(context.Context(ctx), user)
}

func decode(ctx contractshttp.Context, out any) error {
	raw, err := readBody(ctx)
	if err != nil {
		return err
	}
	if err := json.Unmarshal(raw, out); err != nil {
		return campo("cuerpo", "El cuerpo tiene que ser JSON.")
	}
	return nil
}

func readBody(ctx contractshttp.Context) ([]byte, error) {
	origin := ctx.Request().Origin()
	if origin == nil || origin.Body == nil {
		return []byte("{}"), nil
	}
	raw, err := io.ReadAll(io.LimitReader(origin.Body, 1<<20))
	if err != nil {
		return nil, campo("cuerpo", "No pudimos leer el cuerpo.")
	}
	if strings.TrimSpace(string(raw)) == "" {
		return []byte("{}"), nil
	}
	return raw, nil
}

func campo(name, message string) *shipments.Error {
	return &shipments.Error{
		Status: http.StatusUnprocessableEntity, Code: respond.CodigoValidacion, Message: "Revisa los campos marcados.",
		Details: map[string]any{"campos": []shipments.Campo{{Campo: name, Mensaje: message}}},
	}
}

func writeErr(ctx contractshttp.Context, err error) contractshttp.Response {
	var se *shipments.Error
	if errors.As(err, &se) {
		return respond.Error(ctx, se.Status, se.Code, se.Message, se.Details)
	}
	var te *tariff.Error
	if errors.As(err, &te) {
		return respond.Error(ctx, te.Status, te.Code, te.Message, te.Details)
	}
	var httpErr *respond.HTTPError
	if errors.As(err, &httpErr) {
		return respond.Error(ctx, httpErr.Status, httpErr.Code, httpErr.Message, nil)
	}
	if log := facades.Log(); log != nil {
		log.Error("envios: " + err.Error())
	}
	return respond.Error(ctx, http.StatusInternalServerError, respond.CodigoErrorInterno, "No pudimos completar la operación. Inténtalo de nuevo.", nil)
}

// ActorDe resolves the authenticated caller for other controllers.
func ActorDe(ctx contractshttp.Context, svc *shipments.Service) (shipments.Actor, error) {
	user, ok := middleware.CurrentUser(ctx)
	if !ok {
		return shipments.Actor{}, &respond.HTTPError{Status: http.StatusUnauthorized, Code: respond.CodigoNoAutenticado, Message: "Inicia sesión para continuar."}
	}
	return svc.ActorDe(context.Context(ctx), user)
}

// LeerJSON decodes the JSON body (an empty body is {}).
func LeerJSON(ctx contractshttp.Context, out any) error { return decode(ctx, out) }

// Campo is a 422 VALIDACION for one field.
func Campo(name, message string) *shipments.Error { return campo(name, message) }

// EscribirError writes a contract error, or 500 ERROR_INTERNO after logging.
func EscribirError(ctx contractshttp.Context, err error) contractshttp.Response {
	return writeErr(ctx, err)
}
