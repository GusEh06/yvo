package migrations

import (
	"encoding/json"
	"strings"

	"github.com/goravel/framework/contracts/database/schema"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// SeedTariffID is the version-1 id used by the contract mocks.
const SeedTariffID = "d4000001-0000-4000-8000-000000000001"

// M20261215090000CreateTariffTables creates tarifas, pares_celda and cotizaciones.
type M20261215090000CreateTariffTables struct{}

// Signature is the migration name.
func (r *M20261215090000CreateTariffTables) Signature() string {
	return "20261215090000_create_tariff_tables"
}

// Up creates the tariff tables and seeds version 1.
func (r *M20261215090000CreateTariffTables) Up() error {
	if !facades.Schema().HasTable("tarifas") {
		if err := facades.Schema().Create("tarifas", func(table schema.Blueprint) {
			table.Uuid("id")
			table.Primary("id")
			table.Integer("version")
			table.Unique("version")
			table.TimestampTz("vigente_desde")
			table.TimestampTz("vigente_hasta").Nullable()
			table.Jsonb("configuracion")
			table.Uuid("creada_por").Nullable()
			table.TimestampTz("creada_en")
		}); err != nil {
			return err
		}
	}
	if err := facades.Schema().Sql(`CREATE UNIQUE INDEX IF NOT EXISTS tarifas_una_vigente ON tarifas ((1)) WHERE vigente_hasta IS NULL`); err != nil {
		return err
	}

	if !facades.Schema().HasTable("pares_celda") {
		if err := facades.Schema().Create("pares_celda", func(table schema.Blueprint) {
			table.Uuid("id")
			table.Primary("id")
			table.Uuid("tarifa_id")
			table.Char("h3_origen", 15)
			table.Char("h3_destino", 15)
			table.Decimal("centro_origen_lat").Total(9).Places(6)
			table.Decimal("centro_origen_lng").Total(9).Places(6)
			table.Decimal("centro_destino_lat").Total(9).Places(6)
			table.Decimal("centro_destino_lng").Total(9).Places(6)
			table.Decimal("km_recta").Total(8).Places(3)
			table.Decimal("monto_anillo").Total(12).Places(2)
			table.Decimal("km_ruta").Total(8).Places(3)
			table.Decimal("km_umbral").Total(8).Places(3)
			table.Decimal("km_exceso").Total(8).Places(3)
			table.Decimal("monto_recargo").Total(12).Places(4)
			table.Jsonb("ruta")
			table.TimestampTz("calculado_en")
			table.Unique("tarifa_id", "h3_origen", "h3_destino")
			table.Foreign("tarifa_id").References("id").On("tarifas").RestrictOnDelete()
		}); err != nil {
			return err
		}
	}

	if !facades.Schema().HasTable("cotizaciones") {
		if err := facades.Schema().Create("cotizaciones", func(table schema.Blueprint) {
			table.Uuid("id")
			table.Primary("id")
			table.Uuid("tarifa_id")
			table.Uuid("par_celda_id")
			table.Uuid("usuario_id")
			table.Uuid("negocio_id").Nullable()
			table.Uuid("sucursal_id").Nullable()
			table.String("estado", 16)
			table.Jsonb("origen")
			table.Jsonb("destino")
			table.String("tamano", 16)
			table.Decimal("multiplicador").Total(6).Places(2)
			table.Decimal("valor_declarado").Total(12).Places(2)
			table.Boolean("quiere_seguro")
			table.Decimal("km_recta").Total(8).Places(3)
			table.Decimal("km_ruta").Total(8).Places(3)
			table.Decimal("km_umbral").Total(8).Places(3)
			table.Decimal("km_exceso").Total(8).Places(3)
			table.Decimal("monto_anillo").Total(12).Places(2)
			table.Decimal("monto_recargo").Total(12).Places(4)
			table.Decimal("monto_tamano").Total(12).Places(4)
			table.Decimal("monto_seguro").Total(12).Places(2)
			table.Decimal("monto_crudo").Total(12).Places(4)
			table.Decimal("monto_total").Total(12).Places(2)
			table.Char("moneda", 3)
			table.TimestampTz("vence_en")
			table.TimestampTz("creado_en")
			table.Index("usuario_id")
			table.Index("estado")
			table.Foreign("tarifa_id").References("id").On("tarifas").RestrictOnDelete()
			table.Foreign("par_celda_id").References("id").On("pares_celda").RestrictOnDelete()
		}); err != nil {
			return err
		}
	}
	if err := facades.Schema().Sql(`CREATE INDEX IF NOT EXISTS cotizaciones_usuario_creado ON cotizaciones (usuario_id, creado_en DESC)`); err != nil {
		return err
	}
	if err := facades.Schema().Sql(`CREATE INDEX IF NOT EXISTS cotizaciones_estado_vence ON cotizaciones (estado, vence_en)`); err != nil {
		return err
	}

	if !facades.Schema().HasTable("idempotencia") {
		if err := facades.Schema().Create("idempotencia", func(table schema.Blueprint) {
			table.Uuid("id")
			table.Primary("id")
			table.Uuid("usuario_id")
			table.String("clave", 255)
			table.String("ruta", 255)
			table.Char("hash_cuerpo", 64)
			table.Integer("estado_http")
			table.Jsonb("cuerpo")
			table.TimestampTz("vence_en")
			table.Unique("usuario_id", "clave", "ruta")
		}); err != nil {
			return err
		}
	}
	return seedTariff()
}

func seedTariff() error {
	payload, err := json.Marshal(tariff.DefaultConfig())
	if err != nil {
		return err
	}
	stmt := `INSERT INTO tarifas (id, version, vigente_desde, configuracion, creada_en)
SELECT '` + SeedTariffID + `', 1, '2026-12-01 00:00:00-05', ` + quoteLiteral(string(payload)) + `::jsonb, '2026-12-01 00:00:00-05'
WHERE NOT EXISTS (SELECT 1 FROM tarifas WHERE version = 1)`
	return facades.Schema().Sql(stmt)
}

func quoteLiteral(s string) string {
	return "'" + strings.ReplaceAll(s, "'", "''") + "'"
}

// Down drops the tariff tables.
func (r *M20261215090000CreateTariffTables) Down() error {
	for _, table := range []string{"idempotencia", "cotizaciones", "pares_celda", "tarifas"} {
		if err := facades.Schema().DropIfExists(table); err != nil {
			return err
		}
	}
	return nil
}
