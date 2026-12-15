package feature

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/suite"

	"github.com/GusEh06/yvo/backend/app/facades"
)

// TicketSuite covers the help tickets (#19, HU-11, AC-43 to AC-46) and the
// rules the web already assumes (PR #70): the opener reopens by writing, the
// client reads the ticket again, an agent only takes a ticket for itself and
// a reopen is a conflict while the shipment has another open ticket.
type TicketSuite struct {
	suite.Suite
	ts *TrackingSuite
}

func TestTicketSuite(t *testing.T) {
	suite.Run(t, new(TicketSuite))
}

func (s *TicketSuite) SetupSuite() {
	s.ts = &TrackingSuite{}
	s.ts.SetT(s.T())
	s.ts.SetupSuite()
}

func (s *TicketSuite) TearDownSuite() {
	s.ts.SetT(s.T())
	s.ts.TearDownSuite()
}

func (s *TicketSuite) SetupTest() {
	s.ts.SetT(s.T())
	s.ts.SetupTest()
}

func (s *TicketSuite) sh() *ShipmentSuite { return s.ts.cs.sh }

// llamar calls the API as a user id ("" is anonymous).
func (s *TicketSuite) llamar(method, path, quien string, payload any) (int, map[string]any) {
	token := ""
	if quien != "" {
		token = s.sh().tok(quien)
	}
	return s.sh().call(method, path, token, payload)
}

func (s *TicketSuite) ayuda(quien, envio, categoria, mensaje string) (int, map[string]any) {
	return s.llamar(http.MethodPost, "/api/v1/envios/"+envio+"/ayuda", quien, map[string]any{"categoria": categoria, "mensaje": mensaje})
}

// abrir opens a ticket and returns its id.
func (s *TicketSuite) abrir(quien, envio string) string {
	status, body := s.ayuda(quien, envio, "donde_esta", "Lleva un rato sin moverse en el mapa.")
	s.Require().Equal(http.StatusCreated, status, body)
	return envDatos(body)["id"].(string)
}

func (s *TicketSuite) ver(quien, id string) map[string]any {
	status, body := s.llamar(http.MethodGet, "/api/v1/tickets/"+id, quien, nil)
	s.Require().Equal(http.StatusOK, status, body)
	return envDatos(body)
}

func (s *TicketSuite) escribir(quien, id, cuerpo string) (int, map[string]any) {
	return s.llamar(http.MethodPost, "/api/v1/tickets/"+id+"/mensajes", quien, map[string]any{"cuerpo": cuerpo})
}

func (s *TicketSuite) parchar(quien, id string, cambio map[string]any) (int, map[string]any) {
	return s.llamar(http.MethodPatch, "/api/v1/tickets/"+id, quien, cambio)
}

func (s *TicketSuite) mover(id string, cambio map[string]any) {
	status, body := s.parchar(envCarla, id, cambio)
	s.Require().Equal(http.StatusOK, status, body)
}

func (s *TicketSuite) estado(id string) string { return s.ver(envCarla, id)["estado"].(string) }

func (s *TicketSuite) cuantos(envio string) string {
	return s.sh().scalar(`SELECT count(*)::text FROM tickets WHERE envio_id = $1`, envio)
}

