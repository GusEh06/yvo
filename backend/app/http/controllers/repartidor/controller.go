// Package repartidor serves the assignment (issue #10) and the courier flow
// (issue #11): /repartidor/*, the courier actions on /envios/{id}/*, the
// manual and automatic /asignar, /admin/repartidores/disponibles, the PIN
// regeneration and the stored photos.
package repartidor

import (
	"errors"
	"io"
	"math"
	"mime/multipart"
	"net/http"
	"strconv"
	"strings"

	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/http/controllers/shipment"
	"github.com/GusEh06/yvo/backend/app/http/respond"
	"github.com/GusEh06/yvo/backend/app/services/assignment"
	"github.com/GusEh06/yvo/backend/app/services/courier"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

// Controller maps HTTP to the assignment and courier services.
type Controller struct {
	envios     *shipments.Service
	asignacion *assignment.Service
	repartidor *courier.Service
}

// NewController wires PostgreSQL and the local photo store.
func NewController() *Controller {
	envios := shipments.New()
	return &Controller{
		envios:     envios,
		asignacion: assignment.NewService(envios),
		repartidor: courier.NewService(envios, courier.Disco{}),
	}
}

func (c *Controller) actor(ctx contractshttp.Context) (shipments.Actor, error) {
	return shipment.ActorDe(ctx, c.envios)
}

func envioID(ctx contractshttp.Context) string { return ctx.Request().Route("envio_id") }

// Assign is POST /api/v1/envios/{envio_id}/asignar (soporte, admin).
func (c *Controller) Assign(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	var body assignment.AsignarInput
	if err := shipment.LeerJSON(ctx, &body); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	envio, err := c.asignacion.Asignar(ctx, actor, envioID(ctx), body)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, envio)
}

// Available is GET /api/v1/admin/repartidores/disponibles?lat=&lng= (soporte, admin).
func (c *Controller) Available(ctx contractshttp.Context) contractshttp.Response {
	lat, errLat := queryFloat(ctx, "lat")
	lng, errLng := queryFloat(ctx, "lng")
	var campos []shipments.Campo
	if errLat != nil {
		campos = append(campos, shipments.Campo{Campo: "lat", Mensaje: "La latitud tiene que ser un número."})
	}
	if errLng != nil {
		campos = append(campos, shipments.Campo{Campo: "lng", Mensaje: "La longitud tiene que ser un número."})
	}
	if len(campos) > 0 {
		return shipment.EscribirError(ctx, shipments.ErrCampos(campos))
	}
	items, err := c.asignacion.Disponibles(ctx, lat, lng)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, items)
}

func queryFloat(ctx contractshttp.Context, key string) (*float64, error) {
	raw := strings.TrimSpace(ctx.Request().Query(key, ""))
	if raw == "" {
		return nil, nil
	}
	v, err := strconv.ParseFloat(raw, 64)
	if err != nil || math.IsNaN(v) || math.IsInf(v, 0) {
		return nil, errors.New("not a number")
	}
	return &v, nil
}

// Me is GET /api/v1/repartidor/yo.
func (c *Controller) Me(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	perfil, err := c.asignacion.Perfil(ctx, actor.UsuarioID)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, perfil)
}

// Availability is PATCH /api/v1/repartidor/disponibilidad.
func (c *Controller) Availability(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	var body assignment.DisponibilidadInput
	if err := shipment.LeerJSON(ctx, &body); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	perfil, err := c.asignacion.CambiarDisponibilidad(ctx, actor, body)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, perfil)
}

// Offers is GET /api/v1/repartidor/ofertas.
func (c *Controller) Offers(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	ofertas, err := c.asignacion.Ofertas(ctx, actor)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, ofertas)
}

// Accept is POST /api/v1/repartidor/ofertas/{envio_id}/aceptar.
func (c *Controller) Accept(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	envio, err := c.asignacion.Aceptar(ctx, actor, envioID(ctx))
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, envio)
}

// Reject is POST /api/v1/repartidor/ofertas/{envio_id}/rechazar.
func (c *Controller) Reject(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	var body struct {
		Motivo string `json:"motivo"`
	}
	if err := shipment.LeerJSON(ctx, &body); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	if err := c.asignacion.Rechazar(ctx, actor, envioID(ctx), body.Motivo); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, map[string]bool{"rechazada": true})
}

// Active is GET /api/v1/repartidor/envio-activo: the Envio, or datos null.
func (c *Controller) Active(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	envio, err := c.repartidor.EnvioActivo(ctx, actor)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	if envio == nil {
		return respond.Data(ctx, http.StatusOK, nil)
	}
	return respond.Data(ctx, http.StatusOK, envio)
}

// Pickup is POST /api/v1/envios/{envio_id}/recogida (multipart: foto, lat, lng).
func (c *Controller) Pickup(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	form, err := leerFormulario(ctx, false)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	envio, err := c.repartidor.Recoger(ctx, actor, envioID(ctx), form.foto, form.punto)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, envio)
}

// InTransit is POST /api/v1/envios/{envio_id}/en-camino.
func (c *Controller) InTransit(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	envio, err := c.repartidor.EnCamino(ctx, actor, envioID(ctx))
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, envio)
}

// Location is POST /api/v1/envios/{envio_id}/ubicacion.
func (c *Controller) Location(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	var body courier.UbicacionInput
	if err := shipment.LeerJSON(ctx, &body); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	res, err := c.repartidor.Ubicar(ctx, actor, envioID(ctx), body)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, res)
}

