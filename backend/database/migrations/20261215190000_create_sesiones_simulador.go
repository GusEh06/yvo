package migrations

import (
	"github.com/GusEh06/yvo/backend/app/facades"
)

// M20261215190000CreateSesionesSimulador creates sesiones_simulador from
// specs/data-model.md: one row per shipment the server-side simulator
// animates (issue #52).
type M20261215190000CreateSesionesSimulador struct{}

// Signature is the migration name.
func (r *M20261215190000CreateSesionesSimulador) Signature() string {
	return "20261215190000_create_sesiones_simulador"
}

// Up creates the table. Every statement is idempotent.
func (r *M20261215190000CreateSesionesSimulador) Up() error {
	for _, stmt := range sesionesSimuladorUpStatements {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}

// Down drops what Up created.
func (r *M20261215190000CreateSesionesSimulador) Down() error {
	for _, stmt := range sesionesSimuladorDownStatements {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}

var sesionesSimuladorUpStatements = []string{
	`CREATE TABLE IF NOT EXISTS sesiones_simulador (
		id uuid PRIMARY KEY,
		envio_id uuid NOT NULL UNIQUE REFERENCES envios (id) ON DELETE RESTRICT,
		repartidor_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
		estado text NOT NULL,
		indice_actual integer NOT NULL DEFAULT 0,
		intervalo_ms integer NOT NULL,
		hasta text NOT NULL,
		iniciado_en timestamptz NOT NULL,
		actualizado_en timestamptz NOT NULL,
		CONSTRAINT sesiones_simulador_estado_ck CHECK (estado IN ('corriendo', 'detenido', 'completado')),
		CONSTRAINT sesiones_simulador_hasta_ck CHECK (hasta IN ('recogido', 'en_camino')),
		CONSTRAINT sesiones_simulador_indice_ck CHECK (indice_actual >= 0),
		CONSTRAINT sesiones_simulador_intervalo_ck CHECK (intervalo_ms > 0)
	)`,
	// The restart looks up the sessions that were running.
	`CREATE INDEX IF NOT EXISTS sesiones_simulador_corriendo_idx ON sesiones_simulador (estado) WHERE estado = 'corriendo'`,
}

var sesionesSimuladorDownStatements = []string{
	`DROP INDEX IF EXISTS sesiones_simulador_corriendo_idx`,
	`DROP TABLE IF EXISTS sesiones_simulador`,
}
