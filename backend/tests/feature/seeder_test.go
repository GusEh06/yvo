package feature

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/suite"
	"golang.org/x/crypto/bcrypt"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/bootstrap"
	"github.com/GusEh06/yvo/backend/database/seeders"
	"github.com/GusEh06/yvo/backend/tests"
)

const (
	segRicardo      = "a1000008-0000-4000-8000-000000000008"
	segEnCamino     = "f6000001-0000-4000-8000-000000000001"
	segCotizado     = "f6000002-0000-4000-8000-000000000002"
	segEntregado    = "f6000003-0000-4000-8000-000000000003"
	segConfirmadoID = "f6000004-0000-4000-8000-000000000004"
)

// SeederSuite covers make seed (#55): the demo data matches the contract and
// the mocks, runs again without duplicating, leaves José free for the route
// simulator and refuses to run in production.
type SeederSuite struct {
	suite.Suite
	tests.TestCase
	sh *ShipmentSuite
}

func TestSeederSuite(t *testing.T) {
	suite.Run(t, new(SeederSuite))
}

func (s *SeederSuite) SetupSuite() {
	if err := pingDatabase(); err != nil {
		if os.Getenv("CI") == "true" {
			s.FailNow("postgres is required in CI", err)
		}
		s.T().Skip("postgres is not available")
	}
	s.Require().NoError(facades.Artisan().Call("migrate"))
	s.Require().NoError(os.Setenv("PAYMENTS_PROVIDER", "mock"))
	s.Require().NoError(os.Setenv("URL_PUBLICA", "http://localhost:5173"))
}

// SetupTest empties the shipments (quotes truncated with CASCADE) and seeds
// like make seed does, with the seeders of bootstrap.Seeders in their order.
func (s *SeederSuite) SetupTest() {
	s.sh = &ShipmentSuite{}
	s.sh.SetT(s.T())
	s.Require().NoError(resetTariffData())
	s.sh.exec(`UPDATE repartidores SET estado_operativo = 'disponible', lat = NULL, lng = NULL, h3 = NULL, ubicacion_en = NULL`)
	s.seed()
}

func (s *SeederSuite) seed() {
	for _, seeder := range bootstrap.Seeders() {
		s.Require().NoError(seeder.Run(), seeder.Signature())
	}
}

// cuentas counts the rows of every table the seeders write to.
func (s *SeederSuite) cuentas() map[string]string {
	out := map[string]string{}
	for _, t := range []string{"usuarios", "negocios", "sucursales", "miembros_sucursal", "repartidores", "cotizaciones", "envios", "eventos_envio", "asignaciones", "pagos", "ubicaciones"} {
		out[t] = s.sh.scalar("SELECT count(*)::text FROM " + t)
	}
	return out
}

// AC-47 and the contract: codes, prices, states and owners of the demo.
func (s *SeederSuite) TestEnviosDelContrato() {
	type fila struct{ codigo, estado, monto, usuario, token string }
	esperado := map[string]fila{
		segEnCamino:  {"YVO-4K7M", "en_camino", "8.25", envAna, "trk_K7mQ2pL9xW4nR8sT1aB3cD"},
		segCotizado:  {"YVO-2B9Q", "cotizado", "3.50", envMaria, ""},
		segEntregado: {"YVO-8H2C", "entregado", "4.75", envAna, "trk_8H2cYv01pQaL9mN4sT6wXy"},
	}
	for id, want := range esperado {
		s.Equal(want.codigo, s.sh.scalar(`SELECT codigo FROM envios WHERE id = $1`, id))
		s.Equal(want.estado, s.sh.scalar(`SELECT estado FROM envios WHERE id = $1`, id), want.codigo)
		s.Equal(want.monto, s.sh.scalar(`SELECT monto_total::text FROM envios WHERE id = $1`, id), want.codigo)
		s.Equal(want.usuario, s.sh.scalar(`SELECT usuario_id::text FROM envios WHERE id = $1`, id), want.codigo)
		s.Equal(want.token, s.sh.scalar(`SELECT coalesce(token_rastreo, '') FROM envios WHERE id = $1`, id), want.codigo)
	}
	// YVO-8H2C was delivered by José, the simulated courier; the story is in order.
	s.Equal(envJose, s.sh.scalar(`SELECT repartidor_id::text FROM envios WHERE id = $1`, segEntregado))
	s.Equal(segRicardo, s.sh.scalar(`SELECT repartidor_id::text FROM envios WHERE id = $1`, segEnCamino))
	for _, id := range []string{segEnCamino, segEntregado} {
		s.Equal("true", s.sh.scalar(`
			SELECT (creado_en < confirmado_en AND confirmado_en < asignado_en AND asignado_en < aceptado_en
				AND aceptado_en < recogido_en AND recogido_en < en_camino_en)::text FROM envios WHERE id = $1`, id), id)
	}
	s.Equal("true", s.sh.scalar(`SELECT (entregado_en > en_camino_en)::text FROM envios WHERE id = $1`, segEntregado))
	s.Equal("0", s.sh.scalar(`SELECT count(*)::text FROM eventos_envio e JOIN envios v ON v.id = e.envio_id WHERE e.ocurrido_en < v.creado_en`))
	hash := s.sh.scalar(`SELECT pin_hash FROM envios WHERE id = $1`, segEnCamino)
	s.NoError(bcrypt.CompareHashAndPassword([]byte(hash), []byte(seeders.DemoPinEnCamino)))
}

