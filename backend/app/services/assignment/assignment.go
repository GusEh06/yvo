package assignment

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// Modes of POST /envios/{id}/asignar and of asignaciones.modo.
const (
	ModoManual     = "manual"
	ModoAutomatico = "automatico"
)

// MotivoExpirada is asignaciones.motivo and the timeline motivo of an offer
// nobody answered within OFERTA_SEGUNDOS.
const MotivoExpirada = "expirada"

// MotivoFueraDeTurno withdraws the open offers of a courier who goes off shift.
const MotivoFueraDeTurno = "fuera_de_turno"

// Service runs the assignment use cases.
type Service struct {
	envios *shipments.Service
}

// New is the production service.
func New() *Service { return NewService(shipments.New()) }

// NewService builds the service on top of a shipments service (its DB and clock).
func NewService(envios *shipments.Service) *Service {
	if envios == nil {
		envios = shipments.New()
	}
	return &Service{envios: envios}
}

// AsignarInput is POST /api/v1/envios/{id}/asignar.
type AsignarInput struct {
	Modo         string  `json:"modo"`
	RepartidorID *string `json:"repartidor_id"`
}

// Oferta is one item of GET /repartidor/ofertas: the Envio plus expira_en.
type Oferta struct {
	shipments.Envio
	ExpiraEn string `json:"expira_en"`
}

func errSinRepartidor() *shipments.Error {
	return &shipments.Error{Status: 409, Code: "SIN_REPARTIDOR", Message: "No hay repartidores disponibles en este momento. Inténtalo en un rato."}
}

func errConflicto(message string) *shipments.Error {
	return &shipments.Error{Status: 409, Code: "CONFLICTO", Message: message}
}

func errOfertaVencida(desde, hacia domain.ShipmentStatus) *shipments.Error {
	e := shipments.ErrTransicion(desde, hacia)
	e.Message = "La oferta ya venció."
	return e
}

