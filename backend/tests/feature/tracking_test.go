package feature

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/suite"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/services/tracking"
)

// TrackingSuite covers the public tracking link and the WebSocket (#12,
// HU-09 and HU-10). It reuses the courier fixtures: a confirmed shipment of
// María, José accepting it, and so on.
type TrackingSuite struct {
	suite.Suite
	cs  *CourierSuite
	srv *httptest.Server
}

func TestTrackingSuite(t *testing.T) {
	suite.Run(t, new(TrackingSuite))
}

func (s *TrackingSuite) SetupSuite() {
	s.cs = &CourierSuite{}
	s.cs.SetT(s.T())
	s.cs.SetupSuite()
}

func (s *TrackingSuite) TearDownSuite() {
	s.cs.SetT(s.T())
	s.cs.TearDownSuite()
}

func (s *TrackingSuite) SetupTest() {
	s.cs.SetT(s.T())
	s.cs.SetupTest()
	// Sockets of the previous test may still be closing.
	s.Eventually(func() bool { return tracking.Default().Hub().Conectados() == 0 }, 5*time.Second, 10*time.Millisecond)
}

// token returns the tracking token of a shipment.
func (s *TrackingSuite) token(id string) string {
	return s.cs.sh.scalar(`SELECT token_rastreo FROM envios WHERE id = $1`, id)
}

// rastreo calls GET /api/v1/rastreo/{token} with no credentials.
func (s *TrackingSuite) rastreo(token string) (int, map[string]any) {
	return s.cs.sh.call(http.MethodGet, "/api/v1/rastreo/"+token, "", nil)
}

// punto posts a GPS point as José, as if the previous ones came 10 s ago.
func (s *TrackingSuite) punto(id string, lat, lng float64, at time.Time) map[string]any {
	// The 4 s gap is measured with the server clock: age the stored points.
	s.cs.envejecerUbicaciones(id, 10*time.Second)
	status, body := s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", s.cs.sh.tok(envJose), map[string]any{
		"lat": lat, "lng": lng, "rumbo": 200.0, "velocidad_kmh": 28.0, "precision_m": 5.0,
		"registrado_en": at.Format(time.RFC3339),
	})
	s.Require().Equal(http.StatusOK, status, body)
	s.Require().Equal(true, envDatos(body)["guardada"], body)
	return envDatos(body)
}

