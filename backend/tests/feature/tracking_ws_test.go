package feature

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/services/assignment"
	"github.com/GusEh06/yvo/backend/app/services/auth"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
	"github.com/GusEh06/yvo/backend/app/services/tracking"
)

const espera = 3 * time.Second

type wsFrame map[string]any

func (f wsFrame) tipo() string { s, _ := f["tipo"].(string); return s }
func (f wsFrame) canal() string {
	s, _ := f["canal"].(string)
	return s
}
func (f wsFrame) datos() map[string]any { d, _ := f["datos"].(map[string]any); return d }

// wsCli is a test client: a reader goroutine keeps every frame, so a test
// can look for one without losing the others.
type wsCli struct {
	s      *TrackingSuite
	conn   *websocket.Conn
	frames chan wsFrame
	fin    chan error
	pend   []wsFrame
	mu     sync.Mutex
	crudos []string
}

func (s *TrackingSuite) servidor() *httptest.Server {
	srv := httptest.NewServer(http.HandlerFunc(facades.Route().ServeHTTP))
	s.T().Cleanup(srv.Close)
	s.srv = srv
	return srv
}

func (s *TrackingSuite) wsURL(query string) string {
	return "ws" + strings.TrimPrefix(s.srv.URL, "http") + "/api/v1/ws?" + query
}

// intentar dials and returns the HTTP status and body when the upgrade is
// refused.
func (s *TrackingSuite) intentar(query string) (*wsCli, int, map[string]any) {
	conn, resp, err := websocket.DefaultDialer.Dial(s.wsURL(query), nil)
	if err != nil {
		s.Require().NotNil(resp, err)
		defer func() { _ = resp.Body.Close() }()
		raw, _ := io.ReadAll(resp.Body)
		out := map[string]any{}
		_ = json.Unmarshal(raw, &out)
		return nil, resp.StatusCode, out
	}
	c := &wsCli{s: s, conn: conn, frames: make(chan wsFrame, 2048), fin: make(chan error, 1)}
	go c.leer()
	s.T().Cleanup(func() { _ = conn.Close() })
	return c, http.StatusSwitchingProtocols, nil
}

func (s *TrackingSuite) conectar(query string) *wsCli {
	c, status, body := s.intentar(query)
	s.Require().NotNil(c, "status %d %v", status, body)
	first := c.siguiente()
	s.Require().Equal("conexion.lista", first.tipo(), first)
	s.Nil(first["canal"])
	s.Equal(map[string]any{"servicio": "yvo-api"}, first.datos())
	return c
}

func (s *TrackingSuite) comoUsuario(id string) *wsCli {
	return s.conectar("access_token=" + s.cs.sh.tok(id))
}
func (s *TrackingSuite) comoPublico(token string) *wsCli {
	return s.conectar("token_rastreo=" + token)
}

func (c *wsCli) leer() {
	for {
		_, raw, err := c.conn.ReadMessage()
		if err != nil {
			c.fin <- err
			close(c.frames)
			return
		}
		c.mu.Lock()
		c.crudos = append(c.crudos, string(raw))
		c.mu.Unlock()
		var f wsFrame
		if err := json.Unmarshal(raw, &f); err == nil {
			c.frames <- f
		}
	}
}

func (c *wsCli) texto() string {
	c.mu.Lock()
	defer c.mu.Unlock()
	return strings.Join(c.crudos, "\n")
}

func (c *wsCli) enviar(m map[string]any) { c.s.Require().NoError(c.conn.WriteJSON(m)) }

func (c *wsCli) suscribir(canal string) {
	c.enviar(map[string]any{"accion": "suscribir", "canal": canal})
}

// siguiente is the next frame in arrival order.
func (c *wsCli) siguiente() wsFrame {
	if len(c.pend) > 0 {
		f := c.pend[0]
		c.pend = c.pend[1:]
		return f
	}
	select {
	case f, ok := <-c.frames:
		c.s.Require().True(ok, "el socket se cerró")
		return f
	case <-time.After(espera):
		c.s.FailNow("no llegó ningún frame")
		return nil
	}
}

// buscar returns the first frame of that type and channel (empty canal
// matches any), keeping the others for later.
func (c *wsCli) buscar(tipo, canal string, plazo time.Duration) (wsFrame, bool) {
	coincide := func(f wsFrame) bool { return f.tipo() == tipo && (canal == "" || f.canal() == canal) }
	for i, f := range c.pend {
		if coincide(f) {
			c.pend = append(c.pend[:i:i], c.pend[i+1:]...)
			return f, true
		}
	}
	limite := time.After(plazo)
	for {
		select {
		case f, ok := <-c.frames:
			if !ok {
				return nil, false
			}
			if coincide(f) {
				return f, true
			}
			c.pend = append(c.pend, f)
		case <-limite:
			return nil, false
		}
	}
}

