package tracking

import (
	"sync"
	"time"
)

// Rastreo público: 60 por minuto y token (specs/api.md, 429).
const (
	LimiteRastreo  = 60
	VentanaRastreo = time.Minute
	limiteClaves   = 50000
)

// Limite is a fixed-window counter per key, kept in memory.
type Limite struct {
	mu      sync.Mutex
	max     int
	ventana time.Duration
	ahora   func() time.Time
	cubos   map[string]cubo
}

type cubo struct {
	desde time.Time
	n     int
}

// NuevoLimite builds a limiter that lets max calls through per window. A nil
// ahora uses time.Now.
func NuevoLimite(max int, ventana time.Duration, ahora func() time.Time) *Limite {
	if ahora == nil {
		ahora = time.Now
	}
	return &Limite{max: max, ventana: ventana, ahora: ahora, cubos: map[string]cubo{}}
}

// Permitir counts one call for key. When the window is full it returns
// false and how long to wait.
func (l *Limite) Permitir(clave string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.ahora()
	if len(l.cubos) >= limiteClaves {
		for k, c := range l.cubos {
			if now.Sub(c.desde) >= l.ventana {
				delete(l.cubos, k)
			}
		}
		if len(l.cubos) >= limiteClaves {
			l.cubos = map[string]cubo{}
		}
	}
	c, ok := l.cubos[clave]
	if !ok || now.Sub(c.desde) >= l.ventana {
		c = cubo{desde: now}
	}
	if c.n >= l.max {
		l.cubos[clave] = c
		return false, l.ventana - now.Sub(c.desde)
	}
	c.n++
	l.cubos[clave] = c
	return true, 0
}
