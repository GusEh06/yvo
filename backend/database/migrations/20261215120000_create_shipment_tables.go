package migrations

import (
	"github.com/GusEh06/yvo/backend/app/facades"
)

// M20261215120000CreateShipmentTables creates envios, eventos_envio,
// asignaciones and pagos from specs/data-model.md (issue #9).
type M20261215120000CreateShipmentTables struct{}

// Signature is the migration name.
func (r *M20261215120000CreateShipmentTables) Signature() string {
	return "20261215120000_create_shipment_tables"
}

// Up creates the shipment tables. Every statement is idempotent.
func (r *M20261215120000CreateShipmentTables) Up() error {
	for _, stmt := range shipmentUpStatements {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}

// Down drops the shipment tables.
func (r *M20261215120000CreateShipmentTables) Down() error {
	for _, stmt := range shipmentDownStatements {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}

var shipmentUpStatements = []string{
	`CREATE TABLE IF NOT EXISTS envios (
		id uuid PRIMARY KEY,
		codigo text NOT NULL,
		token_rastreo text,
		cotizacion_id uuid REFERENCES cotizaciones (id) ON DELETE RESTRICT,
		tarifa_id uuid REFERENCES tarifas (id) ON DELETE RESTRICT,
		usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
		negocio_id uuid REFERENCES negocios (id) ON DELETE RESTRICT,
		sucursal_id uuid REFERENCES sucursales (id) ON DELETE RESTRICT,
		repartidor_id uuid REFERENCES usuarios (id) ON DELETE RESTRICT,
		estado text NOT NULL,
		origen jsonb NOT NULL,
		destino jsonb NOT NULL,
		destinatario_nombre text NOT NULL,
		destinatario_telefono text NOT NULL,
		contenido text NOT NULL,
		notas text,
		tamano text NOT NULL,
		valor_declarado numeric(12,2) NOT NULL,
		quiere_seguro boolean NOT NULL,
		monto_total numeric(12,2),
		moneda char(3) NOT NULL DEFAULT 'PAB',
		pin_hash text,
		pin_intentos integer NOT NULL DEFAULT 0,
		pin_bloqueado boolean NOT NULL DEFAULT false,
		foto_recogida_url text,
		foto_entrega_url text,
		motivo_cancelacion text,
		confirmado_en timestamptz,
		asignado_en timestamptz,
		aceptado_en timestamptz,
		recogido_en timestamptz,
		en_camino_en timestamptz,
		entregado_en timestamptz,
		cancelado_en timestamptz,
		creado_en timestamptz NOT NULL DEFAULT now(),
		actualizado_en timestamptz NOT NULL DEFAULT now(),
		CONSTRAINT envios_estado_ck CHECK (estado IN (
			'borrador', 'cotizado', 'confirmado', 'asignado', 'aceptado',
			'recogido', 'en_camino', 'entregado', 'cancelado', 'incidencia'
		)),
		CONSTRAINT envios_codigo_ck CHECK (codigo ~ '^YVO-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$'),
		CONSTRAINT envios_token_ck CHECK (token_rastreo IS NULL OR token_rastreo ~ '^trk_[A-Za-z0-9_-]{22}$'),
		CONSTRAINT envios_tamano_ck CHECK (tamano IN ('sobre', 'pequeno', 'mediano', 'grande')),
		CONSTRAINT envios_contenido_ck CHECK (char_length(contenido) BETWEEN 1 AND 140),
		CONSTRAINT envios_borrador_ck CHECK (
			(estado = 'borrador' AND monto_total IS NULL)
			OR (estado <> 'borrador' AND cotizacion_id IS NOT NULL AND monto_total IS NOT NULL)
			OR (estado = 'cancelado')
		),
		CONSTRAINT envios_monto_ck CHECK (monto_total IS NULL OR monto_total >= 0),
		CONSTRAINT envios_pin_intentos_ck CHECK (pin_intentos >= 0)
	)`,
	`CREATE UNIQUE INDEX IF NOT EXISTS envios_codigo_unique ON envios (codigo)`,
	`CREATE UNIQUE INDEX IF NOT EXISTS envios_token_rastreo_unique ON envios (token_rastreo) WHERE token_rastreo IS NOT NULL`,
	`CREATE UNIQUE INDEX IF NOT EXISTS envios_cotizacion_unique ON envios (cotizacion_id) WHERE cotizacion_id IS NOT NULL`,
	`CREATE INDEX IF NOT EXISTS envios_estado_creado_idx ON envios (estado, creado_en DESC)`,
	`CREATE INDEX IF NOT EXISTS envios_negocio_confirmado_idx ON envios (negocio_id, confirmado_en DESC) WHERE negocio_id IS NOT NULL`,
	`CREATE INDEX IF NOT EXISTS envios_sucursal_creado_idx ON envios (sucursal_id, creado_en DESC)`,
	`CREATE INDEX IF NOT EXISTS envios_repartidor_estado_idx ON envios (repartidor_id, estado)`,
	`CREATE INDEX IF NOT EXISTS envios_usuario_creado_idx ON envios (usuario_id, creado_en DESC)`,
	`CREATE TABLE IF NOT EXISTS eventos_envio (
		id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
		envio_id uuid NOT NULL REFERENCES envios (id) ON DELETE RESTRICT,
		tipo text NOT NULL,
		actor_id uuid,
		actor_rol text,
		mensaje text NOT NULL,
		publico boolean NOT NULL DEFAULT true,
		metadatos jsonb NOT NULL DEFAULT '{}'::jsonb,
		ocurrido_en timestamptz NOT NULL DEFAULT now(),
		CONSTRAINT eventos_envio_tipo_ck CHECK (tipo IN (
			'cotizado', 'confirmado', 'asignado', 'aceptado', 'rechazado', 'recogido',
			'en_camino', 'entregado', 'cancelado', 'incidencia', 'incidencia_resuelta',
			'pin_regenerado', 'ticket_abierto'
		))
	)`,
	`CREATE INDEX IF NOT EXISTS eventos_envio_envio_ocurrido_idx ON eventos_envio (envio_id, ocurrido_en)`,
	`CREATE TABLE IF NOT EXISTS asignaciones (
		id uuid PRIMARY KEY,
		envio_id uuid NOT NULL REFERENCES envios (id) ON DELETE RESTRICT,
		repartidor_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
		modo text NOT NULL,
		estado text NOT NULL,
		motivo text,
		ofrecida_en timestamptz NOT NULL,
		responde_en timestamptz,
		expira_en timestamptz NOT NULL,
		CONSTRAINT asignaciones_modo_ck CHECK (modo IN ('manual', 'automatico')),
		CONSTRAINT asignaciones_estado_ck CHECK (estado IN ('ofrecida', 'aceptada', 'rechazada', 'expirada', 'cancelada'))
	)`,
	`CREATE INDEX IF NOT EXISTS asignaciones_repartidor_estado_idx ON asignaciones (repartidor_id, estado)`,
	`CREATE INDEX IF NOT EXISTS asignaciones_envio_ofrecida_idx ON asignaciones (envio_id, ofrecida_en DESC)`,
	`CREATE UNIQUE INDEX IF NOT EXISTS asignaciones_una_abierta ON asignaciones (envio_id) WHERE estado = 'ofrecida'`,
	`CREATE TABLE IF NOT EXISTS pagos (
		id uuid PRIMARY KEY,
		envio_id uuid NOT NULL REFERENCES envios (id) ON DELETE RESTRICT,
		usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
		proveedor text NOT NULL,
		modo text NOT NULL,
		stripe_payment_intent_id text,
		monto numeric(12,2) NOT NULL,
		moneda char(3) NOT NULL DEFAULT 'PAB',
		estado text NOT NULL,
		creado_en timestamptz NOT NULL DEFAULT now(),
		actualizado_en timestamptz NOT NULL DEFAULT now(),
		CONSTRAINT pagos_envio_unique UNIQUE (envio_id),
		CONSTRAINT pagos_proveedor_ck CHECK (proveedor IN ('stripe')),
		CONSTRAINT pagos_modo_ck CHECK (modo IN ('mock', 'stripe')),
		CONSTRAINT pagos_estado_ck CHECK (estado IN ('requiere_accion', 'pagado', 'fallido', 'reembolsado', 'no_aplica'))
	)`,
}

var shipmentDownStatements = []string{
	`DROP TABLE IF EXISTS pagos`,
	`DROP TABLE IF EXISTS asignaciones`,
	`DROP TABLE IF EXISTS eventos_envio`,
	`DROP TABLE IF EXISTS envios`,
}
