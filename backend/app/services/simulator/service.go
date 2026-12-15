package simulator

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"sync"
	"time"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/assignment"
	"github.com/GusEh06/yvo/backend/app/services/courier"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// Service runs the simulated courier. A session is a goroutine of this
// process plus its row in sesiones_simulador; after a restart Reanudar picks
// the running rows up again.
type Service struct {
	envios     *shipments.Service
	asignacion *assignment.Service
	reparto    *courier.Service
	ruta       []tariff.LatLng

	base   context.Context
	parar  context.CancelFunc
	mu     sync.Mutex
	activa map[string]*corrida
}

// New is the production service: PostgreSQL, photos on local disk and the
// published Ciudad de Panamá route.
func New() *Service {
	envios := shipments.New()
	_, ruta := tariff.RutaDemo()
	return NewService(envios, assignment.NewService(envios), courier.NewService(envios, courier.Disco{}), ruta)
}

// NewService builds the service. ruta needs at least two points; otherwise
// the published route is used.
func NewService(envios *shipments.Service, asignacion *assignment.Service, reparto *courier.Service, ruta []tariff.LatLng) *Service {
	if envios == nil {
		envios = shipments.New()
	}
	if asignacion == nil {
		asignacion = assignment.NewService(envios)
	}
	if reparto == nil {
		reparto = courier.NewService(envios, courier.Disco{})
	}
	if len(ruta) < 2 {
		_, ruta = tariff.RutaDemo()
	}
	base, parar := context.WithCancel(context.Background())
	return &Service{
		envios: envios, asignacion: asignacion, reparto: reparto, ruta: ruta,
		base: base, parar: parar, activa: map[string]*corrida{},
	}
}

var (
	defecto     *Service
	defectoOnce sync.Once
)

// Default is the process-wide service the routes and main use.
func Default() *Service {
	defectoOnce.Do(func() { defecto = New() })
	return defecto
}

// Inicio is the body of the 202 of POST /demo/simulador/iniciar.
type Inicio struct {
	EnvioID     string `json:"envio_id"`
	Estado      string `json:"estado"`
	IntervaloMS int    `json:"intervalo_ms"`
	Hasta       string `json:"hasta"`
	Puntos      int    `json:"puntos"`
}

// Sesion is the body of GET /demo/simulador/{envio_id}. indice_actual is the
// index of the next point to emit, so it equals puntos when the walk is done.
type Sesion struct {
	EnvioID      string `json:"envio_id"`
	Estado       string `json:"estado"`
	IndiceActual int    `json:"indice_actual"`
	IntervaloMS  int    `json:"intervalo_ms"`
	Hasta        string `json:"hasta"`
	Puntos       int    `json:"puntos"`
}

// Detenida is the body of POST /demo/simulador/detener.
type Detenida struct {
	Estado string `json:"estado"`
}

func errConflicto(message string) *shipments.Error {
	return &shipments.Error{Status: http.StatusConflict, Code: "CONFLICTO", Message: message}
}

func errSinSesion() *shipments.Error {
	return &shipments.Error{Status: http.StatusNotFound, Code: "NO_ENCONTRADO", Message: "No hay una simulación para ese envío."}
}

// Iniciar starts a session on a shipment that is confirmado or asignado to
// the simulated courier. A confirmado one is offered to the simulated
// courier first (manual assignment, as the actor). With auto_aceptar the
// server then accepts and uploads the sample pickup photo before it answers,
// so a refusal (a busy courier, an expired offer) reaches the caller; the
// points follow in the background.
func (s *Service) Iniciar(ctx context.Context, actor shipments.Actor, in IniciarInput) (Inicio, error) {
	p, err := in.Validar()
	if err != nil {
		return Inicio{}, err
	}
	envio, err := s.envios.Ver(ctx, actor, p.EnvioID)
	if err != nil {
		return Inicio{}, err
	}
	repartidor, ofrecer, err := s.repartidorDe(ctx, envio)
	if err != nil {
		return Inicio{}, err
	}
	c, err := s.reservar(p, repartidor)
	if err != nil {
		return Inicio{}, err
	}
	fallo := func(err error) (Inicio, error) {
		s.soltar(c)
		return Inicio{}, err
	}
	if ofrecer {
		id := repartidor.UsuarioID
		if _, err := s.asignacion.Asignar(ctx, actor, p.EnvioID, assignment.AsignarInput{Modo: assignment.ModoManual, RepartidorID: &id}); err != nil {
			return fallo(sinDisponibilidad(err))
		}
	}
	if err := s.guardarSesion(ctx, c); err != nil {
		return fallo(err)
	}
	// A detener (or a shutdown) that came in since reservar cancelled the
	// session: do not leave its row corriendo, nor accept the offer for it.
	if c.ctx.Err() != nil {
		if s.base.Err() != nil {
			s.soltar(c) // shutdown: the row stays corriendo and Reanudar takes it up
			return Inicio{}, errConflicto("El simulador se está apagando.")
		}
		_ = s.cerrar(ctx, c, EstadoDetenido)
		s.soltar(c)
		return Inicio{EnvioID: p.EnvioID, Estado: EstadoDetenido, IntervaloMS: p.IntervaloMS, Hasta: p.Hasta, Puntos: len(s.ruta)}, nil
	}
	if c.auto {
		if err := s.preparar(ctx, c); err != nil {
			_ = s.cerrar(ctx, c, EstadoDetenido)
			return fallo(err)
		}
	}
	go s.correr(c)
	return Inicio{EnvioID: p.EnvioID, Estado: EstadoCorriendo, IntervaloMS: p.IntervaloMS, Hasta: p.Hasta, Puntos: len(s.ruta)}, nil
}