func (c *wsCli) esperar(tipo, canal string) wsFrame {
	f, ok := c.buscar(tipo, canal, espera)
	c.s.Require().True(ok, "no llegó %s en %q", tipo, canal)
	return f
}

// esperarDonde waits for a frame of that type whose datos[campo] is valor.
func (c *wsCli) esperarDonde(tipo, canal, campo string, valor any) wsFrame {
	limite := time.Now().Add(espera)
	for time.Now().Before(limite) {
		f, ok := c.buscar(tipo, canal, time.Until(limite))
		if !ok {
			break
		}
		if f.datos()[campo] == valor {
			return f
		}
	}
	c.s.FailNow("no llegó", "%s con %s=%v", tipo, campo, valor)
	return nil
}

func (c *wsCli) nada(tipo, canal string) {
	f, ok := c.buscar(tipo, canal, 300*time.Millisecond)
	c.s.Require().False(ok, "llegó %s en %q: %v", tipo, canal, f)
}

// cierre waits for the server to close the socket and returns the close code.
func (c *wsCli) cierre(plazo time.Duration) int {
	select {
	case err := <-c.fin:
		if ce, ok := err.(*websocket.CloseError); ok {
			return ce.Code
		}
		return -1
	case <-time.After(plazo):
		c.s.FailNow("el servidor no cerró el socket")
		return 0
	}
}

func (c *wsCli) suscribirOk(canal string) {
	c.suscribir(canal)
	f := c.esperar("suscripcion.ok", canal)
	c.s.Equal(map[string]any{"canal": canal}, f.datos())
}

func (c *wsCli) rechazada(canal string) wsFrame {
	c.suscribir(canal)
	f := c.esperar("suscripcion.rechazada", canal)
	c.s.Equal(map[string]any{"canal": canal, "codigo": "PROHIBIDO", "mensaje": "No puedes escuchar ese canal."}, f.datos())
	return f
}

// ---------------------------------------------------------------------------
// Handshake

func (s *TrackingSuite) TestWSHandshakeYCredenciales() {
	s.servidor()
	id, _ := s.cs.confirmadoConPin()
	token := s.token(id)

	_, status, body := s.intentar("")
	s.Equal(http.StatusUnauthorized, status)
	s.Equal("NO_AUTENTICADO", envCodigo(body))

	_, status, body = s.intentar("access_token=basura")
	s.Equal(http.StatusUnauthorized, status)
	s.Equal("TOKEN_INVALIDO", envCodigo(body))

	expirado, err := auth.SignAccess(s.cs.sh.user(envMaria), nil, time.Now().Add(-time.Minute))
	s.Require().NoError(err)
	_, status, body = s.intentar("access_token=" + expirado)
	s.Equal(http.StatusUnauthorized, status)
	s.Equal("TOKEN_VENCIDO", envCodigo(body))

	_, status, body = s.intentar("access_token=" + s.cs.sh.tok(envMaria) + "&token_rastreo=" + token)
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Equal("VALIDACION", envCodigo(body))

	for _, malo := range []string{"trk_AAAAAAAAAAAAAAAAAAAAAA", "trk_corto", id} {
		_, status, body = s.intentar("token_rastreo=" + malo)
		s.Equal(http.StatusNotFound, status, malo)
		s.Equal("NO_ENCONTRADO", envCodigo(body), malo)
	}

	// The token of an access token is not a tracking token and the other way round.
	_, status, _ = s.intentar("access_token=" + token)
	s.Equal(http.StatusUnauthorized, status)
	_, status, _ = s.intentar("token_rastreo=" + s.cs.sh.tok(envMaria))
	s.Equal(http.StatusNotFound, status)

	// These accounts persist across tests: put them back.
	s.T().Cleanup(func() {
		s.cs.sh.exec(`UPDATE usuarios SET estado = 'activo' WHERE id IN ($1, $2)`, envAna, repPrueba1)
	})
	s.cs.sh.exec(`UPDATE usuarios SET estado = 'suspendido' WHERE id = $1`, envAna)
	_, status, body = s.intentar("access_token=" + s.cs.sh.tok(envAna))
	s.Equal(http.StatusForbidden, status)
	s.Equal("PROHIBIDO", envCodigo(body))
	s.cs.sh.exec(`UPDATE usuarios SET estado = 'pendiente' WHERE id = $1`, repPrueba1)
	_, status, body = s.intentar("access_token=" + s.cs.sh.tok(repPrueba1))
	s.Equal(http.StatusForbidden, status)
	s.Equal("CUENTA_PENDIENTE", envCodigo(body))

	// Valid credentials without the upgrade headers.
	status, body = s.cs.sh.call(http.MethodGet, "/api/v1/ws?access_token="+s.cs.sh.tok(envMaria), "", nil)
	s.Equal(http.StatusUpgradeRequired, status)
	s.NotEmpty(body["error"])
	// The socket only lives at /api/v1/ws.
	for _, ruta := range []string{"/ws", "/api/ws"} {
		resp, err := http.Get(s.srv.URL + ruta + "?access_token=" + s.cs.sh.tok(envMaria))
		s.Require().NoError(err)
		_ = resp.Body.Close()
		s.Equal(http.StatusNotFound, resp.StatusCode, ruta)
	}

	// And the happy paths: conexion.lista with a null channel.
	s.comoUsuario(envMaria)
	s.comoPublico(token)
}

