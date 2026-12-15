// Package correo is the mock mailbox used when EMAIL_PROVIDER=log.
// The reset link is delivered here. It is never written to the log.
package correo

import "sync"

// Entrega is one simulated email. Token is only held in this process.
type Entrega struct {
	Destino   string
	Asunto    string
	Cuerpo    string
	Plantilla string
	Token     string
}

var (
	mu      sync.Mutex
	bandeja = map[string]Entrega{}
)

// Entregar stores the message for the recipient. It replaces the previous one.
func Entregar(msg Entrega) {
	mu.Lock()
	defer mu.Unlock()
	bandeja[msg.Destino] = msg
}

// Ultimo returns the last simulated email for destino.
func Ultimo(destino string) (Entrega, bool) {
	mu.Lock()
	defer mu.Unlock()
	msg, ok := bandeja[destino]
	return msg, ok
}

// Vaciar drops the simulated mailbox. Tests call it between cases.
func Vaciar() {
	mu.Lock()
	defer mu.Unlock()
	bandeja = map[string]Entrega{}
}