// envioNegocio creates and confirms a shipment of the business (owner Ana)
// on the Obarrio branch, where Luis works.
func (s *TicketSuite) envioNegocio() string {
	ana := s.sh().tok(envAna)
	id := s.sh().crear(ana, s.sh().quote(envAna, strPtr(envObarrio), "sobre", false, "0.00"))["id"].(string)
	status, body := s.sh().call(http.MethodPost, "/api/v1/envios/"+id+"/confirmar", ana, map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	return id
}

func jsonTexto(v any) string {
	raw, _ := json.Marshal(v)
	return string(raw)
}

func dbExec(s *ShipmentSuite, query string, args ...any) (sql.Result, error) {
	db, err := facades.Orm().Query().DB()
	s.Require().NoError(err)
	return db.Exec(query, args...)
}

// callSeguro is call for goroutines: it never stops the test from there.
func (s *ShipmentSuite) callSeguro(method, path, token string, payload any) (int, map[string]any) {
	raw, _ := json.Marshal(payload)
	req := httptest.NewRequest(method, path, bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	facades.Route().ServeHTTP(rec, req)
	out := map[string]any{}
	_ = json.Unmarshal(rec.Body.Bytes(), &out)
	return rec.Code, out
}

func ids(body map[string]any) []string {
	var out []string
	list, _ := body["datos"].([]any)
	for _, item := range list {
		out = append(out, item.(map[string]any)["id"].(string))
	}
	return out
}

func mensajes(t map[string]any) []any { return t["mensajes"].([]any) }

// ---------------------------------------------------------------------------
// HU-11, AC-43 and AC-44

func (s *TicketSuite) TestAbrirAyudaCreaUnTicketAbierto() {
	envio, _ := s.ts.cs.confirmadoConPin()
	codigo := s.sh().scalar(`SELECT codigo FROM envios WHERE id = $1`, envio)
	antes := s.sh().scalar(`SELECT estado FROM envios WHERE id = $1`, envio)

	status, body := s.ayuda(envMaria, envio, "donde_esta", "  Lleva un rato sin moverse en el mapa.  ")
	s.Require().Equal(http.StatusCreated, status, body)
	t := envDatos(body)
	s.Regexp(`^[0-9a-f-]{36}$`, t["id"])
	s.Equal(envio, t["envio_id"])
	s.Equal(codigo, t["codigo_envio"])
	s.Equal("Ayuda con "+codigo, t["asunto"])
	s.Equal("donde_esta", t["categoria"])
	s.Equal("abierto", t["estado"])
	s.Equal("normal", t["prioridad"])
	s.Equal(map[string]any{"id": envMaria, "nombre": "María"}, t["abierto_por"])
	s.Nil(t["asignado_a"])
	s.Contains(t, "asignado_a")
	s.NotEmpty(t["creado_en"])
	s.Equal(t["creado_en"], t["actualizado_en"])
	s.True(strings.HasSuffix(t["creado_en"].(string), "-05:00"), t["creado_en"])
	msgs := mensajes(t)
	s.Require().Len(msgs, 1)
	m := msgs[0].(map[string]any)
	s.Equal("Lleva un rato sin moverse en el mapa.", m["cuerpo"])
	s.Equal(map[string]any{"id": envMaria, "nombre": "María", "rol": "persona"}, m["autor"])
	s.NotEmpty(m["id"])

	// The ticket does not move the shipment, and the timeline has a private row.
	s.Equal(antes, s.sh().scalar(`SELECT estado FROM envios WHERE id = $1`, envio))
	var fila map[string]any
	for _, ev := range s.ts.cs.eventos(envio) {
		if ev["tipo"] == "ticket_abierto" {
			fila = ev
		}
	}
	s.Require().NotNil(fila, "falta ticket_abierto en la línea de tiempo")
	s.Equal(false, fila["publico"])
	s.Equal(map[string]any{"ticket_id": t["id"], "categoria": "donde_esta"}, fila["metadatos"], "ids y categoría, nunca texto libre")
	s.Equal("Se pidió ayuda con este envío.", fila["mensaje"])

	// The public link shows nothing of it.
	token := s.ts.token(envio)
	status, pub := s.ts.rastreo(token)
	s.Require().Equal(http.StatusOK, status, pub)
	s.NotContains(strings.ToLower(jsonTexto(pub)), "ticket")
	status, linea := s.ts.cs.sh.call(http.MethodGet, "/api/v1/rastreo/"+token, "", nil)
	s.Equal(http.StatusOK, status)
	s.NotContains(jsonTexto(linea), "ticket_abierto")

	// The creator reads it back, in the list and one by one.
	s.Equal(t, s.ver(envMaria, t["id"].(string)))
}

func (s *TicketSuite) TestUnSoloTicketAbiertoPorEnvio() {
	envio, _ := s.ts.cs.confirmadoConPin()
	id := s.abrir(envMaria, envio)

	// AC-44: again while abierto, 200 and the same ticket. The new text is not stored.
	status, body := s.ayuda(envMaria, envio, "pago", "Otra cosa distinta que quiero contar.")
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(id, envDatos(body)["id"])
	s.Equal("donde_esta", envDatos(body)["categoria"])
	s.Len(mensajes(envDatos(body)), 1)
	s.Equal("1", s.cuantos(envio))

	// Also while en_atencion.
	s.mover(id, map[string]any{"estado": "en_atencion"})
	status, body = s.ayuda(envMaria, envio, "otro", "Sigo esperando una respuesta.")
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(id, envDatos(body)["id"])
	s.Equal("en_atencion", envDatos(body)["estado"])
	s.Equal("1", s.cuantos(envio))

	// Whoever else of the shipment gets that same ticket, not another.
	s.ts.cs.ofrecer(envio, envJose)
	status, _ = s.llamar(http.MethodPost, "/api/v1/repartidor/ofertas/"+envio+"/aceptar", envJose, map[string]any{})
	s.Require().Equal(http.StatusOK, status)
	status, body = s.ayuda(envJose, envio, "otro", "El destinatario no contesta.")
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(id, envDatos(body)["id"])

	// A resuelto ticket is no longer open: a new one is born.
	s.mover(id, map[string]any{"estado": "resuelto"})
	status, body = s.ayuda(envMaria, envio, "otro", "Volvió a pasar lo mismo.")
	s.Require().Equal(http.StatusCreated, status, body)
	s.NotEqual(id, envDatos(body)["id"])
	s.Equal("2", s.cuantos(envio))
	s.Equal("1", s.sh().scalar(`SELECT count(*)::text FROM tickets WHERE envio_id = $1 AND estado IN ('abierto', 'en_atencion')`, envio))

	// The database also refuses a second open one.
	_, err := dbExec(s.sh(), `
		INSERT INTO tickets (id, envio_id, abierto_por, asunto, categoria, estado, prioridad, creado_en, actualizado_en)
		VALUES (gen_random_uuid(), $1, $2, 'x', 'otro', 'en_atencion', 'normal', now(), now())`, envio, envMaria)
	s.Error(err)
}

func (s *TicketSuite) TestAyudaConcurrenteDejaUnSoloTicket() {
	envio, _ := s.ts.cs.confirmadoConPin()
	var wg sync.WaitGroup
	var mu sync.Mutex
	estados := map[int]int{}
	for i := 0; i < 6; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			token := s.sh().tok(envMaria)
			code, _ := s.sh().callSeguro(http.MethodPost, "/api/v1/envios/"+envio+"/ayuda", token,
				map[string]any{"categoria": "otro", "mensaje": "Necesito ayuda con este envío."})
			mu.Lock()
			estados[code]++
			mu.Unlock()
		}()
	}
	wg.Wait()
	s.Equal(map[int]int{http.StatusCreated: 1, http.StatusOK: 5}, estados)
	s.Equal("1", s.cuantos(envio))
}

