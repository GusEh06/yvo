package feature

import (
	"net/http"
	"time"

	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// The permission matrix of specs/business-rules.md ("Qué puede hacer cada
// uno") and the acceptance criteria of HU-06 and HU-15 that no other test
// asserts (#17). Each row runs the same request as every one of the six demo
// roles and compares the status with the matrix.

type rolDemo struct{ nombre, id string }

var rolesDemo = []rolDemo{
	{"persona", envMaria}, {"negocio", envAna}, {"sucursal", envLuis},
	{"repartidor", envJose}, {"soporte", envCarla}, {"admin", envAdmin},
}

// esperado is the HTTP status each role must get, by role name.
type esperado map[string]int

// envioDeAna creates a shipment of the business, on one of its branches, and
// confirms it when asked.
func (s *ShipmentSuite) envioDeAna(sucursal string, confirmar bool) string {
	ana := s.tok(envAna)
	id := s.crear(ana, s.quote(envAna, strPtr(sucursal), "sobre", false, "0.00"))["id"].(string)
	if confirmar {
		status, body := s.call(http.MethodPost, "/api/v1/envios/"+id+"/confirmar", ana, map[string]any{})
		s.Require().Equal(http.StatusOK, status, body)
	}
	return id
}

// matriz sends the request once per role. ruta builds a fresh path each time,
// so a role that changes the shipment does not affect the next one.
func (s *ShipmentSuite) matriz(metodo string, ruta func() string, cuerpo any, quiere esperado) {
	for _, rol := range rolesDemo {
		path := ruta()
		status, body := s.call(metodo, path, s.tok(rol.id), cuerpo)
		s.Equal(quiere[rol.nombre], status, "%s %s %s: %s", rol.nombre, metodo, path, mustJSON(body))
	}
}

func (s *ShipmentSuite) rutaDe(id, sufijo string) func() string {
	return func() string { return "/api/v1/envios/" + id + sufijo }
}

// Ver envíos: the creator, the owner of the negocio, the branch users of the
// shipment's branch, the courier it was offered to, soporte and admin. For
// anyone else the shipment does not exist: 404, never 403.
func (s *ShipmentSuite) TestMatrizVerEnvios() {
	obarrio := s.envioDeAna(envObarrio, true)
	sanFran := s.envioDeAna(envSanFran, true)
	deMaria := s.crear(s.tok(envMaria), s.quote(envMaria, nil, "sobre", false, "0.00"))["id"].(string)

	s.matriz(http.MethodGet, s.rutaDe(obarrio, ""), nil, esperado{
		"persona": 404, "negocio": 200, "sucursal": 200, "repartidor": 404, "soporte": 200, "admin": 200})
	// Luis belongs to Obarrio only.
	s.matriz(http.MethodGet, s.rutaDe(sanFran, ""), nil, esperado{
		"persona": 404, "negocio": 200, "sucursal": 404, "repartidor": 404, "soporte": 200, "admin": 200})
	s.matriz(http.MethodGet, s.rutaDe(deMaria, ""), nil, esperado{
		"persona": 200, "negocio": 404, "sucursal": 404, "repartidor": 404, "soporte": 200, "admin": 200})

	status, body := s.call(http.MethodPost, "/api/v1/envios/"+obarrio+"/asignar", s.tok(envCarla),
		map[string]any{"modo": "manual", "repartidor_id": envJose})
	s.Require().Equal(http.StatusOK, status, body)
	s.matriz(http.MethodGet, s.rutaDe(obarrio, ""), nil, esperado{
		"persona": 404, "negocio": 200, "sucursal": 200, "repartidor": 200, "soporte": 200, "admin": 200})
}

// Crear y cotizar: every role but repartidor; a branch user only on its own branch.
func (s *ShipmentSuite) TestMatrizCrearYCotizar() {
	crear := func(id, quoteID string) (int, map[string]any) {
		return s.call(http.MethodPost, "/api/v1/envios", s.tok(id), map[string]any{
			"cotizacion_id": quoteID, "destinatario_nombre": "Luis Gómez",
			"destinatario_telefono": "+50760003333", "contenido": "Caja con tornillos", "notas": nil,
		})
	}
	for _, rol := range rolesDemo {
		var sucursal *string
		if rol.nombre == "negocio" || rol.nombre == "sucursal" {
			sucursal = strPtr(envObarrio)
		}
		// A courier cannot even build a quote (the service says PROHIBIDO), so
		// it tries to turn Ana's quote into a shipment.
		cotizante := rol.id
		quiere := http.StatusCreated
		if rol.nombre == "repartidor" {
			cotizante, quiere = envAna, http.StatusForbidden
		}
		status, body := crear(rol.id, s.quote(cotizante, sucursal, "sobre", false, "0.00"))
		s.Equal(quiere, status, "%s: %s", rol.nombre, mustJSON(body))
	}
	status, body := crear(envLuis, s.quote(envAna, strPtr(envSanFran), "sobre", false, "0.00"))
	// A quote belongs to the account that built it: Luis cannot spend Ana's.
	s.Equal(http.StatusConflict, status, body)
	s.Equal("COTIZACION_DESACTUALIZADA", envCodigo(body))
}

// Confirmar: the creator, the owner, the branch user of the shipment and
// admin. Soporte does not: its attempt is a transition nobody allows (409).
func (s *ShipmentSuite) TestMatrizConfirmar() {
	ruta := func() string { return "/api/v1/envios/" + s.envioDeAna(envObarrio, false) + "/confirmar" }
	s.matriz(http.MethodPost, ruta, map[string]any{}, esperado{
		"persona": 404, "negocio": 200, "sucursal": 200, "repartidor": 404, "soporte": 409, "admin": 200})
}

// Cancelar antes de que alguien acepte: the creator, the owner, the branch
// user, soporte and admin. After aceptado, still without photo, only soporte
// and admin; the courier has no cancel.
func (s *ShipmentSuite) TestMatrizCancelar() {
	cotizado := func() string { return "/api/v1/envios/" + s.envioDeAna(envObarrio, false) + "/cancelar" }
	s.matriz(http.MethodPost, cotizado, map[string]any{}, esperado{
		"persona": 404, "negocio": 200, "sucursal": 200, "repartidor": 404, "soporte": 200, "admin": 200})

	confirmado := func() string { return "/api/v1/envios/" + s.envioDeAna(envObarrio, true) + "/cancelar" }
	s.matriz(http.MethodPost, confirmado, map[string]any{}, esperado{
		"persona": 404, "negocio": 200, "sucursal": 200, "repartidor": 404, "soporte": 200, "admin": 200})

	aceptado := func() string {
		id := s.envioDeAna(envObarrio, true)
		// One active shipment per courier: free José from the previous round.
		s.exec(`UPDATE envios SET estado = 'confirmado', repartidor_id = NULL WHERE repartidor_id = $1 AND id <> $2`, envJose, id)
		s.exec(`UPDATE envios SET estado = 'aceptado', repartidor_id = $2 WHERE id = $1`, id, envJose)
		s.exec(`UPDATE repartidores SET estado_operativo = 'ocupado' WHERE usuario_id = $1`, envJose)
		return "/api/v1/envios/" + id + "/cancelar"
	}
	s.matriz(http.MethodPost, aceptado, map[string]any{}, esperado{
		"persona": 404, "negocio": 409, "sucursal": 409, "repartidor": 409, "soporte": 200, "admin": 200})
}

// Asignar repartidor and Regenerar PIN: soporte and admin only. Nobody else
// gets past the role gate, so the answer is 403 and the shipment is untouched.
func (s *ShipmentSuite) TestMatrizAsignarYRegenerarPin() {
	confirmado := func(sufijo string) func() string {
		return func() string { return "/api/v1/envios/" + s.envioDeAna(envObarrio, true) + sufijo }
	}
	s.matriz(http.MethodPost, confirmado("/asignar"), map[string]any{"modo": "manual", "repartidor_id": envJose}, esperado{
		"persona": 403, "negocio": 403, "sucursal": 403, "repartidor": 403, "soporte": 200, "admin": 200})
	s.matriz(http.MethodPost, confirmado("/pin/regenerar"), map[string]any{}, esperado{
		"persona": 403, "negocio": 403, "sucursal": 403, "repartidor": 403, "soporte": 200, "admin": 200})
}

// AC-20: the business pays monthly, so confirming does not charge (no_aplica),
// the answer carries a 4-digit PIN once and a later GET never shows it again.
func (s *ShipmentSuite) TestConfirmarMensualDaElPinUnaSolaVez() {
	ana := s.tok(envAna)
	id := s.crear(ana, s.quote(envAna, strPtr(envObarrio), "sobre", false, "0.00"))["id"].(string)
	status, body := s.call(http.MethodPost, "/api/v1/envios/"+id+"/confirmar", ana, map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	datos := envDatos(body)
	pin, _ := datos["pin"].(string)
	s.Len(pin, 4)
	s.True(shipments.PinValido(pin))
	s.Equal("confirmado", datos["envio"].(map[string]any)["estado"])
	s.Equal("no_aplica", s.scalar(`SELECT estado FROM pagos WHERE envio_id = $1`, id))

	for _, quien := range []string{envAna, envLuis, envCarla} {
		status, body = s.call(http.MethodGet, "/api/v1/envios/"+id, s.tok(quien), nil)
		s.Require().Equal(http.StatusOK, status, body)
		for _, campo := range []string{"pin", "pin_hash", "pin_aviso"} {
			s.NotContains(envDatos(body), campo, quien)
		}
	}
}

// AC-24: once confirmed, the destination cannot change. PATCH does not take
// it at all (422, specs/api.md: "Origen, destino, tamaño, valor y seguro no se
// parchan"); the way to change it is to quote again, and a confirmado shipment
// does not go back to cotizado (409).
func (s *ShipmentSuite) TestConfirmadoNoCambiaDeDestino() {
	maria := s.tok(envMaria)
	id := s.confirmado(maria, envMaria)
	destino := s.scalar(`SELECT destino->>'direccion' FROM envios WHERE id = $1`, id)

	status, body := s.call(http.MethodPatch, "/api/v1/envios/"+id, maria, map[string]any{
		"destino": map[string]any{"direccion": "Aeropuerto de Tocumen", "lat": 9.0645, "lng": -79.3833}})
	s.Equal(http.StatusUnprocessableEntity, status, body)
	s.Equal("VALIDACION", envCodigo(body))

	status, body = s.call(http.MethodPost, "/api/v1/envios/"+id+"/cotizar", maria,
		map[string]any{"cotizacion_id": s.quote(envMaria, nil, "sobre", false, "0.00")})
	s.Equal(http.StatusConflict, status, body)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))
	s.Equal("confirmado", body["error"].(map[string]any)["detalles"].(map[string]any)["desde"])

	s.Equal(destino, s.scalar(`SELECT destino->>'direccion' FROM envios WHERE id = $1`, id))
	s.Equal("confirmado", s.scalar(`SELECT estado FROM envios WHERE id = $1`, id))
}

