package feature

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	contractshttp "github.com/goravel/framework/contracts/http"
	testhttp "github.com/goravel/framework/contracts/testing/http"
	"github.com/stretchr/testify/suite"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/http/middleware"
	"github.com/GusEh06/yvo/backend/app/models"
	"github.com/GusEh06/yvo/backend/app/services/auth"
	"github.com/GusEh06/yvo/backend/database/seeders"
	"github.com/GusEh06/yvo/backend/tests"
)

func init() {
	ok := func(ctx contractshttp.Context) contractshttp.Response {
		return ctx.Response().Json(http.StatusOK, contractshttp.Json{"datos": contractshttp.Json{"ok": true}})
	}
	facades.Route().
		Middleware(middleware.Authenticate(), middleware.RequireRoles(domain.RoleAdmin)).
		Get("/api/v1/_pruebas/solo-admin", ok)
	facades.Route().
		Middleware(middleware.Authenticate(), middleware.RequireRoles(domain.RoleRepartidor), middleware.RequireActive()).
		Get("/api/v1/_pruebas/repartidor", ok)
}

type AuthTestSuite struct {
	suite.Suite
	tests.TestCase
	last testhttp.Response
}

func TestAuthTestSuite(t *testing.T) {
	suite.Run(t, new(AuthTestSuite))
}

func (s *AuthTestSuite) SetupTest() {
	s.RefreshDatabase()
	facades.Cache().Flush()
	auth.VaciarBandejaPruebas()
}

var telSeq atomic.Uint64

func telefonoNuevo() string {
	return fmt.Sprintf("+5076%07d", telSeq.Add(1)%10000000)
}

func (s *AuthTestSuite) post(path, token string, payload any) map[string]any {
	raw, err := json.Marshal(payload)
	s.Require().NoError(err)
	req := s.Http(s.T()).WithHeader("Content-Type", "application/json")
	if token != "" {
		req = req.WithToken(token)
	}
	response, err := req.Post(path, bytes.NewReader(raw))
	s.Require().NoError(err)
	s.last = response
	body, err := response.Json()
	s.Require().NoError(err)
	return body
}

func (s *AuthTestSuite) get(path, token string) map[string]any {
	req := s.Http(s.T())
	if token != "" {
		req = req.WithToken(token)
	}
	response, err := req.Get(path)
	s.Require().NoError(err)
	s.last = response
	body, err := response.Json()
	s.Require().NoError(err)
	return body
}

func datosDe(body map[string]any) map[string]any {
	datos, _ := body["datos"].(map[string]any)
	return datos
}

func errorDe(body map[string]any) map[string]any {
	errObj, _ := body["error"].(map[string]any)
	return errObj
}

func persona(correo, telefono string) map[string]any {
	return map[string]any{
		"tipo":       "persona",
		"nombre":     "María",
		"apellido":   "Delgado",
		"correo":     correo,
		"telefono":   telefono,
		"contrasena": "clave-demo-123",
	}
}