// AC-45
func (s *TicketSuite) TestElEnlaceAnonimoNoAbreTickets() {
	envio, _ := s.ts.cs.confirmadoConPin()
	token := s.ts.token(envio)
	cuerpo := map[string]any{"categoria": "otro", "mensaje": "Soy anónimo y pido ayuda."}

	status, body := s.sh().call(http.MethodPost, "/api/v1/envios/"+envio+"/ayuda", "", cuerpo)
	s.Equal(http.StatusUnauthorized, status)
	s.Equal("NO_AUTENTICADO", envCodigo(body))
	// The tracking token is not a credential.
	status, body = s.sh().call(http.MethodPost, "/api/v1/envios/"+envio+"/ayuda", token, cuerpo)
	s.Equal(http.StatusUnauthorized, status)
	s.Equal("TOKEN_INVALIDO", envCodigo(body))
	status, _ = s.sh().callSeguro(http.MethodPost, "/api/v1/envios/"+token+"/ayuda", "", cuerpo)
	s.Equal(http.StatusUnauthorized, status)
	// The public route has no way to ask for help.
	for _, ruta := range []string{"/api/v1/rastreo/" + token, "/api/v1/rastreo/" + token + "/ayuda", "/api/v1/rastreo/" + token + "/tickets"} {
		status, _ = s.sh().callSeguro(http.MethodPost, ruta, "", cuerpo)
		s.Contains([]int{http.StatusNotFound, http.StatusMethodNotAllowed}, status, ruta)
	}
	status, _ = s.sh().call(http.MethodGet, "/api/v1/tickets", "", nil)
	s.Equal(http.StatusUnauthorized, status)
	status, _ = s.sh().call(http.MethodGet, "/api/v1/rastreo/"+token+"?mensaje=hola&categoria=otro", "", nil)
	s.Equal(http.StatusOK, status)
	s.Equal("0", s.cuantos(envio))
}

func (s *TicketSuite) TestQuienPuedeAbrirUnTicket() {
	maria, _ := s.ts.cs.confirmadoConPin()

	// The desk does not open tickets, and a stranger does not even see the shipment.
	for _, quien := range []string{envCarla, envAdmin} {
		status, body := s.ayuda(quien, maria, "otro", "Quiero abrir un ticket.")
		s.Equal(http.StatusForbidden, status, quien)
		s.Equal("PROHIBIDO", envCodigo(body))
	}
	for _, quien := range []string{envAna, envLuis, envJose, repPrueba1} {
		status, body := s.ayuda(quien, maria, "otro", "Quiero abrir un ticket.")
		s.Equal(http.StatusNotFound, status, quien)
		s.Equal("NO_ENCONTRADO", envCodigo(body))
	}
	// A courier that only holds an offer is not on the shipment yet.
	s.ts.cs.ofrecer(maria, envJose)
	status, _ := s.ayuda(envJose, maria, "otro", "Quiero abrir un ticket.")
	s.Equal(http.StatusNotFound, status)
	s.Equal("0", s.cuantos(maria))
	// Once he accepts, he does.
	status, _ = s.llamar(http.MethodPost, "/api/v1/repartidor/ofertas/"+maria+"/aceptar", envJose, map[string]any{})
	s.Require().Equal(http.StatusOK, status)
	status, body := s.ayuda(envJose, maria, "dano", "El destinatario no está en la dirección.")
	s.Equal(http.StatusCreated, status, body)
	s.Equal(map[string]any{"id": envJose, "nombre": "José"}, envDatos(body)["abierto_por"])

	// The business, its branch member and the creator of a business shipment.
	negocio := s.envioNegocio()
	status, body = s.ayuda(envLuis, negocio, "pago", "El cobro no coincide con lo cotizado.")
	s.Equal(http.StatusCreated, status, body)
	luisTicket := envDatos(body)["id"].(string)
	status, body = s.ayuda(envAna, negocio, "pago", "Yo también quiero preguntar.")
	s.Equal(http.StatusOK, status, body)
	s.Equal(luisTicket, envDatos(body)["id"])
	status, _ = s.ayuda(envMaria, negocio, "pago", "No es mi envío.")
	s.Equal(http.StatusNotFound, status)

	// Unknown, malformed and not-an-id shipments.
	for _, id := range []string{"00000000-0000-4000-8000-000000000000", "no-es-un-id"} {
		status, body = s.ayuda(envMaria, id, "otro", "Quiero abrir un ticket.")
		s.Contains([]int{http.StatusNotFound, http.StatusMethodNotAllowed}, status, id)
		_ = body
	}
	// A suspended account is blocked like everywhere else.
	s.T().Cleanup(func() { s.sh().exec(`UPDATE usuarios SET estado = 'activo' WHERE id = $1`, envMaria) })
	token := s.sh().tok(envMaria)
	s.sh().exec(`UPDATE usuarios SET estado = 'suspendido' WHERE id = $1`, envMaria)
	status, body = s.sh().call(http.MethodGet, "/api/v1/tickets", token, nil)
	s.Equal(http.StatusForbidden, status)
	s.Equal("PROHIBIDO", envCodigo(body))
}

func (s *TicketSuite) TestAyudaValidaLosCampos() {
	envio, _ := s.ts.cs.confirmadoConPin()
	campos := func(body map[string]any) []string {
		var out []string
		d := detalles(body)
		for _, c := range d["campos"].([]any) {
			out = append(out, c.(map[string]any)["campo"].(string))
		}
		return out
	}
	casos := []struct {
		categoria, mensaje string
		campos             []string
	}{
		{"", "Un mensaje largo.", []string{"categoria"}},
		{"urgente", "Un mensaje largo.", []string{"categoria"}},
		{"otro", "", []string{"mensaje"}},
		{"otro", "   ", []string{"mensaje"}},
		{"otro", "ab", []string{"mensaje"}},
		{"otro", strings.Repeat("a", 1001), []string{"mensaje"}},
		{"", "", []string{"categoria", "mensaje"}},
	}
	for _, c := range casos {
		status, body := s.ayuda(envMaria, envio, c.categoria, c.mensaje)
		s.Equal(http.StatusUnprocessableEntity, status, c)
		s.Equal("VALIDACION", envCodigo(body))
		s.Equal(c.campos, campos(body), c)
	}
	s.Equal("0", s.cuantos(envio))
	// Limits are inclusive: 3 and 1000 characters (not bytes).
	status, _ := s.ayuda(envMaria, envio, "otro", "áéí")
	s.Equal(http.StatusCreated, status)
	s.mover(s.sh().scalar(`SELECT id FROM tickets WHERE envio_id = $1`, envio), map[string]any{"estado": "resuelto"})
	status, _ = s.ayuda(envMaria, envio, "otro", strings.Repeat("ñ", 1000))
	s.Equal(http.StatusCreated, status)
	// A body that is not JSON.
	status, body := s.llamar(http.MethodPost, "/api/v1/envios/"+envio+"/ayuda", envMaria, "no es un objeto")
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Equal("VALIDACION", envCodigo(body))
}