// AC-55: only an admin publishes a tariff. Soporte reads it, nobody else does.
func (s *ShipmentSuite) TestSoloAdminPublicaTarifa() {
	payload := map[string]any{
		"vigente_desde": time.Now().Add(24 * time.Hour).Format(time.RFC3339),
		"configuracion": tariff.DefaultConfig(),
	}
	status, body := s.call(http.MethodPost, "/api/v1/admin/tarifas", "", payload)
	s.Equal(http.StatusUnauthorized, status)
	s.Equal("NO_AUTENTICADO", envCodigo(body))

	lectura := esperado{"persona": 403, "negocio": 403, "sucursal": 403, "repartidor": 403, "soporte": 200, "admin": 200}
	for _, rol := range rolesDemo {
		if rol.nombre != "admin" {
			status, body = s.call(http.MethodPost, "/api/v1/admin/tarifas", s.tok(rol.id), payload)
			s.Equal(http.StatusForbidden, status, "%s: %s", rol.nombre, mustJSON(body))
			s.Equal("PROHIBIDO", envCodigo(body), rol.nombre)
		}
		status, body = s.call(http.MethodGet, "/api/v1/admin/tarifas/vigente", s.tok(rol.id), nil)
		s.Equal(lectura[rol.nombre], status, "%s: %s", rol.nombre, mustJSON(body))
	}
	s.Equal("1", s.scalar(`SELECT count(*)::text FROM tarifas`))

	status, body = s.call(http.MethodPost, "/api/v1/admin/tarifas", s.tok(envAdmin), payload)
	s.Require().Equal(http.StatusCreated, status, body)
	s.EqualValues(2, envDatos(body)["version"])
}

