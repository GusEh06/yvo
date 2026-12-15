package feature

import (
	"fmt"
	"net/http"
	"sync/atomic"

	"github.com/google/uuid"
)

// Cuentas del área de admin (#54): GET y POST /admin/usuarios y
// PATCH /admin/repartidores/{usuario_id}, como los define specs/api.md. Cada
// prueba crea sus cuentas con el dominio @pruebas-admin.yvo.pa y las borra.

const dominioPruebas = "@pruebas-admin.yvo.pa"

var telefonoPrueba atomic.Int64

func nuevoTelefono() string {
	return fmt.Sprintf("+507612%05d", telefonoPrueba.Add(1))
}

func (s *ShipmentSuite) limpiarCuentasDePrueba() {
	s.exec(`DELETE FROM idempotencia WHERE clave LIKE 'adm-%'`)
	s.exec(`DELETE FROM sesiones_actualizacion WHERE usuario_id IN (SELECT id FROM usuarios WHERE correo LIKE '%` + dominioPruebas + `')`)
	s.exec(`DELETE FROM repartidores WHERE usuario_id IN (SELECT id FROM usuarios WHERE correo LIKE '%` + dominioPruebas + `')`)
	s.exec(`DELETE FROM usuarios WHERE correo LIKE '%` + dominioPruebas + `'`)
}

func (s *ShipmentSuite) adminLlama(method, path string, payload any, headers ...string) (int, map[string]any) {
	return s.call(method, path, s.tok(envAdmin), payload, headers...)
}

// repartidorPendiente lo registra por la API, igual que la app: queda pendiente.
func (s *ShipmentSuite) repartidorPendiente(nombre string) string {
	status, body := s.call(http.MethodPost, "/api/v1/auth/registro", "", map[string]any{
		"tipo": "repartidor", "nombre": nombre, "apellido": "Prueba", "correo": nombre + dominioPruebas,
		"telefono": nuevoTelefono(), "contrasena": "clave-demo-123", "placa": "M123456",
	})
	s.Require().Equal(http.StatusCreated, status, body)
	return envDatos(body)["usuario"].(map[string]any)["id"].(string)
}

func campoDeError(body map[string]any) []string {
	e, _ := body["error"].(map[string]any)
	d, _ := e["detalles"].(map[string]any)
	lista, _ := d["campos"].([]any)
	out := []string{}
	for _, item := range lista {
		out = append(out, item.(map[string]any)["campo"].(string))
	}
	return out
}

func cuerpoAlta(rol, nombre string) map[string]any {
	return map[string]any{
		"rol": rol, "nombre": nombre, "apellido": "Ruiz", "correo": nombre + dominioPruebas,
		"telefono": nuevoTelefono(), "contrasena": "clave-demo-123",
	}
}