// Acceptance of #55: the API answers what docs/mocks says, field by field
// (only the timestamps, which are relative to the moment of seeding, are left out).
func (s *SeederSuite) TestCoincideConLosMocks() {
	dir := filepath.Join("..", "..", "..", "docs", "mocks")
	if _, err := os.Stat(dir); err != nil {
		s.T().Skip("docs/mocks no está en este checkout")
	}
	casos := []struct {
		archivo, id, quien string
	}{
		{"envio-en-camino.json", segEnCamino, envAna},
		{"envio-cotizado.json", segCotizado, envMaria},
		{"envio-entregado.json", segEntregado, envAna},
	}
	for _, c := range casos {
		raw, err := os.ReadFile(filepath.Join(dir, c.archivo))
		s.Require().NoError(err)
		var mock map[string]map[string]any
		s.Require().NoError(json.Unmarshal(raw, &mock))
		status, body := s.sh.call(http.MethodGet, "/api/v1/envios/"+c.id, s.sh.tok(c.quien), nil)
		s.Require().Equal(http.StatusOK, status, body)
		got := envDatos(body)
		s.Equal(len(mock["datos"]), len(got), c.archivo+": mismos campos")
		for k, want := range mock["datos"] {
			if strings.HasSuffix(k, "_en") {
				continue
			}
			if k == "ubicacion_actual" && want != nil {
				w, g := want.(map[string]any), got[k].(map[string]any)
				for _, f := range []string{"lat", "lng", "rumbo", "velocidad_kmh", "precision_m"} {
					s.Equal(w[f], g[f], c.archivo+": ubicacion_actual."+f)
				}
				continue
			}
			s.Equal(want, got[k], c.archivo+": "+k)
		}
	}
	// The public link carries the same route and the same state.
	status, body := s.sh.call(http.MethodGet, "/api/v1/rastreo/trk_K7mQ2pL9xW4nR8sT1aB3cD", "", nil)
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("YVO-4K7M", envDatos(body)["codigo"])
	s.Equal("en_camino", envDatos(body)["fase_mapa"])
	s.Equal("Ricardo", envDatos(body)["repartidor"].(map[string]any)["nombre"])
	s.Len(envDatos(body)["ruta"], 38)
	s.Len(envDatos(body)["linea_de_tiempo"], 6)
	s.igualAlMock(dir, "rastreo-publico.json", envDatos(body))

	// The timeline of the authenticated shipment: same events, texts and actors.
	status, body = s.sh.call(http.MethodGet, "/api/v1/envios/"+segEnCamino+"/linea-de-tiempo", s.sh.tok(envAna), nil)
	s.Require().Equal(http.StatusOK, status, body)
	raw, err := os.ReadFile(filepath.Join(dir, "linea-de-tiempo-en-camino.json"))
	s.Require().NoError(err)
	var linea map[string][]map[string]any
	s.Require().NoError(json.Unmarshal(raw, &linea))
	eventos := body["datos"].([]any)
	s.Require().Len(eventos, len(linea["datos"]))
	for i, want := range linea["datos"] {
		got := eventos[i].(map[string]any)
		for _, k := range []string{"tipo", "mensaje", "publico", "actor_rol", "metadatos"} {
			s.Equal(want[k], got[k], "linea de tiempo "+want["tipo"].(string)+": "+k)
		}
	}
}