// sinDisponibilidad turns the 422 of a courier that cannot take the offer
// (busy, off shift) into the 409 this endpoint speaks: it has no repartidor_id.
func sinDisponibilidad(err error) error {
	var se *shipments.Error
	if errors.As(err, &se) && se.Status == http.StatusUnprocessableEntity {
		return errConflicto("El repartidor simulado no está disponible. Termina o detén su envío activo.")
	}
	return err
}

// repartidorDe is the simulated courier of the shipment, and whether it still
// has to be offered the shipment.
func (s *Service) repartidorDe(ctx context.Context, envio shipments.Envio) (shipments.Actor, bool, error) {
	switch domain.ShipmentStatus(envio.Estado) {
	case domain.ShipmentConfirmed:
		actor, err := s.elegirSimulado(ctx)
		return actor, true, err
	case domain.ShipmentAssigned:
		if envio.OfertaRepartidorID != nil {
			actor, err := s.simulado(ctx, *envio.OfertaRepartidorID)
			return actor, false, err
		}
	}
	return shipments.Actor{}, false, errConflicto("El envío tiene que estar confirmado o asignado al repartidor simulado.")
}

// Detener stops a running session and always answers detenido (idempotent,
// as specs/api.md says): a session that already ended (detenido or
// completado) answers the same. The stored row of a completado session is
// left as it is, so GET /demo/simulador/{envio_id} keeps telling how it ended.
// Without a session it is a 404.
func (s *Service) Detener(ctx context.Context, in DetenerInput) (Detenida, error) {
	id, err := in.Validar()
	if err != nil {
		return Detenida{}, err
	}
	s.mu.Lock()
	c := s.activa[id]
	s.mu.Unlock()
	if c != nil {
		c.cancel()
		<-c.hecho
	}
	if err := s.detenerFila(ctx, id); err != nil {
		return Detenida{}, err
	}
	if _, err := s.Estado(ctx, id); err != nil {
		return Detenida{}, err
	}
	return Detenida{Estado: EstadoDetenido}, nil
}

// Estado is GET /demo/simulador/{envio_id}.
func (s *Service) Estado(ctx context.Context, envioID string) (Sesion, error) {
	id, err := idEnvio(envioID)
	if err != nil {
		return Sesion{}, errSinSesion()
	}
	db, err := s.envios.DB(ctx)
	if err != nil {
		return Sesion{}, err
	}
	out := Sesion{Puntos: len(s.ruta)}
	err = db.QueryRowContext(ctx, `
		SELECT envio_id::text, estado, indice_actual, intervalo_ms, hasta
		FROM sesiones_simulador WHERE envio_id = $1`, id).Scan(&out.EnvioID, &out.Estado, &out.IndiceActual, &out.IntervaloMS, &out.Hasta)
	if errors.Is(err, sql.ErrNoRows) {
		return Sesion{}, errSinSesion()
	}
	return out, err
}

// DetenerTodas stops every session this process runs and marks every running
// row detenido. It returns how many rows changed.
func (s *Service) DetenerTodas(ctx context.Context) (int64, error) {
	s.mu.Lock()
	vivas := make([]*corrida, 0, len(s.activa))
	for _, c := range s.activa {
		vivas = append(vivas, c)
	}
	s.mu.Unlock()
	for _, c := range vivas {
		c.cancel()
	}
	for _, c := range vivas {
		<-c.hecho
	}
	db, err := s.envios.DB(ctx)
	if err != nil {
		return 0, err
	}
	res, err := db.ExecContext(ctx, `UPDATE sesiones_simulador SET estado = 'detenido', actualizado_en = $1 WHERE estado = 'corriendo'`, s.envios.Ahora())
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}

// Cerrar stops the goroutines when the server goes away. The rows stay
// corriendo, so the next start resumes them (Reanudar). The service cannot
// start sessions afterwards.
func (s *Service) Cerrar() {
	s.parar()
	s.mu.Lock()
	vivas := make([]*corrida, 0, len(s.activa))
	for _, c := range s.activa {
		vivas = append(vivas, c)
	}
	s.mu.Unlock()
	for _, c := range vivas {
		<-c.hecho
	}
}

// Reanudar continues the sessions the database says are corriendo and this
// process does not run (the server restarted). It does not accept offers on
// its own: auto_aceptar is not stored, so a session that was waiting keeps
// waiting. It returns how many sessions it took up.
func (s *Service) Reanudar(ctx context.Context) (int, error) {
	db, err := s.envios.DB(ctx)
	if err != nil {
		return 0, err
	}
	rows, err := db.QueryContext(ctx, `
		SELECT s.envio_id::text, s.repartidor_id::text, u.nombre, s.indice_actual, s.intervalo_ms, s.hasta
		FROM sesiones_simulador s JOIN usuarios u ON u.id = s.repartidor_id
		WHERE s.estado = 'corriendo' ORDER BY s.iniciado_en`)
	if err != nil {
		return 0, err
	}
	var pendientes []*corrida
	for rows.Next() {
		var p Parametros
		var rep, nombre string
		var indice int
		if err := rows.Scan(&p.EnvioID, &rep, &nombre, &indice, &p.IntervaloMS, &p.Hasta); err != nil {
			_ = rows.Close()
			return 0, err
		}
		p.AutoAceptar = false
		c, err := s.reservar(p, shipments.Actor{UsuarioID: rep, Rol: string(domain.RoleRepartidor), Nombre: nombre})
		if err != nil {
			continue // already running here
		}
		c.indice = min(indice, len(s.ruta))
		pendientes = append(pendientes, c)
	}
	if err := rows.Close(); err != nil {
		return 0, err
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}
	for _, c := range pendientes {
		go s.correr(c)
	}
	return len(pendientes), nil
}

// ahora is the clock of the shipments service.
func (s *Service) ahora() time.Time { return s.envios.Ahora() }
