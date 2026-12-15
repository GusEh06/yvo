package tickets

import (
	"context"
	"sync"
)

// Names of the frames of specs/api.md, Eventos.
const (
	EventoCreado  = "ticket.creado"
	EventoMensaje = "ticket.mensaje"
	EventoEstado  = "ticket.estado"
)

// Cambio is one committed change of a ticket. Mensaje is set for
// ticket.mensaje.
type Cambio struct {
	Tipo    string
	Ticket  Ticket
	Mensaje *Mensaje
}

// Listener receives committed changes. The WebSocket broadcaster is one: it
// runs on the request goroutine after the commit and must not block.
type Listener interface {
	TicketCambio(ctx context.Context, cambio Cambio)
}

// ListenerFunc adapts a function to Listener.
type ListenerFunc func(ctx context.Context, cambio Cambio)

// TicketCambio calls f.
func (f ListenerFunc) TicketCambio(ctx context.Context, cambio Cambio) { f(ctx, cambio) }

var (
	listenersMu sync.RWMutex
	listeners   = map[int]Listener{}
	listenerSeq int
)

// Escuchar registers l and returns a function that removes it.
func Escuchar(l Listener) func() {
	listenersMu.Lock()
	defer listenersMu.Unlock()
	listenerSeq++
	id := listenerSeq
	listeners[id] = l
	return func() {
		listenersMu.Lock()
		defer listenersMu.Unlock()
		delete(listeners, id)
	}
}

// publicar fans out after commit. A panicking listener does not break the request.
func publicar(ctx context.Context, cambios ...Cambio) {
	listenersMu.RLock()
	current := make([]Listener, 0, len(listeners))
	for _, l := range listeners {
		current = append(current, l)
	}
	listenersMu.RUnlock()
	for _, cambio := range cambios {
		for _, l := range current {
			func() {
				defer func() { _ = recover() }()
				l.TicketCambio(ctx, cambio)
			}()
		}
	}
}
