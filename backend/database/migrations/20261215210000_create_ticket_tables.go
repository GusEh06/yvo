package migrations

import (
	"github.com/GusEh06/yvo/backend/app/facades"
)

// M20261215210000CreateTicketTables creates tickets and mensajes_ticket from
// specs/data-model.md (issue #19).
type M20261215210000CreateTicketTables struct{}

// Signature is the migration name.
func (r *M20261215210000CreateTicketTables) Signature() string {
	return "20261215210000_create_ticket_tables"
}

// Up creates the tables. Every statement is idempotent.
func (r *M20261215210000CreateTicketTables) Up() error {
	for _, stmt := range ticketUpStatements {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}

// Down drops what Up created.
func (r *M20261215210000CreateTicketTables) Down() error {
	for _, stmt := range ticketDownStatements {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}

var ticketUpStatements = []string{
	`CREATE TABLE IF NOT EXISTS tickets (
		id uuid PRIMARY KEY,
		envio_id uuid NOT NULL REFERENCES envios (id) ON DELETE RESTRICT,
		abierto_por uuid NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
		asignado_a uuid NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
		asunto text NOT NULL,
		categoria text NOT NULL,
		estado text NOT NULL,
		prioridad text NOT NULL DEFAULT 'normal',
		creado_en timestamptz NOT NULL,
		actualizado_en timestamptz NOT NULL,
		CONSTRAINT tickets_categoria_ck CHECK (categoria IN ('donde_esta', 'dano', 'pago', 'otro')),
		CONSTRAINT tickets_estado_ck CHECK (estado IN ('abierto', 'en_atencion', 'resuelto', 'cerrado')),
		CONSTRAINT tickets_prioridad_ck CHECK (prioridad IN ('normal', 'alta'))
	)`,
	`CREATE INDEX IF NOT EXISTS tickets_estado_creado_idx ON tickets (estado, creado_en)`,
	`CREATE INDEX IF NOT EXISTS tickets_envio_idx ON tickets (envio_id)`,
	// "Un ticket abierto o en_atencion es como máximo uno por envio_id"
	// (data-model, Integridad): the database keeps it even if two requests race.
	`CREATE UNIQUE INDEX IF NOT EXISTS tickets_un_abierto_por_envio_idx ON tickets (envio_id) WHERE estado IN ('abierto', 'en_atencion')`,
	`CREATE TABLE IF NOT EXISTS mensajes_ticket (
		id uuid PRIMARY KEY,
		ticket_id uuid NOT NULL REFERENCES tickets (id) ON DELETE RESTRICT,
		autor_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
		cuerpo text NOT NULL,
		creado_en timestamptz NOT NULL,
		CONSTRAINT mensajes_ticket_cuerpo_ck CHECK (length(btrim(cuerpo)) > 0)
	)`,
	`CREATE INDEX IF NOT EXISTS mensajes_ticket_ticket_creado_idx ON mensajes_ticket (ticket_id, creado_en)`,
}

var ticketDownStatements = []string{
	`DROP TABLE IF EXISTS mensajes_ticket`,
	`DROP INDEX IF EXISTS tickets_un_abierto_por_envio_idx`,
	`DROP TABLE IF EXISTS tickets`,
}