// ---------------------------------------------------------------------------
// Lists and visibility

func (s *TicketSuite) TestListarYVisibilidadPorRol() {
	maria, _ := s.ts.cs.confirmadoConPin()
	negocio := s.envioNegocio()
	t1 := s.abrir(envMaria, maria)
	t2 := s.abrir(envLuis, negocio)

	lista := func(quien, query string) (int, map[string]any) {
		return s.llamar(http.MethodGet, "/api/v1/tickets"+query, quien, nil)
	}
	casos := map[string][]string{
		envMaria: {t1}, envAna: {t2}, envLuis: {t2}, envJose: {}, repPrueba1: {},
		envCarla: {t2, t1}, envAdmin: {t2, t1},
	}
	for quien, esperados := range casos {
		status, body := lista(quien, "")
		s.Require().Equal(http.StatusOK, status, quien)
		s.Equal(esperados, append([]string{}, ids(body)...), quien)
		if len(esperados) == 0 {
			s.Equal([]any{}, body["datos"], "una lista vacía es [] y no null")
		}
	}
	// The list carries the whole Ticket, messages included.
	_, body := lista(envMaria, "")
	s.Equal(s.ver(envMaria, t1), body["datos"].([]any)[0])
	s.Equal(map[string]any{"pagina": float64(1), "por_pagina": float64(20), "total": float64(1), "paginas": float64(1)}, body["meta"])

	// The courier sees the tickets of his shipment once he is on it.
	s.ts.cs.ofrecer(maria, envJose)
	_, body = lista(envJose, "")
	s.Empty(ids(body))
	status, _ := s.llamar(http.MethodPost, "/api/v1/repartidor/ofertas/"+maria+"/aceptar", envJose, map[string]any{})
	s.Require().Equal(http.StatusOK, status)
	_, body = lista(envJose, "")
	s.Equal([]string{t1}, ids(body))

	// Filters, order and pages (desk).
	s.mover(t1, map[string]any{"estado": "en_atencion"})
	_, body = lista(envCarla, "?estado=abierto")
	s.Equal([]string{t2}, ids(body))
	_, body = lista(envCarla, "?estado=en_atencion,resuelto")
	s.Equal([]string{t1}, ids(body))
	_, body = lista(envCarla, "?envio_id="+maria)
	s.Equal([]string{t1}, ids(body))
	_, body = lista(envMaria, "?envio_id="+negocio)
	s.Empty(ids(body))
	_, body = lista(envCarla, "?orden=creado_en&dir=asc")
	s.Equal([]string{t1, t2}, ids(body))
	_, body = lista(envCarla, "?por_pagina=1&pagina=2&orden=creado_en&dir=asc")
	s.Equal([]string{t2}, ids(body))
	s.Equal(map[string]any{"pagina": float64(2), "por_pagina": float64(1), "total": float64(2), "paginas": float64(2)}, body["meta"])
	for _, malo := range []string{"?estado=roto", "?pagina=0", "?por_pagina=101", "?orden=asunto", "?dir=arriba", "?envio_id=x"} {
		status, body := lista(envCarla, malo)
		s.Equal(http.StatusUnprocessableEntity, status, malo)
		s.Equal("VALIDACION", envCodigo(body))
	}

	// One by one: whoever does not take part gets a 404, like a missing ticket.
	for _, quien := range []string{envAna, envLuis, repPrueba1} {
		status, body := s.llamar(http.MethodGet, "/api/v1/tickets/"+t1, quien, nil)
		s.Equal(http.StatusNotFound, status, quien)
		s.Equal("NO_ENCONTRADO", envCodigo(body))
	}
	for _, id := range []string{"00000000-0000-4000-8000-000000000000", "no-es-un-id"} {
		status, _ := s.llamar(http.MethodGet, "/api/v1/tickets/"+id, envCarla, nil)
		s.Equal(http.StatusNotFound, status, id)
	}
	status, _ = s.llamar(http.MethodGet, "/api/v1/tickets/"+t1, "", nil)
	s.Equal(http.StatusUnauthorized, status)
	s.Equal(t1, s.ver(envJose, t1)["id"])
	s.Equal(t2, s.ver(envAna, t2)["id"])
}

// ---------------------------------------------------------------------------
// Messages and the rules the web assumes

func (s *TicketSuite) TestSoporteEscribeYElTicketPasaAEnAtencion() {
	envio, _ := s.ts.cs.confirmadoConPin()
	id := s.abrir(envMaria, envio)

	status, body := s.escribir(envCarla, id, "Ya lo estoy viendo.")
	s.Require().Equal(http.StatusCreated, status, body)
	m := envDatos(body)
	s.Equal("Ya lo estoy viendo.", m["cuerpo"])
	s.Equal(map[string]any{"id": envCarla, "nombre": "Carla", "rol": "soporte"}, m["autor"])
	s.NotEmpty(m["id"])
	s.NotEmpty(m["creado_en"])
	// The client reads the ticket again (rule 2): it already has the new state and message.
	t := s.ver(envMaria, id)
	s.Equal("en_atencion", t["estado"])
	s.Len(mensajes(t), 2)
	s.Equal(m, mensajes(t)[1])

	// Messages come in order. The opener writing on an en_atencion one changes no state.
	status, _ = s.escribir(envMaria, id, "Gracias, quedo atenta.")
	s.Equal(http.StatusCreated, status)
	status, _ = s.escribir(envAdmin, id, "Soy del equipo y también lo reviso.")
	s.Equal(http.StatusCreated, status)
	t = s.ver(envCarla, id)
	s.Equal("en_atencion", t["estado"])
	var cuerpos []string
	for _, item := range mensajes(t) {
		cuerpos = append(cuerpos, item.(map[string]any)["cuerpo"].(string))
	}
	s.Equal([]string{"Lleva un rato sin moverse en el mapa.", "Ya lo estoy viendo.", "Gracias, quedo atenta.", "Soy del equipo y también lo reviso."}, cuerpos)

	// AC-46: support resolves, the creator sees it.
	s.mover(id, map[string]any{"estado": "resuelto"})
	s.Equal("resuelto", s.ver(envMaria, id)["estado"])
	// Support writing on a resuelto one does not reopen it.
	status, _ = s.escribir(envCarla, id, "Cualquier cosa nos escribes.")
	s.Equal(http.StatusCreated, status)
	s.Equal("resuelto", s.estado(id))
}