func (s *AuthTestSuite) TestRegistroLoginYYo() {
	correo := "persona-" + uuid.NewString()[:8] + "@ejemplo.pa"
	telefono := telefonoNuevo()
	body := s.post("/api/v1/auth/registro", "", persona(correo, telefono))
	s.last.AssertCreated()
	s.Contains(s.last.Headers().Get("Content-Type"), "application/json")

	datos := datosDe(body)
	s.Equal("Bearer", datos["tipo_token"])
	s.Equal(float64(3600), datos["expira_en"])
	s.NotEmpty(datos["token_acceso"])
	s.NotEmpty(datos["token_actualizacion"])
	s.NotEqual(datos["token_acceso"], datos["token_actualizacion"])

	usuario := datos["usuario"].(map[string]any)
	s.Equal("persona", usuario["rol"])
	s.Equal("activo", usuario["estado"])
	s.Equal(correo, usuario["correo"])
	s.Nil(usuario["negocio_id"])
	s.Empty(usuario["sucursal_ids"])
	s.Contains(usuario["creado_en"], "-05:00")
	s.NotContains(mustJSON(body), "hash_contrasena")
	s.NotContains(mustJSON(body), "clave-demo-123")

	var guardado models.Usuario
	s.Require().NoError(facades.Orm().Query().Where("correo = ?", correo).First(&guardado))
	s.NotEqual("clave-demo-123", guardado.HashContrasena)
	s.True(facades.Hash().Check("clave-demo-123", guardado.HashContrasena))

	claims := s.claims(datos["token_acceso"].(string))
	s.Equal("yvo-api", claims.Issuer)
	s.Equal(guardado.ID.String(), claims.Subject)
	s.Equal("persona", claims.Rol)
	s.Nil(claims.NegocioID)
	s.Empty(claims.SucursalIDs)

	login := s.post("/api/v1/auth/login", "", map[string]any{"correo": correo, "contrasena": "clave-demo-123"})
	s.last.AssertOk()
	token := datosDe(login)["token_acceso"].(string)

	yo := s.get("/api/v1/auth/yo", token)
	s.last.AssertOk()
	s.Equal(guardado.ID.String(), datosDe(yo)["id"])

	faltante := s.get("/api/v1/auth/yo", "")
	s.last.AssertUnauthorized()
	s.Equal("NO_AUTENTICADO", errorDe(faltante)["codigo"])
}

func (s *AuthTestSuite) TestRegistroNegocioCreaSucursal() {
	correo := "negocio-" + uuid.NewString()[:8] + "@ejemplo.pa"
	body := s.post("/api/v1/auth/registro", "", map[string]any{
		"tipo":       "negocio",
		"nombre":     "Ana",
		"apellido":   "Pérez",
		"correo":     correo,
		"telefono":   telefonoNuevo(),
		"contrasena": "clave-demo-123",
		"negocio": map[string]any{
			"nombre_comercial":   "Ferretería El Puente",
			"ruc":                "1555555-1-555555",
			"modo_facturacion":   "mensual",
			"correo_facturacion": "facturas@ferreteriaelpuente.pa",
		},
		"sucursal": map[string]any{
			"nombre":     "Obarrio",
			"direccion":  "Calle 50, Obarrio, Ciudad de Panamá",
			"referencia": "Local 2",
			"barrio":     "Obarrio",
			"lat":        8.9824,
			"lng":        -79.5196,
		},
	})
	s.last.AssertCreated()
	usuario := datosDe(body)["usuario"].(map[string]any)
	s.Equal("negocio", usuario["rol"])
	s.NotEmpty(usuario["negocio_id"])
	s.Empty(usuario["sucursal_ids"])

	var sucursal models.Sucursal
	s.Require().NoError(facades.Orm().Query().Where("nombre = ?", "Obarrio").First(&sucursal))
	s.True(sucursal.EsPrincipal)
	s.Equal("8966a50684bffff", sucursal.H3)
}

func (s *AuthTestSuite) TestRegistroRepartidorQuedaPendiente() {
	correo := "repartidor-" + uuid.NewString()[:8] + "@ejemplo.pa"
	payload := persona(correo, telefonoNuevo())
	payload["tipo"] = "repartidor"
	payload["placa"] = "M123456"
	body := s.post("/api/v1/auth/registro", "", payload)
	s.last.AssertCreated()
	usuario := datosDe(body)["usuario"].(map[string]any)
	s.Equal("pendiente", usuario["estado"])
	token := datosDe(body)["token_acceso"].(string)

	denegado := s.get("/api/v1/_pruebas/repartidor", token)
	s.last.AssertForbidden()
	s.Equal("CUENTA_PENDIENTE", errorDe(denegado)["codigo"])

	var guardado models.Usuario
	s.Require().NoError(facades.Orm().Query().Where("correo = ?", correo).First(&guardado))
	_, err := facades.Orm().Query().Model(&models.Usuario{}).Where("id = ?", guardado.ID).Update("estado", domain.EstadoActivo)
	s.Require().NoError(err)

	login := s.post("/api/v1/auth/login", "", map[string]any{"correo": correo, "contrasena": "clave-demo-123"})
	s.last.AssertOk()
	s.get("/api/v1/_pruebas/repartidor", datosDe(login)["token_acceso"].(string))
	s.last.AssertOk()
}