// AC-56: an admin publishes version 2. The shipments already confirmed keep
// their version and their monto_total; a quote made after it starts uses it.
func (s *ShipmentSuite) TestTarifaNuevaNoTocaLosEnviosConfirmados() {
	maria := s.tok(envMaria)
	id := s.confirmado(maria, envMaria)
	montoAntes := s.scalar(`SELECT monto_total::text FROM envios WHERE id = $1`, id)

	cfg := tariff.DefaultConfig()
	for i, monto := range []string{"4.50", "5.50", "7.00", "9.00"} {
		cfg.Anillos[i].Monto = monto
	}
	status, body := s.call(http.MethodPost, "/api/v1/admin/tarifas", s.tok(envAdmin), map[string]any{
		"vigente_desde": time.Now().Add(time.Hour).Format(time.RFC3339), "configuracion": cfg})
	s.Require().Equal(http.StatusCreated, status, body)
	s.EqualValues(2, envDatos(body)["version"])
	// An hour passes: version 2 is now the open one.
	s.exec(`UPDATE tarifas SET vigente_desde = now() - interval '1 minute' WHERE version = 2`)
	s.exec(`UPDATE tarifas SET vigente_hasta = now() - interval '1 minute' WHERE version = 1`)

	status, body = s.call(http.MethodGet, "/api/v1/envios/"+id, maria, nil)
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(montoAntes, envDatos(body)["monto_total"])
	s.EqualValues(1, envDatos(body)["tarifa_version"])
	s.Equal("1", s.scalar(`SELECT t.version::text FROM envios e JOIN tarifas t ON t.id = e.tarifa_id WHERE e.id = $1`, id))

	nueva := s.quote(envMaria, nil, "sobre", false, "0.00")
	s.Equal("2", s.scalar(`SELECT t.version::text FROM cotizaciones c JOIN tarifas t ON t.id = c.tarifa_id WHERE c.id = $1`, nueva))
	s.NotEqual(montoAntes, s.scalar(`SELECT monto_total::text FROM cotizaciones WHERE id = $1`, nueva))
}