func (s *TicketSuite) TestQuienLoAbrioReabreEscribiendo() {
	envio, _ := s.ts.cs.confirmadoConPin()
	id := s.abrir(envMaria, envio)
	s.mover(id, map[string]any{"estado": "en_atencion", "prioridad": "alta", "asignado_a": envCarla})
	s.mover(id, map[string]any{"estado": "resuelto"})

	// Rule 1: the opener writes on a resuelto ticket and it is abierto again.
	status, body := s.escribir(envMaria, id, "Sigue igual, no se movió.")
	s.Require().Equal(http.StatusCreated, status, body)
	t := s.ver(envMaria, id)
	s.Equal("abierto", t["estado"])
	s.Len(mensajes(t), 2)
	s.Equal("alta", t["prioridad"], "reabrir no toca la prioridad ni quien lo atendía")
	s.Equal(map[string]any{"id": envCarla, "nombre": "Carla"}, t["asignado_a"])
	// Support answering takes it to en_atencion again.
	s.escribir(envCarla, id, "Lo vuelvo a revisar.")
	s.Equal("en_atencion", s.estado(id))

	// And from cerrado.
	s.mover(id, map[string]any{"estado": "resuelto"})
	s.mover(id, map[string]any{"estado": "cerrado"})
	status, body = s.escribir(envMaria, id, "Hola, ¿lo pueden reabrir?")
	s.Require().Equal(http.StatusCreated, status, body)
	s.Equal("abierto", s.estado(id))

	// Someone who did not open it does not reopen it. On resuelto it is just a message...
	s.ts.cs.ofrecer(envio, envJose)
	status, _ = s.llamar(http.MethodPost, "/api/v1/repartidor/ofertas/"+envio+"/aceptar", envJose, map[string]any{})
	s.Require().Equal(http.StatusOK, status)
	s.mover(id, map[string]any{"estado": "resuelto"})
	status, _ = s.escribir(envJose, id, "Yo también lo noté.")
	s.Equal(http.StatusCreated, status)
	s.Equal("resuelto", s.estado(id))
	// ...and on cerrado nobody but the opener writes.
	s.mover(id, map[string]any{"estado": "cerrado"})
	for _, quien := range []string{envJose, envCarla, envAdmin} {
		status, body = s.escribir(quien, id, "¿Alguien me lee?")
		s.Equal(http.StatusConflict, status, quien)
		s.Equal("TRANSICION_INVALIDA", envCodigo(body))
		s.Equal(map[string]any{"desde": "cerrado"}, detalles(body))
	}
	s.Equal("cerrado", s.estado(id))
	s.Len(mensajes(s.ver(envMaria, id)), 5)
}

// Each message says the role of its author, so the web can tell who answered.
func (s *TicketSuite) TestElMensajeLlevaElRolDeSuAutor() {
	envio, _ := s.ts.cs.confirmadoConPin()
	id := s.abrir(envMaria, envio)
	s.escribir(envCarla, id, "Soy soporte.")
	s.escribir(envAdmin, id, "Soy admin.")
	s.mover(id, map[string]any{"estado": "resuelto"})
	s.ts.cs.ofrecer(envio, envJose)
	status, _ := s.llamar(http.MethodPost, "/api/v1/repartidor/ofertas/"+envio+"/aceptar", envJose, map[string]any{})
	s.Require().Equal(http.StatusOK, status)
	status, body := s.escribir(envJose, id, "Soy el repartidor.")
	s.Require().Equal(http.StatusCreated, status, body)
	s.Equal(map[string]any{"id": envJose, "nombre": "José", "rol": "repartidor"}, envDatos(body)["autor"])

	roles := map[string]string{}
	for _, m := range mensajes(s.ver(envMaria, id)) {
		a := m.(map[string]any)["autor"].(map[string]any)
		roles[a["id"].(string)] = a["rol"].(string)
		s.Len(a, 3, "id, nombre y rol")
	}
	s.Equal(map[string]string{envMaria: "persona", envCarla: "soporte", envAdmin: "admin", envJose: "repartidor"}, roles)
	// The list carries it too.
	s.Equal("persona", roles[envMaria])
	_, lista := s.llamar(http.MethodGet, "/api/v1/tickets?envio_id="+envio, envCarla, nil)
	primero := lista["datos"].([]any)[0].(map[string]any)
	s.Equal("persona", mensajes(primero)[0].(map[string]any)["autor"].(map[string]any)["rol"])
}

