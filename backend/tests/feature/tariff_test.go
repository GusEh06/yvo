package feature

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/stretchr/testify/suite"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
	"github.com/GusEh06/yvo/backend/tests"
)

type TariffHTTPSuite struct {
	suite.Suite
	tests.TestCase
}

func TestTariffHTTPSuite(t *testing.T) {
	suite.Run(t, new(TariffHTTPSuite))
}

func (s *TariffHTTPSuite) SetupSuite() {
	if err := pingDatabase(); err != nil {
		if os.Getenv("CI") == "true" {
			s.FailNow("postgres is required in CI", err)
		}
		s.T().Skip("postgres is not available")
	}
	s.Require().NoError(facades.Artisan().Call("migrate"))
	s.Require().NoError(os.Setenv("JWT_SECRET", "tariff-test-secret"))
	s.Require().NoError(os.Setenv("MAPS_PROVIDER", "mock"))
	s.Require().NoError(os.Setenv("MAPS_MOCK_DETOUR_FACTOR", "1.3"))
}

func (s *TariffHTTPSuite) SetupTest() {
	s.Require().NoError(resetTariffData())
}

func (s *TariffHTTPSuite) TestPublicConfigAndQuoteContract() {
	public, err := s.Http(s.T()).Get("/api/v1/config/publica")
	s.Require().NoError(err)
	public.AssertOk()
	body, err := public.Json()
	s.Require().NoError(err)
	datos := body["datos"].(map[string]any)
	s.Equal("PAB", datos["moneda"])
	s.Equal("B/.", datos["simbolo"])
	s.Equal("15.000", datos["cobertura_km_max"])
	mapa := datos["mapa"].(map[string]any)
	s.Equal("mock", mapa["proveedor"])
	s.Equal(true, mapa["usa_datos_ejemplo"])
	s.Nil(mapa["map_id"])
	tamanos := datos["tamanos"].([]any)
	s.Len(tamanos, 4)
	s.Equal("mediano", tamanos[2].(map[string]any)["valor"])
	s.Equal("1.50", tamanos[2].(map[string]any)["multiplicador"])

	noAuth, err := s.Http(s.T()).Post("/api/v1/cotizaciones", bytes.NewBufferString(`{}`))
	s.Require().NoError(err)
	noAuth.AssertUnauthorized()

	token := s.token("persona", nil)
	created, err := s.Http(s.T()).WithToken(token).WithHeader("Idempotency-Key", "quote-obarrio").
		Post("/api/v1/cotizaciones", bytes.NewBufferString(obarrioBody))
	s.Require().NoError(err)
	created.AssertCreated()
	createdBody, err := created.Json()
	s.Require().NoError(err)
	quote := createdBody["datos"].(map[string]any)
	s.Equal("8.25", quote["monto_total"])
	s.Equal("3.892", quote["km_recta"])
	s.Equal("6.076", quote["km_ruta"])
	s.Equal("5.449", quote["km_umbral"])
	s.Equal("0.627", quote["km_exceso"])
	s.Equal("0.2195", quote["monto_recargo"])
	s.Equal("7.0793", quote["monto_tamano"])
	s.Equal("1.20", quote["monto_seguro"])
	s.Equal("8.2793", quote["monto_crudo"])
	s.Equal("8966a50684bffff", quote["h3_origen"])
	s.Equal("8966a504c47ffff", quote["h3_destino"])
	s.Equal("PAB", quote["moneda"])
	s.Equal(true, quote["dentro_de_cobertura"])
	s.Equal(float64(1), quote["tarifa_version"])

	replay, err := s.Http(s.T()).WithToken(token).WithHeader("Idempotency-Key", "quote-obarrio").
		Post("/api/v1/cotizaciones", bytes.NewBufferString(obarrioBody))
	s.Require().NoError(err)
	replay.AssertCreated()
	replayBody, err := replay.Json()
	s.Require().NoError(err)
	s.Equal(quote["id"], replayBody["datos"].(map[string]any)["id"])

	conflict, err := s.Http(s.T()).WithToken(token).WithHeader("Idempotency-Key", "quote-obarrio").
		Post("/api/v1/cotizaciones", bytes.NewBufferString(`{"tamano":"sobre"}`))
	s.Require().NoError(err)
	conflict.AssertConflict()

	show, err := s.Http(s.T()).WithToken(token).Get("/api/v1/cotizaciones/" + quote["id"].(string))
	s.Require().NoError(err)
	show.AssertOk()

	outside, err := s.Http(s.T()).WithToken(token).Post("/api/v1/cotizaciones", bytes.NewBufferString(tocumenBody))
	s.Require().NoError(err)
	outside.AssertUnprocessableEntity()
	outsideBody, err := outside.Json()
	s.Require().NoError(err)
	s.Equal("FUERA_DE_COBERTURA", outsideBody["error"].(map[string]any)["codigo"])

	route, err := s.Http(s.T()).WithToken(token).Post("/api/v1/geo/ruta", bytes.NewBufferString(
		`{"origen":{"lat":8.9824,"lng":-79.5196},"destino":{"lat":9.0645,"lng":-79.3833}}`))
	s.Require().NoError(err)
	route.AssertOk()
	routeBody, err := route.Json()
	s.Require().NoError(err)
	ruta := routeBody["datos"].(map[string]any)
	s.Equal(false, ruta["dentro_de_cobertura"])
	s.Equal("17.445", ruta["km_recta"])
	s.Nil(ruta["km_ruta"])

	courier := s.token("repartidor", nil)
	forbidden, err := s.Http(s.T()).WithToken(courier).Post("/api/v1/cotizaciones", bytes.NewBufferString(obarrioBody))
	s.Require().NoError(err)
	forbidden.AssertForbidden()

	admin := s.token("admin", nil)
	current, err := s.Http(s.T()).WithToken(admin).Get("/api/v1/admin/tarifas/vigente")
	s.Require().NoError(err)
	current.AssertOk()
	currentBody, err := current.Json()
	s.Require().NoError(err)
	s.Equal(float64(1), currentBody["datos"].(map[string]any)["version"])
}

