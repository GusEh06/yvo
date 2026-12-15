package migrations

import (
	"github.com/GusEh06/yvo/backend/app/facades"
)

// M20261215170000AddUbicacionesRecibidoEn adds ubicaciones.recibido_en, the
// server time a GPS point arrived. The 4 s minimum gap of POST
// /envios/{id}/ubicacion is measured with it, not with the client's
// registrado_en.
type M20261215170000AddUbicacionesRecibidoEn struct{}

// Signature is the migration name.
func (r *M20261215170000AddUbicacionesRecibidoEn) Signature() string {
	return "20261215170000_add_ubicaciones_recibido_en"
}

// Up adds the column (old rows take their registrado_en) and its index.
// Every statement is idempotent.
func (r *M20261215170000AddUbicacionesRecibidoEn) Up() error {
	for _, stmt := range recibidoEnUpStatements {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}

// Down drops what Up created.
func (r *M20261215170000AddUbicacionesRecibidoEn) Down() error {
	for _, stmt := range recibidoEnDownStatements {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}

var recibidoEnUpStatements = []string{
	`ALTER TABLE ubicaciones ADD COLUMN IF NOT EXISTS recibido_en timestamptz`,
	`UPDATE ubicaciones SET recibido_en = registrado_en WHERE recibido_en IS NULL`,
	`ALTER TABLE ubicaciones ALTER COLUMN recibido_en SET DEFAULT now()`,
	`ALTER TABLE ubicaciones ALTER COLUMN recibido_en SET NOT NULL`,
	`CREATE INDEX IF NOT EXISTS ubicaciones_envio_recibido_idx ON ubicaciones (envio_id, recibido_en DESC)`,
}

var recibidoEnDownStatements = []string{
	`DROP INDEX IF EXISTS ubicaciones_envio_recibido_idx`,
	`ALTER TABLE ubicaciones DROP COLUMN IF EXISTS recibido_en`,
}
