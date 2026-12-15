package feature

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"regexp"
	"strconv"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/suite"
	"golang.org/x/crypto/bcrypt"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/models"
	"github.com/GusEh06/yvo/backend/app/repositories/tariffstore"
	"github.com/GusEh06/yvo/backend/app/services/assignment"
	"github.com/GusEh06/yvo/backend/app/services/auth"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
	"github.com/GusEh06/yvo/backend/database/seeders"
	"github.com/GusEh06/yvo/backend/tests"
)

const (
	envMaria   = "a1000001-0000-4000-8000-000000000001"
	envAna     = "a1000002-0000-4000-8000-000000000002"
	envLuis    = "a1000003-0000-4000-8000-000000000003"
	envJose    = "a1000004-0000-4000-8000-000000000004"
	envCarla   = "a1000005-0000-4000-8000-000000000005"
	envAdmin   = "a1000006-0000-4000-8000-000000000006"
	envNegocio = "b2000001-0000-4000-8000-000000000001"
	envObarrio = "c3000001-0000-4000-8000-000000000001"
	envSanFran = "c3000002-0000-4000-8000-000000000002"
)

var (
	envCodigoRe = regexp.MustCompile(`^YVO-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$`)
	envTokenRe  = regexp.MustCompile(`^trk_[A-Za-z0-9_-]{22}$`)
)

type ShipmentSuite struct {
	suite.Suite
	tests.TestCase
}

func TestShipmentSuite(t *testing.T) {
	suite.Run(t, new(ShipmentSuite))
}

