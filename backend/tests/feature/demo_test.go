package feature

import (
	"context"
	"encoding/json"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/suite"

	"github.com/GusEh06/yvo/backend/app/services/assignment"
	"github.com/GusEh06/yvo/backend/app/services/courier"
	"github.com/GusEh06/yvo/backend/app/services/recorrido"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/simulator"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// DemoSuite covers the demo routes and the server-side simulator (#52,
// HU-14). It reuses the tracking fixtures: a confirmed shipment of María,
// José (the simulated courier), the WebSocket client and the clients.
type DemoSuite struct {
	suite.Suite
	ts *TrackingSuite
}

func TestDemoSuite(t *testing.T) {
	suite.Run(t, new(DemoSuite))
}

func (s *DemoSuite) SetupSuite() {
	s.ts = &TrackingSuite{}
	s.ts.SetT(s.T())
	s.ts.SetupSuite()
}

func (s *DemoSuite) TearDownSuite() {
	s.ts.SetT(s.T())
	s.stopAll()
	s.ts.TearDownSuite()
}

func (s *DemoSuite) SetupTest() {
	s.ts.SetT(s.T())
	// A session of the previous test must not touch this one's data.
	s.stopAll()
	s.ts.SetupTest()
}

func (s *DemoSuite) stopAll() {
	_, err := simulator.Default().DetenerTodas(context.Background())
	s.Require().NoError(err)
}

func (s *DemoSuite) sh() *ShipmentSuite { return s.ts.cs.sh }

func (s *DemoSuite) admin() string { return s.sh().tok(envAdmin) }

func (s *DemoSuite) iniciar(token string, payload map[string]any) (int, map[string]any) {
	return s.sh().call(http.MethodPost, "/api/v1/demo/simulador/iniciar", token, payload)
}

func (s *DemoSuite) detener(id string) (int, map[string]any) {
	return s.sh().call(http.MethodPost, "/api/v1/demo/simulador/detener", s.admin(), map[string]any{"envio_id": id})
}

func (s *DemoSuite) sesion(id string) (int, map[string]any) {
	return s.sh().call(http.MethodGet, "/api/v1/demo/simulador/"+id, s.admin(), nil)
}

func (s *DemoSuite) estadoSesion(id string) string {
	return s.sh().scalar(`SELECT estado FROM sesiones_simulador WHERE envio_id = $1`, id)
}

func (s *DemoSuite) puntos(id string) string {
	return s.sh().scalar(`SELECT count(*)::text FROM ubicaciones WHERE envio_id = $1`, id)
}

func (s *DemoSuite) esperarSesion(id, estado string, plazo time.Duration) {
	s.Require().Eventually(func() bool {
		return s.estadoSesion(id) == estado
	}, plazo, 20*time.Millisecond, "la sesión no llegó a %s", estado)
}

// velocidadTest is the simulator speed of the full walks: 120 km/h with the
// 2 s minimum step is about 67 m a point, so the 6 km route takes ~92.
const velocidadTest = 120

// recorrido is the walk the simulator should emit for a shipment at
// velocidadTest: its street route cut in steps.
func (s *DemoSuite) recorrido(id string) []tariff.LatLng {
	status, body := s.sh().call(http.MethodGet, "/api/v1/envios/"+id, s.sh().tok(envMaria), nil)
	s.Require().Equal(http.StatusOK, status, body)
	var ruta shipments.Ruta
	s.Require().NoError(json.Unmarshal([]byte(mustJSON(envDatos(body)["ruta"])), &ruta))
	s.Require().GreaterOrEqual(len(ruta.Polyline), 2)
	pts := recorrido.Interpolar(ruta.Polyline, float64(velocidadTest)/3.6*2)
	// The courier endpoint stores six decimals.
	for i := range pts {
		pts[i].Lat = math.Round(pts[i].Lat*1e6) / 1e6
		pts[i].Lng = math.Round(pts[i].Lng*1e6) / 1e6
	}
	return pts
}

// confirmado is a confirmed shipment of María, offered to nobody.
func (s *DemoSuite) confirmado() string {
	id, _ := s.ts.cs.confirmadoConPin()
	return id
}

// ---------------------------------------------------------------------------
// GET /demo/ruta-ciudad-de-panama

func (s *DemoSuite) TestRutaDemo() {
	status, body := s.sh().call(http.MethodGet, "/api/v1/demo/ruta-ciudad-de-panama", "", nil)
	s.Equal(http.StatusUnauthorized, status, body)

	for _, id := range []string{envMaria, envJose, envCarla, envAdmin} {
		status, body = s.sh().call(http.MethodGet, "/api/v1/demo/ruta-ciudad-de-panama", s.sh().tok(id), nil)
		s.Require().Equal(http.StatusOK, status, body)
	}
	datos := envDatos(body)
	s.ElementsMatch([]string{
		"nombre", "ciudad", "descripcion", "h3_origen", "h3_destino", "km_ruta", "intervalo_ms", "punto_demo_actual", "puntos",
	}, keys(datos))
	s.Equal("6.076", datos["km_ruta"])
	s.EqualValues(2000, datos["intervalo_ms"])
	puntos := datos["puntos"].([]any)
	s.Len(puntos, 38)
	_, polilinea := tariff.RutaDemo()
	for i, raw := range puntos {
		p := raw.(map[string]any)
		s.EqualValues(i, p["orden"])
		s.InDelta(polilinea[i].Lat, p["lat"], 1e-9)
		s.InDelta(polilinea[i].Lng, p["lng"], 1e-9)
	}

	// Same document as the mock the clients use.
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "docs", "mocks", "ruta-simulador-panama.json"))
	if err == nil {
		var mock map[string]any
		s.Require().NoError(json.Unmarshal(raw, &mock))
		s.Equal(mock["datos"], datos)
	}
}