// Asignar offers the shipment to a courier. Manual: the chosen courier must
// be an active, disponible repartidor. Automatic: the nearest disponible
// courier with a known position, in a straight line to the origin door; the
// tie goes to the lowest usuario_id. 409 SIN_REPARTIDOR leaves it confirmado.
func (s *Service) Asignar(ctx context.Context, actor shipments.Actor, id string, in AsignarInput) (shipments.Envio, error) {
	modo := strings.TrimSpace(in.Modo)
	var elegido string
	switch modo {
	case ModoManual:
		if in.RepartidorID == nil || strings.TrimSpace(*in.RepartidorID) == "" {
			return shipments.Envio{}, shipments.ErrCampo("repartidor_id", "Elige un repartidor.")
		}
		elegido = strings.TrimSpace(*in.RepartidorID)
		if _, err := uuid.Parse(elegido); err != nil {
			return shipments.Envio{}, shipments.ErrCampo("repartidor_id", "No encontramos ese repartidor.")
		}
	case ModoAutomatico:
	default:
		return shipments.Envio{}, shipments.ErrCampo("modo", "El modo es manual o automatico.")
	}
	if _, err := s.VencerOfertas(ctx, id); err != nil {
		return shipments.Envio{}, err
	}
	return s.envios.Operar(ctx, actor, false, id, func(tx *sql.Tx, cur shipments.Envio, now time.Time) ([]shipments.Paso, error) {
		desde := domain.ShipmentStatus(cur.Estado)
		if !domain.TransitionAllowed(desde, domain.ShipmentAssigned, shipments.Relacion(actor, cur), cur.FotoRecogidaURL != nil) {
			return nil, shipments.ErrTransicion(desde, domain.ShipmentAssigned)
		}
		repartidor := elegido
		if modo == ModoManual {
			if err := bloquearManual(ctx, tx, repartidor); err != nil {
				return nil, err
			}
		} else {
			var err error
			if repartidor, err = masCercano(ctx, tx, cur.Origen.Lat, cur.Origen.Lng); err != nil {
				return nil, err
			}
		}
		if err := shipments.ActualizarEstado(ctx, tx, cur.ID, desde, domain.ShipmentAssigned, now, nil); err != nil {
			return nil, err
		}
		expira := now.Add(shipments.OfertaDuracion())
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO asignaciones (id, envio_id, repartidor_id, modo, estado, ofrecida_en, expira_en)
			VALUES ($1, $2, $3, $4, 'ofrecida', $5, $6)`,
			uuid.NewString(), cur.ID, repartidor, modo, now, expira); err != nil {
			return nil, err
		}
		exp := tariff.FormatTime(expira)
		return []shipments.Paso{{
			Desde: desde, Hacia: domain.ShipmentAssigned, Tipo: domain.EventoAsignado,
			Metadatos:  map[string]any{"modo": modo},
			Asignacion: &shipments.Asignacion{EnvioID: cur.ID, RepartidorID: repartidor, Modo: modo, Estado: "ofrecida", ExpiraEn: &exp},
		}}, nil
	})
}

// bloquearManual locks the chosen courier and checks it can take an offer.
func bloquearManual(ctx context.Context, tx *sql.Tx, repartidorID string) error {
	var rol, estado, operativo string
	err := tx.QueryRowContext(ctx, `
		SELECT u.rol, u.estado, r.estado_operativo
		FROM usuarios u JOIN repartidores r ON r.usuario_id = u.id
		WHERE u.id = $1 FOR UPDATE OF r`, repartidorID).Scan(&rol, &estado, &operativo)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && rol != string(domain.RoleRepartidor)) {
		return shipments.ErrCampo("repartidor_id", "No encontramos ese repartidor.")
	}
	if err != nil {
		return err
	}
	if estado != domain.EstadoActivo || operativo != domain.EstadoOperativoDisponible {
		return shipments.ErrCampo("repartidor_id", "Ese repartidor no está disponible.")
	}
	return nil
}

// masCercano locks every candidate (in usuario_id order, so two automatic
// assignments cannot deadlock) and returns the nearest one.
func masCercano(ctx context.Context, tx *sql.Tx, lat, lng float64) (string, error) {
	rows, err := tx.QueryContext(ctx, `
		SELECT r.usuario_id::text, r.lat::float8, r.lng::float8
		FROM repartidores r JOIN usuarios u ON u.id = r.usuario_id
		WHERE u.rol = 'repartidor' AND u.estado = 'activo' AND r.estado_operativo = 'disponible'
		AND r.lat IS NOT NULL AND r.lng IS NOT NULL
		ORDER BY r.usuario_id
		FOR UPDATE OF r`)
	if err != nil {
		return "", err
	}
	defer func() { _ = rows.Close() }()
	var (
		mejor  string
		metros int64
	)
	for rows.Next() {
		var (
			id         string
			rLat, rLng float64
		)
		if err := rows.Scan(&id, &rLat, &rLng); err != nil {
			return "", err
		}
		m := domain.MetrosRedondeados(domain.DistanciaKm(lat, lng, rLat, rLng))
		if mejor == "" || m < metros || (m == metros && id < mejor) {
			mejor, metros = id, m
		}
	}
	if err := rows.Err(); err != nil {
		return "", err
	}
	if mejor == "" {
		return "", errSinRepartidor()
	}
	return mejor, nil
}

// Ofertas lists the open, unexpired offers of the courier, oldest first.
func (s *Service) Ofertas(ctx context.Context, actor shipments.Actor) ([]Oferta, error) {
	if _, err := s.VencerOfertas(ctx, ""); err != nil {
		return nil, err
	}
	db, err := s.envios.DB(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := db.QueryContext(ctx, `
		SELECT envio_id::text, expira_en FROM asignaciones
		WHERE repartidor_id = $1 AND estado = 'ofrecida' AND expira_en > $2
		ORDER BY ofrecida_en ASC, id ASC`, actor.UsuarioID, s.envios.Ahora())
	if err != nil {
		return nil, err
	}
	type fila struct {
		id     string
		expira time.Time
	}
	var filas []fila
	for rows.Next() {
		var f fila
		if err := rows.Scan(&f.id, &f.expira); err != nil {
			_ = rows.Close()
			return nil, err
		}
		filas = append(filas, f)
	}
	if err := rows.Close(); err != nil {
		return nil, err
	}
	out := []Oferta{}
	for _, f := range filas {
		envio, err := s.envios.Ver(ctx, actor, f.id)
		var se *shipments.Error
		if errors.As(err, &se) && se.Status == 404 {
			continue
		}
		if err != nil {
			return nil, err
		}
		out = append(out, Oferta{Envio: envio, ExpiraEn: tariff.FormatTime(f.expira)})
	}
	return out, nil
}

// ofertaVencidaPara answers 409 with "La oferta ya venció" when the newest
// offer of this shipment to the courier expired and nothing is open for them.
func (s *Service) ofertaVencidaPara(ctx context.Context, actor shipments.Actor, id string, hacia domain.ShipmentStatus) error {
	if _, err := uuid.Parse(id); err != nil {
		return shipments.ErrNoEncontrado()
	}
	db, err := s.envios.DB(ctx)
	if err != nil {
		return err
	}
	var estadoOferta, estadoEnvio string
	err = db.QueryRowContext(ctx, `
		SELECT a.estado, e.estado FROM asignaciones a JOIN envios e ON e.id = a.envio_id
		WHERE a.envio_id = $1 AND a.repartidor_id = $2
		ORDER BY a.ofrecida_en DESC, a.id DESC LIMIT 1`, id, actor.UsuarioID).Scan(&estadoOferta, &estadoEnvio)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if estadoOferta == "expirada" {
		return errOfertaVencida(domain.ShipmentStatus(estadoEnvio), hacia)
	}
	return nil
}

// Aceptar is POST /repartidor/ofertas/{id}/aceptar: asignado to aceptado,
// the courier becomes ocupado. A courier with an active shipment gets 409
// CONFLICTO; the courier row is locked so two accepts cannot both win.
func (s *Service) Aceptar(ctx context.Context, actor shipments.Actor, id string) (shipments.Envio, error) {
	if _, err := s.VencerOfertas(ctx, id); err != nil {
		return shipments.Envio{}, err
	}
	if err := s.ofertaVencidaPara(ctx, actor, id, domain.ShipmentAccepted); err != nil {
		return shipments.Envio{}, err
	}
	return s.envios.Operar(ctx, actor, false, id, func(tx *sql.Tx, cur shipments.Envio, now time.Time) ([]shipments.Paso, error) {
		desde := domain.ShipmentStatus(cur.Estado)
		if !domain.TransitionAllowed(desde, domain.ShipmentAccepted, shipments.Relacion(actor, cur), cur.FotoRecogidaURL != nil) {
			return nil, shipments.ErrTransicion(desde, domain.ShipmentAccepted)
		}
		var operativo string
		err := tx.QueryRowContext(ctx, `SELECT estado_operativo FROM repartidores WHERE usuario_id = $1 FOR UPDATE`, actor.UsuarioID).Scan(&operativo)
		if errors.Is(err, sql.ErrNoRows) {
			return nil, shipments.ErrTransicion(desde, domain.ShipmentAccepted)
		}
		if err != nil {
			return nil, err
		}
		activo, err := tieneActivo(ctx, tx, actor.UsuarioID)
		if err != nil {
			return nil, err
		}
		if activo || operativo == domain.EstadoOperativoOcupado {
			return nil, errConflicto("Ya tienes un envío activo. Termínalo antes de aceptar otro.")
		}
		if operativo != domain.EstadoOperativoDisponible {
			return nil, errConflicto("Ponte disponible para aceptar ofertas.")
		}
		var modo string
		err = tx.QueryRowContext(ctx, `
			UPDATE asignaciones SET estado = 'aceptada', responde_en = $3
			WHERE envio_id = $1 AND repartidor_id = $2 AND estado = 'ofrecida' AND expira_en > $3
			RETURNING modo`, cur.ID, actor.UsuarioID, now).Scan(&modo)
		if errors.Is(err, sql.ErrNoRows) {
			return nil, shipments.ErrTransicion(desde, domain.ShipmentAccepted)
		}
		if err != nil {
			return nil, err
		}
		if err := shipments.ActualizarEstado(ctx, tx, cur.ID, desde, domain.ShipmentAccepted, now, map[string]any{"repartidor_id": actor.UsuarioID}); err != nil {
			return nil, err
		}
		if _, err := tx.ExecContext(ctx, `UPDATE repartidores SET estado_operativo = 'ocupado' WHERE usuario_id = $1`, actor.UsuarioID); err != nil {
			return nil, err
		}
		return []shipments.Paso{{
			Desde: desde, Hacia: domain.ShipmentAccepted, Tipo: domain.EventoAceptado,
			Asignacion: &shipments.Asignacion{EnvioID: cur.ID, RepartidorID: actor.UsuarioID, Modo: modo, Estado: "aceptada"},
		}}, nil
	})
}

// Rechazar is POST /repartidor/ofertas/{id}/rechazar: asignado back to confirmado.
func (s *Service) Rechazar(ctx context.Context, actor shipments.Actor, id, motivo string) error {
	motivo = strings.TrimSpace(motivo)
	if utf8.RuneCountInString(motivo) > 280 {
		return shipments.ErrCampo("motivo", "El motivo va hasta 280 caracteres.")
	}
	if _, err := s.VencerOfertas(ctx, id); err != nil {
		return err
	}
	if err := s.ofertaVencidaPara(ctx, actor, id, domain.ShipmentConfirmed); err != nil {
		return err
	}
	_, err := s.envios.Operar(ctx, actor, false, id, func(tx *sql.Tx, cur shipments.Envio, now time.Time) ([]shipments.Paso, error) {
		desde := domain.ShipmentStatus(cur.Estado)
		if desde != domain.ShipmentAssigned || !domain.TransitionAllowed(desde, domain.ShipmentConfirmed, shipments.Relacion(actor, cur), cur.FotoRecogidaURL != nil) {
			return nil, shipments.ErrTransicion(desde, domain.ShipmentConfirmed)
		}
		var guardado any
		if motivo != "" {
			guardado = motivo
		}
		var modo string
		err := tx.QueryRowContext(ctx, `
			UPDATE asignaciones SET estado = 'rechazada', responde_en = $3, motivo = $4
			WHERE envio_id = $1 AND repartidor_id = $2 AND estado = 'ofrecida'
			RETURNING modo`, cur.ID, actor.UsuarioID, now, guardado).Scan(&modo)
		if errors.Is(err, sql.ErrNoRows) {
			return nil, shipments.ErrTransicion(desde, domain.ShipmentConfirmed)
		}
		if err != nil {
			return nil, err
		}
		if err := shipments.ActualizarEstado(ctx, tx, cur.ID, desde, domain.ShipmentConfirmed, now, nil); err != nil {
			return nil, err
		}
		meta := map[string]any{}
		asig := &shipments.Asignacion{EnvioID: cur.ID, RepartidorID: actor.UsuarioID, Modo: modo, Estado: "rechazada"}
		if motivo != "" {
			meta["motivo"] = motivo
			asig.Motivo = &motivo
		}
		return []shipments.Paso{{Desde: desde, Hacia: domain.ShipmentConfirmed, Tipo: domain.EventoRechazado, Metadatos: meta, Asignacion: asig}}, nil
	})
	return err
}

// VencerOfertas withdraws every open offer past expira_en (only the one of
// envioID when it is not empty): the offer becomes expirada, the shipment
// goes back to confirmado as the system and the timeline gets a rechazado
// row with motivo "expirada". It returns how many offers it withdrew. It is
// called lazily before reading or answering offers and by the sweep.
func (s *Service) VencerOfertas(ctx context.Context, envioID string) (int, error) {
	db, err := s.envios.DB(ctx)
	if err != nil {
		return 0, err
	}
	query := `SELECT envio_id::text FROM asignaciones WHERE estado = 'ofrecida' AND expira_en <= $1`
	args := []any{s.envios.Ahora()}
	if envioID != "" {
		if _, err := uuid.Parse(envioID); err != nil {
			return 0, nil
		}
		query += ` AND envio_id = $2`
		args = append(args, envioID)
	}
	rows, err := db.QueryContext(ctx, query+` ORDER BY expira_en LIMIT 200`, args...)
	if err != nil {
		return 0, err
	}
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			_ = rows.Close()
			return 0, err
		}
		ids = append(ids, id)
	}
	if err := rows.Close(); err != nil {
		return 0, err
	}
	vencidas := 0
	for _, id := range ids {
		hecho := false
		_, err := s.envios.Operar(ctx, shipments.Actor{}, true, id, func(tx *sql.Tx, cur shipments.Envio, now time.Time) ([]shipments.Paso, error) {
			var repartidor, modo string
			err := tx.QueryRowContext(ctx, `
				UPDATE asignaciones SET estado = 'expirada', responde_en = $2, motivo = $3
				WHERE envio_id = $1 AND estado = 'ofrecida' AND expira_en <= $2
				RETURNING repartidor_id::text, modo`, cur.ID, now, MotivoExpirada).Scan(&repartidor, &modo)
			if errors.Is(err, sql.ErrNoRows) {
				return nil, nil // someone answered first
			}
			if err != nil {
				return nil, err
			}
			hecho = true
			desde := domain.ShipmentStatus(cur.Estado)
			if desde != domain.ShipmentAssigned {
				return nil, nil
			}
			if err := shipments.ActualizarEstado(ctx, tx, cur.ID, desde, domain.ShipmentConfirmed, now, nil); err != nil {
				return nil, err
			}
			motivo := MotivoExpirada
			return []shipments.Paso{{
				Desde: desde, Hacia: domain.ShipmentConfirmed, Tipo: domain.EventoRechazado,
				Metadatos:  map[string]any{"motivo": MotivoExpirada},
				Asignacion: &shipments.Asignacion{EnvioID: cur.ID, RepartidorID: repartidor, Modo: modo, Estado: "expirada", Motivo: &motivo},
			}}, nil
		})
		var se *shipments.Error
		if errors.As(err, &se) {
			continue
		}
		if err != nil {
			return vencidas, err
		}
		if hecho {
			vencidas++
		}
	}
	return vencidas, nil
}

func tieneActivo(ctx context.Context, tx *sql.Tx, repartidorID string) (bool, error) {
	var activo bool
	err := tx.QueryRowContext(ctx, `
		SELECT EXISTS (SELECT 1 FROM envios WHERE repartidor_id = $1
		AND estado IN ('aceptado', 'recogido', 'en_camino', 'incidencia'))`, repartidorID).Scan(&activo)
	return activo, err
}