func (s *ShipmentSuite) SetupSuite() {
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

// SetupTest isolates every test: the tariff reset truncates quotes with
// CASCADE (envios, eventos_envio, asignaciones, pagos) and reopens version 1
// one day before now. The demo accounts are re-seeded if missing.
func (s *ShipmentSuite) SetupTest() {
	s.Require().NoError(resetTariffData())
	s.Require().NoError((&seeders.UserSeeder{}).Run())
	db, err := facades.Orm().Query().DB()
	s.Require().NoError(err)
	_, err = db.Exec(`UPDATE repartidores SET estado_operativo = 'disponible' WHERE usuario_id = $1`, envJose)
	s.Require().NoError(err)
	_, err = db.Exec(`UPDATE usuarios SET estado = 'activo' WHERE id = $1`, envJose)
	s.Require().NoError(err)
}

func (s *ShipmentSuite) exec(query string, args ...any) {
	db, err := facades.Orm().Query().DB()
	s.Require().NoError(err)
	_, err = db.Exec(query, args...)
	s.Require().NoError(err)
}

func (s *ShipmentSuite) scalar(query string, args ...any) string {
	db, err := facades.Orm().Query().DB()
	s.Require().NoError(err)
	var out string
	s.Require().NoError(db.QueryRow(query, args...).Scan(&out))
	return out
}

func (s *ShipmentSuite) user(id string) models.Usuario {
	var user models.Usuario
	s.Require().NoError(facades.Orm().Query().Where("id = ?", id).First(&user))
	return user
}

func (s *ShipmentSuite) tok(id string) string {
	user := s.user(id)
	var sucursales []string
	if id == envLuis {
		sucursales = []string{envObarrio}
	}
	token, err := auth.SignAccess(user, sucursales, time.Now().Add(time.Hour))
	s.Require().NoError(err)
	return token
}

func (s *ShipmentSuite) actor(id string) shipments.Actor {
	actor, err := shipments.New().ActorDe(context.Background(), s.user(id))
	s.Require().NoError(err)
	return actor
}

// quote creates a quote through the tariff service, like POST /cotizaciones.
func (s *ShipmentSuite) quote(id string, sucursal *string, tamano string, seguro bool, valor string) string {
	user := s.user(id)
	actor := tariff.Actor{UsuarioID: id, Rol: user.Rol}
	if user.NegocioID != nil {
		n := user.NegocioID.String()
		actor.NegocioID = &n
	}
	if id == envLuis {
		actor.SucursalIDs = []string{envObarrio}
	}
	provider, err := tariff.ProviderFromEnv(func(k string) string {
		if k == "MAPS_PROVIDER" {
			return "mock"
		}
		return ""
	}, &http.Client{Timeout: time.Second})
	s.Require().NoError(err)
	svc := tariff.NewService(tariffstore.New(), provider, time.Now, 30*time.Minute)
	q, err := svc.Cotizar(context.Background(), actor, tariff.Solicitud{
		Origen:  tariff.Direccion{Direccion: "Calle 50, Obarrio, Ciudad de Panamá", Lat: 8.9824, Lng: -79.5196},
		Destino: tariff.Direccion{Direccion: "Plaza de la Independencia, Casco Antiguo", Barrio: strPtr("Casco Antiguo"), Lat: 8.9521, Lng: -79.5347},
		Tamano:  tamano, ValorDeclarado: valor, QuiereSeguro: seguro, SucursalID: sucursal,
	})
	s.Require().NoError(err)
	return q.ID
}

func strPtr(v string) *string { return &v }

func (s *ShipmentSuite) call(method, path, token string, payload any, headers ...string) (int, map[string]any) {
	var body []byte
	if payload != nil {
		raw, err := json.Marshal(payload)
		s.Require().NoError(err)
		body = raw
	}
	req := httptest.NewRequest(method, path, bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	for i := 0; i+1 < len(headers); i += 2 {
		req.Header.Set(headers[i], headers[i+1])
	}
	rec := httptest.NewRecorder()
	facades.Route().ServeHTTP(rec, req)
	out := map[string]any{}
	s.Require().NoError(json.Unmarshal(rec.Body.Bytes(), &out), rec.Body.String())
	return rec.Code, out
}

func envDatos(body map[string]any) map[string]any {
	d, _ := body["datos"].(map[string]any)
	return d
}

func envCodigo(body map[string]any) string {
	e, _ := body["error"].(map[string]any)
	c, _ := e["codigo"].(string)
	return c
}

func (s *ShipmentSuite) crear(token, quoteID string) map[string]any {
	status, body := s.call(http.MethodPost, "/api/v1/envios", token, map[string]any{
		"cotizacion_id": quoteID, "destinatario_nombre": "Luis Gómez",
		"destinatario_telefono": "+50760003333", "contenido": "Caja con tornillos", "notas": nil,
	})
	s.Require().Equal(http.StatusCreated, status, body)
	return envDatos(body)
}

func (s *ShipmentSuite) TestCrearDesdeCotizacionYVer() {
	maria := s.tok(envMaria)
	quoteID := s.quote(envMaria, nil, "mediano", true, "80.00")

	status, body := s.call(http.MethodPost, "/api/v1/envios", "", map[string]any{})
	s.Equal(http.StatusUnauthorized, status)
	s.Equal("NO_AUTENTICADO", envCodigo(body))

	envio := s.crear(maria, quoteID)
	s.Regexp(envCodigoRe, envio["codigo"])
	s.Equal("cotizado", envio["estado"])
	s.Equal("reposo", envio["fase_mapa"])
	s.Equal("La tarifa quedó en B/. 8.25.", envio["estado_texto"])
	s.Equal("8.25", envio["monto_total"])
	s.Equal("80.00", envio["valor_declarado"])
	s.Equal("PAB", envio["moneda"])
	s.Equal(float64(1), envio["tarifa_version"])
	s.Equal(quoteID, envio["cotizacion_id"])
	s.Nil(envio["token_rastreo"])
	s.Nil(envio["enlace"])
	s.Nil(envio["repartidor"])
	s.Nil(envio["negocio_id"])
	s.Nil(envio["ubicacion_actual"])
	s.Equal("8966a50684bffff", envio["origen"].(map[string]any)["h3"])
	s.Contains(envio["creado_en"], "-05:00")
	s.NotContains(mustJSON(envio), "pin_hash")
	s.Equal("usada", s.scalar(`SELECT estado FROM cotizaciones WHERE id = $1`, quoteID))
	s.Equal("8.25", s.scalar(`SELECT monto_total::text FROM envios WHERE id = $1`, envio["id"]))

	id := envio["id"].(string)
	status, _ = s.call(http.MethodGet, "/api/v1/envios/"+id, maria, nil)
	s.Equal(http.StatusOK, status)
	status, body = s.call(http.MethodGet, "/api/v1/envios/"+id, s.tok(envAna), nil)
	s.Equal(http.StatusNotFound, status)
	s.Equal("NO_ENCONTRADO", envCodigo(body))
	status, _ = s.call(http.MethodGet, "/api/v1/envios/"+id, s.tok(envJose), nil)
	s.Equal(http.StatusNotFound, status)
	status, _ = s.call(http.MethodGet, "/api/v1/envios/"+id, s.tok(envCarla), nil)
	s.Equal(http.StatusOK, status)
	status, _ = s.call(http.MethodGet, "/api/v1/envios/no-es-uuid", maria, nil)
	s.Equal(http.StatusNotFound, status)

	status, body = s.call(http.MethodGet, "/api/v1/envios/"+id+"/linea-de-tiempo", maria, nil)
	s.Equal(http.StatusOK, status)
	eventos := body["datos"].([]any)
	s.Len(eventos, 1)
	s.Equal("cotizado", eventos[0].(map[string]any)["tipo"])
	s.Equal("La tarifa quedó en B/. 8.25.", eventos[0].(map[string]any)["mensaje"])
	s.Equal("persona", eventos[0].(map[string]any)["actor_rol"])

	status, body = s.call(http.MethodPost, "/api/v1/envios", maria, map[string]any{
		"cotizacion_id": quoteID, "destinatario_nombre": "Luis", "destinatario_telefono": "+50760003333", "contenido": "Otra",
	})
	s.Equal(http.StatusConflict, status)
	s.Equal("COTIZACION_DESACTUALIZADA", envCodigo(body))
}

func (s *ShipmentSuite) TestErroresAlCrear() {
	maria := s.tok(envMaria)
	vencida := s.quote(envMaria, nil, "sobre", false, "0.00")
	s.exec(`UPDATE cotizaciones SET vence_en = now() - interval '1 minute' WHERE id = $1`, vencida)
	status, body := s.call(http.MethodPost, "/api/v1/envios", maria, map[string]any{
		"cotizacion_id": vencida, "destinatario_nombre": "Luis", "destinatario_telefono": "+50760003333", "contenido": "Caja",
	})
	s.Equal(http.StatusConflict, status)
	s.Equal("COTIZACION_VENCIDA", envCodigo(body))

	ajena := s.quote(envAna, nil, "sobre", false, "0.00")
	status, body = s.call(http.MethodPost, "/api/v1/envios", maria, map[string]any{
		"cotizacion_id": ajena, "destinatario_nombre": "Luis", "destinatario_telefono": "+50760003333", "contenido": "Caja",
	})
	s.Equal(http.StatusConflict, status)
	s.Equal("COTIZACION_DESACTUALIZADA", envCodigo(body))

	propia := s.quote(envMaria, nil, "sobre", false, "0.00")
	status, body = s.call(http.MethodPost, "/api/v1/envios", maria, map[string]any{
		"cotizacion_id": propia, "destinatario_nombre": "Luis", "destinatario_telefono": "+50760003333", "contenido": "  ",
	})
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Equal("VALIDACION", envCodigo(body))
	s.Contains(mustJSON(body), "contenido")
	s.Equal("vigente", s.scalar(`SELECT estado FROM cotizaciones WHERE id = $1`, propia))

	status, body = s.call(http.MethodPost, "/api/v1/envios", s.tok(envJose), map[string]any{
		"cotizacion_id": propia, "destinatario_nombre": "Luis", "destinatario_telefono": "+50760003333", "contenido": "Caja",
	})
	s.Equal(http.StatusForbidden, status)
	s.Equal("PROHIBIDO", envCodigo(body))
}

func (s *ShipmentSuite) TestIdempotencyKey() {
	maria := s.tok(envMaria)
	quoteID := s.quote(envMaria, nil, "sobre", false, "0.00")
	payload := map[string]any{"cotizacion_id": quoteID, "destinatario_nombre": "Luis", "destinatario_telefono": "+50760003333", "contenido": "Caja"}
	status, first := s.call(http.MethodPost, "/api/v1/envios", maria, payload, "Idempotency-Key", "envio-1")
	s.Require().Equal(http.StatusCreated, status)
	status, replay := s.call(http.MethodPost, "/api/v1/envios", maria, payload, "Idempotency-Key", "envio-1")
	s.Equal(http.StatusCreated, status)
	s.Equal(envDatos(first)["id"], envDatos(replay)["id"])
	payload["contenido"] = "Otra cosa"
	status, body := s.call(http.MethodPost, "/api/v1/envios", maria, payload, "Idempotency-Key", "envio-1")
	s.Equal(http.StatusConflict, status)
	s.Equal("IDEMPOTENCIA_EN_CONFLICTO", envCodigo(body))
}

func (s *ShipmentSuite) TestBorradorYCotizar() {
	maria := s.tok(envMaria)
	status, body := s.call(http.MethodPost, "/api/v1/envios", maria, map[string]any{
		"origen":              map[string]any{"direccion": "Calle 50, Obarrio, Ciudad de Panamá", "lat": 8.9824, "lng": -79.5196, "h3": "falso"},
		"destino":             map[string]any{"direccion": "Plaza de la Independencia", "barrio": "Casco Antiguo", "lat": 8.9521, "lng": -79.5347},
		"tamano":              "sobre",
		"valor_declarado":     "0.00",
		"quiere_seguro":       false,
		"destinatario_nombre": "Luis", "destinatario_telefono": "+50760003333", "contenido": "Caja",
	})
	s.Require().Equal(http.StatusCreated, status, body)
	borrador := envDatos(body)
	s.Equal("borrador", borrador["estado"])
	s.Nil(borrador["monto_total"])
	s.Nil(borrador["cotizacion_id"])
	s.Nil(borrador["tarifa_version"])
	s.Equal("Este envío todavía es un borrador.", borrador["estado_texto"])
	s.Equal("8966a50684bffff", borrador["origen"].(map[string]any)["h3"])
	id := borrador["id"].(string)

	quoteID := s.quote(envMaria, nil, "sobre", false, "0.00")
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+id+"/cotizar", maria, map[string]any{"cotizacion_id": quoteID})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("cotizado", envDatos(body)["estado"])
	s.Equal("4.75", envDatos(body)["monto_total"])

	otra := s.quote(envMaria, nil, "mediano", true, "80.00")
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+id+"/cotizar", maria, map[string]any{"cotizacion_id": otra})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("8.25", envDatos(body)["monto_total"])
	s.Equal("mediano", envDatos(body)["tamano"])

	status, body = s.call(http.MethodPost, "/api/v1/envios", maria, map[string]any{
		"origen":  map[string]any{"direccion": "San Francisco", "lat": 8.9925, "lng": -79.5078},
		"destino": map[string]any{"direccion": "Plaza", "lat": 8.9521, "lng": -79.5347},
		"tamano":  "sobre", "destinatario_nombre": "Luis", "destinatario_telefono": "+50760003333", "contenido": "Caja",
	})
	s.Require().Equal(http.StatusCreated, status)
	lejos := envDatos(body)["id"].(string)
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+lejos+"/cotizar", maria, map[string]any{"cotizacion_id": s.quote(envMaria, nil, "sobre", false, "0.00")})
	s.Equal(http.StatusConflict, status)
	s.Equal("COTIZACION_DESACTUALIZADA", envCodigo(body))

	status, body = s.call(http.MethodPost, "/api/v1/envios", maria, map[string]any{"tamano": "enorme", "contenido": "x"})
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Contains(mustJSON(body), "destinatario_nombre")
	s.Contains(mustJSON(body), "tamano")
}

