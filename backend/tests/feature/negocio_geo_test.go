package feature

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/suite"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/bootstrap"
	"github.com/GusEh06/yvo/backend/tests"
)

// NegocioGeoSuite covers POST /geo/geocodificar, GET /negocios/mio and
// GET /negocios/mio/resumen (#77, AC-47, AC-48, AC-60) on the demo seed.
type NegocioGeoSuite struct {
	suite.Suite
	tests.TestCase
	sh *ShipmentSuite
}

func TestNegocioGeoSuite(t *testing.T) {
	suite.Run(t, new(NegocioGeoSuite))
}

func (s *NegocioGeoSuite) SetupSuite() {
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

// SetupTest empties the shipments and seeds like make seed does.
func (s *NegocioGeoSuite) SetupTest() {
	s.sh = &ShipmentSuite{}
	s.sh.SetT(s.T())
	s.Require().NoError(resetTariffData())
	s.sh.exec(`UPDATE repartidores SET estado_operativo = 'disponible', lat = NULL, lng = NULL, h3 = NULL, ubicacion_en = NULL`)
	for _, seeder := range bootstrap.Seeders() {
		s.Require().NoError(seeder.Run(), seeder.Signature())
	}
	s.sh.exec(`UPDATE miembros_sucursal SET sucursal_id = $1 WHERE usuario_id = $2`, envObarrio, envLuis)
	s.T().Setenv("MAPS_PROVIDER", "mock")
	s.T().Setenv("GOOGLE_MAPS_SERVER_KEY", "")
}

func (s *NegocioGeoSuite) get(path, token string) (int, map[string]any) {
	return s.sh.call(http.MethodGet, path, token, nil)
}

func (s *NegocioGeoSuite) geocodificar(token string, payload any) (int, map[string]any) {
	return s.sh.call(http.MethodPost, "/api/v1/geo/geocodificar", token, payload)
}

func (s *NegocioGeoSuite) mesActual() string {
	return s.sh.scalar(`SELECT to_char(now() AT TIME ZONE 'America/Panama', 'YYYY-MM')`)
}

// ---------------------------------------------------------------------------
// POST /geo/geocodificar

// AC-60: with MAPS_PROVIDER=mock the four demo queries answer what
// docs/mocks/geo-ejemplos.json says, to the field.
func (s *NegocioGeoSuite) TestGeocodificarMock() {
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "docs", "mocks", "geo-ejemplos.json"))
	s.Require().NoError(err)
	var mock struct {
		Datos []struct {
			Consulta  string         `json:"consulta"`
			Direccion map[string]any `json:"direccion"`
		} `json:"datos"`
	}
	s.Require().NoError(json.Unmarshal(raw, &mock))
	s.Len(mock.Datos, 4)
	for _, item := range mock.Datos {
		status, body := s.geocodificar(s.sh.tok(envMaria), map[string]any{"consulta": item.Consulta})
		s.Require().Equal(http.StatusOK, status, body)
		s.Equal(item.Direccion, envDatos(body), item.Consulta)
	}
	// The same answer for every role that may geocode.
	for _, id := range []string{envAna, envLuis, envCarla, envAdmin} {
		status, body := s.geocodificar(s.sh.tok(id), map[string]any{"consulta": "Calle 50, Obarrio, Ciudad de Panamá"})
		s.Require().Equal(http.StatusOK, status, body)
		s.Equal("8966a50684bffff", envDatos(body)["h3"])
	}
}