// ---------------------------------------------------------------------------
// Access and validation

func (s *DemoSuite) TestSimuladorSoloAdmin() {
	id := s.confirmado()
	for _, token := range []string{"", s.sh().tok(envMaria), s.sh().tok(envCarla), s.sh().tok(envJose)} {
		want := http.StatusForbidden
		if token == "" {
			want = http.StatusUnauthorized
		}
		status, body := s.iniciar(token, map[string]any{"envio_id": id})
		s.Equal(want, status, body)
		status, body = s.sh().call(http.MethodPost, "/api/v1/demo/simulador/detener", token, map[string]any{"envio_id": id})
		s.Equal(want, status, body)
		status, body = s.sh().call(http.MethodGet, "/api/v1/demo/simulador/"+id, token, nil)
		s.Equal(want, status, body)
	}
	// Nothing started, nothing offered.
	s.Equal("confirmado", s.ts.cs.estado(id))
	s.Equal("0", s.sh().scalar(`SELECT count(*)::text FROM sesiones_simulador`))
}

func (s *DemoSuite) TestIniciarValida() {
	id := s.confirmado()
	for nombre, payload := range map[string]map[string]any{
		"sin envio_id":   {},
		"envio_id roto":  {"envio_id": "YVO-4K7M"},
		"hasta":          {"envio_id": id, "hasta": "entregado"},
		"intervalo bajo": {"envio_id": id, "intervalo_ms": 10},
		"intervalo alto": {"envio_id": id, "intervalo_ms": 600000},
	} {
		status, body := s.iniciar(s.admin(), payload)
		s.Equal(http.StatusUnprocessableEntity, status, nombre)
		s.Equal("VALIDACION", envCodigo(body), nombre)
	}
	status, body := s.sh().call(http.MethodPost, "/api/v1/demo/simulador/detener", s.admin(), map[string]any{})
	s.Equal(http.StatusUnprocessableEntity, status, body)

	status, body = s.iniciar(s.admin(), map[string]any{"envio_id": "f6000001-0000-4000-8000-0000000000ff"})
	s.Equal(http.StatusNotFound, status, body)
	s.Equal("NO_ENCONTRADO", envCodigo(body))
	s.Equal("0", s.sh().scalar(`SELECT count(*)::text FROM sesiones_simulador`))
	s.Equal("confirmado", s.ts.cs.estado(id))
}