func (s *ShipmentSuite) TestConfirmarPersonaYNegocioMensual() {
	maria := s.tok(envMaria)
	envio := s.crear(maria, s.quote(envMaria, nil, "sobre", false, "0.00"))
	id := envio["id"].(string)

	status, body := s.call(http.MethodPost, "/api/v1/envios/"+id+"/confirmar", s.tok(envCarla), map[string]any{})
	s.Equal(http.StatusConflict, status)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))

	status, body = s.call(http.MethodPost, "/api/v1/envios/"+id+"/confirmar", maria, map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	datos := envDatos(body)
	pin := datos["pin"].(string)
	s.True(shipments.PinValido(pin))
	s.Equal(shipments.PinAviso, datos["pin_aviso"])
	confirmado := datos["envio"].(map[string]any)
	s.Equal("confirmado", confirmado["estado"])
	s.Equal("buscando", confirmado["fase_mapa"])
	s.Equal("Estamos buscando un repartidor.", confirmado["estado_texto"])
	s.Regexp(envTokenRe, confirmado["token_rastreo"])
	s.Equal("http://localhost:5173/r/"+confirmado["token_rastreo"].(string), confirmado["enlace"])
	s.NotNil(confirmado["confirmado_en"])
	hash := s.scalar(`SELECT pin_hash FROM envios WHERE id = $1`, id)
	s.NotEqual(pin, hash)
	s.NoError(bcrypt.CompareHashAndPassword([]byte(hash), []byte(pin)))
	cost, err := bcrypt.Cost([]byte(hash))
	s.NoError(err)
	s.Equal(10, cost)
	s.Equal("pagado", s.scalar(`SELECT estado FROM pagos WHERE envio_id = $1`, id))
	s.Equal("mock", s.scalar(`SELECT modo FROM pagos WHERE envio_id = $1`, id))

	status, _ = s.call(http.MethodGet, "/api/v1/envios/"+id, maria, nil)
	s.Equal(http.StatusOK, status)

	status, body = s.call(http.MethodPost, "/api/v1/envios/"+id+"/confirmar", maria, map[string]any{})
	s.Equal(http.StatusConflict, status)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))
	detalles := body["error"].(map[string]any)["detalles"].(map[string]any)
	s.Equal("confirmado", detalles["desde"])
	s.Equal("confirmado", detalles["hacia"])

	ana := s.tok(envAna)
	negocio := s.crear(ana, s.quote(envAna, strPtr(envObarrio), "sobre", false, "0.00"))
	s.Equal(envNegocio, negocio["negocio_id"])
	s.Equal(envObarrio, negocio["sucursal_id"])
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+negocio["id"].(string)+"/confirmar", s.tok(envLuis), map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("no_aplica", s.scalar(`SELECT estado FROM pagos WHERE envio_id = $1`, negocio["id"]))

	vence := s.crear(maria, s.quote(envMaria, nil, "sobre", false, "0.00"))
	s.exec(`UPDATE cotizaciones SET vence_en = now() - interval '1 second' WHERE id = $1`, vence["cotizacion_id"])
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+vence["id"].(string)+"/confirmar", maria, map[string]any{})
	s.Equal(http.StatusConflict, status)
	s.Equal("COTIZACION_VENCIDA", envCodigo(body))
}