func (s *AuthTestSuite) TestRegistroRechazaAdminYDuplicado() {
	correo := "dup-" + uuid.NewString()[:8] + "@ejemplo.pa"
	telefono := telefonoNuevo()
	s.post("/api/v1/auth/registro", "", persona(correo, telefono))
	s.last.AssertCreated()

	admin := persona("admin-"+uuid.NewString()[:8]+"@ejemplo.pa", telefonoNuevo())
	admin["tipo"] = "admin"
	rechazo := s.post("/api/v1/auth/registro", "", admin)
	s.last.AssertUnprocessableEntity()
	s.Equal("VALIDACION", errorDe(rechazo)["codigo"])

	otraVez := s.post("/api/v1/auth/registro", "", persona(correo, telefonoNuevo()))
	s.last.AssertConflict()
	s.Equal("CONFLICTO", errorDe(otraVez)["codigo"])
	s.Equal("Ese correo ya tiene cuenta.", errorDe(otraVez)["mensaje"])

	corto := persona("corto-"+uuid.NewString()[:8]+"@ejemplo.pa", telefonoNuevo())
	corto["contrasena"] = "corta"
	s.post("/api/v1/auth/registro", "", corto)
	s.last.AssertUnprocessableEntity()
}

func (s *AuthTestSuite) TestLoginCredencialesInvalidas() {
	correo := "login-" + uuid.NewString()[:8] + "@ejemplo.pa"
	s.post("/api/v1/auth/registro", "", persona(correo, telefonoNuevo()))
	s.last.AssertCreated()

	mal := s.post("/api/v1/auth/login", "", map[string]any{"correo": correo, "contrasena": "no-es-la-clave"})
	s.last.AssertUnauthorized()
	s.Equal("NO_AUTENTICADO", errorDe(mal)["codigo"])
	s.Equal("Correo o contraseña no cuadran.", errorDe(mal)["mensaje"])

	desconocido := s.post("/api/v1/auth/login", "", map[string]any{"correo": "nadie@ejemplo.pa", "contrasena": "clave-demo-123"})
	s.last.AssertUnauthorized()
	s.Equal("Correo o contraseña no cuadran.", errorDe(desconocido)["mensaje"])
}

func (s *AuthTestSuite) TestRefreshRotaYTokensMalos() {
	correo := "refresh-" + uuid.NewString()[:8] + "@ejemplo.pa"
	creado := s.post("/api/v1/auth/registro", "", persona(correo, telefonoNuevo()))
	s.last.AssertCreated()
	primero := datosDe(creado)["token_actualizacion"].(string)
	acceso := datosDe(creado)["token_acceso"].(string)

	nuevo := s.post("/api/v1/auth/refresh", "", map[string]any{"token_actualizacion": primero})
	s.last.AssertOk()
	segundo := datosDe(nuevo)["token_actualizacion"].(string)
	s.NotEqual(primero, segundo)
	s.get("/api/v1/auth/yo", datosDe(nuevo)["token_acceso"].(string))
	s.last.AssertOk()

	reuso := s.post("/api/v1/auth/refresh", "", map[string]any{"token_actualizacion": primero})
	s.last.AssertUnauthorized()
	s.Equal("TOKEN_INVALIDO", errorDe(reuso)["codigo"])

	var guardado models.Usuario
	s.Require().NoError(facades.Orm().Query().Where("correo = ?", correo).First(&guardado))
	vencido, err := auth.SignAccess(guardado, nil, time.Now().Add(-time.Minute))
	s.Require().NoError(err)
	s.get("/api/v1/auth/yo", vencido)
	s.last.AssertUnauthorized()
	s.Equal("TOKEN_VENCIDO", errorDe(s.get("/api/v1/auth/yo", vencido))["codigo"])

	s.get("/api/v1/auth/yo", "esto-no-es-un-jwt")
	s.last.AssertUnauthorized()
	s.Equal("TOKEN_INVALIDO", errorDe(s.get("/api/v1/auth/yo", "esto-no-es-un-jwt"))["codigo"])

	_, err = facades.Orm().Query().Model(&models.SesionActualizacion{}).
		Where("usuario_id = ?", guardado.ID).
		Where("revocado_en IS NULL").
		Update("vence_en", time.Now().Add(-time.Minute))
	s.Require().NoError(err)
	expirado := s.post("/api/v1/auth/refresh", "", map[string]any{"token_actualizacion": segundo})
	s.last.AssertUnauthorized()
	s.Equal("TOKEN_VENCIDO", errorDe(expirado)["codigo"])

	cerrado := s.post("/api/v1/auth/logout", acceso, map[string]any{"token_actualizacion": segundo})
	s.last.AssertOk()
	s.Equal(true, datosDe(cerrado)["cerrada"])
	s.get("/api/v1/auth/yo", acceso)
	s.last.AssertOk()
}

