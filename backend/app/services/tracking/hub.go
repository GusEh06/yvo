package tracking

import (
	"encoding/json"
	"errors"
	"net"
	"sync"
	"time"

	"github.com/gorilla/websocket"

	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

const (
	// CodigoSinPing is the close code of a socket that did not send a ping in
	// time (specs/api.md).
	CodigoSinPing = 4001

	escrituraMax = 10 * time.Second
	colaMax      = 256
)

// Frame is the envelope of everything that goes down the socket.
type Frame struct {
	Tipo       string  `json:"tipo"`
	Canal      *string `json:"canal"`
	OcurridoEn string  `json:"ocurrido_en"`
	Datos      any     `json:"datos"`
}

// Ahora is the current time in the contract format (-05:00).
func Ahora() string { return tariff.FormatTime(time.Now()) }

func codificar(tipo string, canal string, ocurrido string, datos any) []byte {
	f := Frame{Tipo: tipo, OcurridoEn: ocurrido, Datos: datos}
	if canal != "" {
		f.Canal = &canal
	}
	if f.OcurridoEn == "" {
		f.OcurridoEn = Ahora()
	}
	raw, err := json.Marshal(f)
	if err != nil {
		return nil
	}
	return raw
}

// Sesion is who is on the other end. A public socket has a token and no
// actor.
type Sesion struct {
	Actor *shipments.Actor
	Token string
}

// cliente is one open socket. Only escribir writes to conn (besides control
// frames), so frames never interleave.
type cliente struct {
	hub  *Hub
	conn *websocket.Conn
	ses  Sesion
	send chan []byte
	done chan struct{}
	fin  chan struct{}
	once sync.Once

	code int
	text string

	// canales is guarded by hub.mu.
	canales map[string]struct{}
}

func nuevoCliente(h *Hub, conn *websocket.Conn, ses Sesion) *cliente {
	return &cliente{
		hub: h, conn: conn, ses: ses,
		send: make(chan []byte, colaMax), done: make(chan struct{}), fin: make(chan struct{}),
		code: websocket.CloseNormalClosure, canales: map[string]struct{}{},
	}
}

// cerrar asks the writer to say goodbye with code and close the socket. It
// is safe to call more than once: the first call wins.
func (c *cliente) cerrar(code int, text string) {
	c.once.Do(func() {
		c.code, c.text = code, text
		close(c.done)
	})
}

// encolar hands a frame to the writer without blocking. A client whose queue
// is full is too slow to follow: it is closed and reconnects with a fresh
// snapshot.
func (c *cliente) encolar(raw []byte) {
	if raw == nil {
		return
	}
	select {
	case <-c.done:
	case c.send <- raw:
	default:
		c.cerrar(websocket.CloseTryAgainLater, "No alcanzas el ritmo. Vuelve a conectar.")
	}
}

func (c *cliente) enviar(tipo, canal, ocurrido string, datos any) {
	c.encolar(codificar(tipo, canal, ocurrido, datos))
}

// escribir is the single writer. When the client is told to go it first
// delivers what is already queued, then sends the close frame.
func (c *cliente) escribir() {
	defer close(c.fin)
	defer func() { _ = c.conn.Close() }()
	for {
		select {
		case raw := <-c.send:
			if !c.escribirUno(raw) {
				return
			}
		case <-c.done:
			for {
				select {
				case raw := <-c.send:
					if !c.escribirUno(raw) {
						return
					}
					continue
				default:
				}
				break
			}
			_ = c.conn.WriteControl(websocket.CloseMessage,
				websocket.FormatCloseMessage(c.code, c.text), time.Now().Add(time.Second))
			return
		}
	}
}

func (c *cliente) escribirUno(raw []byte) bool {
	_ = c.conn.SetWriteDeadline(time.Now().Add(escrituraMax))
	if err := c.conn.WriteMessage(websocket.TextMessage, raw); err != nil {
		c.cerrar(websocket.CloseAbnormalClosure, "")
		return false
	}
	return true
}

// esTimeout is true for a read deadline that ran out.
func esTimeout(err error) bool {
	var ne net.Error
	return errors.As(err, &ne) && ne.Timeout()
}

// Hub keeps the open sockets and who listens to which channel.
type Hub struct {
	mu       sync.RWMutex
	clientes map[*cliente]struct{}
	canales  map[string]map[*cliente]struct{}
}

// NuevoHub builds an empty hub.
func NuevoHub() *Hub {
	return &Hub{clientes: map[*cliente]struct{}{}, canales: map[string]map[*cliente]struct{}{}}
}

func (h *Hub) agregar(c *cliente) {
	h.mu.Lock()
	h.clientes[c] = struct{}{}
	h.mu.Unlock()
}

// quitar forgets a socket and all its subscriptions.
func (h *Hub) quitar(c *cliente) {
	h.mu.Lock()
	defer h.mu.Unlock()
	delete(h.clientes, c)
	for canal := range c.canales {
		h.soltar(c, canal)
	}
}

func (h *Hub) suscribir(c *cliente, canal string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	set := h.canales[canal]
	if set == nil {
		set = map[*cliente]struct{}{}
		h.canales[canal] = set
	}
	set[c] = struct{}{}
	c.canales[canal] = struct{}{}
}

func (h *Hub) desuscribir(c *cliente, canal string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.soltar(c, canal)
}

// soltar needs h.mu held.
func (h *Hub) soltar(c *cliente, canal string) {
	delete(c.canales, canal)
	if set := h.canales[canal]; set != nil {
		delete(set, c)
		if len(set) == 0 {
			delete(h.canales, canal)
		}
	}
}

func (h *Hub) suscritos(c *cliente) int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(c.canales)
}

func (h *Hub) suscrito(c *cliente, canal string) bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	_, ok := c.canales[canal]
	return ok
}

// Publicar sends one frame to every socket subscribed to canal and returns
// how many got it. It never blocks.
func (h *Hub) Publicar(canal, tipo, ocurrido string, datos any) int {
	h.mu.RLock()
	set := h.canales[canal]
	if len(set) == 0 {
		h.mu.RUnlock()
		return 0
	}
	raw := codificar(tipo, canal, ocurrido, datos)
	for c := range set {
		c.encolar(raw)
	}
	n := len(set)
	h.mu.RUnlock()
	return n
}

// Retirar drops the subscription of a user to a channel, for example the
// courier whose offer was withdrawn and who must stop hearing the shipment.
func (h *Hub) Retirar(usuarioID, canal string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for c := range h.canales[canal] {
		if c.ses.Actor != nil && c.ses.Actor.UsuarioID == usuarioID {
			h.soltar(c, canal)
		}
	}
}

// Conectados is how many sockets are open.
func (h *Hub) Conectados() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.clientes)
}

// Suscriptores is how many sockets listen to canal.
func (h *Hub) Suscriptores(canal string) int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.canales[canal])
}

// Cerrar tells every socket the server is going away (1001).
func (h *Hub) Cerrar() {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for c := range h.clientes {
		c.cerrar(websocket.CloseGoingAway, "El servidor se está reiniciando.")
	}
}