func (s *ShipmentSuite) confirmado(token, owner string) string {
	envio := s.crear(token, s.quote(owner, nil, "sobre", false, "0.00"))
	status, body := s.call(http.MethodPost, "/api/v1/envios/"+envio["id"].(string)+"/confirmar", token, map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	return envio["id"].(string)
}

func (s *ShipmentSuite) TestAsignarManual() {
	maria := s.tok(envMaria)
	id := s.confirmado(maria, envMaria)
	carla := s.tok(envCarla)

	status, body := s.call(http.MethodPost, "/api/v1/envios/"+id+"/asignar", maria, map[string]any{"modo": "manual", "repartidor_id": envJose})
	s.Equal(http.StatusForbidden, status)
	s.Equal("PROHIBIDO", envCodigo(body))

	// The automatic mode is covered in the courier suite (#10).
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+id+"/asignar", carla, map[string]any{"modo": "otro"})
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Contains(mustJSON(body), "modo")

	status, body = s.call(http.MethodPost, "/api/v1/envios/"+id+"/asignar", carla, map[string]any{"modo": "manual", "repartidor_id": envMaria})
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Equal("VALIDACION", envCodigo(body))

	s.exec(`UPDATE repartidores SET estado_operativo = 'fuera_de_turno' WHERE usuario_id = $1`, envJose)
	status, _ = s.call(http.MethodPost, "/api/v1/envios/"+id+"/asignar", carla, map[string]any{"modo": "manual", "repartidor_id": envJose})
	s.Equal(http.StatusUnprocessableEntity, status)
	s.exec(`UPDATE repartidores SET estado_operativo = 'disponible' WHERE usuario_id = $1`, envJose)

	status, body = s.call(http.MethodPost, "/api/v1/envios/"+id+"/asignar", carla, map[string]any{"modo": "manual", "repartidor_id": envJose})
	s.Require().Equal(http.StatusOK, status, body)
	envio := envDatos(body)
	s.Equal("asignado", envio["estado"])
	s.Equal("buscando", envio["fase_mapa"])
	s.Equal("Le ofrecimos el envío a José.", envio["estado_texto"])
	s.Nil(envio["repartidor"])
	s.Equal("ofrecida", s.scalar(`SELECT estado FROM asignaciones WHERE envio_id = $1`, id))
	secs, err := strconv.ParseFloat(s.scalar(`SELECT extract(epoch FROM expira_en - ofrecida_en)::text FROM asignaciones WHERE envio_id = $1`, id), 64)
	s.NoError(err)
	s.InDelta(180, secs, 0.001)
	s.Equal("disponible", s.scalar(`SELECT estado_operativo FROM repartidores WHERE usuario_id = $1`, envJose))

	status, _ = s.call(http.MethodGet, "/api/v1/envios/"+id, s.tok(envJose), nil)
	s.Equal(http.StatusOK, status)

	status, body = s.call(http.MethodPost, "/api/v1/envios/"+id+"/asignar", carla, map[string]any{"modo": "manual", "repartidor_id": envJose})
	s.Equal(http.StatusConflict, status)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))

	status, body = s.call(http.MethodGet, "/api/v1/envios/"+id+"/linea-de-tiempo", maria, nil)
	s.Equal(http.StatusOK, status)
	eventos := body["datos"].([]any)
	s.Len(eventos, 3)
	last := eventos[2].(map[string]any)
	s.Equal("asignado", last["tipo"])
	s.Equal("soporte", last["actor_rol"])
	s.Equal("manual", last["metadatos"].(map[string]any)["modo"])
}