// ---------------------------------------------------------------------------
// Auth and subscription rules

// AC-40: the public socket is subscribed to its own channel only.
func (s *TrackingSuite) TestWSSocketPublicoSoloSuCanal() {
	s.servidor()
	id, _ := s.cs.enCamino()
	s.punto(id, 8.9748, -79.5382, time.Now().Add(-time.Minute))
	token := s.token(id)
	otro := s.token(s.otroConfirmado())

	c := s.comoPublico(token)
	canal := "rastreo." + token
	s.Equal(map[string]any{"canal": canal}, c.siguiente().datos())
	estado := c.siguiente()
	s.Equal("envio.estado", estado.tipo())
	s.Equal(canal, estado.canal())
	s.Equal("en_camino", estado.datos()["estado"])
	s.Equal("José va en camino a Casco Antiguo.", estado.datos()["estado_texto"])
	ub := c.siguiente()
	s.Equal("envio.ubicacion", ub.tipo())
	s.InDelta(8.9748, ub.datos()["lat"], 1e-9)
	s.NotContains(ub.datos(), "precision_m")

	for _, ajeno := range []string{
		"envio." + id, "rastreo." + otro, "soporte", "usuario." + envMaria, "repartidor." + envJose,
		"negocio." + envNegocio, "sucursal." + envObarrio, "ticket." + envMaria,
	} {
		c.rechazada(ajeno)
	}
	c.rechazada("no-es-un-canal")
	c.rechazada("")
	c.rechazada("envio.")
	c.rechazada("rastreo.")
	c.rechazada("rastreo.trk_AAAAAAAAAAAAAAAAAAAAAA")
	// Its own channel again is fine, and gives the snapshot again.
	c.suscribirOk(canal)
	c.esperar("envio.estado", canal)
}

// Subscription rules per role (specs/api.md, Canales).
func (s *TrackingSuite) TestWSReglasDeSuscripcion() {
	s.servidor()
	id, _ := s.cs.confirmadoConPin()
	token := s.token(id)

	// A shipment of the business, on the Obarrio branch.
	ana := s.cs.sh.tok(envAna)
	envioNegocio := s.cs.sh.crear(ana, s.cs.sh.quote(envAna, strPtr(envObarrio), "sobre", false, "0.00"))["id"].(string)
	status, body := s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+envioNegocio+"/confirmar", ana, map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)

	maria := s.comoUsuario(envMaria)
	maria.suscribirOk("envio." + id)
	maria.suscribirOk("rastreo." + token)
	maria.suscribirOk("usuario." + envMaria)
	for _, no := range []string{
		"envio." + envioNegocio, "usuario." + envAna, "soporte", "repartidor." + envJose,
		"negocio." + envNegocio, "sucursal." + envObarrio, "ticket." + id,
	} {
		maria.rechazada(no)
	}
	// Ids are matched exactly: a made-up uuid and upper case are no channel.
	maria.rechazada("envio.00000000-0000-4000-8000-000000000000")
	maria.rechazada("envio.not-a-uuid")
	maria.rechazada("ENVIO." + id)
	maria.rechazada("envio." + id + " ")
	maria.rechazada("envio." + id + ".extra")

	// José sees an offer only once it exists; the courier channel is his own.
	jose := s.comoUsuario(envJose)
	jose.rechazada("envio." + id)
	jose.suscribirOk("repartidor." + envJose)
	jose.rechazada("repartidor." + repPedro)
	jose.rechazada("soporte")
	s.cs.ofrecer(id, envJose)
	jose.suscribirOk("envio." + id)
	jose.rechazada("envio." + envioNegocio)

	// Support and admin.
	for _, quien := range []string{envCarla, envAdmin} {
		mesa := s.comoUsuario(quien)
		mesa.suscribirOk("soporte")
		mesa.suscribirOk("envio." + id)
		mesa.suscribirOk("envio." + envioNegocio)
		mesa.suscribirOk("negocio." + envNegocio)
		mesa.suscribirOk("sucursal." + envObarrio)
		mesa.suscribirOk("sucursal." + envSanFran)
		mesa.suscribirOk("ticket." + id)
		mesa.suscribirOk("rastreo." + token)
		mesa.suscribirOk("usuario." + quien)
		mesa.rechazada("usuario." + envMaria)
		mesa.rechazada("repartidor." + envJose)
	}

	// A branch member: its branch, not the other, and the shipment of its branch.
	luis := s.comoUsuario(envLuis)
	luis.suscribirOk("sucursal." + envObarrio)
	luis.suscribirOk("envio." + envioNegocio)
	luis.rechazada("sucursal." + envSanFran)
	luis.rechazada("negocio." + envNegocio)
	luis.rechazada("soporte")
	luis.rechazada("envio." + id)

	// The owner: the business and its branches.
	dueno := s.comoUsuario(envAna)
	dueno.suscribirOk("negocio." + envNegocio)
	dueno.suscribirOk("sucursal." + envObarrio)
	dueno.suscribirOk("sucursal." + envSanFran)
	dueno.suscribirOk("envio." + envioNegocio)
	dueno.rechazada("negocio.b2999999-0000-4000-8000-000000000999")
	dueno.rechazada("soporte")
	dueno.rechazada("envio." + id)

	// A courier is not the desk, and a person is not a business.
	maria.rechazada("negocio." + envNegocio)
}