func (s *ShipmentSuite) TestAdminCuentasPermisos() {
	s.limpiarCuentasDePrueba()
	defer s.limpiarCuentasDePrueba()
	pendiente := s.repartidorPendiente("permisos")
	aprobar := map[string]any{"estado": "activo", "estado_operativo": "disponible"}

	// Sin sesión: 401. Con token roto: 401 TOKEN_INVALIDO.
	for _, ruta := range []struct{ metodo, path string }{
		{http.MethodGet, "/api/v1/admin/usuarios"},
		{http.MethodPost, "/api/v1/admin/usuarios"},
		{http.MethodPatch, "/api/v1/admin/repartidores/" + pendiente},
	} {
		status, body := s.call(ruta.metodo, ruta.path, "", map[string]any{})
		s.Equal(http.StatusUnauthorized, status, ruta.metodo+" "+ruta.path)
		s.Equal("NO_AUTENTICADO", envCodigo(body))
		status, body = s.call(ruta.metodo, ruta.path, "no-es-un-token", map[string]any{})
		s.Equal(http.StatusUnauthorized, status)
		s.Equal("TOKEN_INVALIDO", envCodigo(body))
	}

	// Cualquier rol que no sea admin: 403 PROHIBIDO, antes de mirar el cuerpo.
	for _, rol := range rolesDemo {
		if rol.nombre == "admin" {
			continue
		}
		for _, ruta := range []struct {
			metodo, path string
			cuerpo       any
		}{
			{http.MethodGet, "/api/v1/admin/usuarios", nil},
			{http.MethodPost, "/api/v1/admin/usuarios", cuerpoAlta("soporte", "denegado")},
			{http.MethodPatch, "/api/v1/admin/repartidores/" + pendiente, aprobar},
		} {
			status, body := s.call(ruta.metodo, ruta.path, s.tok(rol.id), ruta.cuerpo)
			s.Equal(http.StatusForbidden, status, "%s %s %s: %s", rol.nombre, ruta.metodo, ruta.path, mustJSON(body))
			s.Equal("PROHIBIDO", envCodigo(body))
		}
	}
	// Nada de lo anterior tocó la base.
	s.Equal("0", s.scalar(`SELECT count(*)::text FROM usuarios WHERE correo = 'denegado`+dominioPruebas+`'`))
	s.Equal("pendiente", s.scalar(`SELECT estado FROM usuarios WHERE id = $1`, pendiente))

	// Admin: los tres responden.
	status, _ := s.adminLlama(http.MethodGet, "/api/v1/admin/usuarios", nil)
	s.Equal(http.StatusOK, status)
	status, _ = s.adminLlama(http.MethodPost, "/api/v1/admin/usuarios", cuerpoAlta("soporte", "permitido"))
	s.Equal(http.StatusCreated, status)
	status, _ = s.adminLlama(http.MethodPatch, "/api/v1/admin/repartidores/"+pendiente, aprobar)
	s.Equal(http.StatusOK, status)
}

func (s *ShipmentSuite) TestAdminListarUsuarios() {
	s.limpiarCuentasDePrueba()
	defer s.limpiarCuentasDePrueba()
	pendiente := s.repartidorPendiente("lista")

	status, body := s.adminLlama(http.MethodGet, "/api/v1/admin/usuarios?por_pagina=100", nil)
	s.Require().Equal(http.StatusOK, status, body)
	items := body["datos"].([]any)
	meta := body["meta"].(map[string]any)
	s.Equal(float64(len(items)), meta["total"], "la demo más la cuenta pendiente caben en una página")
	s.GreaterOrEqual(len(items), 7)
	s.Equal(float64(1), meta["pagina"])
	s.Equal(float64(100), meta["por_pagina"])
	s.Equal(float64(1), meta["paginas"])

	porID := map[string]map[string]any{}
	for _, raw := range items {
		u := raw.(map[string]any)
		porID[u["id"].(string)] = u
		// El Usuario de la spec: sin hash, sucursal_ids siempre una lista.
		for _, clave := range []string{"id", "nombre", "apellido", "correo", "telefono", "rol", "estado", "negocio_id", "sucursal_ids", "creado_en"} {
			s.Contains(u, clave)
		}
		s.NotContains(u, "hash_contrasena")
		s.IsType([]any{}, u["sucursal_ids"])
	}
	s.Equal("pendiente", porID[pendiente]["estado"])
	s.Equal("repartidor", porID[pendiente]["rol"])
	s.Equal([]any{envObarrio}, porID[envLuis]["sucursal_ids"])
	s.Equal(envNegocio, porID[envAna]["negocio_id"])
	s.Equal([]any{}, porID[envMaria]["sucursal_ids"])
	// Las más nuevas primero.
	s.Equal(pendiente, items[0].(map[string]any)["id"])

	// Filtros: rol, estado y los dos.
	status, body = s.adminLlama(http.MethodGet, "/api/v1/admin/usuarios?rol=repartidor", nil)
	s.Require().Equal(http.StatusOK, status)
	for _, raw := range body["datos"].([]any) {
		s.Equal("repartidor", raw.(map[string]any)["rol"])
	}
	status, body = s.adminLlama(http.MethodGet, "/api/v1/admin/usuarios?estado=pendiente", nil)
	s.Require().Equal(http.StatusOK, status)
	ids := []string{}
	for _, raw := range body["datos"].([]any) {
		u := raw.(map[string]any)
		s.Equal("pendiente", u["estado"])
		ids = append(ids, u["id"].(string))
	}
	s.Contains(ids, pendiente)
	status, body = s.adminLlama(http.MethodGet, "/api/v1/admin/usuarios?rol=repartidor&estado=pendiente", nil)
	s.Require().Equal(http.StatusOK, status)
	s.Equal(pendiente, body["datos"].([]any)[0].(map[string]any)["id"])
	status, body = s.adminLlama(http.MethodGet, "/api/v1/admin/usuarios?rol=admin&estado=pendiente", nil)
	s.Require().Equal(http.StatusOK, status)
	s.Empty(body["datos"])
	s.Equal(float64(0), body["meta"].(map[string]any)["total"])
	s.Equal(float64(0), body["meta"].(map[string]any)["paginas"])

	// Paginación y orden.
	status, body = s.adminLlama(http.MethodGet, "/api/v1/admin/usuarios?por_pagina=2&pagina=2", nil)
	s.Require().Equal(http.StatusOK, status)
	s.Len(body["datos"], 2)
	m := body["meta"].(map[string]any)
	s.Equal(float64(2), m["pagina"])
	s.Equal(float64(2), m["por_pagina"])
	s.Equal(float64(len(items)), m["total"])
	s.Equal(float64((len(items)+1)/2), m["paginas"])
	status, body = s.adminLlama(http.MethodGet, "/api/v1/admin/usuarios?dir=asc&por_pagina=100", nil)
	s.Require().Equal(http.StatusOK, status)
	asc := body["datos"].([]any)
	s.Equal(pendiente, asc[len(asc)-1].(map[string]any)["id"])

	// Lo que no existe es 422 y nombra el campo.
	for consulta, campo := range map[string]string{
		"rol=cliente": "rol", "estado=borrado": "estado", "pagina=0": "pagina", "por_pagina=101": "por_pagina",
		"por_pagina=x": "por_pagina", "orden=nombre": "orden", "dir=arriba": "dir",
	} {
		status, body = s.adminLlama(http.MethodGet, "/api/v1/admin/usuarios?"+consulta, nil)
		s.Equal(http.StatusUnprocessableEntity, status, consulta)
		s.Equal("VALIDACION", envCodigo(body))
		s.Equal([]string{campo}, campoDeError(body), consulta)
	}
}