// POST /geo/ruta follows the same role rule as geocodificar: every role but
// repartidor. The permission is checked before the body.
func (s *NegocioGeoSuite) TestGeoRutaNoEsParaRepartidor() {
	ruta := map[string]any{
		"origen":  map[string]any{"lat": 8.9824, "lng": -79.5196},
		"destino": map[string]any{"lat": 8.9521, "lng": -79.5347},
	}
	llamar := func(token string, payload any) (int, map[string]any) {
		return s.sh.call(http.MethodPost, "/api/v1/geo/ruta", token, payload)
	}
	status, body := llamar("", ruta)
	s.Equal(http.StatusUnauthorized, status)
	s.Equal("NO_AUTENTICADO", envCodigo(body))
	for _, payload := range []any{ruta, map[string]any{}, map[string]any{"origen": 7}} {
		status, body = llamar(s.sh.tok(envJose), payload)
		s.Equal(http.StatusForbidden, status, body)
		s.Equal("PROHIBIDO", envCodigo(body))
	}
	for _, id := range []string{envMaria, envAna, envLuis, envCarla, envAdmin} {
		status, body = llamar(s.sh.tok(id), ruta)
		s.Require().Equal(http.StatusOK, status, body)
		s.Contains(envDatos(body), "km_recta", id)
	}
}


func (s *NegocioGeoSuite) TestGeocodificarPermisos() {
	payload := map[string]any{"consulta": "Calle 50, Obarrio, Ciudad de Panamá"}
	status, body := s.geocodificar("", payload)
	s.Equal(http.StatusUnauthorized, status)
	s.Equal("NO_AUTENTICADO", envCodigo(body))
	status, body = s.geocodificar("no-es-un-token", payload)
	s.Equal(http.StatusUnauthorized, status)
	s.Equal("TOKEN_INVALIDO", envCodigo(body))
	// A repartidor does not geocode (specs/api.md: todos menos repartidor).
	status, body = s.geocodificar(s.sh.tok(envJose), payload)
	s.Equal(http.StatusForbidden, status)
	s.Equal("PROHIBIDO", envCodigo(body))
}

func (s *NegocioGeoSuite) TestGeocodificarConsultaDesconocidaEsProveedorNoDisponible() {
	status, body := s.geocodificar(s.sh.tok(envMaria), map[string]any{"consulta": "Avenida Balboa 123"})
	s.Equal(http.StatusServiceUnavailable, status)
	s.Equal("PROVEEDOR_NO_DISPONIBLE", envCodigo(body))
	s.Equal("Sin clave de mapas. Usa una dirección de la demo.", body["error"].(map[string]any)["mensaje"])
}

func (s *NegocioGeoSuite) TestGeocodificarValidacion() {
	token := s.sh.tok(envMaria)
	for name, payload := range map[string]any{
		"sin consulta": map[string]any{},
		"vacía":        map[string]any{"consulta": "   "},
		"larga":        map[string]any{"consulta": strings.Repeat("a", 201)},
		"no es texto":  map[string]any{"consulta": 12},
	} {
		status, body := s.geocodificar(token, payload)
		s.Equal(http.StatusUnprocessableEntity, status, name)
		s.Equal("VALIDACION", envCodigo(body), name)
		campos := body["error"].(map[string]any)["detalles"].(map[string]any)["campos"].([]any)
		s.NotEmpty(campos, name)
	}
}

func (s *NegocioGeoSuite) TestGeocodificarProveedores() {
	token := s.sh.tok(envMaria)
	payload := map[string]any{"consulta": "Calle 50, Obarrio, Ciudad de Panamá"}

	// google without a server key fails as the contract says, without a call out.
	s.T().Setenv("MAPS_PROVIDER", "google")
	status, body := s.geocodificar(token, payload)
	s.Equal(http.StatusServiceUnavailable, status)
	s.Equal("PROVEEDOR_NO_DISPONIBLE", envCodigo(body))

	s.T().Setenv("MAPS_PROVIDER", "osm")
	status, body = s.geocodificar(token, payload)
	s.Equal(http.StatusServiceUnavailable, status)
	s.Equal("PROVEEDOR_NO_DISPONIBLE", envCodigo(body))

	s.T().Setenv("MAPS_PROVIDER", "")
	status, _ = s.geocodificar(token, payload)
	s.Equal(http.StatusOK, status, "an empty MAPS_PROVIDER is mock")
}

// ---------------------------------------------------------------------------
// GET /negocios/mio

