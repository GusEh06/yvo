package feature

import (
	"net/http"
	"time"
)

// puntoSin posts a GPS point as José with no bearing, as if the previous
// ones came 10 s ago.
func (s *TrackingSuite) puntoSin(id string, lat, lng float64, at time.Time) map[string]any {
	s.cs.envejecerUbicaciones(id, 10*time.Second)
	status, body := s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", s.cs.sh.tok(envJose), map[string]any{
		"lat": lat, "lng": lng, "velocidad_kmh": 30.0, "precision_m": 5.0,
		"registrado_en": at.Format(time.RFC3339),
	})
	s.Require().Equal(http.StatusOK, status, body)
	s.Require().Equal(true, envDatos(body)["guardada"], body)
	return envDatos(body)
}

// The route of the quote (polyline with the doors) is on the envío detail,
// and rastreo.ruta stays the same polyline as a bare array.
func (s *TrackingSuite) TestRutaEnDetalleYRastreo() {
	id, _ := s.cs.enCamino()
	status, body := s.cs.sh.call(http.MethodGet, "/api/v1/envios/"+id, s.cs.sh.tok(envMaria), nil)
	s.Require().Equal(http.StatusOK, status, body)
	ruta, ok := envDatos(body)["ruta"].(map[string]any)
	s.Require().True(ok, body)
	poly := ruta["polyline"].([]any)
	s.Require().GreaterOrEqual(len(poly), 2)
	s.Greater(ruta["duracion_s"].(float64), 0.0)
	s.Greater(ruta["distancia_m"].(float64), 0.0)
	primero := poly[0].(map[string]any)
	s.ElementsMatch([]string{"lat", "lng"}, keys(primero))

	_, pub := s.rastreo(s.token(id))
	s.Equal(mustJSON(poly), mustJSON(envDatos(pub)["ruta"]))

	// The courier's active shipment carries it too.
	status, body = s.cs.sh.call(http.MethodGet, "/api/v1/repartidor/envio-activo", s.cs.sh.tok(envJose), nil)
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(mustJSON(ruta), mustJSON(envDatos(body)["ruta"]))
}

// Without a bearing the server computes heading; each point gets the
// remaining distance projected on the route and the ETA, which shrink as the
// courier advances, on the detail and on the public link.
func (s *TrackingSuite) TestHeadingDistanciaYEta() {
	id, _ := s.cs.enCamino()
	_, pub := s.rastreo(s.token(id))
	poly := envDatos(pub)["ruta"].([]any)
	s.Require().GreaterOrEqual(len(poly), 2)
	a := poly[0].(map[string]any)
	b := poly[len(poly)-1].(map[string]any)
	lat := func(f float64) float64 { return a["lat"].(float64) + (b["lat"].(float64)-a["lat"].(float64))*f }
	lng := func(f float64) float64 { return a["lng"].(float64) + (b["lng"].(float64)-a["lng"].(float64))*f }
	if len(poly) > 2 {
		// A real route: take vertices so the points sit on it.
		m := poly[len(poly)/3].(map[string]any)
		n := poly[2*len(poly)/3].(map[string]any)
		lat = func(f float64) float64 {
			if f < 0.5 {
				return m["lat"].(float64)
			}
			return n["lat"].(float64)
		}
		lng = func(f float64) float64 {
			if f < 0.5 {
				return m["lng"].(float64)
			}
			return n["lng"].(float64)
		}
	}

	s.puntoSin(id, lat(0.3), lng(0.3), time.Now().Add(-2*time.Minute))
	_, pub = s.rastreo(s.token(id))
	d1 := envDatos(pub)
	ub1 := d1["ubicacion_actual"].(map[string]any)
	s.Require().NotNil(ub1["heading"], pub)
	h := ub1["heading"].(float64)
	s.GreaterOrEqual(h, 0.0)
	s.LessOrEqual(h, 360.0)
	s.Equal(ub1["heading"], ub1["rumbo"])
	s.Require().NotNil(d1["distancia_restante_m"], pub)
	s.Require().NotNil(d1["eta_segundos"], pub)
	rest1 := d1["distancia_restante_m"].(float64)
	eta1 := d1["eta_segundos"].(float64)
	s.Greater(rest1, 0.0)
	s.Greater(eta1, 0.0)

	s.puntoSin(id, lat(0.7), lng(0.7), time.Now().Add(-time.Minute))
	_, pub = s.rastreo(s.token(id))
	d2 := envDatos(pub)
	s.Less(d2["distancia_restante_m"].(float64), rest1)
	s.Less(d2["eta_segundos"].(float64), eta1)

	// The detail says the same.
	status, body := s.cs.sh.call(http.MethodGet, "/api/v1/envios/"+id, s.cs.sh.tok(envMaria), nil)
	s.Require().Equal(http.StatusOK, status, body)
	ub := envDatos(body)["ubicacion_actual"].(map[string]any)
	s.Equal(d2["distancia_restante_m"], ub["distancia_restante_m"])
	s.Equal(d2["eta_segundos"], ub["eta_segundos"])
	s.NotNil(ub["heading"])
}

// heading is accepted as input (alias of rumbo) and checked like it.
func (s *TrackingSuite) TestHeadingDeEntrada() {
	id, _ := s.cs.enCamino()
	s.cs.envejecerUbicaciones(id, 10*time.Second)
	status, body := s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", s.cs.sh.tok(envJose), map[string]any{
		"lat": 8.9748, "lng": -79.5382, "heading": 400.0,
	})
	s.Equal(http.StatusUnprocessableEntity, status, body)
	s.Contains(mustJSON(body), "heading")

	status, body = s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", s.cs.sh.tok(envJose), map[string]any{
		"lat": 8.9748, "lng": -79.5382, "heading": 123.4, "registrado_en": time.Now().Add(-time.Minute).Format(time.RFC3339),
	})
	s.Require().Equal(http.StatusOK, status, body)
	_, pub := s.rastreo(s.token(id))
	ub := envDatos(pub)["ubicacion_actual"].(map[string]any)
	s.InDelta(123.4, ub["heading"], 1e-9)
	s.InDelta(123.4, ub["rumbo"], 1e-9)

	// With both, heading (the contract name) wins over its alias rumbo.
	s.cs.envejecerUbicaciones(id, 10*time.Second)
	status, body = s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", s.cs.sh.tok(envJose), map[string]any{
		"lat": 8.9749, "lng": -79.5383, "heading": 50.0, "rumbo": 10.0, "registrado_en": time.Now().Add(-30 * time.Second).Format(time.RFC3339),
	})
	s.Require().Equal(http.StatusOK, status, body)
	_, pub = s.rastreo(s.token(id))
	ub = envDatos(pub)["ubicacion_actual"].(map[string]any)
	s.InDelta(50.0, ub["heading"], 1e-9)
	s.InDelta(50.0, ub["rumbo"], 1e-9)
}