func (s *AuthTestSuite) TestRolesPermitenYNiegan() {
	s.Seed(&seeders.UserSeeder{})
	admin := s.post("/api/v1/auth/login", "", map[string]any{
		"correo": "admin@yvo.pa", "contrasena": "clave-demo-123",
	})
	s.last.AssertOk()
	s.get("/api/v1/_pruebas/solo-admin", datosDe(admin)["token_acceso"].(string))
	s.last.AssertOk()

	personaLogin := s.post("/api/v1/auth/login", "", map[string]any{
		"correo": "maria@ejemplo.pa", "contrasena": "clave-demo-123",
	})
	s.last.AssertOk()
	denegado := s.get("/api/v1/_pruebas/solo-admin", datosDe(personaLogin)["token_acceso"].(string))
	s.last.AssertForbidden()
	s.Equal("PROHIBIDO", errorDe(denegado)["codigo"])

	ana := datosDe(s.post("/api/v1/auth/login", "", map[string]any{
		"correo": "ana@ferreteriaelpuente.pa", "contrasena": "clave-demo-123",
	}))
	s.last.AssertOk()
	usuarioAna := ana["usuario"].(map[string]any)
	s.Equal("b2000001-0000-4000-8000-000000000001", usuarioAna["negocio_id"])
	s.Empty(usuarioAna["sucursal_ids"])
	s.Equal("2026-12-01T09:00:00-05:00", usuarioAna["creado_en"])

	luis := datosDe(s.post("/api/v1/auth/login", "", map[string]any{
		"correo": "luis@ferreteriaelpuente.pa", "contrasena": "clave-demo-123",
	}))
	s.last.AssertOk()
	ids := luis["usuario"].(map[string]any)["sucursal_ids"].([]any)
	s.Equal([]any{"c3000001-0000-4000-8000-000000000001"}, ids)
	claims := s.claims(luis["token_acceso"].(string))
	s.Equal("sucursal", claims.Rol)
	s.Equal([]string{"c3000001-0000-4000-8000-000000000001"}, claims.SucursalIDs)
	s.Require().NotNil(claims.NegocioID)
	s.Equal("b2000001-0000-4000-8000-000000000001", *claims.NegocioID)
}

func (s *AuthTestSuite) TestOlvideYRestablece() {
	correo := "reset-" + uuid.NewString()[:8] + "@ejemplo.pa"
	s.post("/api/v1/auth/registro", "", persona(correo, telefonoNuevo()))
	s.last.AssertCreated()

	ok := s.post("/api/v1/auth/olvide-contrasena", "", map[string]any{"correo": correo})
	s.last.AssertOk()
	s.Equal(true, datosDe(ok)["aceptado"])
	desconocido := s.post("/api/v1/auth/olvide-contrasena", "", map[string]any{"correo": "nadie@ejemplo.pa"})
	s.last.AssertOk()
	s.Equal(true, datosDe(desconocido)["aceptado"])
	s.Empty(auth.TestingResetToken("nadie@ejemplo.pa"))

	token := auth.TestingResetToken(correo)
	s.NotEmpty(token)
	malo := s.post("/api/v1/auth/restablecer-contrasena", "", map[string]any{
		"token": "no-sirve", "contrasena": "otra-clave-123",
	})
	s.last.AssertUnprocessableEntity()
	s.Equal("VALIDACION", errorDe(malo)["codigo"])

	s.post("/api/v1/auth/restablecer-contrasena", "", map[string]any{
		"token": token, "contrasena": "otra-clave-123",
	})
	s.last.AssertOk()
	s.post("/api/v1/auth/login", "", map[string]any{"correo": correo, "contrasena": "otra-clave-123"})
	s.last.AssertOk()
	vieja := s.post("/api/v1/auth/login", "", map[string]any{"correo": correo, "contrasena": "clave-demo-123"})
	s.last.AssertUnauthorized()
	s.Equal("NO_AUTENTICADO", errorDe(vieja)["codigo"])
}