func (s *ShipmentSuite) TestCancelarSegunMatriz() {
	maria := s.tok(envMaria)
	carla := s.tok(envCarla)
	admin := s.tok(envAdmin)

	cotizado := s.crear(maria, s.quote(envMaria, nil, "sobre", false, "0.00"))["id"].(string)
	status, body := s.call(http.MethodPost, "/api/v1/envios/"+cotizado+"/cancelar", maria, map[string]any{"motivo": "Ya no lo necesito"})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("cancelado", envDatos(body)["estado"])
	s.Equal("Este envío se canceló.", envDatos(body)["estado_texto"])
	s.Equal("Ya no lo necesito", s.scalar(`SELECT motivo_cancelacion FROM envios WHERE id = $1`, cotizado))
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+cotizado+"/cancelar", maria, map[string]any{})
	s.Equal(http.StatusConflict, status)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))

	asignado := s.confirmado(maria, envMaria)
	status, _ = s.call(http.MethodPost, "/api/v1/envios/"+asignado+"/asignar", carla, map[string]any{"modo": "manual", "repartidor_id": envJose})
	s.Require().Equal(http.StatusOK, status)
	status, _ = s.call(http.MethodPost, "/api/v1/envios/"+asignado+"/cancelar", s.tok(envJose), map[string]any{})
	s.Equal(http.StatusConflict, status)
	status, _ = s.call(http.MethodPost, "/api/v1/envios/"+asignado+"/cancelar", maria, map[string]any{})
	s.Equal(http.StatusOK, status)
	s.Equal("cancelada", s.scalar(`SELECT estado FROM asignaciones WHERE envio_id = $1`, asignado))

	// aceptado is #11's transition; simulate it to check the cancel matrix.
	aceptado := s.confirmado(maria, envMaria)
	s.exec(`UPDATE envios SET estado = 'aceptado', repartidor_id = $2 WHERE id = $1`, aceptado, envJose)
	s.exec(`UPDATE repartidores SET estado_operativo = 'ocupado' WHERE usuario_id = $1`, envJose)
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+aceptado+"/cancelar", maria, map[string]any{})
	s.Equal(http.StatusConflict, status)
	s.Equal("aceptado", body["error"].(map[string]any)["detalles"].(map[string]any)["desde"])
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+aceptado+"/cancelar", carla, map[string]any{"motivo": "Sin foto todavía"})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("disponible", s.scalar(`SELECT estado_operativo FROM repartidores WHERE usuario_id = $1`, envJose))

	recogido := s.confirmado(maria, envMaria)
	s.exec(`UPDATE envios SET estado = 'recogido', repartidor_id = $2, foto_recogida_url = 'https://archivos.demo.yvo/x.jpg' WHERE id = $1`, recogido, envJose)
	status, _ = s.call(http.MethodPost, "/api/v1/envios/"+recogido+"/cancelar", admin, map[string]any{})
	s.Equal(http.StatusConflict, status)
	s.exec(`UPDATE envios SET estado = 'incidencia' WHERE id = $1`, recogido)
	status, _ = s.call(http.MethodPost, "/api/v1/envios/"+recogido+"/cancelar", carla, map[string]any{})
	s.Equal(http.StatusConflict, status)
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+recogido+"/cancelar", admin, map[string]any{"motivo": "Paquete dañado"})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("cancelado", envDatos(body)["estado"])
}