func (s *ShipmentSuite) TestAdminCrearUsuario() {
	s.limpiarCuentasDePrueba()
	defer s.limpiarCuentasDePrueba()

	// Soporte y admin: 201 con el Usuario, activo, y la cuenta entra con su clave.
	for _, rol := range []string{"soporte", "admin"} {
		cuerpo := cuerpoAlta(rol, "nueva-"+rol)
		status, body := s.adminLlama(http.MethodPost, "/api/v1/admin/usuarios", cuerpo)
		s.Require().Equal(http.StatusCreated, status, body)
		u := envDatos(body)
		s.Equal(rol, u["rol"])
		s.Equal("activo", u["estado"])
		s.Equal(cuerpo["correo"], u["correo"])
		s.Equal(cuerpo["telefono"], u["telefono"])
		s.Equal("Ruiz", u["apellido"])
		s.Nil(u["negocio_id"])
		s.Equal([]any{}, u["sucursal_ids"])
		s.NotContains(u, "hash_contrasena")
		s.NotContains(u, "contrasena")
		_, err := uuid.Parse(u["id"].(string))
		s.NoError(err)

		status, sesion := s.call(http.MethodPost, "/api/v1/auth/login", "", map[string]any{"correo": cuerpo["correo"], "contrasena": "clave-demo-123"})
		s.Require().Equal(http.StatusOK, status, sesion)
		s.Equal(rol, envDatos(sesion)["usuario"].(map[string]any)["rol"])
	}

	// El correo se guarda en minúsculas y se compara sin mayúsculas.
	status, body := s.adminLlama(http.MethodPost, "/api/v1/admin/usuarios", func() map[string]any {
		c := cuerpoAlta("soporte", "mayusculas")
		c["correo"] = "MAYUSCULAS" + dominioPruebas
		return c
	}())
	s.Require().Equal(http.StatusCreated, status, body)
	s.Equal("mayusculas"+dominioPruebas, envDatos(body)["correo"])

	// 409 CONFLICTO: correo repetido (aunque cambien las mayúsculas) y teléfono repetido.
	repetido := cuerpoAlta("soporte", "nueva-soporte")
	repetido["correo"] = "NUEVA-soporte" + dominioPruebas
	status, body = s.adminLlama(http.MethodPost, "/api/v1/admin/usuarios", repetido)
	s.Equal(http.StatusConflict, status, body)
	s.Equal("CONFLICTO", envCodigo(body))
	status, body = s.adminLlama(http.MethodPost, "/api/v1/admin/usuarios", map[string]any{
		"rol": "soporte", "nombre": "Otra", "apellido": "Ruiz", "correo": "otra" + dominioPruebas,
		"telefono": "+50760005555", "contrasena": "clave-demo-123", // el de Carla, de la demo
	})
	s.Equal(http.StatusConflict, status, body)
	s.Equal("CONFLICTO", envCodigo(body))
	status, body = s.adminLlama(http.MethodPost, "/api/v1/admin/usuarios", map[string]any{
		"rol": "admin", "nombre": "Otra", "apellido": "Ruiz", "correo": "carla@yvo.pa",
		"telefono": nuevoTelefono(), "contrasena": "clave-demo-123",
	})
	s.Equal(http.StatusConflict, status, body)

	// 422 VALIDACION con el campo: rol que no es soporte ni admin, y cada dato mal.
	casos := []struct {
		cambio map[string]any
		campo  string
	}{
		{map[string]any{"rol": "persona"}, "rol"},
		{map[string]any{"rol": "repartidor"}, "rol"},
		{map[string]any{"rol": ""}, "rol"},
		{map[string]any{"nombre": ""}, "nombre"},
		{map[string]any{"apellido": "  "}, "apellido"},
		{map[string]any{"correo": "no-es-correo"}, "correo"},
		{map[string]any{"telefono": "60001234"}, "telefono"},
		{map[string]any{"telefono": ""}, "telefono"},
		{map[string]any{"contrasena": "corta"}, "contrasena"},
		{map[string]any{"contrasena": ""}, "contrasena"},
	}
	for _, caso := range casos {
		cuerpo := cuerpoAlta("soporte", "invalida")
		for k, v := range caso.cambio {
			cuerpo[k] = v
		}
		status, body = s.adminLlama(http.MethodPost, "/api/v1/admin/usuarios", cuerpo)
		s.Equal(http.StatusUnprocessableEntity, status, "%v: %s", caso.cambio, mustJSON(body))
		s.Equal("VALIDACION", envCodigo(body))
		s.Equal([]string{caso.campo}, campoDeError(body), "%v", caso.cambio)
	}
	status, body = s.adminLlama(http.MethodPost, "/api/v1/admin/usuarios", map[string]any{})
	s.Equal(http.StatusUnprocessableEntity, status)
	s.ElementsMatch([]string{"rol", "nombre", "apellido", "correo", "telefono", "contrasena"}, campoDeError(body))
	status, body = s.call(http.MethodPost, "/api/v1/admin/usuarios", s.tok(envAdmin), "esto no es un objeto")
	s.Equal(http.StatusUnprocessableEntity, status, body)
	s.Equal("VALIDACION", envCodigo(body))
	s.Equal("0", s.scalar(`SELECT count(*)::text FROM usuarios WHERE correo = 'invalida`+dominioPruebas+`'`))
}