// Rule 4.
func (s *TicketSuite) TestReabrirEsConflictoSiElEnvioYaTieneOtroAbierto() {
	envio, _ := s.ts.cs.confirmadoConPin()
	viejo := s.abrir(envMaria, envio)
	s.mover(viejo, map[string]any{"estado": "resuelto"})
	nuevo := s.abrir(envMaria, envio)

	status, body := s.escribir(envMaria, viejo, "Quiero reabrir el primero.")
	s.Equal(http.StatusConflict, status, body)
	s.Equal("CONFLICTO", envCodigo(body))
	s.Equal(map[string]any{"ticket_id": nuevo}, detalles(body))
	// Nothing was stored.
	t := s.ver(envMaria, viejo)
	s.Equal("resuelto", t["estado"])
	s.Len(mensajes(t), 1)

	// Same while the new one is en_atencion; support may still write on the old one.
	s.mover(nuevo, map[string]any{"estado": "en_atencion"})
	status, body = s.escribir(envMaria, viejo, "Y ahora, ¿puedo?")
	s.Equal(http.StatusConflict, status, body)
	status, _ = s.escribir(envCarla, viejo, "Una nota interna sobre el primero.")
	s.Equal(http.StatusCreated, status)
	s.Equal("resuelto", s.estado(viejo))
	s.Equal("1", s.sh().scalar(`SELECT count(*)::text FROM tickets WHERE envio_id = $1 AND estado IN ('abierto', 'en_atencion')`, envio))

	// Once the other one is resuelto, the reopen goes through.
	s.mover(nuevo, map[string]any{"estado": "resuelto"})
	status, body = s.escribir(envMaria, viejo, "Ahora sí.")
	s.Require().Equal(http.StatusCreated, status, body)
	s.Equal("abierto", s.estado(viejo))
}

func (s *TicketSuite) TestEscribirReglasDeAcceso() {
	maria, _ := s.ts.cs.confirmadoConPin()
	id := s.abrir(envMaria, maria)
	for _, quien := range []string{envAna, envLuis, envJose, repPrueba1} {
		status, body := s.escribir(quien, id, "No debería poder escribir.")
		s.Equal(http.StatusNotFound, status, quien)
		s.Equal("NO_ENCONTRADO", envCodigo(body))
	}
	status, _ := s.escribir("", id, "Sin sesión.")
	s.Equal(http.StatusUnauthorized, status)
	for _, malo := range []string{"", "  ", "ab", strings.Repeat("x", 1001)} {
		status, body := s.escribir(envMaria, id, malo)
		s.Equal(http.StatusUnprocessableEntity, status, malo)
		s.Equal("VALIDACION", envCodigo(body))
	}
	status, body := s.llamar(http.MethodPost, "/api/v1/tickets/"+id+"/mensajes", envMaria, map[string]any{"mensaje": "campo equivocado"})
	s.Equal(http.StatusUnprocessableEntity, status, body)
	status, _ = s.escribir(envMaria, "00000000-0000-4000-8000-000000000000", "No existe este ticket.")
	s.Equal(http.StatusNotFound, status)
	s.Len(mensajes(s.ver(envMaria, id)), 1)
	// The business sees and writes on the ticket of its own shipment.
	negocio := s.envioNegocio()
	luis := s.abrir(envLuis, negocio)
	status, _ = s.escribir(envAna, luis, "Yo me encargo con soporte.")
	s.Equal(http.StatusCreated, status)
	s.Equal("abierto", s.estado(luis), "un participante que no es soporte no mueve el estado")
}

// ---------------------------------------------------------------------------
// PATCH

func (s *TicketSuite) TestPatchSoloSoporteYAdmin() {
	envio, _ := s.ts.cs.confirmadoConPin()
	id := s.abrir(envMaria, envio)
	for _, quien := range []string{envMaria, envAna, envLuis, envJose} {
		status, body := s.parchar(quien, id, map[string]any{"estado": "resuelto"})
		s.Equal(http.StatusForbidden, status, quien)
		s.Equal("PROHIBIDO", envCodigo(body))
	}
	status, _ := s.parchar("", id, map[string]any{"estado": "resuelto"})
	s.Equal(http.StatusUnauthorized, status)
	s.Equal("abierto", s.estado(id))
	for _, quien := range []string{envCarla, envAdmin} {
		status, body := s.parchar(quien, id, map[string]any{"prioridad": "alta"})
		s.Equal(http.StatusOK, status, body)
	}
	status, body := s.parchar(envCarla, "00000000-0000-4000-8000-000000000000", map[string]any{"prioridad": "alta"})
	s.Equal(http.StatusNotFound, status, body)
	status, _ = s.parchar(envCarla, "no-es-un-id", map[string]any{"prioridad": "alta"})
	s.Equal(http.StatusNotFound, status)
}

// Permission comes before validation: a caller who may not move tickets gets
// 403 whatever the body says, never 422. Soporte still gets the 422.
func (s *TicketSuite) TestPatchPermisoAntesQueValidacion() {
	envio, _ := s.ts.cs.confirmadoConPin()
	id := s.abrir(envMaria, envio)
	cuerpos := []map[string]any{
		{"campo_raro": "x"},
		{},
		{"estado": "no-existe"},
		{"estado": 12},
		{"asignado_a": "no-es-un-id"},
		{"prioridad": "urgente", "otro": true},
	}
	for _, quien := range []string{envMaria, envAna, envLuis, envJose} {
		for _, cuerpo := range cuerpos {
			status, body := s.parchar(quien, id, cuerpo)
			s.Equal(http.StatusForbidden, status, "%s %v", quien, cuerpo)
			s.Equal("PROHIBIDO", envCodigo(body), "%s %v", quien, cuerpo)
		}
	}
	for _, quien := range []string{envCarla, envAdmin} {
		status, body := s.parchar(quien, id, map[string]any{"campo_raro": "x"})
		s.Equal(http.StatusUnprocessableEntity, status, body)
		s.Equal("VALIDACION", envCodigo(body))
	}
	s.Equal("abierto", s.estado(id))
}