func (s *AuthTestSuite) TestOlvideNoEscribeElTokenEnElLog() {
	correo := "log-" + uuid.NewString()[:8] + "@ejemplo.pa"
	s.post("/api/v1/auth/registro", "", persona(correo, telefonoNuevo()))
	s.last.AssertCreated()
	s.post("/api/v1/auth/olvide-contrasena", "", map[string]any{"correo": correo})
	s.last.AssertOk()

	token := auth.TestingResetToken(correo)
	s.NotEmpty(token)
	s.NotContains(leerLogs(), token)

	var mensajes []models.MensajeSaliente
	s.Require().NoError(facades.Orm().Query().Get(&mensajes))
	for _, mensaje := range mensajes {
		s.NotContains(mensaje.Asunto+mensaje.Destino+mensaje.Plantilla, token)
		s.Equal("omitido", mensaje.Estado)
	}
}

func (s *AuthTestSuite) TestRestablecerSuspendidoNoEmiteSesion() {
	correo := "susp-" + uuid.NewString()[:8] + "@ejemplo.pa"
	s.post("/api/v1/auth/registro", "", persona(correo, telefonoNuevo()))
	s.last.AssertCreated()
	s.post("/api/v1/auth/olvide-contrasena", "", map[string]any{"correo": correo})
	s.last.AssertOk()
	token := auth.TestingResetToken(correo)
	s.NotEmpty(token)

	var user models.Usuario
	s.Require().NoError(facades.Orm().Query().Where("correo = ?", correo).First(&user))
	_, err := facades.Orm().Query().Model(&models.Usuario{}).Where("id = ?", user.ID).Update("estado", domain.EstadoSuspendido)
	s.Require().NoError(err)

	body := s.post("/api/v1/auth/restablecer-contrasena", "", map[string]any{
		"token": token, "contrasena": "otra-clave-123",
	})
	s.last.AssertForbidden()
	s.Equal("PROHIBIDO", errorDe(body)["codigo"])
	s.NotContains(mustJSON(body), "token_acceso")

	var otra models.Usuario
	s.Require().NoError(facades.Orm().Query().Where("id = ?", user.ID).First(&otra))
	s.True(facades.Hash().Check("clave-demo-123", otra.HashContrasena))
	s.False(facades.Hash().Check("otra-clave-123", otra.HashContrasena))

	var sesiones []models.SesionActualizacion
	s.Require().NoError(facades.Orm().Query().Where("usuario_id = ?", user.ID).Get(&sesiones))
	s.Len(sesiones, 1)
}