func (s *ShipmentSuite) TestParchar() {
	maria := s.tok(envMaria)
	id := s.crear(maria, s.quote(envMaria, nil, "sobre", false, "0.00"))["id"].(string)
	path := "/api/v1/envios/" + id

	status, body := s.call(http.MethodPatch, path, maria, map[string]any{"destinatario_nombre": "Rosa Díaz", "notas": "Timbre 2"})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("Rosa Díaz", envDatos(body)["destinatario_nombre"])
	s.Equal("Timbre 2", envDatos(body)["notas"])

	status, _ = s.call(http.MethodPatch, path, maria, map[string]any{"tamano": "grande"})
	s.Equal(http.StatusUnprocessableEntity, status)
	status, body = s.call(http.MethodPatch, path, s.tok(envCarla), map[string]any{"contenido": "Otra"})
	s.Equal(http.StatusForbidden, status)
	s.Equal("PROHIBIDO", envCodigo(body))
	status, _ = s.call(http.MethodPatch, path, s.tok(envAna), map[string]any{"contenido": "Otra"})
	s.Equal(http.StatusNotFound, status)

	status, _ = s.call(http.MethodPost, path+"/confirmar", maria, map[string]any{})
	s.Require().Equal(http.StatusOK, status)
	status, body = s.call(http.MethodPatch, path, maria, map[string]any{"destinatario_telefono": "+50760009999"})
	s.Equal(http.StatusConflict, status)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))
	status, body = s.call(http.MethodPatch, path, maria, map[string]any{"contenido": "Caja con clavos", "notas": nil})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("Caja con clavos", envDatos(body)["contenido"])
	s.Nil(envDatos(body)["notas"])

	s.exec(`UPDATE envios SET estado = 'recogido', repartidor_id = $2, foto_recogida_url = 'https://archivos.demo.yvo/x.jpg' WHERE id = $1`, id, envJose)
	status, body = s.call(http.MethodPatch, path, maria, map[string]any{"contenido": "Tarde"})
	s.Equal(http.StatusConflict, status)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))
}

