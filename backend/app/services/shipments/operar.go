package shipments

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/google/uuid"

	"github.com/GusEh06/yvo/backend/app/domain"
)

// Asignacion describes an offer change for the listeners: #12 turns it into
// envio.asignacion, repartidor.oferta and repartidor.oferta_retirada.
type Asignacion struct {
	EnvioID      string  `json:"envio_id"`
	RepartidorID string  `json:"repartidor_id"`
	Modo         string  `json:"modo"`
	Estado       string  `json:"estado"` // ofrecida, aceptada, rechazada, expirada, cancelada
	ExpiraEn     *string `json:"expira_en,omitempty"`
	Motivo       *string `json:"motivo,omitempty"`
}

// Paso is one change to log after the row was updated. An empty Tipo writes
// no timeline row (PATCH, a GPS point, a PIN that got blocked) but still
// reaches the listeners.
type Paso struct {
	Desde, Hacia domain.ShipmentStatus
	Tipo         string
	Metadatos    map[string]any
	Asignacion   *Asignacion
	Ubicacion    *Ubicacion
}

// Operacion runs inside the transaction, with the shipment row locked.
type Operacion func(tx *sql.Tx, cur Envio, now time.Time) ([]Paso, error)

// TrasCommit makes Operar commit what the operation wrote and still return
// Err, for example a wrong PIN that has to count as an attempt.
type TrasCommit struct{ Err error }

func (e *TrasCommit) Error() string {
	if e == nil || e.Err == nil {
		return ""
	}
	return e.Err.Error()
}

// Unwrap returns the wrapped error.
func (e *TrasCommit) Unwrap() error { return e.Err }

// Operar is the locked, conditional unit of work the courier flow (#11) and
// the assignment (#10) build on: SELECT ... FOR UPDATE on the shipment, fn,
// the timeline rows, commit and then the Listener fan-out. With system the
// visibility check is skipped (timers); the actor may then be empty and the
// timeline says "sistema".
func (s *Service) Operar(ctx context.Context, actor Actor, system bool, id string, fn Operacion) (Envio, error) {
	return s.operar(ctx, actor, system, id, fn)
}

func (s *Service) mover(ctx context.Context, actor Actor, id string, fn Operacion) (Envio, error) {
	return s.operar(ctx, actor, false, id, fn)
}

func (s *Service) operar(ctx context.Context, actor Actor, system bool, id string, fn Operacion) (Envio, error) {
	if _, err := uuid.Parse(id); err != nil {
		return Envio{}, errNoEncontrado()
	}
	db, err := s.db(ctx)
	if err != nil {
		return Envio{}, err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return Envio{}, err
	}
	defer func() { _ = tx.Rollback() }()
	if !system {
		if err := visible(ctx, tx, actor, id); err != nil {
			return Envio{}, err
		}
	}
	var one int
	if err := tx.QueryRowContext(ctx, `SELECT 1 FROM envios WHERE id = $1 FOR UPDATE`, id).Scan(&one); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return Envio{}, errNoEncontrado()
		}
		return Envio{}, err
	}
	cur, err := loadEnvio(ctx, tx, id)
	if err != nil {
		return Envio{}, err
	}
	now := s.now()
	pasos, err := fn(tx, cur, now)
	var after error
	if err != nil {
		var tc *TrasCommit
		if !errors.As(err, &tc) {
			return Envio{}, err
		}
		after = tc.Err
	}
	var cambios []Cambio
	for _, p := range pasos {
		var cambio Cambio
		if p.Tipo == "" {
			envio, err := loadEnvio(ctx, tx, id)
			if err != nil {
				return Envio{}, err
			}
			cambio = Cambio{Desde: p.Desde, Hacia: p.Hacia, Envio: envio, ActorID: actor.UsuarioID, ActorRol: actor.Rol}
		} else {
			cambio, err = registrar(ctx, tx, id, p.Desde, p.Hacia, p.Tipo, actor, p.Metadatos, now)
			if err != nil {
				return Envio{}, err
			}
		}
		cambio.Asignacion = p.Asignacion
		cambio.Ubicacion = p.Ubicacion
		cambios = append(cambios, cambio)
	}
	envio, err := loadEnvio(ctx, tx, id)
	if err != nil {
		return Envio{}, err
	}
	if err := tx.Commit(); err != nil {
		return Envio{}, err
	}
	publicar(ctx, cambios)
	return envio, after
}

// DB is the connection the service uses.
func (s *Service) DB(ctx context.Context) (*sql.DB, error) { return s.db(ctx) }

// Ahora is the service clock.
func (s *Service) Ahora() time.Time { return s.now() }

// ActualizarEstado is the conditional UPDATE ... WHERE estado = desde for
// other packages. sets keys are trusted column names.
func ActualizarEstado(ctx context.Context, tx *sql.Tx, id string, desde, hacia domain.ShipmentStatus, now time.Time, sets map[string]any) error {
	return actualizarEstado(ctx, tx, id, desde, hacia, now, sets)
}

// LiberarRepartidor puts the courier back to disponible unless another
// active shipment keeps them ocupado.
func LiberarRepartidor(ctx context.Context, tx *sql.Tx, repartidorID, envioID string) error {
	return liberarRepartidor(ctx, tx, repartidorID, envioID)
}

// OfertaDuracion is OFERTA_SEGUNDOS (180 s by default).
func OfertaDuracion() time.Duration { return ofertaDuracion() }

// ErrNoEncontrado is the 404 of a shipment the caller cannot see.
func ErrNoEncontrado() *Error { return errNoEncontrado() }

// ErrCampo is a 422 VALIDACION with one field.
func ErrCampo(campo, mensaje string) *Error { return errCampo(campo, mensaje) }

// ErrCampos is a 422 VALIDACION with several fields.
func ErrCampos(campos []Campo) *Error { return errCampos(campos) }