func (s *NegocioGeoSuite) TestNegocioMio() {
	status, body := s.get("/api/v1/negocios/mio", "")
	s.Equal(http.StatusUnauthorized, status)
	s.Equal("NO_AUTENTICADO", envCodigo(body))

	want := map[string]any{
		"id":                 envNegocio,
		"nombre_comercial":   "Ferretería El Puente",
		"ruc":                "1555555-1-555555",
		"modo_facturacion":   "mensual",
		"correo_facturacion": "facturas@ferreteriaelpuente.pa",
		"dueno_id":           envAna,
	}
	// The owner and the branch user read it (specs/api.md); nobody else.
	for _, id := range []string{envAna, envLuis} {
		status, body = s.get("/api/v1/negocios/mio", s.sh.tok(id))
		s.Require().Equal(http.StatusOK, status, body)
		s.Equal(want, envDatos(body))
	}
	for _, id := range []string{envMaria, envJose, envCarla, envAdmin} {
		status, body = s.get("/api/v1/negocios/mio", s.sh.tok(id))
		s.Equal(http.StatusForbidden, status, id)
		s.Equal("PROHIBIDO", envCodigo(body), id)
	}
}

func (s *NegocioGeoSuite) TestNegocioMioSinRucDevuelveNull() {
	s.sh.exec(`UPDATE negocios SET ruc = NULL WHERE id = $1`, envNegocio)
	status, body := s.get("/api/v1/negocios/mio", s.sh.tok(envAna))
	s.Require().Equal(http.StatusOK, status, body)
	value, present := envDatos(body)["ruc"]
	s.True(present)
	s.Nil(value)
}

// ---------------------------------------------------------------------------
// GET /negocios/mio/resumen

// AC-47 and AC-48: the demo of the month is B/. 13.00 with 2 shipments, as in
// docs/mocks/resumen-mensual.json. The quoted, cancelled and confirmed-of-a-
// person shipments of the seed stay out.
func (s *NegocioGeoSuite) TestResumenDelMesIgualAlMock() {
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "docs", "mocks", "resumen-mensual.json"))
	s.Require().NoError(err)
	var mock map[string]any
	s.Require().NoError(json.Unmarshal(raw, &mock))
	want := mock["datos"].(map[string]any)
	want["mes"] = s.mesActual() // the mock is written for December 2026

	for _, path := range []string{"/api/v1/negocios/mio/resumen", "/api/v1/negocios/mio/resumen?mes=" + s.mesActual()} {
		status, body := s.get(path, s.sh.tok(envAna))
		s.Require().Equal(http.StatusOK, status, body)
		s.Equal(want, envDatos(body), path)
	}
}

func (s *NegocioGeoSuite) TestResumenDeLaSucursalSoloTraeLasSuyas() {
	status, body := s.get("/api/v1/negocios/mio/resumen", s.sh.tok(envLuis))
	s.Require().Equal(http.StatusOK, status, body)
	datos := envDatos(body)
	s.Equal("13.00", datos["monto_total"])
	s.EqualValues(2, datos["envios_contados"])
	s.Equal([]any{map[string]any{"sucursal_id": envObarrio, "nombre": "Obarrio", "monto": "13.00", "envios": float64(2)}}, datos["por_sucursal"])

	// Luis leaves Obarrio for San Francisco: his rows and total follow.
	defer s.sh.exec(`UPDATE miembros_sucursal SET sucursal_id = $1 WHERE usuario_id = $2`, envObarrio, envLuis)
	s.sh.exec(`UPDATE miembros_sucursal SET sucursal_id = $1 WHERE usuario_id = $2`, envSanFran, envLuis)
	status, body = s.get("/api/v1/negocios/mio/resumen", s.sh.tok(envLuis))
	s.Require().Equal(http.StatusOK, status, body)
	datos = envDatos(body)
	s.Equal("0.00", datos["monto_total"])
	s.EqualValues(0, datos["envios_contados"])
	s.Equal([]any{map[string]any{"sucursal_id": envSanFran, "nombre": "San Francisco", "monto": "0.00", "envios": float64(0)}}, datos["por_sucursal"])
}

