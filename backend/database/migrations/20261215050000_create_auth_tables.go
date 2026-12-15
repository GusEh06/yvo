package migrations

import (
	"github.com/GusEh06/yvo/backend/app/facades"
)

type M20261215050000CreateAuthTables struct{}

func (r *M20261215050000CreateAuthTables) Signature() string {
	return "20261215050000_create_auth_tables"
}

func (r *M20261215050000CreateAuthTables) Up() error {
	for _, stmt := range authUpStatements {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}

func (r *M20261215050000CreateAuthTables) Down() error {
	for _, stmt := range authDownStatements {
		if err := facades.DB().Statement(stmt); err != nil {
			return err
		}
	}
	return nil
}

var authUpStatements = []string{
	`CREATE EXTENSION IF NOT EXISTS citext`,
	`CREATE TABLE IF NOT EXISTS usuarios (
		id uuid PRIMARY KEY,
		correo citext NOT NULL,
		telefono text,
		nombre text NOT NULL,
		apellido text NOT NULL,
		hash_contrasena text NOT NULL,
		rol text NOT NULL,
		estado text NOT NULL,
		negocio_id uuid,
		creado_en timestamptz NOT NULL DEFAULT now(),
		actualizado_en timestamptz NOT NULL DEFAULT now(),
		CONSTRAINT usuarios_rol_ck CHECK (rol IN ('persona', 'negocio', 'sucursal', 'repartidor', 'soporte', 'admin')),
		CONSTRAINT usuarios_estado_ck CHECK (estado IN ('activo', 'pendiente', 'suspendido')),
		CONSTRAINT usuarios_rol_negocio_ck CHECK (
			(rol IN ('negocio', 'sucursal') AND negocio_id IS NOT NULL)
			OR (rol NOT IN ('negocio', 'sucursal') AND negocio_id IS NULL)
		)
	)`,
	`CREATE UNIQUE INDEX IF NOT EXISTS usuarios_correo_unique ON usuarios (correo)`,
	`CREATE UNIQUE INDEX IF NOT EXISTS usuarios_telefono_unique ON usuarios (telefono) WHERE telefono IS NOT NULL`,
	`CREATE INDEX IF NOT EXISTS usuarios_negocio_id_idx ON usuarios (negocio_id)`,
	`CREATE TABLE IF NOT EXISTS negocios (
		id uuid PRIMARY KEY,
		dueno_id uuid NOT NULL,
		nombre_comercial text NOT NULL,
		ruc text,
		modo_facturacion text NOT NULL,
		correo_facturacion citext NOT NULL,
		creado_en timestamptz NOT NULL DEFAULT now(),
		actualizado_en timestamptz NOT NULL DEFAULT now(),
		CONSTRAINT negocios_modo_ck CHECK (modo_facturacion IN ('por_envio', 'mensual'))
	)`,
	`CREATE UNIQUE INDEX IF NOT EXISTS negocios_dueno_id_unique ON negocios (dueno_id)`,
	`ALTER TABLE negocios DROP CONSTRAINT IF EXISTS negocios_dueno_id_fk`,
	`ALTER TABLE negocios ADD CONSTRAINT negocios_dueno_id_fk
		FOREIGN KEY (dueno_id) REFERENCES usuarios (id) ON DELETE RESTRICT`,
	`ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_negocio_id_fk`,
	`ALTER TABLE usuarios ADD CONSTRAINT usuarios_negocio_id_fk
		FOREIGN KEY (negocio_id) REFERENCES negocios (id) ON DELETE RESTRICT`,
	`CREATE TABLE IF NOT EXISTS sucursales (
		id uuid PRIMARY KEY,
		negocio_id uuid NOT NULL REFERENCES negocios (id) ON DELETE RESTRICT,
		nombre text NOT NULL,
		direccion text NOT NULL,
		referencia text,
		barrio text NOT NULL,
		lat numeric(9,6) NOT NULL,
		lng numeric(9,6) NOT NULL,
		h3 char(15) NOT NULL,
		es_principal boolean NOT NULL DEFAULT false,
		activa boolean NOT NULL DEFAULT true,
		creado_en timestamptz NOT NULL DEFAULT now()
	)`,
	`CREATE INDEX IF NOT EXISTS sucursales_negocio_id_idx ON sucursales (negocio_id)`,
	`CREATE UNIQUE INDEX IF NOT EXISTS sucursales_principal_unique ON sucursales (negocio_id) WHERE es_principal`,
	`CREATE TABLE IF NOT EXISTS miembros_sucursal (
		id uuid PRIMARY KEY,
		usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
		sucursal_id uuid NOT NULL REFERENCES sucursales (id) ON DELETE RESTRICT,
		creado_en timestamptz NOT NULL DEFAULT now(),
		CONSTRAINT miembros_sucursal_par_unique UNIQUE (usuario_id, sucursal_id)
	)`,
	`CREATE TABLE IF NOT EXISTS repartidores (
		usuario_id uuid PRIMARY KEY REFERENCES usuarios (id) ON DELETE RESTRICT,
		vehiculo text NOT NULL,
		placa text,
		estado_operativo text NOT NULL,
		es_simulado boolean NOT NULL DEFAULT false,
		lat numeric(9,6),
		lng numeric(9,6),
		h3 char(15),
		ubicacion_en timestamptz,
		aprobado_en timestamptz,
		CONSTRAINT repartidores_estado_ck CHECK (estado_operativo IN ('pendiente', 'disponible', 'ocupado', 'fuera_de_turno'))
	)`,
	`CREATE TABLE IF NOT EXISTS sesiones_actualizacion (
		id uuid PRIMARY KEY,
		usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
		token_hash text NOT NULL,
		vence_en timestamptz NOT NULL,
		revocado_en timestamptz,
		creado_en timestamptz NOT NULL DEFAULT now(),
		CONSTRAINT sesiones_actualizacion_token_hash_unique UNIQUE (token_hash)
	)`,
	`CREATE INDEX IF NOT EXISTS sesiones_actualizacion_usuario_idx ON sesiones_actualizacion (usuario_id)`,
	`CREATE TABLE IF NOT EXISTS tokens_restablecimiento (
		id uuid PRIMARY KEY,
		usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
		token_hash text NOT NULL,
		vence_en timestamptz NOT NULL,
		usado_en timestamptz,
		creado_en timestamptz NOT NULL DEFAULT now(),
		CONSTRAINT tokens_restablecimiento_token_hash_unique UNIQUE (token_hash)
	)`,
	`CREATE INDEX IF NOT EXISTS tokens_restablecimiento_usuario_idx ON tokens_restablecimiento (usuario_id)`,
	`CREATE TABLE IF NOT EXISTS mensajes_salientes (
		id uuid PRIMARY KEY,
		canal text NOT NULL,
		proveedor text NOT NULL,
		destino text NOT NULL,
		asunto text NOT NULL,
		plantilla text NOT NULL,
		referencia_tipo text NOT NULL,
		referencia_id uuid NOT NULL,
		estado text NOT NULL,
		proveedor_id text,
		creado_en timestamptz NOT NULL DEFAULT now(),
		CONSTRAINT mensajes_salientes_canal_ck CHECK (canal IN ('correo')),
		CONSTRAINT mensajes_salientes_proveedor_ck CHECK (proveedor IN ('log', 'resend')),
		CONSTRAINT mensajes_salientes_estado_ck CHECK (estado IN ('pendiente', 'enviado', 'omitido')),
		CONSTRAINT mensajes_salientes_referencia_ck CHECK (referencia_tipo IN ('factura', 'envio', 'usuario'))
	)`,
	`CREATE INDEX IF NOT EXISTS mensajes_salientes_referencia_idx ON mensajes_salientes (referencia_tipo, referencia_id)`,
}

var authDownStatements = []string{
	`DROP TABLE IF EXISTS mensajes_salientes`,
	`DROP TABLE IF EXISTS tokens_restablecimiento`,
	`DROP TABLE IF EXISTS sesiones_actualizacion`,
	`DROP TABLE IF EXISTS miembros_sucursal`,
	`DROP TABLE IF EXISTS repartidores`,
	`DROP TABLE IF EXISTS sucursales`,
	`ALTER TABLE IF EXISTS usuarios DROP CONSTRAINT IF EXISTS usuarios_negocio_id_fk`,
	`DROP TABLE IF EXISTS negocios`,
	`DROP TABLE IF EXISTS usuarios`,
}
