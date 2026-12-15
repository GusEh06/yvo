package migrations

import (
	"github.com/GusEh06/yvo/backend/app/facades"
)

// M20261215150000CreateCourierTables creates ubicaciones from
// specs/data-model.md and the indexes the assignment and the courier flow
// rely on (issues #10 and #11).
type M20261215150000CreateCourierTables struct{}

// Signature is the migration name.
func (r *M20261215150000CreateCourierTables) Signature() string {
	return "20261215150000_create_courier_tables"
}

// Up creates the tables and indexes. Every statement is idempotent.
func (r *M20261215150000CreateCourierTables) Up() error {
	for _, stmt := range courierUpStatements {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}

// Down drops what Up created.
func (r *M20261215150000CreateCourierTables) Down() error {
	for _, stmt := range courierDownStatements {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}

var courierUpStatements = []string{
	`CREATE TABLE IF NOT EXISTS ubicaciones (
		id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
		envio_id uuid NOT NULL REFERENCES envios (id) ON DELETE RESTRICT,
		repartidor_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
		lat numeric(9,6) NOT NULL,
		lng numeric(9,6) NOT NULL,
		rumbo numeric(5,1),
		velocidad_kmh numeric(5,1),
		precision_m numeric(6,1),
		registrado_en timestamptz NOT NULL,
		CONSTRAINT ubicaciones_lat_ck CHECK (lat BETWEEN -90 AND 90),
		CONSTRAINT ubicaciones_lng_ck CHECK (lng BETWEEN -180 AND 180)
	)`,
	`CREATE INDEX IF NOT EXISTS ubicaciones_envio_registrado_idx ON ubicaciones (envio_id, registrado_en DESC)`,
	// "Solo puede tener un envío activo": the database backs the locked check.
	`CREATE UNIQUE INDEX IF NOT EXISTS envios_un_activo_por_repartidor ON envios (repartidor_id)
		WHERE repartidor_id IS NOT NULL AND estado IN ('aceptado', 'recogido', 'en_camino', 'incidencia')`,
	// The offer sweep looks up open offers by expiry.
	`CREATE INDEX IF NOT EXISTS asignaciones_ofrecida_expira_idx ON asignaciones (expira_en) WHERE estado = 'ofrecida'`,
}

var courierDownStatements = []string{
	`DROP INDEX IF EXISTS asignaciones_ofrecida_expira_idx`,
	`DROP INDEX IF EXISTS envios_un_activo_por_repartidor`,
	`DROP TABLE IF EXISTS ubicaciones`,
}