func (s *TrackingSuite) TestWSDesuscribirYLimiteDeCanales() {
	s.servidor()
	id, _ := s.cs.confirmadoConPin()
	maria := s.comoUsuario(envMaria)
	maria.suscribirOk("envio." + id)
	maria.esperar("envio.estado", "envio."+id)
	maria.enviar(map[string]any{"accion": "desuscribir", "canal": "envio." + id})
	// A malformed message and an unknown action are ignored; the socket lives.
	maria.enviar(map[string]any{"accion": "bailar"})
	s.Require().NoError(maria.conn.WriteMessage(websocket.TextMessage, []byte("no es json")))
	maria.enviar(map[string]any{"accion": "ping"})
	maria.esperar("pong", "")

	status, body := s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/cancelar", s.cs.sh.tok(envMaria), map[string]any{"motivo": "ya no"})
	s.Require().Equal(http.StatusOK, status, body)
	maria.nada("envio.estado", "")
	maria.nada("envio.timeline", "")

	// 100 channels at most per socket. The desk may hear any ticket.
	mesa := s.comoUsuario(envCarla)
	for i := 0; i < 100; i++ {
		mesa.suscribirOk("ticket.d0000000-0000-4000-8000-" + pad12(i))
	}
	mesa.suscribir("ticket.d0000000-0000-4000-8000-" + pad12(1000))
	f := mesa.esperar("suscripcion.rechazada", "")
	s.Equal("DEMASIADAS_SOLICITUDES", f.datos()["codigo"])
	// An existing one may be asked again.
	mesa.suscribirOk("ticket.d0000000-0000-4000-8000-" + pad12(3))
}

func pad12(n int) string {
	s := strings.Repeat("0", 12) + strconv.Itoa(n)
	return s[len(s)-12:]
}

// ---------------------------------------------------------------------------
// Broadcast