func (s *AuthTestSuite) TestRestablecerConcurrenteUnSoloUso() {
	correo := "reset-carrera-" + uuid.NewString()[:8] + "@ejemplo.pa"
	s.post("/api/v1/auth/registro", "", persona(correo, telefonoNuevo()))
	s.last.AssertCreated()
	s.post("/api/v1/auth/olvide-contrasena", "", map[string]any{"correo": correo})
	s.last.AssertOk()
	token := auth.TestingResetToken(correo)
	s.NotEmpty(token)

	const n = 8
	svc := auth.NewService()
	var wg sync.WaitGroup
	listo := make(chan struct{})
	type resultado struct {
		sesion auth.SesionVista
		err    error
	}
	salidas := make([]resultado, n)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-listo
			sesion, err := svc.Restablecer(auth.RestablecerInput{
				Token:      token,
				Contrasena: "otra-clave-123",
			})
			salidas[i] = resultado{sesion: sesion, err: err}
		}(i)
	}
	close(listo)
	wg.Wait()

	exitos := 0
	for _, salida := range salidas {
		if salida.err == nil {
			exitos++
			s.NotEmpty(salida.sesion.TokenAcceso)
			s.NotEmpty(salida.sesion.TokenActualizacion)
			continue
		}
		var failure *auth.Failure
		s.ErrorAs(salida.err, &failure)
		s.Equal(http.StatusUnprocessableEntity, failure.Status)
		s.Equal("VALIDACION", failure.Codigo)
	}
	s.Equal(1, exitos)

	s.post("/api/v1/auth/login", "", map[string]any{"correo": correo, "contrasena": "otra-clave-123"})
	s.last.AssertOk()
}

func (s *AuthTestSuite) TestRefreshRotacionAtomica() {
	correo := "carrera-" + uuid.NewString()[:8] + "@ejemplo.pa"
	creado := s.post("/api/v1/auth/registro", "", persona(correo, telefonoNuevo()))
	s.last.AssertCreated()
	token := datosDe(creado)["token_actualizacion"].(string)
	svc := auth.NewService()

	const n = 8
	var wg sync.WaitGroup
	start := make(chan struct{})
	type resultado struct {
		sesion auth.SesionVista
		err    error
	}
	salidas := make([]resultado, n)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-start
			sesion, err := svc.Refresh(token)
			salidas[i] = resultado{sesion: sesion, err: err}
		}(i)
	}
	close(start)
	wg.Wait()

	exitos := 0
	for _, salida := range salidas {
		if salida.err == nil {
			exitos++
			s.NotEmpty(salida.sesion.TokenActualizacion)
			s.NotEqual(token, salida.sesion.TokenActualizacion)
			continue
		}
		var failure *auth.Failure
		s.ErrorAs(salida.err, &failure)
		s.Equal(http.StatusUnauthorized, failure.Status)
		s.Equal("TOKEN_INVALIDO", failure.Codigo)
	}
	s.Equal(1, exitos)
}

func (s *AuthTestSuite) TestLoginDecimoIntento() {
	correo := "limite-" + uuid.NewString()[:8] + "@ejemplo.pa"
	s.post("/api/v1/auth/registro", "", persona(correo, telefonoNuevo()))
	s.last.AssertCreated()
	for i := 0; i < 9; i++ {
		body := s.post("/api/v1/auth/login", "", map[string]any{"correo": correo, "contrasena": "incorrecta-123"})
		s.last.AssertUnauthorized()
		s.Equal("NO_AUTENTICADO", errorDe(body)["codigo"])
	}
	bloqueado := s.post("/api/v1/auth/login", "", map[string]any{"correo": correo, "contrasena": "incorrecta-123"})
	s.last.AssertTooManyRequests()
	s.Equal("DEMASIADAS_SOLICITUDES", errorDe(bloqueado)["codigo"])
}

func (s *AuthTestSuite) claims(token string) *auth.AccessClaims {
	claims := &auth.AccessClaims{}
	_, err := jwt.ParseWithClaims(token, claims, func(parsed *jwt.Token) (any, error) {
		s.Equal(jwt.SigningMethodHS256, parsed.Method)
		return []byte(facades.Config().GetString("jwt.secret")), nil
	})
	s.Require().NoError(err)
	return claims
}

func leerLogs() string {
	var b strings.Builder
	for _, root := range []string{"storage/logs", "../storage/logs", "../../storage/logs"} {
		_ = filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
			if err != nil || entry.IsDir() {
				return nil
			}
			raw, readErr := os.ReadFile(path)
			if readErr != nil {
				return nil
			}
			b.Write(raw)
			return nil
		})
	}
	return b.String()
}

func mustJSON(value any) string {
	raw, err := json.Marshal(value)
	if err != nil {
		return ""
	}
	return string(raw)
}
