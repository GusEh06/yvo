package simulator

import (
	"context"
	"database/sql"
	"errors"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

func (s *Service) estadoEnvio(ctx context.Context, id string) (string, error) {
	db, err := s.envios.DB(ctx)
	if err != nil {
		return "", err
	}
	var estado string
	err = db.QueryRowContext(ctx, `SELECT estado FROM envios WHERE id = $1`, id).Scan(&estado)
	if errors.Is(err, sql.ErrNoRows) {
		return "", shipments.ErrNoEncontrado()
	}
	return estado, err
}

// elegirSimulado is the active simulated courier, a disponible one first,
// then the lowest id.
func (s *Service) elegirSimulado(ctx context.Context) (shipments.Actor, error) {
	return s.cargarSimulado(ctx, `
		SELECT u.id::text, u.nombre FROM repartidores r JOIN usuarios u ON u.id = r.usuario_id
		WHERE r.es_simulado AND u.rol = 'repartidor' AND u.estado = 'activo'
		ORDER BY (r.estado_operativo = 'disponible') DESC, u.id LIMIT 1`)
}

// simulado checks that id is an active simulated courier.
func (s *Service) simulado(ctx context.Context, id string) (shipments.Actor, error) {
	return s.cargarSimulado(ctx, `
		SELECT u.id::text, u.nombre FROM repartidores r JOIN usuarios u ON u.id = r.usuario_id
		WHERE r.es_simulado AND u.rol = 'repartidor' AND u.estado = 'activo' AND u.id = $1`, id)
}

func (s *Service) cargarSimulado(ctx context.Context, query string, args ...any) (shipments.Actor, error) {
	db, err := s.envios.DB(ctx)
	if err != nil {
		return shipments.Actor{}, err
	}
	actor := shipments.Actor{Rol: string(domain.RoleRepartidor)}
	err = db.QueryRowContext(ctx, query, args...).Scan(&actor.UsuarioID, &actor.Nombre)
	if errors.Is(err, sql.ErrNoRows) {
		if len(args) == 0 {
			return shipments.Actor{}, &shipments.Error{Status: 409, Code: "SIN_REPARTIDOR", Message: "No hay un repartidor simulado activo."}
		}
		return shipments.Actor{}, errConflicto("El envío tiene que estar confirmado o asignado al repartidor simulado.")
	}
	return actor, err
}

// guardarSesion creates the session row, or restarts the one of a previous run.
func (s *Service) guardarSesion(ctx context.Context, c *corrida) error {
	db, err := s.envios.DB(ctx)
	if err != nil {
		return err
	}
	now := s.ahora()
	_, err = db.ExecContext(ctx, `
		INSERT INTO sesiones_simulador (id, envio_id, repartidor_id, estado, indice_actual, intervalo_ms, hasta, iniciado_en, actualizado_en, velocidad_kmh)
		VALUES ($1, $2, $3, 'corriendo', 0, $4, $5, $6, $6, $7)
		ON CONFLICT (envio_id) DO UPDATE SET
			repartidor_id = EXCLUDED.repartidor_id, estado = 'corriendo', indice_actual = 0,
			intervalo_ms = EXCLUDED.intervalo_ms, hasta = EXCLUDED.hasta, velocidad_kmh = EXCLUDED.velocidad_kmh,
			iniciado_en = EXCLUDED.iniciado_en, actualizado_en = EXCLUDED.actualizado_en`,
		newID(), c.envioID, c.actor.UsuarioID, c.intervalo.Milliseconds(), c.hasta, now, c.velocidad)
	return err
}

// avanzar stores the next point of a running session.
func (s *Service) avanzar(ctx context.Context, c *corrida) error {
	db, err := s.envios.DB(ctx)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `
		UPDATE sesiones_simulador SET indice_actual = $2, actualizado_en = $3
		WHERE envio_id = $1 AND estado = 'corriendo'`, c.envioID, c.indice, s.ahora())
	return err
}

// cerrar ends a running session with its final estado.
func (s *Service) cerrar(ctx context.Context, c *corrida, estado string) error {
	db, err := s.envios.DB(ctx)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `
		UPDATE sesiones_simulador SET estado = $2, indice_actual = $3, actualizado_en = $4
		WHERE envio_id = $1 AND estado = 'corriendo'`, c.envioID, estado, c.indice, s.ahora())
	return err
}

// detenerFila marks a running session detenido.
func (s *Service) detenerFila(ctx context.Context, envioID string) error {
	db, err := s.envios.DB(ctx)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `
		UPDATE sesiones_simulador SET estado = 'detenido', actualizado_en = $2
		WHERE envio_id = $1 AND estado = 'corriendo'`, envioID, s.ahora())
	return err
}
