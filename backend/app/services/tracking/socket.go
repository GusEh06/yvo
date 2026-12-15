package tracking

import (
	"context"
	"encoding/json"
	"time"

	"github.com/gorilla/websocket"

	"github.com/GusEh06/yvo/backend/app/facades"
)

const (
	lecturaMax      = 4096
	canalesMax      = 100
	operacionMax    = 5 * time.Second
	mensajeRechazo  = "No puedes escuchar ese canal."
	codigoProhibido = "PROHIBIDO"
)

// mensajeCliente is what the client may send: suscribir, desuscribir, ping.
type mensajeCliente struct {
	Accion string `json:"accion"`
	Canal  string `json:"canal"`
}

func registrar(mensaje string) {
	if log := facades.Log(); log != nil {
		log.Error("ws: " + mensaje)
	}
}

// Servir runs one socket until it closes. The caller has upgraded the
// connection and checked the credentials. A public socket (ses.Token) is
// subscribed to its rastreo channel at once; a signed-in socket subscribes by
// message.
func (s *Servicio) Servir(conn *websocket.Conn, ses Sesion) {
	c := nuevoCliente(s.hub, conn, ses)
	s.hub.agregar(c)
	go c.escribir()
	defer func() {
		s.hub.quitar(c)
		c.cerrar(websocket.CloseNormalClosure, "")
		<-c.fin
	}()

	conn.SetReadLimit(lecturaMax)
	c.enviar("conexion.lista", "", "", map[string]string{"servicio": "yvo-api"})
	if ses.Token != "" {
		s.suscribir(c, CanalRastreo+"."+ses.Token)
	}
	s.leer(c)
}

func (s *Servicio) leer(c *cliente) {
	limite := PingTimeout()
	for {
		_ = c.conn.SetReadDeadline(time.Now().Add(limite))
		tipo, raw, err := c.conn.ReadMessage()
		if err != nil {
			if esTimeout(err) {
				c.cerrar(CodigoSinPing, "No llegó un ping a tiempo.")
			}
			return
		}
		if tipo != websocket.TextMessage {
			continue
		}
		var msg mensajeCliente
		if err := json.Unmarshal(raw, &msg); err != nil {
			continue
		}
		switch msg.Accion {
		case "ping":
			c.enviar("pong", "", "", map[string]string{"ahora": Ahora()})
		case "suscribir":
			s.suscribir(c, msg.Canal)
		case "desuscribir":
			if canal, ok := ParseCanal(msg.Canal); ok {
				s.hub.desuscribir(c, canal.String())
			}
		}
	}
}

func (s *Servicio) rechazar(c *cliente, pedido, codigo, mensaje string) {
	if len(pedido) > 200 {
		pedido = pedido[:200]
	}
	c.enviar("suscripcion.rechazada", pedido, "", map[string]string{"canal": pedido, "codigo": codigo, "mensaje": mensaje})
}

// suscribir checks the channel rules and, when they allow it, subscribes and
// sends suscripcion.ok followed by the last state and location. Subscribing
// first and reading afterwards means a change in between is never lost.
func (s *Servicio) suscribir(c *cliente, pedido string) {
	canal, ok := ParseCanal(pedido)
	if !ok {
		s.rechazar(c, pedido, codigoProhibido, mensajeRechazo)
		return
	}
	nombre := canal.String()
	if !s.hub.suscrito(c, nombre) && s.hub.suscritos(c) >= canalesMax {
		s.rechazar(c, nombre, "DEMASIADAS_SOLICITUDES", "Ya escuchas demasiados canales.")
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), operacionMax)
	defer cancel()
	permitido, err := s.autorizar(ctx, c.ses, canal)
	if err != nil {
		registrar("autorizar " + nombre + ": " + err.Error())
		s.rechazar(c, nombre, "ERROR_INTERNO", "No pudimos suscribirte. Inténtalo de nuevo.")
		return
	}
	if !permitido {
		s.rechazar(c, nombre, codigoProhibido, mensajeRechazo)
		return
	}
	s.hub.suscribir(c, nombre)
	c.enviar("suscripcion.ok", nombre, "", map[string]string{"canal": nombre})
	if err := s.instantanea(ctx, c, canal); err != nil {
		registrar("instantánea " + nombre + ": " + err.Error())
	}
}

// instantanea sends the last state and the last location of a shipment
// channel (rastreo.{token} and envio.{id}).
func (s *Servicio) instantanea(ctx context.Context, c *cliente, canal Canal) error {
	nombre := canal.String()
	switch canal.Tipo {
	case CanalRastreo:
		envio, err := s.envios.PorToken(ctx, canal.ID)
		if err != nil {
			return err
		}
		estado, ok := Recorte(envio)
		if !ok {
			return nil
		}
		c.enviar("envio.estado", nombre, estado.ActualizadoEn, estado)
		if estado.UbicacionActual != nil {
			c.enviar("envio.ubicacion", nombre, estado.UbicacionActual.RegistradoEn, estado.UbicacionActual)
		}
	case CanalEnvio:
		if c.ses.Actor == nil {
			return nil
		}
		envio, err := s.envios.Ver(ctx, *c.ses.Actor, canal.ID)
		if err != nil {
			return err
		}
		c.enviar("envio.estado", nombre, envio.ActualizadoEn, envio)
		if envio.UbicacionActual != nil {
			c.enviar("envio.ubicacion", nombre, envio.UbicacionActual.RegistradoEn, UbicacionDeEnvio{EnvioID: envio.ID, Ubicacion: *envio.UbicacionActual})
		}
	}
	return nil
}