func (s *NegocioGeoSuite) TestResumenPermisos() {
	status, body := s.get("/api/v1/negocios/mio/resumen", "")
	s.Equal(http.StatusUnauthorized, status)
	s.Equal("NO_AUTENTICADO", envCodigo(body))
	for _, id := range []string{envMaria, envJose} {
		status, body = s.get("/api/v1/negocios/mio/resumen", s.sh.tok(id))
		s.Equal(http.StatusForbidden, status, id)
		s.Equal("PROHIBIDO", envCodigo(body), id)
	}
	// soporte and admin may call it, but "mio" is a negocio they do not have.
	for _, id := range []string{envCarla, envAdmin} {
		status, body = s.get("/api/v1/negocios/mio/resumen", s.sh.tok(id))
		s.Equal(http.StatusNotFound, status, id)
		s.Equal("NO_ENCONTRADO", envCodigo(body), id)
	}
}

func (s *NegocioGeoSuite) TestResumenMesInvalido() {
	for _, mes := range []string{"2026-13", "2026-1", "diciembre", "2026-12-01"} {
		status, body := s.get("/api/v1/negocios/mio/resumen?mes="+mes, s.sh.tok(envAna))
		s.Equal(http.StatusUnprocessableEntity, status, mes)
		s.Equal("VALIDACION", envCodigo(body), mes)
		campos := body["error"].(map[string]any)["detalles"].(map[string]any)["campos"].([]any)
		s.Equal("mes", campos[0].(map[string]any)["campo"], mes)
	}
}

// A month with no confirmed shipments lists every branch at 0.00.
func (s *NegocioGeoSuite) TestResumenDeUnMesSinEnvios() {
	status, body := s.get("/api/v1/negocios/mio/resumen?mes=2020-01", s.sh.tok(envAna))
	s.Require().Equal(http.StatusOK, status, body)
	datos := envDatos(body)
	s.Equal("2020-01", datos["mes"])
	s.Equal("0.00", datos["monto_total"])
	s.EqualValues(0, datos["envios_contados"])
	filas := datos["por_sucursal"].([]any)
	s.Require().Len(filas, 2)
	for _, fila := range filas {
		s.Equal("0.00", fila.(map[string]any)["monto"])
	}
}

// The month is the one of confirmado_en in Panamá time: a shipment confirmed
// one minute before midnight of the last day belongs to the month that ends.
func (s *NegocioGeoSuite) TestResumenUsaElMesDeConfirmadoEnEnPanama() {
	s.sh.exec(`
		UPDATE envios SET confirmado_en = (date_trunc('month', now() AT TIME ZONE 'America/Panama') AT TIME ZONE 'America/Panama') - interval '1 minute'
		WHERE codigo = 'YVO-8H2C'`)
	status, body := s.get("/api/v1/negocios/mio/resumen", s.sh.tok(envAna))
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("8.25", envDatos(body)["monto_total"])
	s.EqualValues(1, envDatos(body)["envios_contados"])

	anterior := s.sh.scalar(`SELECT to_char(date_trunc('month', now() AT TIME ZONE 'America/Panama') - interval '1 day', 'YYYY-MM')`)
	status, body = s.get("/api/v1/negocios/mio/resumen?mes="+anterior, s.sh.tok(envAna))
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("4.75", envDatos(body)["monto_total"])
	s.EqualValues(1, envDatos(body)["envios_contados"])
}

// A shipment of the business with no branch counts in the total, not in a row.
func (s *NegocioGeoSuite) TestResumenCuentaEnviosSinSucursalSoloEnElTotal() {
	s.sh.exec(`UPDATE envios SET sucursal_id = NULL WHERE codigo = 'YVO-8H2C'`)
	status, body := s.get("/api/v1/negocios/mio/resumen", s.sh.tok(envAna))
	s.Require().Equal(http.StatusOK, status, body)
	datos := envDatos(body)
	s.Equal("13.00", datos["monto_total"])
	s.EqualValues(2, datos["envios_contados"])
	filas := datos["por_sucursal"].([]any)
	s.Equal("8.25", filas[0].(map[string]any)["monto"])
	s.EqualValues(1, filas[0].(map[string]any)["envios"])
}