// Whole life of a shipment: every frame each audience may hear, and nothing
// more on the public channel.
func (s *TrackingSuite) TestWSCicloCompletoYSinFugasPublicas() {
	s.servidor()
	id, pin := s.cs.confirmadoConPin()
	token := s.token(id)
	monto := s.cs.sh.scalar(`SELECT monto_total::text FROM envios WHERE id = $1`, id)

	publico := s.comoPublico(token)
	canalR := "rastreo." + token
	publico.esperar("envio.estado", canalR) // snapshot: confirmado
	maria := s.comoUsuario(envMaria)
	maria.suscribirOk("envio." + id)
	maria.esperar("envio.estado", "envio."+id)
	carla := s.comoUsuario(envCarla)
	carla.suscribirOk("soporte")
	jose := s.comoUsuario(envJose)
	jose.suscribirOk("repartidor." + envJose)

	// Offer.
	s.cs.ofrecer(id, envJose)
	oferta := jose.esperar("repartidor.oferta", "repartidor."+envJose)
	s.Equal(id, oferta.datos()["envio_id"])
	s.Equal(id, oferta.datos()["id"])
	s.NotEmpty(oferta.datos()["codigo"])
	s.NotEmpty(oferta.datos()["expira_en"])
	asig := jose.esperar("envio.asignacion", "repartidor."+envJose)
	s.Equal(map[string]any{"envio_id": id, "modo": "manual", "estado": "ofrecida", "repartidor_id": envJose, "expira_en": oferta.datos()["expira_en"]}, asig.datos())
	s.Equal("asignado", maria.esperar("envio.estado", "envio."+id).datos()["estado"])
	tl := maria.esperar("envio.timeline", "envio."+id)
	s.Equal("asignado", tl.datos()["tipo"])
	s.Equal("asignado", carla.esperar("envio.estado", "soporte").datos()["estado"])
	carla.esperar("envio.asignacion", "soporte")
	maria.esperar("envio.asignacion", "envio."+id)
	pEstado := publico.esperar("envio.estado", canalR)
	s.Equal("asignado", pEstado.datos()["estado"])
	s.Equal("buscando", pEstado.datos()["fase_mapa"])
	s.Equal("Le ofrecimos el envío a José.", pEstado.datos()["estado_texto"])
	pTl := publico.esperar("envio.timeline", canalR)
	s.Equal(map[string]any{"modo": "manual"}, pTl.datos()["metadatos"])
	publico.nada("envio.asignacion", "")
	publico.nada("repartidor.oferta", "")

	// Accept, pick up, first point, regenerate the PIN, deliver.
	status, body := s.cs.sh.call(http.MethodPost, "/api/v1/repartidor/ofertas/"+id+"/aceptar", s.cs.sh.tok(envJose), map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("aceptado", maria.esperar("envio.estado", "envio."+id).datos()["estado"])
	acept := publico.esperar("envio.estado", canalR)
	s.Equal(map[string]any{"nombre": "José", "vehiculo": "moto"}, acept.datos()["repartidor"])
	s.Equal("va_al_origen", acept.datos()["fase_mapa"])
	jose.esperar("envio.asignacion", "repartidor."+envJose) // aceptada

	status, body = s.cs.multipart("/api/v1/envios/"+id+"/recogida", s.cs.sh.tok(envJose), map[string]string{"lat": "8.9824", "lng": "-79.5196"}, "recogida.png", pngFoto)
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("recogido", publico.esperar("envio.estado", canalR).datos()["estado"])

	s.punto(id, 8.9748, -79.5382, time.Now().Add(-time.Minute))
	s.Equal("en_camino", publico.esperar("envio.estado", canalR).datos()["estado"])
	publico.esperarDonde("envio.timeline", canalR, "tipo", "en_camino")
	pu := publico.esperar("envio.ubicacion", canalR)
	s.ElementsMatch([]string{"lat", "lng", "rumbo", "heading", "velocidad_kmh", "distancia_restante_m", "eta_segundos", "registrado_en"}, keys(pu.datos()))

	status, body = s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/pin/regenerar", s.cs.sh.tok(envCarla), nil)
	s.Require().Equal(http.StatusOK, status, body)
	nuevoPin := envDatos(body)["pin"].(string)
	priv := maria.esperarDonde("envio.timeline", "envio."+id, "tipo", "pin_regenerado")
	s.Equal(false, priv.datos()["publico"])
	s.Equal(map[string]any{}, priv.datos()["metadatos"])

	status, body = s.cs.entregar(id, nuevoPin)
	s.Require().Equal(http.StatusOK, status, body)
	f := publico.esperarDonde("envio.estado", canalR, "estado", "entregado")
	s.Equal("Entregado.", f.datos()["estado_texto"])
	publico.esperarDonde("envio.timeline", canalR, "tipo", "entregado")

	// What the public socket heard, as one text: no secret in any frame.
	todo := strings.ToLower(publico.texto())
	todo = strings.ReplaceAll(todo, strings.ToLower(token), "")
	todo = strings.ReplaceAll(todo, strings.ToLower(s.cs.sh.scalar(`SELECT codigo FROM envios WHERE id = $1`, id)), "")
	for _, secreto := range []string{
		`"` + pin + `"`, `"` + nuevoPin + `"`, `"` + monto + `"`, "tornillos", "valor_declarado", "monto_total", "moneda", "pin_", "+5076", "telefono",
		"destinatario", "calle 50", "plaza de la independencia", "referencia", "contacto", "h3", "foto",
		strings.ToLower(envJose), strings.ToLower(envMaria), "usuario_id", "repartidor_id", "enlace", "token_rastreo",
		"precision", "pin_regenerado", "envio_id", "expira_en", "asignacion", "oferta",
	} {
		s.NotContains(todo, secreto, secreto)
	}
	for _, raw := range publico.crudosComoFrames() {
		s.Contains([]string{"conexion.lista", "suscripcion.ok", "envio.estado", "envio.timeline", "envio.ubicacion"}, raw.tipo())
		if raw.tipo() != "conexion.lista" {
			s.Equal(canalR, raw.canal())
		}
	}
}

func (c *wsCli) crudosComoFrames() []wsFrame {
	c.mu.Lock()
	defer c.mu.Unlock()
	out := []wsFrame{}
	for _, raw := range c.crudos {
		var f wsFrame
		if json.Unmarshal([]byte(raw), &f) == nil {
			out = append(out, f)
		}
	}
	return out
}

// AC-41 and the 1 s criterion of the issue: a stored point reaches the
// shipment channel, the public channel and the courier channel, with the
// same lat and lng. AC-42: a point that is not stored sends nothing.
func (s *TrackingSuite) TestWSUbicacionLlegaAlCanalDelEnvioYDeRastreo() {
	s.servidor()
	id, _ := s.cs.enCamino()
	token := s.token(id)
	canalE, canalR, canalJ := "envio."+id, "rastreo."+token, "repartidor."+envJose

	publico := s.comoPublico(token)
	maria := s.comoUsuario(envMaria)
	maria.suscribirOk(canalE)
	jose := s.comoUsuario(envJose)
	jose.suscribirOk(canalJ)
	carla := s.comoUsuario(envCarla)
	carla.suscribirOk("soporte")
	publico.esperar("envio.estado", canalR)
	maria.esperar("envio.estado", canalE)

	inicio := time.Now()
	at := time.Now().Add(-30 * time.Second)
	s.punto(id, 8.9748, -79.5382, at)
	pub := publico.esperar("envio.ubicacion", canalR)
	s.Less(time.Since(inicio), time.Second)
	s.InDelta(8.9748, pub.datos()["lat"], 1e-9)
	s.InDelta(-79.5382, pub.datos()["lng"], 1e-9)
	s.Equal(tariff.FormatTime(at), pub.datos()["registrado_en"])
	s.Equal(tariff.FormatTime(at), pub["ocurrido_en"])
	s.NotContains(pub.datos(), "precision_m")

	priv := maria.esperar("envio.ubicacion", canalE)
	s.Less(time.Since(inicio), time.Second)
	s.InDelta(8.9748, priv.datos()["lat"], 1e-9)
	s.InDelta(-79.5382, priv.datos()["lng"], 1e-9)
	s.Equal(5.0, priv.datos()["precision_m"])
	s.Equal(id, priv.datos()["envio_id"])
	rep := jose.esperar("envio.ubicacion", canalJ)
	s.Equal(id, rep.datos()["envio_id"])
	// The desk channel is not a location channel.
	carla.nada("envio.ubicacion", "")

	// A point under 4 s after the last one is not stored and sends nothing.
	status, body := s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", s.cs.sh.tok(envJose), map[string]any{
		"lat": 8.97, "lng": -79.53, "registrado_en": at.Add(2 * time.Second).Format(time.RFC3339),
	})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(false, envDatos(body)["guardada"])
	publico.nada("envio.ubicacion", "")
	maria.nada("envio.ubicacion", "")

	// The next one does.
	s.punto(id, 8.9700, -79.5300, at.Add(10*time.Second))
	s.InDelta(8.97, publico.esperar("envio.ubicacion", canalR).datos()["lat"], 1e-9)
}