func (s *DemoSuite) TestIniciarExigeConfirmadoOAsignadoAlSimulado() {
	// A quoted shipment is not confirmado.
	maria := s.sh().tok(envMaria)
	cotizado := s.sh().crear(maria, s.sh().quote(envMaria, nil, "sobre", false, "0.00"))["id"].(string)
	status, body := s.iniciar(s.admin(), map[string]any{"envio_id": cotizado})
	s.Equal(http.StatusConflict, status, body)
	s.Equal("CONFLICTO", envCodigo(body))

	// Offered to a courier that is not simulated.
	otro := s.confirmado()
	s.ts.cs.disponibleEn(repPrueba1, 8.98, -79.52)
	s.ts.cs.ofrecer(otro, repPrueba1)
	status, body = s.iniciar(s.admin(), map[string]any{"envio_id": otro})
	s.Equal(http.StatusConflict, status, body)
	s.Equal("CONFLICTO", envCodigo(body))
	s.Equal("asignado", s.ts.cs.estado(otro))

	// Already moving.
	enCamino, _ := s.ts.cs.enCamino()
	status, body = s.iniciar(s.admin(), map[string]any{"envio_id": enCamino})
	s.Equal(http.StatusConflict, status, body)
	s.Equal("0", s.sh().scalar(`SELECT count(*)::text FROM sesiones_simulador`))
}

func (s *DemoSuite) TestSinRepartidorSimulado() {
	id := s.confirmado()
	s.sh().exec(`UPDATE repartidores SET es_simulado = false WHERE usuario_id = $1`, envJose)
	s.T().Cleanup(func() { s.sh().exec(`UPDATE repartidores SET es_simulado = true WHERE usuario_id = $1`, envJose) })
	status, body := s.iniciar(s.admin(), map[string]any{"envio_id": id})
	s.Equal(http.StatusConflict, status, body)
	s.Equal("SIN_REPARTIDOR", envCodigo(body))
	s.Equal("confirmado", s.ts.cs.estado(id))
}

func (s *DemoSuite) TestSimuladoOcupadoNoSePuedeUsar() {
	// José carries another shipment: the offer is refused and nothing starts.
	s.ts.cs.enCamino()
	id := s.confirmado()
	status, body := s.iniciar(s.admin(), map[string]any{"envio_id": id})
	s.Equal(http.StatusConflict, status, body)
	s.Equal("confirmado", s.ts.cs.estado(id))
	s.Equal("0", s.sh().scalar(`SELECT count(*)::text FROM sesiones_simulador`))
}

// ---------------------------------------------------------------------------
// The walk