func (s *ShipmentSuite) TestAdminCrearUsuarioIdempotente() {
	s.limpiarCuentasDePrueba()
	defer s.limpiarCuentasDePrueba()
	cuerpo := cuerpoAlta("soporte", "idempotente")

	status, primero := s.adminLlama(http.MethodPost, "/api/v1/admin/usuarios", cuerpo, "Idempotency-Key", "adm-clave-1")
	s.Require().Equal(http.StatusCreated, status, primero)
	// La misma clave, el mismo usuario y el mismo cuerpo devuelven la respuesta original.
	status, segundo := s.adminLlama(http.MethodPost, "/api/v1/admin/usuarios", cuerpo, "Idempotency-Key", "adm-clave-1")
	s.Equal(http.StatusCreated, status, segundo)
	s.Equal(envDatos(primero)["id"], envDatos(segundo)["id"])
	s.Equal("1", s.scalar(`SELECT count(*)::text FROM usuarios WHERE correo = $1`, cuerpo["correo"]))
	// La misma clave con otro cuerpo: 409 IDEMPOTENCIA_EN_CONFLICTO.
	otro := cuerpoAlta("soporte", "idempotente-otro")
	status, body := s.adminLlama(http.MethodPost, "/api/v1/admin/usuarios", otro, "Idempotency-Key", "adm-clave-1")
	s.Equal(http.StatusConflict, status, body)
	s.Equal("IDEMPOTENCIA_EN_CONFLICTO", envCodigo(body))
	s.Equal("0", s.scalar(`SELECT count(*)::text FROM usuarios WHERE correo = $1`, otro["correo"]))
	// Sin clave, repetir el cuerpo es un correo repetido.
	status, body = s.adminLlama(http.MethodPost, "/api/v1/admin/usuarios", cuerpo)
	s.Equal(http.StatusConflict, status, body)
	s.Equal("CONFLICTO", envCodigo(body))
}

