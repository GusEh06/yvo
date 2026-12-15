package tracking

import (
	"context"
	"sync"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

// UbicacionDeEnvio is the point stored, as the envio and repartidor channels
// carry it. The channel of a shipment names it already; the repartidor
// channel does not, hence envio_id.
type UbicacionDeEnvio struct {
	EnvioID string `json:"envio_id"`
	shipments.Ubicacion
}

// AsignacionDatos is the payload of envio.asignacion.
type AsignacionDatos struct {
	EnvioID      string  `json:"envio_id"`
	Modo         string  `json:"modo"`
	Estado       string  `json:"estado"`
	RepartidorID string  `json:"repartidor_id"`
	ExpiraEn     *string `json:"expira_en,omitempty"`
}

// OfertaDatos is the payload of repartidor.oferta: the Envio of the offer
// and when it expires. envio_id is repeated because the mock frame has it.
type OfertaDatos struct {
	shipments.Envio
	EnvioID  string `json:"envio_id"`
	ExpiraEn string `json:"expira_en"`
}

// OfertaRetiradaDatos is the payload of repartidor.oferta_retirada.
type OfertaRetiradaDatos struct {
	EnvioID string `json:"envio_id"`
	Motivo  string `json:"motivo"`
}

const fasesMax = 10000

// Difusor turns every committed shipments.Cambio into frames on the channels
// of specs/api.md. It runs on the request goroutine after the commit, so it
// only formats and enqueues: the Hub never blocks.
type Difusor struct {
	hub *Hub

	mu    sync.Mutex
	fases map[string]string // last fase_mapa per shipment, to emit "cerca"
}

// NuevoDifusor builds a broadcaster over a hub.
func NuevoDifusor(h *Hub) *Difusor {
	return &Difusor{hub: h, fases: map[string]string{}}
}

// EnvioCambio implements shipments.Listener.
func (d *Difusor) EnvioCambio(_ context.Context, c shipments.Cambio) {
	e := c.Envio
	privados := canalesPrivados(e)
	rastreo := ""
	if e.TokenRastreo != nil {
		rastreo = CanalRastreo + "." + *e.TokenRastreo
	}
	cut, hayCorte := Recorte(e)

	// A courier whose offer ended stops hearing the shipment before anything
	// else goes out: he must not get the Envio of a shipment that is no
	// longer his to see.
	if a := c.Asignacion; a != nil && ofertaTerminada(a.Estado) {
		d.hub.Retirar(a.RepartidorID, CanalEnvio+"."+e.ID)
	}

	if d.emiteEstado(c) {
		for _, canal := range privados {
			d.hub.Publicar(canal, "envio.estado", e.ActualizadoEn, e)
		}
		// A change nobody can see on the link (a regenerated PIN) is not
		// repeated there.
		visible := c.Evento.ID == "" || c.Evento.Publico
		if rastreo != "" && hayCorte && visible {
			d.hub.Publicar(rastreo, "envio.estado", e.ActualizadoEn, cut)
		}
	}

	if c.Evento.ID != "" {
		ev := c.Evento
		if !ev.Publico {
			ev.Metadatos = map[string]any{}
		}
		for _, canal := range privados {
			d.hub.Publicar(canal, "envio.timeline", ev.OcurridoEn, ev)
		}
		if rastreo != "" && hayCorte {
			if pub, ok := RecorteEvento(c.Evento); ok {
				d.hub.Publicar(rastreo, "envio.timeline", pub.OcurridoEn, pub)
			}
		}
	}

	if c.Ubicacion != nil {
		d.ubicacion(e, *c.Ubicacion, rastreo, hayCorte)
	}
	if c.Asignacion != nil {
		d.asignacion(e, *c.Asignacion, privados)
	}
}

// emiteEstado decides whether envio.estado goes out. Every change does,
// except a GPS point: that one only when it moved the fase_mapa (cerca).
func (d *Difusor) emiteEstado(c shipments.Cambio) bool {
	e := c.Envio
	d.mu.Lock()
	defer d.mu.Unlock()
	previa, conocida := d.fases[e.ID]
	switch domain.ShipmentStatus(e.Estado) {
	case domain.ShipmentDelivered, domain.ShipmentCancelled:
		delete(d.fases, e.ID)
	default:
		if len(d.fases) >= fasesMax {
			d.fases = map[string]string{}
		}
		d.fases[e.ID] = e.FaseMapa
	}
	if c.Ubicacion == nil {
		return true
	}
	return c.Desde != c.Hacia || (conocida && previa != e.FaseMapa)
}

func canalesPrivados(e shipments.Envio) []string {
	out := []string{CanalEnvio + "." + e.ID}
	if e.NegocioID != nil {
		out = append(out, CanalNegocio+"."+*e.NegocioID)
	}
	if e.SucursalID != nil {
		out = append(out, CanalSucursal+"."+*e.SucursalID)
	}
	return append(out, CanalSoporte)
}

func (d *Difusor) ubicacion(e shipments.Envio, u shipments.Ubicacion, rastreo string, hayCorte bool) {
	datos := UbicacionDeEnvio{EnvioID: e.ID, Ubicacion: u}
	d.hub.Publicar(CanalEnvio+"."+e.ID, "envio.ubicacion", u.RegistradoEn, datos)
	if e.RepartidorID != nil {
		d.hub.Publicar(CanalRepartidor+"."+*e.RepartidorID, "envio.ubicacion", u.RegistradoEn, datos)
	}
	if rastreo != "" && hayCorte {
		d.hub.Publicar(rastreo, "envio.ubicacion", u.RegistradoEn, RecorteUbicacion(u))
	}
}

func (d *Difusor) asignacion(e shipments.Envio, a shipments.Asignacion, privados []string) {
	datos := AsignacionDatos{EnvioID: a.EnvioID, Modo: a.Modo, Estado: a.Estado, RepartidorID: a.RepartidorID, ExpiraEn: a.ExpiraEn}
	for _, canal := range privados {
		d.hub.Publicar(canal, "envio.asignacion", "", datos)
	}
	suyo := CanalRepartidor + "." + a.RepartidorID
	d.hub.Publicar(suyo, "envio.asignacion", "", datos)
	switch a.Estado {
	case "ofrecida":
		expira := ""
		if a.ExpiraEn != nil {
			expira = *a.ExpiraEn
		}
		d.hub.Publicar(suyo, "repartidor.oferta", "", OfertaDatos{Envio: e, EnvioID: e.ID, ExpiraEn: expira})
	case "rechazada", "expirada", "cancelada":
		d.hub.Publicar(suyo, "repartidor.oferta_retirada", "", OfertaRetiradaDatos{EnvioID: e.ID, Motivo: motivoRetirada(a)})
	}
}

// ofertaTerminada is true when the offer is over without the courier taking
// the shipment.
func ofertaTerminada(estado string) bool {
	return estado == "rechazada" || estado == "expirada" || estado == "cancelada"
}

// motivoRetirada never repeats the free text a courier typed when rejecting.
func motivoRetirada(a shipments.Asignacion) string {
	switch a.Estado {
	case "expirada":
		return "expirada"
	case "cancelada":
		if a.Motivo != nil && *a.Motivo != "" {
			return *a.Motivo
		}
		return "cancelada"
	}
	if a.Motivo != nil && *a.Motivo == "fuera_de_turno" {
		return "fuera_de_turno"
	}
	return "rechazada"
}