// AC-1 and AC-2 of #52: the simulator accepts, uploads the photo, emits
// locations that reach the WebSocket, and stops at en_camino.
func (s *DemoSuite) TestSimuladorRecorreYLlegaPorWebSocket() {
	s.ts.servidor()
	id := s.confirmado()
	token := s.ts.token(id)
	maria := s.ts.comoUsuario(envMaria)
	publico := s.ts.comoPublico(token)
	maria.suscribirOk("envio." + id)
	publico.suscribirOk("rastreo." + token)

	polilinea := s.recorrido(id)
	total := strconv.Itoa(len(polilinea))
	status, body := s.iniciar(s.admin(), map[string]any{"envio_id": id, "intervalo_ms": 100, "velocidad_kmh": velocidadTest})
	s.Require().Equal(http.StatusAccepted, status, body)
	s.Equal(map[string]any{"envio_id": id, "estado": "corriendo", "intervalo_ms": 100.0, "hasta": "en_camino", "puntos": float64(len(polilinea))}, envDatos(body))

	// The courier took the shipment and uploaded the sample photo, all before the 202.
	s.Equal(envJose, s.sh().scalar(`SELECT repartidor_id::text FROM envios WHERE id = $1`, id))
	for i := 0; i < 3; i++ {
		f := maria.esperarDonde("envio.ubicacion", "envio."+id, "lat", polilinea[i].Lat)
		s.InDelta(polilinea[i].Lng, f.datos()["lng"], 1e-9)
		s.NotNil(f.datos()["rumbo"])
		s.NotNil(f.datos()["heading"])
		s.NotNil(f.datos()["distancia_restante_m"])
		s.NotNil(f.datos()["eta_segundos"])
		g := publico.esperarDonde("envio.ubicacion", "rastreo."+token, "lat", polilinea[i].Lat)
		s.InDelta(polilinea[i].Lng, g.datos()["lng"], 1e-9)
	}
	est := maria.esperarDonde("envio.estado", "envio."+id, "estado", "en_camino")
	s.NotNil(est)

	s.Equal("en_camino", s.ts.cs.estado(id))
	url := s.sh().scalar(`SELECT foto_recogida_url FROM envios WHERE id = $1`, id)
	s.Contains(url, "/api/v1/archivos/fotos/recogida-")
	_, err := os.Stat(filepath.Join(courier.DirFotos(), url[strings.LastIndex(url, "/")+1:]))
	s.NoError(err)
	s.Equal("ocupado", s.ts.cs.operativo(envJose))

	// Let it finish: every point, then completado, still en_camino.
	s.esperarSesion(id, "completado", 45*time.Second)
	status, body = s.sesion(id)
	s.Require().Equal(http.StatusOK, status, body)
	s.EqualValues(len(polilinea), envDatos(body)["indice_actual"])
	s.EqualValues(len(polilinea), envDatos(body)["puntos"])
	s.Equal("completado", envDatos(body)["estado"])
	s.Equal("en_camino", envDatos(body)["hasta"])
	s.Equal(total, s.puntos(id))
	s.Equal("en_camino", s.ts.cs.estado(id), "no entrega: el PIN lo pone una persona")
	s.Equal("ocupado", s.ts.cs.operativo(envJose))
	s.Equal("", s.sh().scalar(`SELECT coalesce(entregado_en::text, '') FROM envios WHERE id = $1`, id))
	final := s.sh().scalar(`SELECT lat::text || ',' || lng::text FROM ubicaciones WHERE envio_id = $1 ORDER BY id DESC LIMIT 1`, id)
	s.Equal("8.952100,-79.534700", final)

	// The timeline is the courier's own: asignado, aceptado, recogido and en_camino after the user's own cotizado and confirmado.
	var tipos []string
	for _, e := range s.ts.cs.eventos(id) {
		tipos = append(tipos, e["tipo"].(string))
	}
	s.Equal([]string{"cotizado", "confirmado", "asignado", "aceptado", "recogido", "en_camino"}, tipos)
}

// Detener always answers detenido (specs/api.md): on a running session and
// again on the one already stopped.
func (s *DemoSuite) TestDetenerSiempreResponderDetenido() {
	corriendo := s.confirmado()
	status, body := s.iniciar(s.admin(), map[string]any{"envio_id": corriendo, "intervalo_ms": 5000})
	s.Require().Equal(http.StatusAccepted, status, body)
	_, body = s.sesion(corriendo)
	s.Equal("corriendo", envDatos(body)["estado"])
	for range 2 { // running, then already detenido
		status, body = s.detener(corriendo)
		s.Require().Equal(http.StatusOK, status, body)
		s.Equal(map[string]any{"estado": "detenido"}, envDatos(body))
	}
	_, body = s.sesion(corriendo)
	s.Equal("detenido", envDatos(body)["estado"])

}

// A session that completed still answers detenido, and stays completado.
func (s *DemoSuite) TestDetenerUnaSesionCompletadaResponderDetenido() {
	hecho := s.confirmado()
	status, body := s.iniciar(s.admin(), map[string]any{"envio_id": hecho, "hasta": "recogido", "intervalo_ms": 100})
	s.Require().Equal(http.StatusAccepted, status, body)
	s.esperarSesion(hecho, "completado", 5*time.Second)
	status, body = s.detener(hecho)
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(map[string]any{"estado": "detenido"}, envDatos(body))
	_, body = s.sesion(hecho)
	s.Equal("completado", envDatos(body)["estado"])
}