func (s *ShipmentSuite) TestAdminAprobarRepartidor() {
	s.limpiarCuentasDePrueba()
	defer s.limpiarCuentasDePrueba()
	diego := s.repartidorPendiente("aprobar")
	aprobar := map[string]any{"estado": "activo", "estado_operativo": "disponible"}

	// Pendiente: sus rutas de oferta responden 403 CUENTA_PENDIENTE.
	status, body := s.call(http.MethodGet, "/api/v1/repartidor/ofertas", s.tok(diego), nil)
	s.Equal(http.StatusForbidden, status)
	s.Equal("CUENTA_PENDIENTE", envCodigo(body))

	status, body = s.adminLlama(http.MethodPatch, "/api/v1/admin/repartidores/"+diego, aprobar)
	s.Require().Equal(http.StatusOK, status, body)
	perfil := envDatos(body)
	s.Equal(diego, perfil["usuario_id"])
	s.Equal("aprobar", perfil["nombre"])
	s.Equal("moto", perfil["vehiculo"])
	s.Equal("M123456", perfil["placa"])
	s.Equal("disponible", perfil["estado_operativo"])
	s.Equal(false, perfil["es_simulado"])
	s.Equal("activo", s.scalar(`SELECT estado FROM usuarios WHERE id = $1`, diego))
	s.Equal("disponible", s.scalar(`SELECT estado_operativo FROM repartidores WHERE usuario_id = $1`, diego))
	s.Equal("true", s.scalar(`SELECT (aprobado_en IS NOT NULL)::text FROM repartidores WHERE usuario_id = $1`, diego))

	// Ya aprobado: sus rutas de oferta responden, y /repartidor/yo lo dice.
	status, body = s.call(http.MethodGet, "/api/v1/repartidor/ofertas", s.tok(diego), nil)
	s.Equal(http.StatusOK, status, body)
	status, body = s.call(http.MethodGet, "/api/v1/repartidor/yo", s.tok(diego), nil)
	s.Equal(http.StatusOK, status)
	s.Equal("disponible", envDatos(body)["estado_operativo"])

	// Aprobar otra vez no es una transición: 409 TRANSICION_INVALIDA con desde y hacia.
	status, body = s.adminLlama(http.MethodPatch, "/api/v1/admin/repartidores/"+diego, aprobar)
	s.Equal(http.StatusConflict, status, body)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))
	detalles := body["error"].(map[string]any)["detalles"].(map[string]any)
	s.Equal("activo", detalles["desde"])
	s.Equal("activo", detalles["hacia"])
	// Un repartidor suspendido tampoco se aprueba por aquí.
	s.exec(`UPDATE usuarios SET estado = 'suspendido' WHERE id = $1`, diego)
	status, body = s.adminLlama(http.MethodPatch, "/api/v1/admin/repartidores/"+diego, aprobar)
	s.Equal(http.StatusConflict, status, body)
	s.Equal("suspendido", body["error"].(map[string]any)["detalles"].(map[string]any)["desde"])
	s.Equal("suspendido", s.scalar(`SELECT estado FROM usuarios WHERE id = $1`, diego))
}