// igualAlMock compares a public tracking body with the mock, leaving out the
// timestamps and the GPS timestamp, which are relative to the seeding.
func (s *SeederSuite) igualAlMock(dir, archivo string, got map[string]any) {
	raw, err := os.ReadFile(filepath.Join(dir, archivo))
	s.Require().NoError(err)
	var mock map[string]map[string]any
	s.Require().NoError(json.Unmarshal(raw, &mock))
	s.Equal(len(mock["datos"]), len(got), archivo+": mismos campos")
	for k, want := range mock["datos"] {
		switch k {
		case "actualizado_en", "linea_de_tiempo":
			continue
		case "ubicacion_actual":
			w, g := want.(map[string]any), got[k].(map[string]any)
			for _, f := range []string{"lat", "lng", "rumbo", "velocidad_kmh"} {
				s.Equal(w[f], g[f], archivo+": ubicacion_actual."+f)
			}
		default:
			s.Equal(want, got[k], archivo+": "+k)
		}
	}
}

// The route simulator needs the simulated courier free (#52 answers 409
// otherwise) and a confirmado shipment nobody has taken.
func (s *SeederSuite) TestJoseLibreParaElSimulador() {
	s.Equal("disponible", s.sh.scalar(`SELECT estado_operativo FROM repartidores WHERE usuario_id = $1`, envJose))
	s.Equal("true", s.sh.scalar(`SELECT es_simulado::text FROM repartidores WHERE usuario_id = $1`, envJose))
	s.Equal("1", s.sh.scalar(`SELECT count(*)::text FROM repartidores WHERE es_simulado`))
	s.Equal("0", s.sh.scalar(`
		SELECT count(*)::text FROM envios
		WHERE repartidor_id = $1 AND estado IN ('asignado', 'aceptado', 'recogido', 'en_camino', 'incidencia')`, envJose))
	s.Equal("0", s.sh.scalar(`SELECT count(*)::text FROM asignaciones WHERE repartidor_id = $1 AND estado = 'ofrecida'`, envJose))
	s.Equal("true", s.sh.scalar(`SELECT (lat IS NOT NULL AND h3 IS NOT NULL)::text FROM repartidores WHERE usuario_id = $1`, envJose))
	// Ricardo is a real courier with the shipment en camino.
	s.Equal("false", s.sh.scalar(`SELECT es_simulado::text FROM repartidores WHERE usuario_id = $1`, segRicardo))
	s.Equal("ocupado", s.sh.scalar(`SELECT estado_operativo FROM repartidores WHERE usuario_id = $1`, segRicardo))
	// The shipment for the simulator: confirmado, unassigned, pin known.
	s.Equal("YVO-7R3D", s.sh.scalar(`SELECT codigo FROM envios WHERE id = $1`, segConfirmadoID))
	s.Equal("confirmado", s.sh.scalar(`SELECT estado FROM envios WHERE id = $1`, segConfirmadoID))
	s.Equal("true", s.sh.scalar(`SELECT (repartidor_id IS NULL AND asignado_en IS NULL)::text FROM envios WHERE id = $1`, segConfirmadoID))
	s.Equal("0", s.sh.scalar(`SELECT count(*)::text FROM asignaciones WHERE envio_id = $1`, segConfirmadoID))
	hash := s.sh.scalar(`SELECT pin_hash FROM envios WHERE id = $1`, segConfirmadoID)
	s.NoError(bcrypt.CompareHashAndPassword([]byte(hash), []byte(seeders.DemoPinConfirmado)))
	// It is María's, and José can be offered it by the manual assignment of #10.
	status, body := s.sh.call(http.MethodPost, "/api/v1/envios/"+segConfirmadoID+"/asignar", s.sh.tok(envAdmin), map[string]any{"modo": "manual", "repartidor_id": envJose})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("asignado", envDatos(body)["estado"])
}