// Close to the destination the phase becomes "cerca" and envio.estado says so
// once, without a new timeline row.
func (s *TrackingSuite) TestWSFaseCerca() {
	s.servidor()
	id, _ := s.cs.enCamino()
	token := s.token(id)
	publico := s.comoPublico(token)
	maria := s.comoUsuario(envMaria)
	maria.suscribirOk("envio." + id)
	publico.esperar("envio.estado", "rastreo."+token)
	maria.esperar("envio.estado", "envio."+id)

	at := time.Now().Add(-time.Minute)
	s.punto(id, 8.9748, -79.5382, at)
	publico.esperar("envio.ubicacion", "")
	publico.nada("envio.estado", "")
	// 50 m from the destination door.
	s.punto(id, 8.95255, -79.5347, at.Add(10*time.Second))
	f := publico.esperar("envio.estado", "rastreo."+token)
	s.Equal("cerca", f.datos()["fase_mapa"])
	s.Equal("José está llegando.", f.datos()["estado_texto"])
	s.Equal("cerca", maria.esperar("envio.estado", "envio."+id).datos()["fase_mapa"])
	// The same phase again does not repeat it.
	s.punto(id, 8.95250, -79.5347, at.Add(20*time.Second))
	publico.esperar("envio.ubicacion", "")
	publico.nada("envio.estado", "")
}

// A courier who rejected, or whose offer expired, stops hearing the shipment
// and gets oferta_retirada without the free text he typed.
func (s *TrackingSuite) TestWSOfertaRetiradaYRepartidorSinAcceso() {
	s.servidor()
	id, _ := s.cs.confirmadoConPin()
	jose := s.comoUsuario(envJose)
	jose.suscribirOk("repartidor." + envJose)
	s.cs.ofrecer(id, envJose)
	jose.esperar("repartidor.oferta", "")
	jose.suscribirOk("envio." + id)
	jose.esperar("envio.estado", "envio."+id)
	maria := s.comoUsuario(envMaria)
	maria.suscribirOk("envio." + id)
	maria.esperar("envio.estado", "envio."+id)

	status, body := s.cs.sh.call(http.MethodPost, "/api/v1/repartidor/ofertas/"+id+"/rechazar", s.cs.sh.tok(envJose), map[string]any{"motivo": "Calle Secreta 99"})
	s.Require().Equal(http.StatusOK, status, body)
	ret := jose.esperar("repartidor.oferta_retirada", "repartidor."+envJose)
	s.Equal(map[string]any{"envio_id": id, "motivo": "rechazada"}, ret.datos())
	s.NotContains(jose.texto(), "Secreta")
	s.Equal("confirmado", maria.esperar("envio.estado", "envio."+id).datos()["estado"])

	// José was dropped from envio.{id}: the next change does not reach him.
	status, body = s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/cancelar", s.cs.sh.tok(envMaria), map[string]any{"motivo": "ya no"})
	s.Require().Equal(http.StatusOK, status, body)
	maria.esperar("envio.estado", "envio."+id)
	jose.nada("envio.estado", "envio."+id)
	jose.nada("envio.timeline", "envio."+id)
	// And he cannot come back.
	jose.rechazada("envio." + id)

	// An expired offer: expirada.
	otro, _ := s.cs.confirmadoConPin()
	s.cs.ofrecer(otro, envJose)
	jose.esperar("repartidor.oferta", "")
	s.cs.sh.exec(`UPDATE asignaciones SET expira_en = now() - interval '1 second' WHERE envio_id = $1`, otro)
	n, err := assignment.New().VencerOfertas(context.Background(), "")
	s.Require().NoError(err)
	s.Equal(1, n)
	ret = jose.esperar("repartidor.oferta_retirada", "repartidor."+envJose)
	s.Equal(map[string]any{"envio_id": otro, "motivo": "expirada"}, ret.datos())
	jose.esperarDonde("envio.asignacion", "repartidor."+envJose, "estado", "expirada")

	// Cancelling the shipment withdraws an open offer too.
	tercero, _ := s.cs.confirmadoConPin()
	s.cs.ofrecer(tercero, envJose)
	jose.esperar("repartidor.oferta", "")
	status, _ = s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+tercero+"/cancelar", s.cs.sh.tok(envMaria), map[string]any{"motivo": "ya no"})
	s.Require().Equal(http.StatusOK, status)
	ret = jose.esperar("repartidor.oferta_retirada", "repartidor."+envJose)
	s.Equal(tercero, ret.datos()["envio_id"])
	s.Equal("envio_cancelado", ret.datos()["motivo"])
}