func (s *ShipmentSuite) TestAdminAprobarRepartidorErrores() {
	s.limpiarCuentasDePrueba()
	defer s.limpiarCuentasDePrueba()
	pendiente := s.repartidorPendiente("errores")
	aprobar := map[string]any{"estado": "activo", "estado_operativo": "disponible"}

	// 404 NO_ENCONTRADO: un id que no existe, que no es uuid, o de alguien que no es repartidor.
	for _, id := range []string{uuid.NewString(), "no-es-un-uuid", envMaria, envAna, envCarla, envAdmin} {
		status, body := s.adminLlama(http.MethodPatch, "/api/v1/admin/repartidores/"+id, aprobar)
		s.Equal(http.StatusNotFound, status, "%s: %s", id, mustJSON(body))
		s.Equal("NO_ENCONTRADO", envCodigo(body))
	}
	// También gana el 404 si el cuerpo estaría mal.
	status, body := s.adminLlama(http.MethodPatch, "/api/v1/admin/repartidores/"+envMaria, map[string]any{"estado": "suspendido"})
	s.Equal(http.StatusNotFound, status, body)

	// 422 VALIDACION: solo se define la aprobación; cualquier otra cosa no pasa y no cambia nada.
	casos := []struct {
		cuerpo map[string]any
		campos []string
	}{
		{map[string]any{"estado": "suspendido", "estado_operativo": "disponible"}, []string{"estado"}},
		{map[string]any{"estado": "pendiente", "estado_operativo": "disponible"}, []string{"estado"}},
		{map[string]any{"estado": "activo", "estado_operativo": "fuera_de_turno"}, []string{"estado_operativo"}},
		{map[string]any{"estado": "activo", "estado_operativo": "ocupado"}, []string{"estado_operativo"}},
		{map[string]any{"estado": "activo"}, []string{"estado_operativo"}},
		{map[string]any{"estado_operativo": "disponible"}, []string{"estado"}},
		{map[string]any{}, []string{"estado", "estado_operativo"}},
	}
	for _, caso := range casos {
		status, body = s.adminLlama(http.MethodPatch, "/api/v1/admin/repartidores/"+pendiente, caso.cuerpo)
		s.Equal(http.StatusUnprocessableEntity, status, "%v: %s", caso.cuerpo, mustJSON(body))
		s.Equal("VALIDACION", envCodigo(body))
		s.Equal(caso.campos, campoDeError(body), "%v", caso.cuerpo)
	}
	status, body = s.call(http.MethodPatch, "/api/v1/admin/repartidores/"+pendiente, s.tok(envAdmin), "esto no es un objeto")
	s.Equal(http.StatusUnprocessableEntity, status, body)
	s.Equal("pendiente", s.scalar(`SELECT estado FROM usuarios WHERE id = $1`, pendiente))
	s.Equal("pendiente", s.scalar(`SELECT estado_operativo FROM repartidores WHERE usuario_id = $1`, pendiente))
}

// Un usuario con rol repartidor sin perfil en repartidores no se aprueba a medias:
// 409 TRANSICION_INVALIDA y la cuenta sigue pendiente (la transacción se deshace).
func (s *ShipmentSuite) TestAdminAprobarRepartidorSinPerfil() {
	s.limpiarCuentasDePrueba()
	defer s.limpiarCuentasDePrueba()
	huerfano := s.repartidorPendiente("sinperfil")
	s.exec(`DELETE FROM repartidores WHERE usuario_id = $1`, huerfano)

	status, body := s.adminLlama(http.MethodPatch, "/api/v1/admin/repartidores/"+huerfano, map[string]any{"estado": "activo", "estado_operativo": "disponible"})
	s.Equal(http.StatusConflict, status, body)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))
	detalles := body["error"].(map[string]any)["detalles"].(map[string]any)
	s.Equal("pendiente", detalles["desde"])
	s.Equal("activo", detalles["hacia"])
	s.Equal("pendiente", s.scalar(`SELECT estado FROM usuarios WHERE id = $1`, huerfano))
}
