package feature

import (
	"net/http"
	"time"
)

// puntoRaw posts a point as José and returns the answer, whatever it is.
func (s *TrackingSuite) puntoRaw(id string, lat, lng float64, at time.Time) map[string]any {
	s.cs.envejecerUbicaciones(id, 10*time.Second)
	status, body := s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", s.cs.sh.tok(envJose), map[string]any{
		"lat": lat, "lng": lng, "registrado_en": at.Format(time.RFC3339),
	})
	s.Require().Equal(http.StatusOK, status, body)
	return envDatos(body)
}

func (s *TrackingSuite) posicionDelRepartidor() (string, string) {
	return s.cs.sh.scalar(`SELECT lat::text FROM repartidores WHERE usuario_id = $1`, envJose),
		s.cs.sh.scalar(`SELECT lng::text FROM repartidores WHERE usuario_id = $1`, envJose)
}

// A point whose registrado_en is not newer than the latest stored one is
// stored, but it is not the current position: not in ubicacion_actual, not
// in the courier's position, not on any socket, and it cannot flip the map
// phase to "cerca".
func (s *TrackingSuite) TestUbicacionAntiguaSeGuardaPeroNoEsLaActual() {
	s.servidor()
	id, _ := s.cs.enCamino()
	token := s.token(id)
	canalE, canalR, canalJ := "envio."+id, "rastreo."+token, "repartidor."+envJose
	publico := s.comoPublico(token)
	maria := s.comoUsuario(envMaria)
	maria.suscribirOk(canalE)
	jose := s.comoUsuario(envJose)
	jose.suscribirOk(canalJ)
	publico.esperar("envio.estado", canalR)
	maria.esperar("envio.estado", canalE)

	at := time.Now().Add(-30 * time.Second)
	s.punto(id, 8.9748, -79.5382, at)
	publico.esperar("envio.ubicacion", canalR)
	maria.esperar("envio.ubicacion", canalE)
	jose.esperar("envio.ubicacion", canalJ)
	lat, lng := s.posicionDelRepartidor()
	s.Equal("8.974800", lat)
	s.Equal("-79.538200", lng)

	actual := func() map[string]any {
		status, body := s.cs.sh.call(http.MethodGet, "/api/v1/envios/"+id, s.cs.sh.tok(envMaria), nil)
		s.Require().Equal(http.StatusOK, status, body)
		ub, _ := envDatos(body)["ubicacion_actual"].(map[string]any)
		s.Require().NotNil(ub)
		_, pub := s.rastreo(token)
		s.Equal(ub["lat"], envDatos(pub)["ubicacion_actual"].(map[string]any)["lat"])
		return ub
	}
	s.InDelta(8.9748, actual()["lat"], 1e-9)

	// Older (60 s before) and right next to the destination: stored, ignored.
	res := s.puntoRaw(id, 8.95215, -79.5347, at.Add(-60*time.Second))
	s.Equal(true, res["guardada"])
	// Same registrado_en as the current one is not newer either.
	res = s.puntoRaw(id, 8.9600, -79.5400, at)
	s.Equal(true, res["guardada"])
	s.Equal("3", s.cs.sh.scalar(`SELECT count(*)::text FROM ubicaciones WHERE envio_id = $1`, id))

	publico.nada("envio.ubicacion", "")
	publico.nada("envio.estado", "")
	maria.nada("envio.ubicacion", "")
	maria.nada("envio.estado", "")
	jose.nada("envio.ubicacion", "")
	s.InDelta(8.9748, actual()["lat"], 1e-9)
	s.InDelta(-79.5382, actual()["lng"], 1e-9)
	_, estado := s.rastreo(token)
	s.Equal("en_camino", envDatos(estado)["fase_mapa"])
	lat, lng = s.posicionDelRepartidor()
	s.Equal("8.974800", lat)
	s.Equal("-79.538200", lng)

	// A newer one moves everything again.
	s.puntoRaw(id, 8.9700, -79.5300, at.Add(15*time.Second))
	s.InDelta(8.97, publico.esperar("envio.ubicacion", canalR).datos()["lat"], 1e-9)
	s.InDelta(8.97, maria.esperar("envio.ubicacion", canalE).datos()["lat"], 1e-9)
	s.InDelta(8.97, jose.esperar("envio.ubicacion", canalJ).datos()["lat"], 1e-9)
	s.InDelta(8.97, actual()["lat"], 1e-9)
	lat, _ = s.posicionDelRepartidor()
	s.Equal("8.970000", lat)
}

// The first point after pickup still starts the trip when it is old: the
// shipment moves to en_camino and says so, but the old point is not announced.
func (s *TrackingSuite) TestUbicacionAntiguaTrasLaRecogidaSigueIniciandoElViaje() {
	s.servidor()
	id, _ := s.cs.aceptado()
	s.punto(id, 8.9800, -79.5200, time.Now().Add(-30*time.Second))
	status, body := s.cs.multipart("/api/v1/envios/"+id+"/recogida", s.cs.sh.tok(envJose), map[string]string{"lat": "8.9824", "lng": "-79.5196"}, "recogida.png", pngFoto)
	s.Require().Equal(http.StatusOK, status, body)
	token := s.token(id)
	canalR := "rastreo." + token
	publico := s.comoPublico(token)
	publico.esperarDonde("envio.estado", canalR, "estado", "recogido")
	publico.esperar("envio.ubicacion", canalR) // snapshot: the point sent while aceptado

	res := s.puntoRaw(id, 8.9790, -79.5190, time.Now().Add(-5*time.Minute))
	s.Equal(true, res["guardada"])
	s.Equal("en_camino", s.cs.estado(id))
	publico.esperarDonde("envio.estado", canalR, "estado", "en_camino")
	publico.esperarDonde("envio.timeline", canalR, "tipo", "en_camino")
	publico.nada("envio.ubicacion", "")
	_, pub := s.rastreo(token)
	s.InDelta(8.98, envDatos(pub)["ubicacion_actual"].(map[string]any)["lat"], 1e-9)
}