func (s *ShipmentSuite) TestListarPorRolYFiltros() {
	maria, ana, luis := s.tok(envMaria), s.tok(envAna), s.tok(envLuis)
	deMaria := s.crear(maria, s.quote(envMaria, nil, "sobre", false, "0.00"))
	deObarrio := s.crear(ana, s.quote(envAna, strPtr(envObarrio), "sobre", false, "0.00"))
	deSanFran := s.crear(ana, s.quote(envAna, strPtr(envSanFran), "mediano", false, "0.00"))
	deLuis := s.crear(luis, s.quote(envLuis, strPtr(envObarrio), "sobre", false, "0.00"))
	s.Equal(envObarrio, deLuis["sucursal_id"])
	s.Equal(envSanFran, deSanFran["sucursal_id"])

	ids := func(body map[string]any) map[string]bool {
		out := map[string]bool{}
		for _, item := range body["datos"].([]any) {
			out[item.(map[string]any)["id"].(string)] = true
		}
		return out
	}
	status, body := s.call(http.MethodGet, "/api/v1/envios", maria, nil)
	s.Require().Equal(http.StatusOK, status)
	s.Equal(map[string]bool{deMaria["id"].(string): true}, ids(body))
	s.Equal(map[string]any{"pagina": float64(1), "por_pagina": float64(20), "total": float64(1), "paginas": float64(1)}, body["meta"])

	_, body = s.call(http.MethodGet, "/api/v1/envios", ana, nil)
	s.Len(ids(body), 3)
	s.False(ids(body)[deMaria["id"].(string)])

	_, body = s.call(http.MethodGet, "/api/v1/envios", luis, nil)
	s.Equal(map[string]bool{deObarrio["id"].(string): true, deLuis["id"].(string): true}, ids(body))
	status, body = s.call(http.MethodGet, "/api/v1/envios?sucursal_id="+envSanFran, luis, nil)
	s.Equal(http.StatusForbidden, status)
	s.Equal("PROHIBIDO", envCodigo(body))

	_, body = s.call(http.MethodGet, "/api/v1/envios", s.tok(envJose), nil)
	s.Len(ids(body), 0)

	_, body = s.call(http.MethodGet, "/api/v1/envios?por_pagina=2&pagina=2&orden=creado_en&dir=asc", s.tok(envCarla), nil)
	s.Equal(map[string]any{"pagina": float64(2), "por_pagina": float64(2), "total": float64(4), "paginas": float64(2)}, body["meta"])
	s.Len(body["datos"].([]any), 2)

	_, body = s.call(http.MethodGet, "/api/v1/envios?sucursal_id="+envSanFran, ana, nil)
	s.Equal(map[string]bool{deSanFran["id"].(string): true}, ids(body))

	_, body = s.call(http.MethodGet, "/api/v1/envios?q="+deObarrio["codigo"].(string)[4:], ana, nil)
	s.True(ids(body)[deObarrio["id"].(string)])

	status, _ = s.call(http.MethodPost, "/api/v1/envios/"+deMaria["id"].(string)+"/cancelar", maria, map[string]any{})
	s.Require().Equal(http.StatusOK, status)
	_, body = s.call(http.MethodGet, "/api/v1/envios?estado=cancelado", s.tok(envAdmin), nil)
	s.Equal(map[string]bool{deMaria["id"].(string): true}, ids(body))
	_, body = s.call(http.MethodGet, "/api/v1/envios?estado=cotizado,cancelado", s.tok(envAdmin), nil)
	s.Len(ids(body), 4)

	hoy := time.Now().In(tariff.Panama).Format("2006-01-02")
	manana := time.Now().In(tariff.Panama).AddDate(0, 0, 1).Format("2006-01-02")
	_, body = s.call(http.MethodGet, "/api/v1/envios?desde="+hoy+"&hasta="+hoy, ana, nil)
	s.Len(ids(body), 3)
	_, body = s.call(http.MethodGet, "/api/v1/envios?desde="+manana, ana, nil)
	s.Len(ids(body), 0)

	status, _ = s.call(http.MethodGet, "/api/v1/envios?por_pagina=101", ana, nil)
	s.Equal(http.StatusUnprocessableEntity, status)
	status, _ = s.call(http.MethodGet, "/api/v1/envios?estado=perdido", ana, nil)
	s.Equal(http.StatusUnprocessableEntity, status)

	status, body = s.call(http.MethodGet, "/api/v1/admin/envios", s.tok(envCarla), nil)
	s.Equal(http.StatusOK, status)
	s.Len(ids(body), 4)
	status, _ = s.call(http.MethodGet, "/api/v1/admin/envios", maria, nil)
	s.Equal(http.StatusForbidden, status)
}

func (s *ShipmentSuite) TestConfirmarConcurrenteUnaSolaVez() {
	maria := s.tok(envMaria)
	id := s.crear(maria, s.quote(envMaria, nil, "sobre", false, "0.00"))["id"].(string)
	actor := s.actor(envMaria)
	svc := shipments.New()

	const n = 8
	var wg sync.WaitGroup
	start := make(chan struct{})
	errs := make([]error, n)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-start
			_, errs[i] = svc.Confirmar(context.Background(), actor, id)
		}(i)
	}
	close(start)
	wg.Wait()
	ok := 0
	for _, err := range errs {
		if err == nil {
			ok++
			continue
		}
		var se *shipments.Error
		s.Require().ErrorAs(err, &se)
		s.Equal("TRANSICION_INVALIDA", se.Code)
	}
	s.Equal(1, ok)
	s.Equal("1", s.scalar(`SELECT count(*)::text FROM eventos_envio WHERE envio_id = $1 AND tipo = 'confirmado'`, id))
	s.Equal("1", s.scalar(`SELECT count(*)::text FROM pagos WHERE envio_id = $1`, id))
}

func (s *ShipmentSuite) TestCrearConcurrenteMismaCotizacion() {
	quoteID := s.quote(envMaria, nil, "sobre", false, "0.00")
	actor := s.actor(envMaria)
	svc := shipments.New()
	const n = 8
	var wg sync.WaitGroup
	start := make(chan struct{})
	errs := make([]error, n)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-start
			_, errs[i] = svc.Crear(context.Background(), actor, shipments.CrearInput{
				CotizacionID: &quoteID, DestinatarioNombre: "Luis", DestinatarioTelefono: "+50760003333", Contenido: "Caja",
			})
		}(i)
	}
	close(start)
	wg.Wait()
	ok := 0
	for _, err := range errs {
		if err == nil {
			ok++
			continue
		}
		var se *shipments.Error
		s.Require().ErrorAs(err, &se)
		s.Equal("COTIZACION_DESACTUALIZADA", se.Code)
	}
	s.Equal(1, ok)
	s.Equal("1", s.scalar(`SELECT count(*)::text FROM envios WHERE cotizacion_id = $1`, quoteID))
}

