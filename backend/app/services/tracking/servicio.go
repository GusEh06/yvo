package tracking

import (
	"sync"

	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

// Servicio is the public tracking use case.
type Servicio struct {
	envios *shipments.Service
	limite *Limite
}

// NuevoServicio builds a service over a shipments service. A nil envios uses
// the production one.
func NuevoServicio(envios *shipments.Service) *Servicio {
	if envios == nil {
		envios = shipments.New()
	}
	return &Servicio{envios: envios, limite: NuevoLimite(LimiteRastreo, VentanaRastreo, nil)}
}

var (
	defecto     *Servicio
	defectoOnce sync.Once
)

// Default is the process-wide service the routes use.
func Default() *Servicio {
	defectoOnce.Do(func() { defecto = NuevoServicio(nil) })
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