func (s *TicketSuite) TestPatchEstadosPrioridadYRespuesta() {
	envio, _ := s.ts.cs.confirmadoConPin()
	id := s.abrir(envMaria, envio)

	status, body := s.parchar(envCarla, id, map[string]any{"estado": "en_atencion", "prioridad": "alta"})
	s.Require().Equal(http.StatusOK, status, body)
	t := envDatos(body)
	s.Equal("en_atencion", t["estado"])
	s.Equal("alta", t["prioridad"])
	s.Len(mensajes(t), 1, "PATCH answers the whole ticket, messages included")
	s.Equal(s.ver(envMaria, id), t)
	antes := t["actualizado_en"]

	// Forward only: no way back, no skipping the close.
	casos := []struct{ desde, hacia string }{{"en_atencion", "abierto"}, {"en_atencion", "cerrado"}}
	for _, c := range casos {
		status, body = s.parchar(envCarla, id, map[string]any{"estado": c.hacia})
		s.Equal(http.StatusConflict, status, c)
		s.Equal("TRANSICION_INVALIDA", envCodigo(body))
		s.Equal(map[string]any{"desde": c.desde, "hacia": c.hacia}, detalles(body))
	}
	// The same state is not a change: 200, nothing moves.
	time.Sleep(5 * time.Millisecond)
	status, body = s.parchar(envCarla, id, map[string]any{"estado": "en_atencion", "prioridad": "alta"})
	s.Equal(http.StatusOK, status, body)
	s.Equal(antes, envDatos(body)["actualizado_en"])

	s.mover(id, map[string]any{"estado": "resuelto"})
	status, body = s.parchar(envCarla, id, map[string]any{"estado": "en_atencion"})
	s.Equal(http.StatusConflict, status, body)
	s.mover(id, map[string]any{"estado": "cerrado", "prioridad": "normal"})
	status, body = s.parchar(envCarla, id, map[string]any{"estado": "resuelto"})
	s.Equal(http.StatusConflict, status, body)
	s.Equal(map[string]any{"desde": "cerrado", "hacia": "resuelto"}, detalles(body))

	// abierto goes straight to resuelto, but not to cerrado.
	envio2 := s.otroEnvioDeMaria()
	t2 := s.abrir(envMaria, envio2)
	status, body = s.parchar(envAdmin, t2, map[string]any{"estado": "cerrado"})
	s.Equal(http.StatusConflict, status, body)
	status, body = s.parchar(envAdmin, t2, map[string]any{"estado": "resuelto"})
	s.Equal(http.StatusOK, status, body)

	// Validation.
	for _, malo := range []map[string]any{
		{}, {"estado": "terminado"}, {"estado": 3}, {"prioridad": "urgente"}, {"prioridad": nil},
		{"asignado_a": "no-es-un-id"}, {"asignado_a": 7}, {"asunto": "otro"}, {"mensajes": []any{}},
	} {
		status, body = s.parchar(envCarla, id, malo)
		s.Equal(http.StatusUnprocessableEntity, status, malo)
		s.Equal("VALIDACION", envCodigo(body), malo)
	}
}