// Fan-out and reconnect: several sockets on one channel hear the same frame,
// one leaving does not disturb the rest, and a socket that comes back gets
// the last state and the last location, not a replay.
func (s *TrackingSuite) TestWSFanOutYReconexion() {
	s.servidor()
	id, _ := s.cs.enCamino()
	token := s.token(id)
	canalR, canalE := "rastreo."+token, "envio."+id
	hub := tracking.Default().Hub()

	a, b, c := s.comoPublico(token), s.comoPublico(token), s.comoPublico(token)
	maria := s.comoUsuario(envMaria)
	maria.suscribirOk(canalE)
	maria2 := s.comoUsuario(envMaria)
	maria2.suscribirOk(canalE)
	for _, cli := range []*wsCli{a, b, c} {
		cli.esperar("envio.estado", canalR)
	}
	s.Equal(3, hub.Suscriptores(canalR))
	s.Equal(2, hub.Suscriptores(canalE))

	at := time.Now().Add(-2 * time.Minute)
	s.punto(id, 8.9700, -79.5300, at)
	for _, cli := range []*wsCli{a, b, c} {
		s.InDelta(8.9700, cli.esperar("envio.ubicacion", canalR).datos()["lat"], 1e-9)
	}
	for _, cli := range []*wsCli{maria, maria2} {
		s.InDelta(8.9700, cli.esperar("envio.ubicacion", canalE).datos()["lat"], 1e-9)
	}

	// b leaves cleanly: the server answers the close and forgets it.
	s.Require().NoError(b.conn.WriteControl(websocket.CloseMessage, websocket.FormatCloseMessage(websocket.CloseNormalClosure, ""), time.Now().Add(time.Second)))
	s.Equal(websocket.CloseNormalClosure, b.cierre(espera))
	s.Eventually(func() bool { return hub.Suscriptores(canalR) == 2 }, espera, 20*time.Millisecond)
	// c drops without saying goodbye.
	s.Require().NoError(c.conn.Close())
	s.Eventually(func() bool { return hub.Suscriptores(canalR) == 1 }, espera, 20*time.Millisecond)

	s.punto(id, 8.9650, -79.5250, at.Add(10*time.Second))
	s.InDelta(8.9650, a.esperar("envio.ubicacion", canalR).datos()["lat"], 1e-9)
	s.InDelta(8.9650, maria2.esperar("envio.ubicacion", canalE).datos()["lat"], 1e-9)

	// Reconnect: conexion.lista, ok, the last state and the LAST point only.
	d := s.comoPublico(token)
	s.Equal("suscripcion.ok", d.siguiente().tipo())
	s.Equal("envio.estado", d.siguiente().tipo())
	ub := d.siguiente()
	s.Equal("envio.ubicacion", ub.tipo())
	s.InDelta(8.9650, ub.datos()["lat"], 1e-9)
	d.nada("envio.ubicacion", "")
	s.Equal(2, hub.Suscriptores(canalR))

	// Same for a signed-in socket that subscribes again.
	e := s.comoUsuario(envMaria)
	e.suscribirOk(canalE)
	s.Equal("envio.estado", e.siguiente().tipo())
	s.InDelta(8.9650, e.esperar("envio.ubicacion", canalE).datos()["lat"], 1e-9)
	s.Equal(3, hub.Suscriptores(canalE))
}

