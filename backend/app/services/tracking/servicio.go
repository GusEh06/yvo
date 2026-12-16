package tracking

import (
	"os"
	"strconv"
	"sync"
	"time"

	"github.com/GusEh06/yvo/backend/app/services/payments"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tickets"
)

// Servicio is the tracking use case: the public link, the sockets and the
// fan-out of shipment changes.
type Servicio struct {
	envios  *shipments.Service
	tickets *tickets.Service
	limite  *Limite
	hub     *Hub
	parar   func()
}

// NuevoServicio builds a service over a shipments service. A nil envios uses
// the production one. It does not listen to shipment changes: call Escuchar.
func NuevoServicio(envios *shipments.Service) *Servicio {
	if envios == nil {
		envios = shipments.New()
	}
	return &Servicio{
		envios: envios, tickets: tickets.NewService(envios),
		limite: NuevoLimite(LimiteRastreo, VentanaRastreo, nil), hub: NuevoHub(),
	}
}

// Hub exposes the socket registry.
func (s *Servicio) Hub() *Hub { return s.hub }

// Escuchar subscribes the broadcaster to every committed shipment, ticket
// and pago change. It returns the function that stops it.
func (s *Servicio) Escuchar() func() {
	difusor := NuevoDifusor(s.hub)
	stopEnvios := shipments.Escuchar(difusor)
	stopTickets := tickets.Escuchar(difusor)
	stopPagos := payments.Escuchar(difusor)
	stop := func() {
		stopEnvios()
		stopTickets()
		stopPagos()
	}
	s.parar = stop
	return stop
}

// Cerrar tells the open sockets the server is going away.
func (s *Servicio) Cerrar() { s.hub.Cerrar() }

var (
	defecto     *Servicio
	defectoOnce sync.Once
)

// Default is the process-wide service the routes use. The first call also
// starts the broadcaster.
func Default() *Servicio {
	defectoOnce.Do(func() {
		defecto = NuevoServicio(nil)
		defecto.Escuchar()
	})
	return defecto
}

// Permitir counts one public tracking read for token against the limit of 60
// per minute and token. It returns how long to wait when the limit is hit.
func (s *Servicio) Permitir(token string) (bool, int) {
	ok, espera := s.limite.Permitir(token)
	if ok {
		return true, 0
	}
	secs := int(espera.Seconds()) + 1
	return false, secs
}

// PingTimeout is how long a socket may stay silent: 60 s, or WS_PING_SEGUNDOS.
func PingTimeout() time.Duration {
	if raw := os.Getenv("WS_PING_SEGUNDOS"); raw != "" {
		if secs, err := strconv.ParseFloat(raw, 64); err == nil && secs > 0 {
			return time.Duration(secs * float64(time.Second))
		}
	}
	return 60 * time.Second
}
