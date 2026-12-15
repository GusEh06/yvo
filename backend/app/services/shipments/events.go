package shipments

import (
	"context"
	"sync"

	"github.com/GusEh06/yvo/backend/app/domain"
)

// Cambio is one committed change of a shipment. Desde equals Hacia for a
// change without a state jump (for example a new quote on a cotizado).
type Cambio struct {
	Desde    domain.ShipmentStatus
	Hacia    domain.ShipmentStatus
	Envio    Envio
	Evento   Evento
	ActorID  string
	ActorRol string
	// Asignacion is set when an offer was made, accepted, rejected,
	// withdrawn or expired.
	Asignacion *Asignacion
	// Ubicacion is set when a GPS point was stored.
	Ubicacion *Ubicacion
}

// Listener receives committed changes. #12 pushes them to the WebSocket
// channels. It must not block for long: it runs
// on the request goroutine after the transaction commits.
type Listener interface {
	EnvioCambio(ctx context.Context, cambio Cambio)
}

// ListenerFunc adapts a function to Listener.
type ListenerFunc func(ctx context.Context, cambio Cambio)

// EnvioCambio calls f.
func (f ListenerFunc) EnvioCambio(ctx context.Context, cambio Cambio) { f(ctx, cambio) }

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
func publicar(ctx context.Context, cambios []Cambio) {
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
				l.EnvioCambio(ctx, cambio)
			}()
		}
	}
}
