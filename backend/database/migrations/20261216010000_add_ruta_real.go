package migrations

import (
	"github.com/GusEh06/yvo/backend/app/facades"
)

// M20261216010000AddRutaReal adds the route duration to pares_celda and the
// remaining distance and ETA to ubicaciones (real route on the map), and the
// speed of a simulator session.
type M20261216010000AddRutaReal struct{}

// Signature is the migration name.
func (r *M20261216010000AddRutaReal) Signature() string {
	return "20261216010000_add_ruta_real"
}

// Up adds the nullable columns. Every statement is idempotent.
func (r *M20261216010000AddRutaReal) Up() error {
	for _, stmt := range []string{
		`ALTER TABLE pares_celda ADD COLUMN IF NOT EXISTS duracion_s integer NULL`,
		`ALTER TABLE ubicaciones ADD COLUMN IF NOT EXISTS distancia_restante_m integer NULL`,
		`ALTER TABLE ubicaciones ADD COLUMN IF NOT EXISTS eta_segundos integer NULL`,
		`ALTER TABLE sesiones_simulador ADD COLUMN IF NOT EXISTS velocidad_kmh integer NOT NULL DEFAULT 35`,
	} {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}

// Down drops the columns.
func (r *M20261216010000AddRutaReal) Down() error {
	for _, stmt := range []string{
		`ALTER TABLE sesiones_simulador DROP COLUMN IF EXISTS velocidad_kmh`,
		`ALTER TABLE ubicaciones DROP COLUMN IF EXISTS eta_segundos`,
		`ALTER TABLE ubicaciones DROP COLUMN IF EXISTS distancia_restante_m`,
		`ALTER TABLE pares_celda DROP COLUMN IF EXISTS duracion_s`,
	} {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}
