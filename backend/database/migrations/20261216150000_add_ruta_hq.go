package migrations

import (
	"github.com/GusEh06/yvo/backend/app/facades"
)

// M20261216150000AddRutaHq marks the cached routes of pares_celda that are a
// HIGH_QUALITY street polyline. The others (straight, overview, hand-drawn
// demo route) are re-measured once a real maps provider is configured.
type M20261216150000AddRutaHq struct{}

// Signature is the migration name.
func (r *M20261216150000AddRutaHq) Signature() string {
	return "20261216150000_add_ruta_hq"
}

// Up adds the column. It is idempotent.
func (r *M20261216150000AddRutaHq) Up() error {
	return facades.DB().Statement(`ALTER TABLE pares_celda ADD COLUMN IF NOT EXISTS ruta_hq boolean NOT NULL DEFAULT false`)
}

// Down drops the column.
func (r *M20261216150000AddRutaHq) Down() error {
	return facades.DB().Statement(`ALTER TABLE pares_celda DROP COLUMN IF EXISTS ruta_hq`)
}