// make seed twice leaves the same rows.
func (s *SeederSuite) TestSegundaCorridaNoDuplica() {
	antes := s.cuentas()
	s.seed()
	s.seed()
	s.Equal(antes, s.cuentas())
	s.Equal("6", antes["envios"])
	s.Equal("1", s.sh.scalar(`SELECT count(*)::text FROM envios WHERE codigo = 'YVO-4K7M'`))
	s.Equal("0", s.sh.scalar(`SELECT count(*)::text FROM (SELECT correo FROM usuarios GROUP BY correo HAVING count(*) > 1) d`))
	// A courier who moved is not put back.
	s.sh.exec(`UPDATE repartidores SET lat = 8.9700, lng = -79.5300 WHERE usuario_id = $1`, envJose)
	s.seed()
	s.Equal("8.970000", s.sh.scalar(`SELECT lat::text FROM repartidores WHERE usuario_id = $1`, envJose))
}

// Only part of the data missing (a shipment deleted by hand) is added back
// without touching the rest.
func (s *SeederSuite) TestCompletaLoQueFalta() {
	s.sh.exec(`DELETE FROM eventos_envio WHERE envio_id = $1`, segConfirmadoID)
	s.sh.exec(`DELETE FROM pagos WHERE envio_id = $1`, segConfirmadoID)
	s.sh.exec(`DELETE FROM envios WHERE id = $1`, segConfirmadoID)
	antes := s.cuentas()
	s.seed()
	s.Equal("YVO-7R3D", s.sh.scalar(`SELECT codigo FROM envios WHERE id = $1`, segConfirmadoID))
	s.Equal("2", s.sh.scalar(`SELECT count(*)::text FROM eventos_envio WHERE envio_id = $1`, segConfirmadoID))
	despues := s.cuentas()
	s.Equal("5", antes["envios"])
	s.Equal("6", despues["envios"])
	s.Equal(antes["usuarios"], despues["usuarios"])
}

// The extras are of this month and do not change the monthly summary of the
// contract: B/. 13.00 and 2 shipments (AC-47, AC-48).
func (s *SeederSuite) TestEnviosDelMesNoCambianElResumen() {
	mes := `date_trunc('month', now() AT TIME ZONE 'America/Panama')`
	enMes := `(confirmado_en AT TIME ZONE 'America/Panama') >= ` + mes + ` AND (confirmado_en AT TIME ZONE 'America/Panama') < ` + mes + ` + interval '1 month'`
	s.Equal("13.00", s.sh.scalar(`SELECT sum(monto_total)::text FROM envios WHERE negocio_id = $1 AND estado <> 'cancelado' AND `+enMes, envNegocio))
	s.Equal("2", s.sh.scalar(`SELECT count(*)::text FROM envios WHERE negocio_id = $1 AND estado <> 'cancelado' AND `+enMes, envNegocio))
	s.Equal("0.00", s.sh.scalar(`SELECT coalesce(sum(monto_total), 0.00)::numeric(12,2)::text FROM envios WHERE sucursal_id = $1 AND estado <> 'cancelado' AND `+enMes, envSanFran))
	// Four shipments of the business panel from this month: entregado, en
	// camino, cotizado and cancelado.
	s.Equal("4", s.sh.scalar(`
		SELECT count(*)::text FROM envios WHERE negocio_id = $1
		AND (creado_en AT TIME ZONE 'America/Panama') >= `+mes, envNegocio))
	s.Equal("cotizado", s.sh.scalar(`SELECT estado FROM envios WHERE codigo = 'YVO-5N8W'`))
	s.Equal(envSanFran, s.sh.scalar(`SELECT sucursal_id::text FROM envios WHERE codigo = 'YVO-5N8W'`))
	s.Equal("cancelado", s.sh.scalar(`SELECT estado FROM envios WHERE codigo = 'YVO-3T6P'`))
	s.Equal(envObarrio, s.sh.scalar(`SELECT sucursal_id::text FROM envios WHERE codigo = 'YVO-3T6P'`))
	status, body := s.sh.call(http.MethodGet, "/api/v1/envios?orden=codigo&dir=asc", s.sh.tok(envLuis), nil)
	s.Require().Equal(http.StatusOK, status, body)
	for _, item := range body["datos"].([]any) {
		s.Equal(envObarrio, item.(map[string]any)["sucursal_id"], "Luis solo ve su sucursal")
	}
}

