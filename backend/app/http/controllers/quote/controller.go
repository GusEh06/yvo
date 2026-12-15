package quote

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/http/middleware"
	"github.com/GusEh06/yvo/backend/app/http/respond"
	"github.com/GusEh06/yvo/backend/app/repositories/tariffstore"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// Controller serves quotes, the route preview, public config and tariff versions.
type Controller struct {
	store    func(context.Context) (tariff.Store, error)
	now      func() time.Time
	provider func() (tariff.RouteProvider, error)
	vigencia func() time.Duration
}

// NewController wires the PostgreSQL store and MAPS_PROVIDER.
func NewController() *Controller {
	return &Controller{
		store: func(context.Context) (tariff.Store, error) {
			return tariffstore.New(), nil
		},
		now: time.Now,
		provider: func() (tariff.RouteProvider, error) {
			return tariff.ProviderFromEnv(os.Getenv, &http.Client{Timeout: 10 * time.Second})
		},
		vigencia: vigenciaFromEnv,
	}
}

type quoteBody struct {
	Origen         tariff.Direccion `json:"origen"`
	Destino        tariff.Direccion `json:"destino"`
	Tamano         string           `json:"tamano"`
	ValorDeclarado string           `json:"valor_declarado"`
	QuiereSeguro   bool             `json:"quiere_seguro"`
	SucursalID     *string          `json:"sucursal_id"`
}

type routeBody struct {
	Origen  tariff.LatLng `json:"origen"`
	Destino tariff.LatLng `json:"destino"`
}

type versionBody struct {
	VigenteDesde  string        `json:"vigente_desde"`
	Configuracion tariff.Config `json:"configuracion"`
}

type versionDTO struct {
	ID            string        `json:"id"`
	Version       int           `json:"version"`
	VigenteDesde  string        `json:"vigente_desde"`
	VigenteHasta  *string       `json:"vigente_hasta"`
	Configuracion tariff.Config `json:"configuracion"`
	CreadaPor     *string       `json:"creada_por"`
	CreadaEn      string        `json:"creada_en"`
}

type meta struct {
	Pagina    int `json:"pagina"`
	PorPagina int `json:"por_pagina"`
	Total     int `json:"total"`
	Paginas   int `json:"paginas"`
}

// Store is POST /api/v1/cotizaciones.
func (c *Controller) Store(ctx contractshttp.Context) contractshttp.Response {
	return c.withCreate(ctx, "POST /api/v1/cotizaciones", func(actor tariff.Actor, raw []byte) (int, any, error) {
		var body quoteBody
		if err := json.Unmarshal(raw, &body); err != nil {
			return 0, nil, field("cuerpo", "El cuerpo tiene que ser JSON.")
		}
		svc, err := c.service(ctx)
		if err != nil {
			return 0, nil, err
		}
		quote, err := svc.Cotizar(ctx, actor, tariff.Solicitud{
			Origen: body.Origen, Destino: body.Destino, Tamano: body.Tamano,
			ValorDeclarado: body.ValorDeclarado, QuiereSeguro: body.QuiereSeguro, SucursalID: body.SucursalID,
		})
		if err != nil {
			return 0, nil, err
		}
		return 201, quote, nil
	})
}

// Show is GET /api/v1/cotizaciones/{cotizacion_id}.
func (c *Controller) Show(ctx contractshttp.Context) contractshttp.Response {
	actor, ok := actorFrom(ctx)
	if !ok {
		return respond.Error(ctx, 401, "NO_AUTENTICADO", "Inicia sesión para continuar.", nil)
	}
	svc, err := c.service(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	quote, err := svc.Ver(ctx, actor, ctx.Request().Route("cotizacion_id"))
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, 200, quote)
}

// Route is POST /api/v1/geo/ruta: every role but repartidor, like geocodificar.
func (c *Controller) Route(ctx contractshttp.Context) contractshttp.Response {
	if err := requireRoles(ctx, "persona", "negocio", "sucursal", "soporte", "admin"); err != nil {
		return writeErr(ctx, err)
	}
	return c.route(ctx)
}