func (s *TariffHTTPSuite) TestAdminScheduleDoesNotChangeTodayAndBadIDIs404() {
	persona := s.token("persona", nil)
	missing, err := s.Http(s.T()).WithToken(persona).Get("/api/v1/cotizaciones/no-es-uuid")
	s.Require().NoError(err)
	missing.AssertNotFound()
	missingBody, err := missing.Json()
	s.Require().NoError(err)
	s.Equal("NO_ENCONTRADO", missingBody["error"].(map[string]any)["codigo"])

	current, err := s.Http(s.T()).WithToken(s.token("admin", nil)).Get("/api/v1/admin/tarifas/vigente")
	s.Require().NoError(err)
	current.AssertOk()
	currentBody, err := current.Json()
	s.Require().NoError(err)
	openVersion := currentBody["datos"].(map[string]any)["version"].(float64)

	future := time.Now().In(tariff.Panama).Add(24 * time.Hour).Format(time.RFC3339)
	payload, err := json.Marshal(map[string]any{
		"vigente_desde": future,
		"configuracion": tariff.DefaultConfig(),
	})
	s.Require().NoError(err)

	soporte := s.token("soporte", nil)
	denied, err := s.Http(s.T()).WithToken(soporte).Post("/api/v1/admin/tarifas", bytes.NewReader(payload))
	s.Require().NoError(err)
	denied.AssertForbidden()

	admin := s.token("admin", nil)
	created, err := s.Http(s.T()).WithToken(admin).Post("/api/v1/admin/tarifas", bytes.NewReader(payload))
	s.Require().NoError(err)
	created.AssertCreated()
	createdBody, err := created.Json()
	s.Require().NoError(err)
	datos := createdBody["datos"].(map[string]any)
	s.Equal(openVersion+1, datos["version"])
	s.NotEqual(datos["vigente_desde"], datos["creada_en"])

	quoted, err := s.Http(s.T()).WithToken(persona).Post("/api/v1/cotizaciones", bytes.NewBufferString(obarrioBody))
	s.Require().NoError(err)
	quoted.AssertCreated()
	quotedBody, err := quoted.Json()
	s.Require().NoError(err)
	s.Equal(openVersion, quotedBody["datos"].(map[string]any)["tarifa_version"])
	s.Equal("8.25", quotedBody["datos"].(map[string]any)["monto_total"])
}

func (s *TariffHTTPSuite) token(rol string, sucursales []string) string {
	claims := jwt.MapClaims{
		"sub":          "a1000002-0000-4000-8000-000000000002",
		"rol":          rol,
		"iss":          "yvo-api",
		"iat":          time.Now().Unix(),
		"exp":          time.Now().Add(time.Hour).Unix(),
		"sucursal_ids": sucursales,
	}
	signed, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(os.Getenv("JWT_SECRET")))
	s.Require().NoError(err)
	return signed
}

func resetTariffData() error {
	orm := facades.Orm()
	if orm == nil {
		return errString("orm")
	}
	db, err := orm.Query().DB()
	if err != nil {
		return err
	}
	if _, err = db.Exec(`TRUNCATE TABLE cotizaciones, pares_celda, idempotencia, tarifas RESTART IDENTITY CASCADE`); err != nil {
		return err
	}
	payload, err := json.Marshal(tariff.DefaultConfig())
	if err != nil {
		return err
	}
	desde := time.Now().Add(-24 * time.Hour)
	_, err = db.Exec(`
		INSERT INTO tarifas (id, version, vigente_desde, configuracion, creada_en)
		VALUES ($1, 1, $2, $3::jsonb, $4)`,
		"d4000001-0000-4000-8000-000000000001", desde, string(payload), time.Now())
	return err
}

func pingDatabase() (err error) {
	defer func() {
		if rec := recover(); rec != nil {
			err = errString(fmt.Sprint(rec))
		}
	}()
	orm := facades.Orm()
	if orm == nil {
		return errString("orm")
	}
	db, err := orm.Query().DB()
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	return db.PingContext(ctx)
}

type errString string

func (e errString) Error() string { return string(e) }

const obarrioBody = `{
  "origen": {"direccion": "Calle 50, Obarrio, Ciudad de Panamá", "lat": 8.9824, "lng": -79.5196},
  "destino": {"direccion": "Plaza de la Independencia, Casco Antiguo, Ciudad de Panamá", "lat": 8.9521, "lng": -79.5347},
  "tamano": "mediano",
  "valor_declarado": "80.00",
  "quiere_seguro": true
}`

const tocumenBody = `{
  "origen": {"direccion": "Calle 50, Obarrio, Ciudad de Panamá", "lat": 8.9824, "lng": -79.5196},
  "destino": {"direccion": "Aeropuerto Internacional de Tocumen, Panamá", "lat": 9.0645, "lng": -79.3833},
  "tamano": "sobre",
  "valor_declarado": "0.00",
	"quiere_seguro": false
}`