// A quote lives 30 minutes; the demo has to confirm YVO-2B9Q later than that.
func (s *SeederSuite) TestCotizadosSiguenConfirmables() {
	s.sh.exec(`UPDATE cotizaciones SET vence_en = now() - interval '1 hour' WHERE id = 'e5000002-0000-4000-8000-000000000002'`)
	s.seed()
	status, body := s.sh.call(http.MethodPost, "/api/v1/envios/"+segCotizado+"/confirmar", s.sh.tok(envMaria), map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("confirmado", envDatos(body)["envio"].(map[string]any)["estado"])
}

// A database seeded before #55 carried YVO-4K7M on José, ocupado. Running the
// seeder passes it to Ricardo and frees José.
func (s *SeederSuite) TestRepitaCorrigeUnaBaseAntigua() {
	s.sh.exec(`UPDATE envios SET repartidor_id = $2 WHERE id = $1`, segEnCamino, envJose)
	s.sh.exec(`UPDATE asignaciones SET repartidor_id = $2 WHERE envio_id = $1`, segEnCamino, envJose)
	s.sh.exec(`UPDATE ubicaciones SET repartidor_id = $2 WHERE envio_id = $1`, segEnCamino, envJose)
	s.sh.exec(`UPDATE eventos_envio SET mensaje = replace(mensaje, 'Ricardo', 'José') WHERE envio_id = $1`, segEnCamino)
	s.sh.exec(`UPDATE eventos_envio SET actor_id = $2 WHERE envio_id = $1 AND actor_rol = 'repartidor'`, segEnCamino, envJose)
	s.sh.exec(`UPDATE repartidores SET estado_operativo = 'ocupado', lat = 8.9748, lng = -79.5382 WHERE usuario_id = $1`, envJose)
	s.sh.exec(`UPDATE repartidores SET estado_operativo = 'disponible', lat = NULL, lng = NULL, h3 = NULL, ubicacion_en = NULL WHERE usuario_id = $1`, segRicardo)
	s.seed()
	s.Equal(segRicardo, s.sh.scalar(`SELECT repartidor_id::text FROM envios WHERE id = $1`, segEnCamino))
	s.Equal("disponible", s.sh.scalar(`SELECT estado_operativo FROM repartidores WHERE usuario_id = $1`, envJose))
	s.Equal("ocupado", s.sh.scalar(`SELECT estado_operativo FROM repartidores WHERE usuario_id = $1`, segRicardo))
	s.Equal("8.974800", s.sh.scalar(`SELECT lat::text FROM repartidores WHERE usuario_id = $1`, segRicardo))
	s.Equal("8.982400", s.sh.scalar(`SELECT lat::text FROM repartidores WHERE usuario_id = $1`, envJose))
	s.Equal("0", s.sh.scalar(`SELECT count(*)::text FROM eventos_envio WHERE envio_id = $1 AND mensaje LIKE '%José%'`, segEnCamino))
	s.Equal("0", s.sh.scalar(`SELECT count(*)::text FROM asignaciones WHERE envio_id = $1 AND repartidor_id = $2`, segEnCamino, envJose))
	s.Equal("0", s.sh.scalar(`SELECT count(*)::text FROM eventos_envio WHERE envio_id = $1 AND actor_id = $2`, segEnCamino, envJose))
	// The seeder is stable after the repair.
	antes := s.cuentas()
	s.seed()
	s.Equal(antes, s.cuentas())
}

// APP_ENV=production: no seeder writes anything.
func (s *SeederSuite) TestNoCorreEnProduction() {
	s.Require().NoError(resetTariffData())
	antes := s.cuentas()
	previo := facades.Config().GetString("app.env")
	facades.Config().Add("app.env", "production")
	defer facades.Config().Add("app.env", previo)
	for _, seeder := range bootstrap.Seeders() {
		err := seeder.Run()
		s.Require().Error(err, seeder.Signature())
		s.Contains(err.Error(), "production", seeder.Signature())
	}
	s.Equal(antes, s.cuentas())
}
