package tracking

import (
	"context"
	"database/sql"
	"encoding/json"
	"regexp"
	"strconv"
	"time"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

var tokenRe = regexp.MustCompile(`^trk_[A-Za-z0-9_-]{22}$`)

// TokenValido reports whether s has the shape of a tracking token.
func TokenValido(s string) bool { return tokenRe.MatchString(s) }

// PuntoMapa is a door as the public link shows it: neighbourhood and map
// point, never the street, the reference or the contact.
type PuntoMapa struct {
	Barrio *string `json:"barrio"`
	Lat    float64 `json:"lat"`
	Lng    float64 `json:"lng"`
}

// RepartidorPublico is the courier as the link shows it: first name and
// vehicle. There is no id and no phone.
type RepartidorPublico struct {
	Nombre   string `json:"nombre"`
	Vehiculo string `json:"vehiculo"`
}

// UbicacionPublica is a GPS point without the accuracy radius.
type UbicacionPublica struct {
	Lat                float64  `json:"lat"`
	Lng                float64  `json:"lng"`
	Rumbo              *float64 `json:"rumbo"`
	Heading            *float64 `json:"heading"`
	VelocidadKmh       *float64 `json:"velocidad_kmh"`
	DistanciaRestanteM *int     `json:"distancia_restante_m"`
	EtaSegundos        *int     `json:"eta_segundos"`
	RegistradoEn       string   `json:"registrado_en"`
}

// Punto is one vertex of the route polyline.
type Punto struct {
	Lat float64 `json:"lat"`
	Lng float64 `json:"lng"`
}

// EventoPublico is a timeline row of the public link.
type EventoPublico struct {
	ID         string         `json:"id"`
	Tipo       string         `json:"tipo"`
	Mensaje    string         `json:"mensaje"`
	Publico    bool           `json:"publico"`
	ActorRol   *string        `json:"actor_rol"`
	OcurridoEn string         `json:"ocurrido_en"`
	Metadatos  map[string]any `json:"metadatos"`
}

// EstadoPublico is the public cut that travels on the rastreo channel
// (envio.estado). Route and timeline are not repeated on every change.
type EstadoPublico struct {
	Codigo          string             `json:"codigo"`
	Estado          string             `json:"estado"`
	FaseMapa        string             `json:"fase_mapa"`
	EstadoTexto     string             `json:"estado_texto"`
	Origen          PuntoMapa          `json:"origen"`
	Destino         PuntoMapa          `json:"destino"`
	Repartidor      *RepartidorPublico `json:"repartidor"`
	UbicacionActual *UbicacionPublica  `json:"ubicacion_actual"`
	// DistanciaRestanteM and EtaSegundos repeat those of the last point
	// (null without a point or without a route).
	DistanciaRestanteM *int   `json:"distancia_restante_m"`
	EtaSegundos        *int   `json:"eta_segundos"`
	ActualizadoEn      string `json:"actualizado_en"`
}

// Publico is the body of GET /api/v1/rastreo/{token}.
type Publico struct {
	EstadoPublico
	Ruta          []Punto         `json:"ruta"`
	LineaDeTiempo []EventoPublico `json:"linea_de_tiempo"`
}

// Recorte cuts a shipment down to what the link may show. A shipment that
// has no tracking token yet, or is still a draft or a quote, has no public
// face (false): the quote text carries the amount.
func Recorte(e shipments.Envio) (EstadoPublico, bool) {
	if e.TokenRastreo == nil {
		return EstadoPublico{}, false
	}
	switch domain.ShipmentStatus(e.Estado) {
	case domain.ShipmentDraft, domain.ShipmentQuoted:
		return EstadoPublico{}, false
	}
	out := EstadoPublico{
		Codigo: e.Codigo, Estado: e.Estado, FaseMapa: e.FaseMapa, EstadoTexto: e.EstadoTexto,
		Origen:        PuntoMapa{Barrio: e.Origen.Barrio, Lat: e.Origen.Lat, Lng: e.Origen.Lng},
		Destino:       PuntoMapa{Barrio: e.Destino.Barrio, Lat: e.Destino.Lat, Lng: e.Destino.Lng},
		ActualizadoEn: e.ActualizadoEn,
	}
	if e.Repartidor != nil {
		out.Repartidor = &RepartidorPublico{Nombre: e.Repartidor.Nombre, Vehiculo: e.Repartidor.Vehiculo}
	}
	if e.UbicacionActual != nil {
		out.UbicacionActual = RecorteUbicacion(*e.UbicacionActual)
		out.DistanciaRestanteM = out.UbicacionActual.DistanciaRestanteM
		out.EtaSegundos = out.UbicacionActual.EtaSegundos
		if out.UbicacionActual.RegistradoEn > out.ActualizadoEn {
			out.ActualizadoEn = out.UbicacionActual.RegistradoEn
		}
	}
	return out, true
}

// RecorteUbicacion drops the accuracy radius.
func RecorteUbicacion(u shipments.Ubicacion) *UbicacionPublica {
	heading := u.Heading
	if heading == nil {
		heading = u.Rumbo
	}
	return &UbicacionPublica{
		Lat: u.Lat, Lng: u.Lng, Rumbo: u.Rumbo, Heading: heading, VelocidadKmh: u.VelocidadKmh,
		DistanciaRestanteM: u.DistanciaRestanteM, EtaSegundos: u.EtaSegundos, RegistradoEn: u.RegistradoEn,
	}
}

// MensajeCotizado replaces the text of the cotizado event on the public
// link: the stored phrase says the price.
const MensajeCotizado = "Se cotizó el envío."

// RecorteEvento cuts a timeline row for the link. It returns false for a
// row that is not public. Only metadatos.modo survives: the rest can hold
// free text typed by a courier or by support.
func RecorteEvento(ev shipments.Evento) (EventoPublico, bool) {
	if !ev.Publico {
		return EventoPublico{}, false
	}
	out := EventoPublico{
		ID: ev.ID, Tipo: ev.Tipo, Mensaje: ev.Mensaje, Publico: true,
		ActorRol: ev.ActorRol, OcurridoEn: ev.OcurridoEn, Metadatos: map[string]any{},
	}
	if ev.Tipo == domain.EventoCotizado {
		out.Mensaje = MensajeCotizado
	}
	if modo, ok := ev.Metadatos["modo"].(string); ok && (modo == "manual" || modo == "automatico") {
		out.Metadatos["modo"] = modo
	}
	return out, true
}

// Rastreo is GET /api/v1/rastreo/{token}. A malformed or unknown token, and
// a shipment that is not public yet, answer the same 404.
func (s *Servicio) Rastreo(ctx context.Context, token string) (Publico, error) {
	if !TokenValido(token) {
		return Publico{}, shipments.ErrNoEncontrado()
	}
	envio, err := s.envios.PorToken(ctx, token)
	if err != nil {
		return Publico{}, err
	}
	estado, ok := Recorte(envio)
	if !ok {
		return Publico{}, shipments.ErrNoEncontrado()
	}
	db, err := s.envios.DB(ctx)
	if err != nil {
		return Publico{}, err
	}
	ruta, err := cargarRuta(ctx, db, envio)
	if err != nil {
		return Publico{}, err
	}
	eventos, err := cargarEventos(ctx, db, envio.ID)
	if err != nil {
		return Publico{}, err
	}
	return Publico{EstadoPublico: estado, Ruta: ruta, LineaDeTiempo: eventos}, nil
}

// cargarRuta is the street route of the quote (the same polyline as
// Envio.ruta.polyline, doors included). It stays a bare array of points.
func cargarRuta(ctx context.Context, db *sql.DB, envio shipments.Envio) ([]Punto, error) {
	ruta, err := shipments.RutaDe(ctx, db, envio)
	if err != nil {
		return nil, err
	}
	out := []Punto{}
	if ruta != nil {
		for _, p := range ruta.Polyline {
			out = append(out, Punto{Lat: p.Lat, Lng: p.Lng})
		}
	}
	return out, nil
}

// cargarEventos reads the public rows of the timeline, oldest first.
func cargarEventos(ctx context.Context, db *sql.DB, envioID string) ([]EventoPublico, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT id, tipo, mensaje, actor_rol, metadatos, ocurrido_en
		FROM eventos_envio WHERE envio_id = $1 AND publico
		ORDER BY ocurrido_en ASC, id ASC`, envioID)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	out := []EventoPublico{}
	for rows.Next() {
		var (
			id       int64
			ev       shipments.Evento
			rol      sql.NullString
			raw      []byte
			ocurrido time.Time
		)
		if err := rows.Scan(&id, &ev.Tipo, &ev.Mensaje, &rol, &raw, &ocurrido); err != nil {
			return nil, err
		}
		ev.ID = strconv.FormatInt(id, 10)
		ev.Publico = true
		if rol.Valid {
			ev.ActorRol = &rol.String
		}
		ev.OcurridoEn = tariff.FormatTime(ocurrido)
		ev.Metadatos = map[string]any{}
		if len(raw) > 0 {
			if err := json.Unmarshal(raw, &ev.Metadatos); err != nil {
				return nil, err
			}
		}
		if cut, ok := RecorteEvento(ev); ok {
			out = append(out, cut)
		}
	}
	return out, rows.Err()
}
