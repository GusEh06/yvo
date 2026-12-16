package payments

import (
	"context"
	"sync"
)

// Cambio is one committed pago change. Pago keeps UsuarioID for the
// usuario.{creador} channel and never carries the client_secret.
type Cambio struct {
	Pago Pago
}

// Listener receives every committed pago change (the socket broadcaster).
type Listener interface {
	PagoCambio(ctx context.Context, cambio Cambio)
}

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

// publicar fans out a pago change. A panicking listener does not break the request.
func publicar(ctx context.Context, p Pago) {
	listenersMu.RLock()
	current := make([]Listener, 0, len(listeners))
	for _, l := range listeners {
		current = append(current, l)
	}
	listenersMu.RUnlock()
	cambio := Cambio{Pago: p.SinSecreto()}
	for _, l := range current {
		func() {
			defer func() { _ = recover() }()
			l.PagoCambio(ctx, cambio)
		}()
	}
}