// AC-37: the public link shows state, location and the destination
// neighbourhood, and hides amount, content, PIN and phones.
func (s *TrackingSuite) TestRastreoPublicoValidoYSinFugas() {
	id, pin := s.cs.enCamino()
	s.punto(id, 8.9748, -79.5382, time.Now().Add(-time.Minute))
	token := s.token(id)
	s.Regexp(envTokenRe, token)

	status, body := s.rastreo(token)
	s.Require().Equal(http.StatusOK, status, body)
	datos := envDatos(body)
	s.Equal(s.cs.sh.scalar(`SELECT codigo FROM envios WHERE id = $1`, id), datos["codigo"])
	s.Equal("en_camino", datos["estado"])
	s.Equal("en_camino", datos["fase_mapa"])
	s.Equal("José va en camino a Casco Antiguo.", datos["estado_texto"])
	s.Equal("Casco Antiguo", datos["destino"].(map[string]any)["barrio"])
	s.Equal(map[string]any{"nombre": "José", "vehiculo": "moto"}, datos["repartidor"])
	ub := datos["ubicacion_actual"].(map[string]any)
	s.InDelta(8.9748, ub["lat"], 1e-9)
	s.InDelta(-79.5382, ub["lng"], 1e-9)
	s.InDelta(200.0, ub["rumbo"], 1e-9)
	s.InDelta(200.0, ub["heading"], 1e-9)
	s.InDelta(28.0, ub["velocidad_kmh"], 1e-9)
	s.Contains(ub, "distancia_restante_m")
	s.Contains(ub, "eta_segundos")
	s.Equal(ub["distancia_restante_m"], datos["distancia_restante_m"])
	s.Equal(ub["eta_segundos"], datos["eta_segundos"])
	s.NotContains(ub, "precision_m")
	s.NotEmpty(datos["actualizado_en"])
	s.GreaterOrEqual(len(datos["ruta"].([]any)), 2)
	s.NotEmpty(datos["linea_de_tiempo"])

	// The exact keys of the contract, and nothing else.
	s.ElementsMatch([]string{
		"codigo", "estado", "fase_mapa", "estado_texto", "origen", "destino", "repartidor",
		"ubicacion_actual", "ruta", "linea_de_tiempo", "actualizado_en",
		"distancia_restante_m", "eta_segundos",
	}, keys(datos))
	s.ElementsMatch([]string{"barrio", "lat", "lng"}, keys(datos["origen"].(map[string]any)))
	s.ElementsMatch([]string{"barrio", "lat", "lng"}, keys(datos["destino"].(map[string]any)))

	// No leaks: amount, PIN, content, phones, street, internal ids.
	row := s.cs.sh.scalar(`SELECT monto_total::text FROM envios WHERE id = $1`, id)
	codigo := s.cs.sh.scalar(`SELECT codigo FROM envios WHERE id = $1`, id)
	raw := strings.ReplaceAll(strings.ToLower(mustJSON(body)), strings.ToLower(codigo), "")
	for _, secreto := range []string{
		`"` + pin + `"`, `"` + row + `"`, "tornillos", "contenido", "valor_declarado", "monto", "moneda", "pin", "+5076", "telefono",
		"destinatario", "calle 50", "plaza de la independencia", "referencia", "contacto", "h3", "foto",
		strings.ToLower(envJose), strings.ToLower(envMaria), "usuario_id", "repartidor_id", "enlace", "token", "precision",
	} {
		s.NotContains(raw, secreto, secreto)
	}
	for _, ev := range datos["linea_de_tiempo"].([]any) {
		e := ev.(map[string]any)
		s.Equal(true, e["publico"])
		s.NotEqual("pin_regenerado", e["tipo"])
		s.NotContains(strings.ToLower(e["mensaje"].(string)), "b/.")
	}
}

// The quote row of the timeline says the price in the stored phrase; the
// public link replaces it.
func (s *TrackingSuite) TestRastreoLineaDeTiempoPublica() {
	id, _ := s.cs.confirmadoConPin()
	s.cs.sh.exec(`UPDATE eventos_envio SET mensaje = 'La tarifa quedó en B/. 3.50.' WHERE envio_id = $1 AND tipo = 'cotizado'`, id)
	status, body := s.rastreo(s.token(id))
	s.Require().Equal(http.StatusOK, status, body)
	tiempo := envDatos(body)["linea_de_tiempo"].([]any)
	s.Require().NotEmpty(tiempo)
	tipos := []string{}
	for _, ev := range tiempo {
		e := ev.(map[string]any)
		tipos = append(tipos, e["tipo"].(string))
		if e["tipo"] == "cotizado" {
			s.Equal("Se cotizó el envío.", e["mensaje"])
		}
	}
	s.Equal("confirmado", tipos[len(tipos)-1])
	s.Equal("buscando", envDatos(body)["fase_mapa"])
	s.Nil(envDatos(body)["repartidor"])
	s.Nil(envDatos(body)["ubicacion_actual"])
}

// AC-38 and the rest of the invalid tokens.
func (s *TrackingSuite) TestRastreoTokenInvalido() {
	for _, malo := range []string{
		"trk_AAAAAAAAAAAAAAAAAAAAAA", // right shape, not in the table
		"trk_corto", "nada", "trk_K7mQ2pL9xW4nR8sT1aB3cDxx", "trk_K7mQ2pL9xW4nR8sT1aB3c%27",
	} {
		status, body := s.rastreo(malo)
		s.Equal(http.StatusNotFound, status, malo)
		s.Equal("NO_ENCONTRADO", envCodigo(body), malo)
	}
	// A shipment id, a code and a draft are not tokens.
	id, _ := s.cs.confirmadoConPin()
	status, _ := s.rastreo(id)
	s.Equal(http.StatusNotFound, status)
	status, _ = s.rastreo(s.cs.sh.scalar(`SELECT codigo FROM envios WHERE id = $1`, id))
	s.Equal(http.StatusNotFound, status)
}