func (s *ShipmentSuite) TestCancelarYAsignarEnCarrera() {
	id := s.confirmado(s.tok(envMaria), envMaria)
	svc := shipments.New()
	maria, carla := s.actor(envMaria), s.actor(envCarla)
	jose := envJose
	var wg sync.WaitGroup
	start := make(chan struct{})
	var errCancel, errAsignar error
	wg.Add(2)
	go func() {
		defer wg.Done()
		<-start
		_, errCancel = svc.Cancelar(context.Background(), maria, id, "")
	}()
	go func() {
		defer wg.Done()
		<-start
		_, errAsignar = assignment.NewService(svc).Asignar(context.Background(), carla, id, assignment.AsignarInput{Modo: "manual", RepartidorID: &jose})
	}()
	close(start)
	wg.Wait()
	estado := s.scalar(`SELECT estado FROM envios WHERE id = $1`, id)
	s.Contains([]string{"cancelado", "asignado"}, estado)
	ofrecidas := s.scalar(`SELECT count(*)::text FROM asignaciones WHERE envio_id = $1 AND estado = 'ofrecida'`, id)
	if estado == "cancelado" {
		s.NoError(errCancel)
		s.Equal("0", ofrecidas)
	} else {
		s.NoError(errAsignar)
		s.Error(errCancel)
		s.Equal("1", ofrecidas)
	}
}

func (s *ShipmentSuite) TestListenerRecibeCambios() {
	var mu sync.Mutex
	var cambios []shipments.Cambio
	stop := shipments.Escuchar(shipments.ListenerFunc(func(_ context.Context, c shipments.Cambio) {
		mu.Lock()
		defer mu.Unlock()
		cambios = append(cambios, c)
	}))
	defer stop()
	id := s.confirmado(s.tok(envMaria), envMaria)
	mu.Lock()
	defer mu.Unlock()
	var found *shipments.Cambio
	for i := range cambios {
		if cambios[i].Envio.ID == id && cambios[i].Hacia == domain.ShipmentConfirmed {
			found = &cambios[i]
		}
	}
	s.Require().NotNil(found)
	s.Equal(domain.ShipmentQuoted, found.Desde)
	s.Equal("confirmado", found.Evento.Tipo)
	s.Equal("confirmado", found.Envio.Estado)
	s.Equal(envMaria, found.ActorID)
}

func (s *ShipmentSuite) TestSeederDeLaDemo() {
	db, err := facades.Orm().Query().DB()
	s.Require().NoError(err)
	s.Require().NoError((&seeders.RepartoSeeder{}).Run())
	s.Require().NoError(seeders.SembrarEnvios(context.Background(), db, time.Now().Truncate(time.Second)))
	s.Require().NoError((&seeders.ShipmentSeeder{}).Run())

	status, body := s.call(http.MethodGet, "/api/v1/envios?orden=codigo&dir=asc", s.tok(envAdmin), nil)
	s.Require().Equal(http.StatusOK, status)
	byCode := map[string]map[string]any{}
	for _, item := range body["datos"].([]any) {
		e := item.(map[string]any)
		byCode[e["codigo"].(string)] = e
	}
	// The three of the contract plus the three extras (#55).
	s.Require().Len(byCode, 6)
	s.Equal("en_camino", byCode["YVO-4K7M"]["estado"])
	s.Equal("8.25", byCode["YVO-4K7M"]["monto_total"])
	s.Equal("Ricardo va en camino a Casco Antiguo.", byCode["YVO-4K7M"]["estado_texto"])
	s.Equal("Ricardo", byCode["YVO-4K7M"]["repartidor"].(map[string]any)["nombre"])
	s.Equal("cotizado", byCode["YVO-2B9Q"]["estado"])
	s.Equal("3.50", byCode["YVO-2B9Q"]["monto_total"])
	s.Equal("entregado", byCode["YVO-8H2C"]["estado"])
	s.Equal("4.75", byCode["YVO-8H2C"]["monto_total"])
	// José, the simulated courier, stays free for the route simulator.
	s.Equal("disponible", s.scalar(`SELECT estado_operativo FROM repartidores WHERE usuario_id = $1`, envJose))
	hash := s.scalar(`SELECT pin_hash FROM envios WHERE codigo = 'YVO-4K7M'`)
	s.NoError(bcrypt.CompareHashAndPassword([]byte(hash), []byte(seeders.DemoPinEnCamino)))

	status, body = s.call(http.MethodPost, "/api/v1/envios/f6000002-0000-4000-8000-000000000002/confirmar", s.tok(envMaria), map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)

	_, body = s.call(http.MethodGet, "/api/v1/envios/f6000001-0000-4000-8000-000000000001/linea-de-tiempo", s.tok(envLuis), nil)
	s.Len(body["datos"].([]any), 6)
}
