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
	"github.com/GusEh06/yvo/backend/app/services/recorrido"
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
	// fija makes every session walk ruta (tests); otherwise each walks its
	// shipment's street route and ruta is only the fallback.
	fija bool

	base   context.Context
	parar  context.CancelFunc
	mu     sync.Mutex
	activa map[string]*corrida
}

// New is the production service: PostgreSQL, photos on local disk, and each
// session walks its shipment's street route (the published Ciudad de Panamá
// route without one).
func New() *Service {
	envios := shipments.New()
	return NewService(envios, assignment.NewService(envios), courier.NewService(envios, courier.Disco{}), nil)
}

// NewService builds the service. A ruta of at least two points is walked by
// every session (tests); without one each session walks its shipment's
// street route, or the published route.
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
	fija := len(ruta) >= 2
	if !fija {
		_, ruta = tariff.RutaDemo()
	}
	base, parar := context.WithCancel(context.Background())
	return &Service{
		envios: envios, asignacion: asignacion, reparto: reparto, ruta: ruta, fija: fija,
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
	c.ruta = s.recorrido(envio.Ruta, p.IntervaloMS, p.VelocidadKmh)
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
		return Inicio{EnvioID: p.EnvioID, Estado: EstadoDetenido, IntervaloMS: p.IntervaloMS, Hasta: p.Hasta, Puntos: len(c.ruta)}, nil
	}
	if c.auto {
		if err := s.preparar(ctx, c); err != nil {
			_ = s.cerrar(ctx, c, EstadoDetenido)
			return fallo(err)
		}
	}
	go s.correr(c)
	return Inicio{EnvioID: p.EnvioID, Estado: EstadoCorriendo, IntervaloMS: p.IntervaloMS, Hasta: p.Hasta, Puntos: len(c.ruta)}, nil
}

// pasoMinimoMS is the least driving time between two points of the walk: a
// fast interval (e2e) only speeds the clock up, it does not shorten steps.
const pasoMinimoMS = 2000

// recorrido is the walk of a session: the shipment's street route cut in
// steps of what the courier drives in one interval at velocidadKmh, so the
// marker follows the streets. Without a route it is the published demo route.
func (s *Service) recorrido(ruta *shipments.Ruta, intervaloMS, velocidadKmh int) []tariff.LatLng {
	if s.fija || ruta == nil || len(ruta.Polyline) < 2 {
		return s.ruta
	}
	if velocidadKmh <= 0 {
		velocidadKmh = VelocidadPorDefectoKmh
	}
	paso := float64(velocidadKmh) / 3.6 * float64(max(intervaloMS, pasoMinimoMS)) / 1000
	puntos := recorrido.Interpolar(ruta.Polyline, paso)
	if len(puntos) < 2 {
		return s.ruta
	}
	return puntos
}

// recorridoDe loads the walk of a stored session.
func (s *Service) recorridoDe(ctx context.Context, envioID string, intervaloMS, velocidadKmh int) ([]tariff.LatLng, error) {
	ruta, err := s.envios.RutaDeEnvio(ctx, envioID)
	if err != nil {
		return nil, err
	}
	return s.recorrido(ruta, intervaloMS, velocidadKmh), nil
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
	var out Sesion
	var velocidad int
	err = db.QueryRowContext(ctx, `
		SELECT envio_id::text, estado, indice_actual, intervalo_ms, hasta, velocidad_kmh
		FROM sesiones_simulador WHERE envio_id = $1`, id).Scan(&out.EnvioID, &out.Estado, &out.IndiceActual, &out.IntervaloMS, &out.Hasta, &velocidad)
	if errors.Is(err, sql.ErrNoRows) {
		return Sesion{}, errSinSesion()
	}
	if err != nil {
		return Sesion{}, err
	}
	s.mu.Lock()
	c := s.activa[id]
	s.mu.Unlock()
	if c != nil {
		out.Puntos = len(c.ruta)
		return out, nil
	}
	ruta, err := s.recorridoDe(ctx, id, out.IntervaloMS, velocidad)
	if err != nil {
		return Sesion{}, err
	}
	out.Puntos = len(ruta)
	return out, nil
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
		SELECT s.envio_id::text, s.repartidor_id::text, u.nombre, s.indice_actual, s.intervalo_ms, s.hasta, s.velocidad_kmh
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
		if err := rows.Scan(&p.EnvioID, &rep, &nombre, &indice, &p.IntervaloMS, &p.Hasta, &p.VelocidadKmh); err != nil {
			_ = rows.Close()
			return 0, err
		}
		p.AutoAceptar = false
		c, err := s.reservar(p, shipments.Actor{UsuarioID: rep, Rol: string(domain.RoleRepartidor), Nombre: nombre})
		if err != nil {
			continue // already running here
		}
		c.indice = indice
		pendientes = append(pendientes, c)
	}
	if err := rows.Close(); err != nil {
		return 0, err
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}
	// A session whose walk cannot be loaded is marked detenido and released;
	// the rest still run.
	arrancadas := 0
	for _, c := range pendientes {
		ruta, err := s.recorridoDe(ctx, c.envioID, int(c.intervalo.Milliseconds()), c.velocidad)
		if err != nil {
			registrar("simulador " + c.envioID + ": no se pudo reanudar: " + err.Error())
			_ = s.cerrar(ctx, c, EstadoDetenido)
			s.soltar(c)
			continue
		}
		c.ruta = ruta
		c.indice = min(c.indice, len(c.ruta))
		go s.correr(c)
		arrancadas++
	}
	return arrancadas, nil
}

// ahora is the clock of the shipments service.
func (s *Service) ahora() time.Time { return s.envios.Ahora() }