// Deliver is POST /api/v1/envios/{envio_id}/entrega (multipart: foto, lat, lng, pin).
func (c *Controller) Deliver(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	form, err := leerFormulario(ctx, true)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	envio, err := c.repartidor.Entregar(ctx, actor, envioID(ctx), form.foto, form.punto, form.pin)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, envio)
}

// RegeneratePin is POST /api/v1/envios/{envio_id}/pin/regenerar (soporte, admin).
func (c *Controller) RegeneratePin(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	res, err := c.repartidor.RegenerarPin(ctx, actor, envioID(ctx))
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, res)
}

type cuerpoMotivo struct {
	Motivo string `json:"motivo"`
}

// Incident is POST /api/v1/envios/{envio_id}/incidencia (courier, soporte, admin).
func (c *Controller) Incident(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	var body cuerpoMotivo
	if err := shipment.LeerJSON(ctx, &body); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	envio, err := c.repartidor.Incidencia(ctx, actor, envioID(ctx), body.Motivo)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, envio)
}

// ResolveIncident is POST /api/v1/envios/{envio_id}/incidencia/resolver (soporte, admin).
func (c *Controller) ResolveIncident(ctx contractshttp.Context) contractshttp.Response {
	actor, err := c.actor(ctx)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	var body cuerpoMotivo
	if err := shipment.LeerJSON(ctx, &body); err != nil {
		return shipment.EscribirError(ctx, err)
	}
	envio, err := c.repartidor.ResolverIncidencia(ctx, actor, envioID(ctx), body.Motivo)
	if err != nil {
		return shipment.EscribirError(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, envio)
}

// Photo is GET /api/v1/archivos/fotos/{nombre}: a stored pickup or delivery photo.
func (c *Controller) Photo(ctx contractshttp.Context) contractshttp.Response {
	ruta, ok := courier.RutaFoto(ctx.Request().Route("nombre"))
	if !ok {
		return respond.Error(ctx, http.StatusNotFound, "NO_ENCONTRADO", "No encontramos esa foto.", nil)
	}
	if !existe(ruta) {
		return respond.Error(ctx, http.StatusNotFound, "NO_ENCONTRADO", "No encontramos esa foto.", nil)
	}
	return ctx.Response().File(ruta)
}

type formulario struct {
	foto  courier.Foto
	punto courier.Punto
	pin   string
}

// leerFormulario reads the multipart body: foto (jpeg or png, at most 5 MB),
// lat, lng and, for the delivery, pin. All field errors come back together.
func leerFormulario(ctx contractshttp.Context, conPin bool) (formulario, error) {
	req := ctx.Request().Origin()
	if req == nil || !strings.HasPrefix(strings.ToLower(req.Header.Get("Content-Type")), "multipart/form-data") {
		return formulario{}, shipment.Campo("foto", "Manda la foto como multipart/form-data.")
	}
	if req.MultipartForm == nil {
		if err := req.ParseMultipartForm(1 << 20); err != nil {
			return formulario{}, shipment.Campo("foto", "No pudimos leer el formulario.")
		}
	}
	var (
		out    formulario
		campos []shipments.Campo
	)
	valor := func(key string) string {
		if vs := req.MultipartForm.Value[key]; len(vs) > 0 {
			return strings.TrimSpace(vs[0])
		}
		return ""
	}
	files := req.MultipartForm.File["foto"]
	if len(files) == 0 {
		campos = append(campos, shipments.Campo{Campo: "foto", Mensaje: "Falta la foto."})
	} else if foto, mensaje := leerFoto(files[0]); mensaje != "" {
		campos = append(campos, shipments.Campo{Campo: "foto", Mensaje: mensaje})
	} else {
		out.foto = foto
	}
	lat, err := strconv.ParseFloat(valor("lat"), 64)
	if err != nil || math.IsNaN(lat) || lat < -90 || lat > 90 {
		campos = append(campos, shipments.Campo{Campo: "lat", Mensaje: "Falta la latitud de la foto (de -90 a 90)."})
	}
	lng, err := strconv.ParseFloat(valor("lng"), 64)
	if err != nil || math.IsNaN(lng) || lng < -180 || lng > 180 {
		campos = append(campos, shipments.Campo{Campo: "lng", Mensaje: "Falta la longitud de la foto (de -180 a 180)."})
	}
	out.punto = courier.Punto{Lat: lat, Lng: lng}
	if conPin {
		out.pin = valor("pin")
		if !shipments.PinValido(out.pin) {
			campos = append(campos, shipments.Campo{Campo: "pin", Mensaje: "El PIN son 4 dígitos."})
		}
	}
	if len(campos) > 0 {
		return formulario{}, shipments.ErrCampos(campos)
	}
	return out, nil
}

func leerFoto(fh *multipart.FileHeader) (courier.Foto, string) {
	if fh.Size > courier.FotoMaxBytes {
		return courier.Foto{}, "La foto pesa más de 5 MB."
	}
	f, err := fh.Open()
	if err != nil {
		return courier.Foto{}, "No pudimos leer la foto."
	}
	defer func() { _ = f.Close() }()
	datos, err := io.ReadAll(io.LimitReader(f, courier.FotoMaxBytes+1))
	if err != nil {
		return courier.Foto{}, "No pudimos leer la foto."
	}
	if len(datos) == 0 {
		return courier.Foto{}, "Falta la foto."
	}
	if len(datos) > courier.FotoMaxBytes {
		return courier.Foto{}, "La foto pesa más de 5 MB."
	}
	tipo := http.DetectContentType(datos)
	if tipo != "image/jpeg" && tipo != "image/png" {
		return courier.Foto{}, "La foto tiene que ser JPEG o PNG."
	}
	return courier.Foto{Datos: datos, Tipo: tipo}, ""
}
