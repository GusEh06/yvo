package shipments

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"math"

	"github.com/GusEh06/yvo/backend/app/services/recorrido"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// Ruta is Envio.ruta: the street route the quote stored for its cell pair
// (Routes API with MAPS_PROVIDER=google), with the origin and destination
// doors at its ends, plus its duration without traffic.
type Ruta struct {
	Polyline   []tariff.LatLng `json:"polyline"`
	DuracionS  *int            `json:"duracion_s"`
	DistanciaM int             `json:"distancia_m"`
}

// RutaDe loads the route of a shipment. It is nil without a quote.
func RutaDe(ctx context.Context, q querier, e Envio) (*Ruta, error) {
	var (
		raw      []byte
		duracion sql.NullInt64
	)
	err := q.QueryRowContext(ctx, `
		SELECT p.ruta, p.duracion_s FROM envios e
		JOIN cotizaciones c ON c.id = e.cotizacion_id
		JOIN pares_celda p ON p.id = c.par_celda_id
		WHERE e.id = $1`, e.ID).Scan(&raw, &duracion)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var puntos []tariff.LatLng
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &puntos); err != nil {
			return nil, err
		}
	}
	largoPar := recorrido.Largo(puntos)
	poly := recorrido.ConPuertas(tariff.LatLng{Lat: e.Origen.Lat, Lng: e.Origen.Lng}, tariff.LatLng{Lat: e.Destino.Lat, Lng: e.Destino.Lng}, puntos)
	largo := recorrido.Largo(poly)
	var d int
	if duracion.Valid && duracion.Int64 > 0 {
		d = int(duracion.Int64)
		// The doors may add a short stretch to the pair's route.
		if largoPar > 0 && largo > largoPar {
			d = int(math.Round(float64(d) * largo / largoPar))
		}
	} else {
		d = recorrido.DuracionEstimada(largo)
	}
	return &Ruta{Polyline: poly, DuracionS: &d, DistanciaM: int(math.Round(largo))}, nil
}

// RutaDeEnvio is the route of a shipment without a visibility check (the
// simulator and the server-side jobs). It is nil without a quote.
func (s *Service) RutaDeEnvio(ctx context.Context, id string) (*Ruta, error) {
	db, err := s.db(ctx)
	if err != nil {
		return nil, err
	}
	envio, err := loadEnvio(ctx, db, id)
	if err != nil {
		return nil, err
	}
	return RutaDe(ctx, db, envio)
}

// Progreso fills heading, distancia_restante_m and eta_segundos of a point
// against the route. Without route only the heading can be set.
func Progreso(ruta *Ruta, u *Ubicacion) {
	if u.Heading == nil && u.Rumbo != nil {
		h := *u.Rumbo
		u.Heading = &h
	}
	if ruta == nil || len(ruta.Polyline) < 2 {
		return
	}
	pr, ok := recorrido.Proyectar(ruta.Polyline, tariff.LatLng{Lat: u.Lat, Lng: u.Lng})
	if !ok {
		return
	}
	restante := int(math.Round(pr.Restante))
	u.DistanciaRestanteM = &restante
	if ruta.DuracionS != nil {
		eta := recorrido.ETA(*ruta.DuracionS, pr.Restante, pr.Total)
		u.EtaSegundos = &eta
	}
	if u.Heading == nil {
		h := pr.RumboTramo
		u.Heading = &h
		u.Rumbo = &h
	}
}