// AC-45: the public route takes no message and opens no ticket.
func (s *TrackingSuite) TestRastreoSoloLectura() {
	id, _ := s.cs.confirmadoConPin()
	token := s.token(id)
	for _, method := range []string{http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete} {
		req := httptest.NewRequest(method, "/api/v1/rastreo/"+token, strings.NewReader(`{"mensaje":"ayuda"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		facades.Route().ServeHTTP(rec, req)
		s.GreaterOrEqual(rec.Code, 400, method)
		s.Less(rec.Code, 500, method)
	}
	s.Equal("confirmado", s.cs.estado(id))
	// Credentials on the public route change nothing: same cut for María.
	_, anon := s.rastreo(token)
	status, conJWT := s.cs.sh.call(http.MethodGet, "/api/v1/rastreo/"+token, s.cs.sh.tok(envMaria), nil)
	s.Equal(http.StatusOK, status)
	s.Equal(mustJSON(anon), mustJSON(conJWT))
}

// 429 after 60 reads per minute and token. Another token is not affected.
func (s *TrackingSuite) TestRastreoLimite() {
	id, _ := s.cs.confirmadoConPin()
	token := s.token(id)
	otro := s.token(s.otroConfirmado())
	for i := 0; i < 60; i++ {
		status, _ := s.rastreo(token)
		s.Require().Equal(http.StatusOK, status, i)
	}
	status, body := s.rastreo(token)
	s.Equal(http.StatusTooManyRequests, status)
	s.Equal("DEMASIADAS_SOLICITUDES", envCodigo(body))
	status, _ = s.rastreo(otro)
	s.Equal(http.StatusOK, status)
}

func (s *TrackingSuite) otroConfirmado() string {
	id, _ := s.cs.confirmadoConPin()
	return id
}

// Free text typed by a courier, support or the sender never reaches the link.
func (s *TrackingSuite) TestRastreoNoMuestraTextoLibreNiPinRegenerado() {
	id, _ := s.cs.confirmadoConPin()
	s.cs.ofrecer(id, envJose)
	status, body := s.cs.sh.call(http.MethodPost, "/api/v1/repartidor/ofertas/"+id+"/rechazar", s.cs.sh.tok(envJose), map[string]any{"motivo": "vive en Calle Secreta 99"})
	s.Require().Equal(http.StatusOK, status, body)
	status, body = s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/pin/regenerar", s.cs.sh.tok(envCarla), nil)
	s.Require().Equal(http.StatusOK, status, body)
	nuevoPin := envDatos(body)["pin"].(string)

	status, body = s.rastreo(s.token(id))
	s.Require().Equal(http.StatusOK, status, body)
	raw := strings.ToLower(mustJSON(body))
	s.NotContains(raw, "secreta")
	s.NotContains(raw, "pin_regenerado")
	s.NotContains(raw, "motivo")
	s.NotContains(raw, `"`+nuevoPin+`"`)
	tipos := []string{}
	for _, ev := range envDatos(body)["linea_de_tiempo"].([]any) {
		tipos = append(tipos, ev.(map[string]any)["tipo"].(string))
	}
	s.Contains(tipos, "rechazado")
	// The authenticated timeline does keep them.
	s.Contains(mustJSON(s.cs.eventos(id)), "pin_regenerado")
}

// A cancelled shipment still answers, and says nothing about why.
func (s *TrackingSuite) TestRastreoCancelado() {
	id, _ := s.cs.confirmadoConPin()
	status, body := s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/cancelar", s.cs.sh.tok(envMaria), map[string]any{"motivo": "motivo privado del cliente"})
	s.Require().Equal(http.StatusOK, status, body)
	status, body = s.rastreo(s.token(id))
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("cancelado", envDatos(body)["estado"])
	s.Equal("Este envío se canceló.", envDatos(body)["estado_texto"])
	s.NotContains(strings.ToLower(mustJSON(body)), "privado")
}

func keys(m map[string]any) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	return out
}