func (c *Controller) route(ctx contractshttp.Context) contractshttp.Response {
	actor, ok := actorFrom(ctx)
	if !ok {
		return respond.Error(ctx, 401, "NO_AUTENTICADO", "Inicia sesión para continuar.", nil)
	}
	raw, err := readBody(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	var body routeBody
	if err := json.Unmarshal(raw, &body); err != nil {
		return writeErr(ctx, field("cuerpo", "El cuerpo tiene que ser JSON."))
	}
	svc, err := c.service(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	result, err := svc.Ruta(ctx, actor, body.Origen, body.Destino)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, 200, result)
}

// Public is GET /api/v1/config/publica.
func (c *Controller) Public(ctx contractshttp.Context) contractshttp.Response {
	version, err := c.openVersion(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, 200, publicConfig(version.Config))
}

// Index is GET /api/v1/admin/tarifas.
func (c *Controller) Index(ctx contractshttp.Context) contractshttp.Response {
	if err := requireRoles(ctx, "admin", "soporte"); err != nil {
		return writeErr(ctx, err)
	}
	page, per, err := pageQuery(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	store, err := c.store(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	items, total, err := store.ListVersions(ctx, page, per)
	if err != nil {
		return writeErr(ctx, err)
	}
	out := make([]versionDTO, 0, len(items))
	for _, item := range items {
		out = append(out, toVersionDTO(item))
	}
	pages := 0
	if per > 0 && total > 0 {
		pages = (total + per - 1) / per
	}
	return respond.List(ctx, out, meta{Pagina: page, PorPagina: per, Total: total, Paginas: pages})
}

// Current is GET /api/v1/admin/tarifas/vigente.
func (c *Controller) Current(ctx contractshttp.Context) contractshttp.Response {
	if err := requireRoles(ctx, "admin", "soporte"); err != nil {
		return writeErr(ctx, err)
	}
	version, err := c.openVersion(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, 200, toVersionDTO(version))
}

// CreateVersion is POST /api/v1/admin/tarifas.
func (c *Controller) CreateVersion(ctx contractshttp.Context) contractshttp.Response {
	return c.withCreate(ctx, "POST /api/v1/admin/tarifas", func(actor tariff.Actor, raw []byte) (int, any, error) {
		if actor.Rol != "admin" {
			return 0, nil, &tariff.Error{Status: 403, Code: "PROHIBIDO", Message: "Solo un admin publica una tarifa."}
		}
		var body versionBody
		if err := json.Unmarshal(raw, &body); err != nil {
			return 0, nil, field("cuerpo", "El cuerpo tiene que ser JSON.")
		}
		desde, err := time.Parse(time.RFC3339, body.VigenteDesde)
		if err != nil {
			return 0, nil, field("vigente_desde", "La fecha tiene que incluir la zona horaria.")
		}
		if _, err := tariff.ParseConfig(body.Configuracion); err != nil {
			return 0, nil, field("configuracion", "La configuración tiene que traer las claves de precio.")
		}
		store, err := c.store(ctx)
		if err != nil {
			return 0, nil, err
		}
		created, err := store.CreateVersion(ctx, desde, body.Configuracion, actor.UsuarioID, c.now())
		if err != nil {
			return 0, nil, err
		}
		return 201, toVersionDTO(created), nil
	})
}

func (c *Controller) withCreate(ctx contractshttp.Context, route string, run func(tariff.Actor, []byte) (int, any, error)) contractshttp.Response {
	actor, ok := actorFrom(ctx)
	if !ok {
		return respond.Error(ctx, 401, "NO_AUTENTICADO", "Inicia sesión para continuar.", nil)
	}
	raw, err := readBody(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	store, err := c.store(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	key := strings.TrimSpace(ctx.Request().Header("Idempotency-Key", ""))
	sum := sha256.Sum256(raw)
	hash := hex.EncodeToString(sum[:])
	if key != "" {
		if len(key) > 200 {
			return writeErr(ctx, field("Idempotency-Key", "La clave de idempotencia es demasiado larga."))
		}
		rec, found, err := store.FindIdempotency(ctx, actor.UsuarioID, key, route, c.now())
		if err != nil {
			return writeErr(ctx, err)
		}
		if found {
			if rec.Hash != hash {
				return respond.Error(ctx, 409, "IDEMPOTENCIA_EN_CONFLICTO", "Esa clave ya se usó con otro cuerpo.", nil)
			}
			return respond.Raw(ctx, rec.Status, rec.Body)
		}
	}
	status, datos, err := run(actor, raw)
	if err != nil {
		return writeErr(ctx, err)
	}
	payload, err := json.Marshal(map[string]any{"datos": datos})
	if err != nil {
		return writeErr(ctx, err)
	}
	if key != "" {
		if err := store.SaveIdempotency(ctx, tariff.Idempotency{
			UsuarioID: actor.UsuarioID, Clave: key, Ruta: route, Hash: hash,
			Status: status, Body: payload, Vence: c.now().Add(24 * time.Hour),
		}); err != nil {
			return writeErr(ctx, err)
		}
	}
	return respond.Raw(ctx, status, payload)
}

func (c *Controller) service(ctx contractshttp.Context) (*tariff.Service, error) {
	store, err := c.store(ctx)
	if err != nil {
		return nil, err
	}
	provider, err := c.provider()
	if err != nil {
		return nil, err
	}
	return tariff.NewService(store, provider, c.now, c.vigencia()), nil
}

func (c *Controller) openVersion(ctx contractshttp.Context) (tariff.Version, error) {
	store, err := c.store(ctx)
	if err != nil {
		return tariff.Version{}, err
	}
	version, err := store.Vigente(ctx, c.now())
	if err != nil {
		if errors.Is(err, tariff.ErrNoTariff) {
			return tariff.Version{}, &tariff.Error{Status: 503, Code: "PROVEEDOR_NO_DISPONIBLE", Message: "No hay una tarifa vigente."}
		}
		return tariff.Version{}, err
	}
	return version, nil
}

func actorFrom(ctx contractshttp.Context) (tariff.Actor, bool) {
	principal, ok := middleware.Current(ctx)
	if !ok {
		return tariff.Actor{}, false
	}
	return tariff.Actor{
		UsuarioID: principal.UsuarioID, Rol: principal.Rol,
		NegocioID: principal.NegocioID, SucursalIDs: principal.SucursalIDs,
	}, true
}

func requireRoles(ctx contractshttp.Context, roles ...string) error {
	actor, ok := actorFrom(ctx)
	if !ok {
		return &tariff.Error{Status: 401, Code: "NO_AUTENTICADO", Message: "Inicia sesión para continuar."}
	}
	for _, role := range roles {
		if actor.Rol == role {
			return nil
		}
	}
	return &tariff.Error{Status: 403, Code: "PROHIBIDO", Message: "No tienes permiso para esto."}
}

func pageQuery(ctx contractshttp.Context) (int, int, error) {
	page := 1
	per := 20
	if raw := ctx.Request().Query("pagina", ""); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 {
			return 0, 0, field("pagina", "La página empieza en 1.")
		}
		page = n
	}
	if raw := ctx.Request().Query("por_pagina", ""); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 || n > 100 {
			return 0, 0, field("por_pagina", "por_pagina va de 1 a 100.")
		}
		per = n
	}
	return page, per, nil
}

func readBody(ctx contractshttp.Context) ([]byte, error) {
	origin := ctx.Request().Origin()
	if origin == nil || origin.Body == nil {
		return []byte("{}"), nil
	}
	raw, err := io.ReadAll(io.LimitReader(origin.Body, 1<<20))
	if err != nil {
		return nil, field("cuerpo", "No pudimos leer el cuerpo.")
	}
	if len(strings.TrimSpace(string(raw))) == 0 {
		return []byte("{}"), nil
	}
	return raw, nil
}

func writeErr(ctx contractshttp.Context, err error) contractshttp.Response {
	var te *tariff.Error
	if errors.As(err, &te) {
		return respond.Error(ctx, te.Status, te.Code, te.Message, te.Details)
	}
	var httpErr *respond.HTTPError
	if errors.As(err, &httpErr) {
		return respond.Error(ctx, httpErr.Status, httpErr.Code, httpErr.Message, nil)
	}
	return respond.Error(ctx, 503, "PROVEEDOR_NO_DISPONIBLE", "No pudimos completar la solicitud.", nil)
}

func field(name, message string) *tariff.Error {
	return &tariff.Error{
		Status: 422, Code: "VALIDACION", Message: "Revisa los campos marcados.",
		Details: map[string]any{"campos": []tariff.Campo{{Campo: name, Mensaje: message}}},
	}
}

func toVersionDTO(item tariff.Version) versionDTO {
	dto := versionDTO{
		ID: item.ID, Version: item.Version, VigenteDesde: tariff.FormatTime(item.VigenteDesde),
		Configuracion: item.Config, CreadaPor: item.CreadaPor, CreadaEn: tariff.FormatTime(item.CreadaEn),
	}
	if item.VigenteHasta != nil {
		formatted := tariff.FormatTime(*item.VigenteHasta)
		dto.VigenteHasta = &formatted
	}
	return dto
}

func publicConfig(cfg tariff.Config) map[string]any {
	maps := strings.ToLower(strings.TrimSpace(os.Getenv("MAPS_PROVIDER")))
	if maps == "" {
		maps = "mock"
	}
	payments := strings.ToLower(strings.TrimSpace(os.Getenv("PAYMENTS_PROVIDER")))
	if payments == "" {
		payments = "mock"
	}
	var mapID any
	if maps == "google" {
		mapID = emptyNil(os.Getenv("GOOGLE_MAPS_MAP_ID"))
	}
	var publishable any
	if payments == "stripe" {
		publishable = emptyNil(os.Getenv("STRIPE_PUBLISHABLE_KEY"))
	}
	return map[string]any{
		"moneda":  "PAB",
		"simbolo": "B/.",
		"mapa": map[string]any{
			"proveedor":         maps,
			"map_id":            mapID,
			"usa_datos_ejemplo": maps != "google",
		},
		"pagos": map[string]any{
			"proveedor":        payments,
			"clave_publicable": publishable,
		},
		"cobertura_km_max": cfg.KmMax,
		"km_cerca":         kmCerca(),
		"tamanos": []map[string]string{
			{"valor": "sobre", "etiqueta": "Sobre", "multiplicador": scale2(cfg.Tamanos.Sobre)},
			{"valor": "pequeno", "etiqueta": "Pequeño", "multiplicador": scale2(cfg.Tamanos.Pequeno)},
			{"valor": "mediano", "etiqueta": "Mediano", "multiplicador": scale2(cfg.Tamanos.Mediano)},
			{"valor": "grande", "etiqueta": "Grande", "multiplicador": scale2(cfg.Tamanos.Grande)},
		},
	}
}

func scale2(raw string) string {
	d, err := tariff.Parse(raw)
	if err != nil {
		return raw
	}
	return d.StringN(2)
}

func emptyNil(value string) any {
	value = strings.TrimSpace(value)
	if value == "" {
		return nil
	}
	return value
}

func kmCerca() string {
	raw := strings.TrimSpace(os.Getenv("KM_CERCA"))
	if raw == "" {
		return "0.400"
	}
	d, err := tariff.Parse(raw)
	if err != nil {
		return "0.400"
	}
	return d.StringN(3)
}

func vigenciaFromEnv() time.Duration {
	raw := strings.TrimSpace(os.Getenv("TARIFA_VIGENCIA_MINUTOS"))
	if raw == "" {
		return 30 * time.Minute
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n <= 0 {
		return 30 * time.Minute
	}
	return time.Duration(n) * time.Minute
}