// ---------------------------------------------------------------------------
// Ping, silence and clean close

func (s *TrackingSuite) TestWSPingPongYCierreLimpio() {
	s.servidor()
	hub := tracking.Default().Hub()
	antes := hub.Conectados()
	c := s.comoUsuario(envMaria)
	s.Equal(antes+1, hub.Conectados())
	c.enviar(map[string]any{"accion": "ping"})
	pong := c.esperar("pong", "")
	s.Nil(pong["canal"])
	s.Regexp(`^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-05:00$`, pong.datos()["ahora"])
	s.Require().NoError(c.conn.WriteControl(websocket.CloseMessage, websocket.FormatCloseMessage(websocket.CloseNormalClosure, ""), time.Now().Add(time.Second)))
	s.Equal(websocket.CloseNormalClosure, c.cierre(espera))
	s.Eventually(func() bool { return hub.Conectados() == antes }, espera, 20*time.Millisecond)
}

// Without a ping the server closes with 4001. One socket keeps pinging and
// outlives the 3 s request timeout of the HTTP stack.
func (s *TrackingSuite) TestWSSinPingCierraConCuatroMilUno() {
	s.T().Setenv("WS_PING_SEGUNDOS", "1")
	s.servidor()
	hub := tracking.Default().Hub()
	antes := hub.Conectados()
	callado := s.comoUsuario(envMaria)
	vivo := s.comoUsuario(envCarla)
	s.Equal(antes+2, hub.Conectados())

	fin := time.Now().Add(3500 * time.Millisecond)
	for time.Now().Before(fin) {
		vivo.enviar(map[string]any{"accion": "ping"})
		time.Sleep(400 * time.Millisecond)
	}
	s.Equal(4001, callado.cierre(espera))
	s.Eventually(func() bool { return hub.Conectados() == antes+1 }, espera, 20*time.Millisecond)
	vivo.enviar(map[string]any{"accion": "ping"})
	vivo.esperar("pong", "")
	vivo.suscribirOk("soporte")
}

func (s *TrackingSuite) TestWSCierraAlApagar() {
	s.servidor()
	servicio := tracking.NuevoServicio(nil)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		up := websocket.Upgrader{CheckOrigin: func(*http.Request) bool { return true }}
		conn, err := up.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		servicio.Servir(conn, tracking.Sesion{})
	}))
	defer srv.Close()
	conn, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(srv.URL, "http"), nil)
	s.Require().NoError(err)
	defer func() { _ = conn.Close() }()
	_, raw, err := conn.ReadMessage()
	s.Require().NoError(err)
	s.Contains(string(raw), "conexion.lista")
	s.Eventually(func() bool { return servicio.Hub().Conectados() == 1 }, espera, 10*time.Millisecond)
	servicio.Cerrar()
	_, _, err = conn.ReadMessage()
	ce, ok := err.(*websocket.CloseError)
	s.Require().True(ok, err)
	s.Equal(websocket.CloseGoingAway, ce.Code)
}

// The state of a shipment is also on the desk channel and the business
// channels, for the roles that may listen there.
func (s *TrackingSuite) TestWSCanalesDeNegocioYSucursal() {
	s.servidor()
	ana := s.cs.sh.tok(envAna)
	envio := s.cs.sh.crear(ana, s.cs.sh.quote(envAna, strPtr(envObarrio), "sobre", false, "0.00"))["id"].(string)

	dueno := s.comoUsuario(envAna)
	dueno.suscribirOk("negocio." + envNegocio)
	sucursal := s.comoUsuario(envLuis)
	sucursal.suscribirOk("sucursal." + envObarrio)
	otra := s.comoUsuario(envCarla)
	otra.suscribirOk("sucursal." + envSanFran)
	mesa := s.comoUsuario(envAdmin)
	mesa.suscribirOk("soporte")

	status, body := s.cs.sh.call(http.MethodPost, "/api/v1/envios/"+envio+"/confirmar", ana, map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	for _, par := range []struct {
		cli   *wsCli
		canal string
	}{{dueno, "negocio." + envNegocio}, {sucursal, "sucursal." + envObarrio}, {mesa, "soporte"}} {
		f := par.cli.esperar("envio.estado", par.canal)
		s.Equal(envio, f.datos()["id"])
		s.Equal("confirmado", f.datos()["estado"])
		t := par.cli.esperar("envio.timeline", par.canal)
		s.Equal("confirmado", t.datos()["tipo"])
	}
	otra.nada("envio.estado", "")

	s.cs.ofrecer(envio, envJose)
	for _, par := range []struct {
		cli   *wsCli
		canal string
	}{{dueno, "negocio." + envNegocio}, {sucursal, "sucursal." + envObarrio}, {mesa, "soporte"}} {
		a := par.cli.esperar("envio.asignacion", par.canal)
		s.Equal("ofrecida", a.datos()["estado"])
		s.Equal(envJose, a.datos()["repartidor_id"])
	}
}
