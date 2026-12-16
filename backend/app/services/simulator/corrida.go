package simulator

import (
	"context"
	"errors"
	"net/http"
	"sync"
	"time"

	"github.com/google/uuid"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/services/courier"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// fallosSeguidos is how many errors in a row end a session.
const fallosSeguidos = 3

// precisionM is the GPS precision the simulated points claim.
const precisionM = 5.0

// corrida is one running session.
type corrida struct {
	envioID   string
	actor     shipments.Actor // the simulated courier
	auto      bool
	intervalo time.Duration
	hasta     string
	velocidad int
	// ruta is the walk: the shipment's street route cut in steps.
	ruta []tariff.LatLng
	// indice is the next point to emit. Only the session goroutine moves it
	// once it runs.
	indice int

	ctx    context.Context
	cancel context.CancelFunc
	hecho  chan struct{}
	fin    sync.Once
}

func (c *corrida) terminar() { c.fin.Do(func() { close(c.hecho) }) }

// reservar registers a session so the same shipment cannot run twice.
func (s *Service) reservar(p Parametros, actor shipments.Actor) (*corrida, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.base.Err() != nil {
		return nil, errConflicto("El simulador se está apagando.")
	}
	if _, ok := s.activa[p.EnvioID]; ok {
		return nil, errConflicto("Ya hay un simulador corriendo para ese envío.")
	}
	ctx, cancel := context.WithCancel(s.base)
	c := &corrida{
		envioID: p.EnvioID, actor: actor, auto: p.AutoAceptar,
		intervalo: time.Duration(p.IntervaloMS) * time.Millisecond, hasta: p.Hasta, velocidad: p.VelocidadKmh,
		ruta: s.ruta,
		ctx:  ctx, cancel: cancel, hecho: make(chan struct{}),
	}
	s.activa[p.EnvioID] = c
	return c, nil
}

// soltar forgets a session.
func (s *Service) soltar(c *corrida) {
	s.mu.Lock()
	if s.activa[c.envioID] == c {
		delete(s.activa, c.envioID)
	}
	s.mu.Unlock()
	c.cancel()
	c.terminar()
}

// correr is the session goroutine: one step now, then one per interval.
func (s *Service) correr(c *corrida) {
	defer s.soltar(c)
	ticker := time.NewTicker(c.intervalo)
	defer ticker.Stop()
	fallos := 0
	for {
		fin, err := s.paso(c.ctx, c)
		switch {
		case c.ctx.Err() != nil:
			return
		case err != nil:
			fallos++
			var se *shipments.Error
			if (errors.As(err, &se) && se.Status == http.StatusConflict) || fallos >= fallosSeguidos {
				registrar("simulador " + c.envioID + ": " + err.Error())
				_ = s.cerrar(c.ctx, c, EstadoDetenido)
				return
			}
		default:
			fallos = 0
			if fin {
				return
			}
		}
		select {
		case <-c.ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func registrar(mensaje string) {
	if log := facades.Log(); log != nil {
		log.Error(mensaje)
	}
}

// preparar takes the shipment as far as recogido: it accepts the offer (with
// auto_aceptar) and uploads the sample photo. A session without auto_aceptar
// waits while the offer is open.
func (s *Service) preparar(ctx context.Context, c *corrida) error {
	for range 3 {
		estado, err := s.estadoEnvio(ctx, c.envioID)
		if err != nil {
			return err
		}
		switch domain.ShipmentStatus(estado) {
		case domain.ShipmentAssigned:
			if !c.auto {
				return nil
			}
			if _, err := s.asignacion.Aceptar(ctx, c.actor, c.envioID); err != nil {
				return err
			}
		case domain.ShipmentAccepted:
			inicio := c.ruta[0]
			if _, err := s.reparto.Recoger(ctx, c.actor, c.envioID, FotoEjemplo(), courier.Punto{Lat: inicio.Lat, Lng: inicio.Lng}); err != nil {
				return err
			}
		default:
			return nil
		}
	}
	return nil
}

// paso is one step of a session. It reports whether the session ended, and
// writes the final estado itself.
func (s *Service) paso(ctx context.Context, c *corrida) (bool, error) {
	if err := s.preparar(ctx, c); err != nil {
		return false, err
	}
	estado, err := s.estadoEnvio(ctx, c.envioID)
	if err != nil {
		return false, err
	}
	switch domain.ShipmentStatus(estado) {
	case domain.ShipmentAssigned:
		return false, nil // the offer is still open
	case domain.ShipmentPickedUp, domain.ShipmentInTransit:
	default:
		// Cancelled, in incident, delivered by a person or an expired offer.
		return true, s.cerrar(ctx, c, EstadoDetenido)
	}
	if c.hasta == HastaRecogido || c.indice >= len(c.ruta) {
		return true, s.cerrar(ctx, c, EstadoCompletado)
	}
	i := c.indice
	p := c.ruta[i]
	precision := precisionM
	velocidad := float64(c.velocidad)
	// The first point of a recogido shipment makes it en_camino. No delivery
	// here: the PIN is typed by a person.
	if _, err := s.reparto.UbicarSimulado(ctx, c.actor, c.envioID, courier.UbicacionInput{
		Lat: &p.Lat, Lng: &p.Lng, Heading: rumboEn(c.ruta, i), VelocidadKmh: &velocidad, PrecisionM: &precision,
	}); err != nil {
		return false, err
	}
	// Si el apagado cancela ctx entre UbicarSimulado (ya guardado) y avanzar,
	// indice_actual queda un punto atrás y al reanudar se emite otra vez el
	// mismo punto; es inofensivo para la demo.
	c.indice = i + 1
	if c.indice >= len(c.ruta) {
		return true, s.cerrar(ctx, c, EstadoCompletado)
	}
	return false, s.avanzar(ctx, c)
}

func newID() string { return uuid.NewString() }