func (s *TicketSuite) otroEnvioDeMaria() string {
	maria := s.sh().tok(envMaria)
	envio := s.sh().crear(maria, s.sh().quote(envMaria, nil, "sobre", false, "0.00"))
	status, body := s.sh().call(http.MethodPost, "/api/v1/envios/"+envio["id"].(string)+"/confirmar", maria, map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	return envio["id"].(string)
}

// Rule 3.
func (s *TicketSuite) TestSoporteSoloPuedeTomarUnTicketParaSi() {
	envio, _ := s.ts.cs.confirmadoConPin()
	id := s.abrir(envMaria, envio)

	// Taking it: the answer has the agent as asignado_a.
	status, body := s.parchar(envCarla, id, map[string]any{"asignado_a": envCarla})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(map[string]any{"id": envCarla, "nombre": "Carla"}, envDatos(body)["asignado_a"])
	s.Equal("abierto", envDatos(body)["estado"], "tomarlo no cambia el estado")
	s.Equal(map[string]any{"id": envCarla, "nombre": "Carla"}, s.ver(envMaria, id)["asignado_a"])
	// Upper case ids are the same user.
	status, _ = s.parchar(envCarla, id, map[string]any{"asignado_a": strings.ToUpper(envCarla)})
	s.Equal(http.StatusOK, status)

	// Not another person, not even the admin, not a made-up id, not the
	// opener, and the admin does not assign Carla either.
	for _, c := range []struct{ quien, a string }{
		{envCarla, envAdmin}, {envCarla, envMaria}, {envCarla, "00000000-0000-4000-8000-000000000000"},
		{envAdmin, envCarla}, {envAdmin, envMaria},
	} {
		status, body = s.parchar(c.quien, id, map[string]any{"asignado_a": c.a})
		s.Equal(http.StatusForbidden, status, c)
		s.Equal("PROHIBIDO", envCodigo(body), c)
	}
	// Nothing in the same request is applied when the assignment is refused.
	status, _ = s.parchar(envCarla, id, map[string]any{"prioridad": "alta", "asignado_a": envAdmin})
	s.Equal(http.StatusForbidden, status)
	s.Equal("normal", s.ver(envCarla, id)["prioridad"])
	s.Equal(envCarla, s.ver(envCarla, id)["asignado_a"].(map[string]any)["id"])

	// Taking over one that is someone else's is taking it for yourself: allowed.
	status, body = s.parchar(envAdmin, id, map[string]any{"asignado_a": envAdmin})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("Admin", envDatos(body)["asignado_a"].(map[string]any)["nombre"])
	// Releasing: the assignee or the admin; another agent no.
	status, _ = s.parchar(envCarla, id, map[string]any{"asignado_a": nil})
	s.Equal(http.StatusForbidden, status)
	status, body = s.parchar(envAdmin, id, map[string]any{"asignado_a": nil})
	s.Require().Equal(http.StatusOK, status, body)
	s.Nil(envDatos(body)["asignado_a"])
	status, body = s.parchar(envCarla, id, map[string]any{"asignado_a": envCarla})
	s.Require().Equal(http.StatusOK, status, body)
	status, body = s.parchar(envCarla, id, map[string]any{"asignado_a": nil})
	s.Require().Equal(http.StatusOK, status, body)
	s.Nil(s.ver(envMaria, id)["asignado_a"])
	// Releasing what nobody holds is a no-op.
	status, _ = s.parchar(envCarla, id, map[string]any{"asignado_a": nil})
	s.Equal(http.StatusOK, status)
}

// ---------------------------------------------------------------------------
// Live events

func (s *TicketSuite) TestEventosEnSoporteYEnElTicket() {
	s.ts.servidor()
	envio, _ := s.ts.cs.confirmadoConPin()
	token := s.ts.token(envio)

	carla := s.ts.comoUsuario(envCarla)
	carla.suscribirOk("soporte")
	maria := s.ts.comoUsuario(envMaria)
	maria.suscribirOk("envio." + envio)
	maria.esperar("envio.estado", "envio."+envio)
	publico := s.ts.comoPublico(token)
	publico.esperar("envio.estado", "rastreo."+token)

	// ticket.creado reaches the desk and the shipment; the private timeline row
	// reaches the shipment and the desk, the public link hears nothing.
	id := s.abrir(envMaria, envio)
	creado := carla.esperar("ticket.creado", "soporte")
	s.Equal(id, creado.datos()["id"])
	s.Equal("abierto", creado.datos()["estado"])
	s.Equal("donde_esta", creado.datos()["categoria"])
	s.Equal(envio, creado.datos()["envio_id"])
	s.Len(creado.datos()["mensajes"], 1)
	s.Equal(creado.datos(), maria.esperar("ticket.creado", "envio."+envio).datos())
	linea := maria.esperarDonde("envio.timeline", "envio."+envio, "tipo", "ticket_abierto")
	s.Equal(false, linea.datos()["publico"])
	carla.esperarDonde("envio.timeline", "soporte", "tipo", "ticket_abierto")
	publico.nada("envio.timeline", "")
	publico.nada("envio.estado", "")
	publico.nada("ticket.creado", "")
	// A second request answers the same ticket and emits nothing.
	status, _ := s.ayuda(envMaria, envio, "otro", "Otra vez, por favor.")
	s.Equal(http.StatusOK, status)
	carla.nada("ticket.creado", "")

	// Who may follow ticket.{id}.
	canal := "ticket." + id
	maria.suscribirOk(canal)
	carla.suscribirOk(canal)
	s.ts.comoUsuario(envAdmin).suscribirOk(canal)
	for _, quien := range []string{envAna, envLuis, envJose, repPrueba1} {
		s.ts.comoUsuario(quien).rechazada(canal)
	}
	publico.rechazada(canal)
	maria.rechazada("ticket.00000000-0000-4000-8000-000000000000")

	// Soporte writes: the message to ticket and soporte, then the new state.
	status, body := s.escribir(envCarla, id, "Ya lo estoy viendo.")
	s.Require().Equal(http.StatusCreated, status, body)
	msg := envDatos(body)
	for _, quien := range []*wsCli{maria, carla} {
		f := quien.esperar("ticket.mensaje", canal)
		s.Equal(id, f.datos()["ticket_id"])
		s.Equal(msg["id"], f.datos()["id"])
		s.Equal("Ya lo estoy viendo.", f.datos()["cuerpo"])
		s.Equal(map[string]any{"id": envCarla, "nombre": "Carla", "rol": "soporte"}, f.datos()["autor"])
		e := quien.esperar("ticket.estado", canal)
		s.Equal("en_atencion", e.datos()["estado"])
	}
	f := carla.esperar("ticket.mensaje", "soporte")
	s.Equal(id, f.datos()["ticket_id"])
	s.Equal("en_atencion", carla.esperar("ticket.estado", "soporte").datos()["estado"])

	// The opener writes: a message, no state frame.
	status, _ = s.escribir(envMaria, id, "Gracias, quedo atenta.")
	s.Require().Equal(http.StatusCreated, status)
	maria.esperar("ticket.mensaje", canal)
	carla.esperar("ticket.mensaje", "soporte")
	maria.nada("ticket.estado", "")

	// PATCH: ticket.estado carries the whole Ticket; a no-op sends nothing.
	s.mover(id, map[string]any{"prioridad": "alta", "estado": "resuelto"})
	e := maria.esperar("ticket.estado", canal)
	s.Equal("resuelto", e.datos()["estado"])
	s.Equal("alta", e.datos()["prioridad"])
	s.Len(e.datos()["mensajes"], 3)
	carla.esperar("ticket.estado", "soporte")
	s.mover(id, map[string]any{"estado": "resuelto"})
	maria.nada("ticket.estado", "")

	// The opener reopens by writing: message and state.
	status, _ = s.escribir(envMaria, id, "Sigue igual.")
	s.Require().Equal(http.StatusCreated, status)
	maria.esperar("ticket.mensaje", canal)
	s.Equal("abierto", maria.esperar("ticket.estado", canal).datos()["estado"])
	// A refused write sends nothing.
	s.mover(id, map[string]any{"estado": "resuelto"})
	maria.esperar("ticket.estado", canal)
	_ = s.abrir(envMaria, envio)
	status, _ = s.escribir(envMaria, id, "Quiero reabrir el primero.")
	s.Equal(http.StatusConflict, status)
	maria.nada("ticket.mensaje", canal)
}

func (s *TicketSuite) TestElCanalDelTicketLoSiguenLosParticipantes() {
	s.ts.servidor()
	negocio := s.envioNegocio()
	id := s.abrir(envLuis, negocio)
	canal := "ticket." + id
	// The branch member who opened it, the owner of the business and the desk.
	for _, quien := range []string{envLuis, envAna, envCarla, envAdmin} {
		s.ts.comoUsuario(quien).suscribirOk(canal)
	}
	for _, quien := range []string{envMaria, envJose, repPrueba1} {
		s.ts.comoUsuario(quien).rechazada(canal)
	}
	// The ticket of another shipment is not theirs.
	maria, _ := s.ts.cs.confirmadoConPin()
	otro := s.abrir(envMaria, maria)
	s.ts.comoUsuario(envLuis).rechazada("ticket." + otro)
	s.ts.comoUsuario(envAna).rechazada("ticket." + otro)
	s.ts.comoUsuario(envMaria).suscribirOk("ticket." + otro)
}