func (s *DemoSuite) TestSimuladorNoSufreElMinimoDeCuatroSegundos() {
	id := s.confirmado()
	total := strconv.Itoa(len(s.recorrido(id)))
	status, body := s.iniciar(s.admin(), map[string]any{"envio_id": id, "intervalo_ms": 100, "velocidad_kmh": velocidadTest})
	s.Require().Equal(http.StatusAccepted, status, body)
	s.esperarSesion(id, "completado", 45*time.Second)
	// Every point was stored (the 4 s gap of the app does not apply to the
	// simulator) and none was repeated.
	s.Equal(total, s.puntos(id))
	s.Equal(total, s.sh().scalar(`SELECT count(DISTINCT registrado_en)::text FROM ubicaciones WHERE envio_id = $1`, id))
}

func (s *DemoSuite) TestHastaRecogidoSeDetieneEnLaFoto() {
	id := s.confirmado()
	status, body := s.iniciar(s.admin(), map[string]any{"envio_id": id, "hasta": "recogido", "intervalo_ms": 100})
	s.Require().Equal(http.StatusAccepted, status, body)
	s.Equal("recogido", envDatos(body)["hasta"])
	s.esperarSesion(id, "completado", 5*time.Second)
	s.Equal("recogido", s.ts.cs.estado(id))
	s.Equal("0", s.puntos(id))
	s.NotEmpty(s.sh().scalar(`SELECT coalesce(foto_recogida_url, '') FROM envios WHERE id = $1`, id))
}

// AC-3 of #52: a session starts and stops.
func (s *DemoSuite) TestIniciarYDetenerUnaSesion() {
	id := s.confirmado()
	status, body := s.iniciar(s.admin(), map[string]any{"envio_id": id, "intervalo_ms": 200})
	s.Require().Equal(http.StatusAccepted, status, body)

	// A second start while it runs is refused.
	status, body = s.iniciar(s.admin(), map[string]any{"envio_id": id})
	s.Equal(http.StatusConflict, status, body)
	s.Equal("CONFLICTO", envCodigo(body))

	s.Require().Eventually(func() bool {
		_, b := s.sesion(id)
		return envDatos(b)["indice_actual"].(float64) >= 2
	}, 5*time.Second, 20*time.Millisecond)
	status, body = s.sesion(id)
	s.Equal(http.StatusOK, status, body)
	s.Equal("corriendo", envDatos(body)["estado"])
	s.EqualValues(200, envDatos(body)["intervalo_ms"])

	status, body = s.detener(id)
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(map[string]any{"estado": "detenido"}, envDatos(body))
	_, body = s.sesion(id)
	s.Equal("detenido", envDatos(body)["estado"])

	// Nothing more arrives, and the shipment stays where it was.
	n := s.puntos(id)
	time.Sleep(600 * time.Millisecond)
	s.Equal(n, s.puntos(id))
	s.Equal("en_camino", s.ts.cs.estado(id))

	// Stopping again, or a shipment without session.
	status, body = s.detener(id)
	s.Equal(http.StatusOK, status, body)
	s.Equal("detenido", envDatos(body)["estado"])
	status, body = s.detener(s.confirmado())
	s.Equal(http.StatusNotFound, status, body)
	status, body = s.sesion("f6000001-0000-4000-8000-0000000000ff")
	s.Equal(http.StatusNotFound, status, body)
	status, _ = s.sesion("no-es-un-uuid")
	s.Equal(http.StatusNotFound, status)

	// It does not start again on a shipment already en_camino.
	status, body = s.iniciar(s.admin(), map[string]any{"envio_id": id})
	s.Equal(http.StatusConflict, status, body)
}

// A shipment assigned to the simulated courier by hand can start too; without
// auto_aceptar the server waits for the courier to accept.
func (s *DemoSuite) TestSinAutoAceptarEsperaLaOferta() {
	id := s.confirmado()
	s.ts.cs.ofrecer(id, envJose)
	total := strconv.Itoa(len(s.recorrido(id)))
	status, body := s.iniciar(s.admin(), map[string]any{"envio_id": id, "auto_aceptar": false, "intervalo_ms": 100, "velocidad_kmh": velocidadTest})
	s.Require().Equal(http.StatusAccepted, status, body)

	time.Sleep(500 * time.Millisecond)
	s.Equal("asignado", s.ts.cs.estado(id))
	s.Equal("0", s.puntos(id))
	s.Equal("corriendo", s.estadoSesion(id))

	status, body = s.sh().call(http.MethodPost, "/api/v1/repartidor/ofertas/"+id+"/aceptar", s.sh().tok(envJose), map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	s.esperarSesion(id, "completado", 45*time.Second)
	s.Equal(total, s.puntos(id))
	s.Equal("en_camino", s.ts.cs.estado(id))
}

func (s *DemoSuite) TestSinAutoAceptarSeDetieneSiLaOfertaVence() {
	id := s.confirmado()
	s.ts.cs.ofrecer(id, envJose)
	status, body := s.iniciar(s.admin(), map[string]any{"envio_id": id, "auto_aceptar": false, "intervalo_ms": 100})
	s.Require().Equal(http.StatusAccepted, status, body)
	s.sh().exec(`UPDATE asignaciones SET expira_en = now() - interval '1 second' WHERE envio_id = $1`, id)
	// The offer sweep (or any read) returns the shipment to confirmado.
	_, err := assignment.New().VencerOfertas(context.Background(), "")
	s.Require().NoError(err)
	s.esperarSesion(id, "detenido", 5*time.Second)
	s.Equal("confirmado", s.ts.cs.estado(id))
}

func (s *DemoSuite) TestCancelarElEnvioDetieneLaSesion() {
	id := s.confirmado()
	status, body := s.iniciar(s.admin(), map[string]any{"envio_id": id, "intervalo_ms": 300})
	s.Require().Equal(http.StatusAccepted, status, body)
	s.Require().Eventually(func() bool { return s.puntos(id) != "0" }, 5*time.Second, 20*time.Millisecond)
	s.sh().exec(`UPDATE envios SET estado = 'cancelado' WHERE id = $1`, id)
	s.esperarSesion(id, "detenido", 5*time.Second)
	n := s.puntos(id)
	time.Sleep(500 * time.Millisecond)
	s.Equal(n, s.puntos(id))
}

// ---------------------------------------------------------------------------
// Restart

// A session whose walk cannot be loaded does not block the others on a
// restart: it is marked detenido and released, and the rest resume.
func (s *DemoSuite) TestReanudarSigueSiUnaSesionFalla() {
	malo := s.confirmado()
	bueno, _ := s.ts.cs.enCamino()
	origen := s.sh().scalar(`SELECT origen::text FROM envios WHERE id = $1`, malo)
	// The stored origin of the bad one no longer parses: its route cannot load.
	s.sh().exec(`UPDATE envios SET origen = '"roto"'::jsonb WHERE id = $1`, malo)
	defer s.sh().exec(`UPDATE envios SET origen = $2::jsonb WHERE id = $1`, malo, origen)
	// The bad one comes first, as it did when the loop gave up on the rest.
	for i, id := range []string{malo, bueno} {
		s.sh().exec(`
			INSERT INTO sesiones_simulador (id, envio_id, repartidor_id, estado, indice_actual, intervalo_ms, hasta, velocidad_kmh, iniciado_en, actualizado_en)
			VALUES (gen_random_uuid(), $1, $2, 'corriendo', 0, 100, 'en_camino', $3, now() - make_interval(secs => $4), now())`,
			id, envJose, velocidadTest, 10-i)
	}
	envios := shipments.New()
	svc := simulator.NewService(envios, assignment.NewService(envios), courier.NewService(envios, courier.Disco{}), nil)
	defer svc.Cerrar()
	ctx := context.Background()

	n, err := svc.Reanudar(ctx)
	s.Require().NoError(err)
	s.Equal(1, n, "solo arranca la que se puede reanudar")
	s.Equal("detenido", s.estadoSesion(malo))
	s.esperarSesion(bueno, "completado", 45*time.Second)
	s.NotEqual("0", s.puntos(bueno))

	// The bad one was released: once fixed, it can be taken up again.
	s.sh().exec(`UPDATE envios SET origen = $2::jsonb WHERE id = $1`, malo, origen)
	s.sh().exec(`UPDATE sesiones_simulador SET estado = 'corriendo' WHERE envio_id = $1`, malo)
	n, err = svc.Reanudar(ctx)
	s.Require().NoError(err)
	s.Equal(1, n, "la sesión fallida no quedó reservada")
}

// A session survives a restart: the server goes away (rows stay corriendo)
// and the next one picks the walk up where it was.
func (s *DemoSuite) TestReanudaTrasUnReinicio() {
	ruta := []tariff.LatLng{{Lat: 8.9824, Lng: -79.5196}, {Lat: 8.9835, Lng: -79.52075}, {Lat: 8.9846, Lng: -79.5219}, {Lat: 8.9857, Lng: -79.52305}, {Lat: 8.9868, Lng: -79.5242}, {Lat: 8.98728, Lng: -79.52552}}
	nuevo := func() *simulator.Service {
		envios := shipments.New()
		return simulator.NewService(envios, assignment.NewService(envios), courier.NewService(envios, courier.Disco{}), ruta)
	}
	id := s.confirmado()
	admin := shipments.Actor{UsuarioID: envAdmin, Rol: "admin"}
	ctx := context.Background()

	antes := nuevo()
	intervalo := 250
	inicio, err := antes.Iniciar(ctx, admin, simulator.IniciarInput{EnvioID: id, IntervaloMS: &intervalo})
	s.Require().NoError(err)
	s.Equal(6, inicio.Puntos)
	s.Require().Eventually(func() bool { return s.puntos(id) == "2" }, 5*time.Second, 10*time.Millisecond)
	antes.Cerrar()
	hechos := s.puntos(id)
	s.Equal("corriendo", s.estadoSesion(id), "apagar el servidor no detiene la sesión")
	time.Sleep(600 * time.Millisecond)
	s.Equal(hechos, s.puntos(id), "nadie emite mientras el servidor está apagado")

	despues := nuevo()
	n, err := despues.Reanudar(ctx)
	s.Require().NoError(err)
	s.Equal(1, n)
	n, err = despues.Reanudar(ctx)
	s.Require().NoError(err)
	s.Equal(0, n, "una sesión que ya corre aquí no se duplica")
	s.esperarSesion(id, "completado", 10*time.Second)
	s.Equal("6", s.puntos(id))
	s.Equal("6", s.sh().scalar(`SELECT count(DISTINCT (lat, lng))::text FROM ubicaciones WHERE envio_id = $1`, id), "ningún punto se repite")
	ses, err := despues.Estado(ctx, id)
	s.Require().NoError(err)
	s.Equal(6, ses.IndiceActual)
	despues.Cerrar()

	// A service that was shut down starts nothing.
	_, err = despues.Iniciar(ctx, admin, simulator.IniciarInput{EnvioID: s.confirmado()})
	s.Error(err)
}

func (s *DemoSuite) TestDetenerTodas() {
	a := s.confirmado()
	status, body := s.iniciar(s.admin(), map[string]any{"envio_id": a, "intervalo_ms": 500})
	s.Require().Equal(http.StatusAccepted, status, body)
	n, err := simulator.Default().DetenerTodas(context.Background())
	s.Require().NoError(err)
	s.EqualValues(1, n)
	s.Equal("detenido", s.estadoSesion(a))
}
