package seeders

import (
	"context"
	"database/sql"
	"encoding/json"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// Extra demo shipments, besides the three of the contract. They are all of
// the current month and none of them changes the monthly summary of the
// contract (B/. 13.00, 2 shipments, see docs/mocks/resumen-mensual.json):
// the summary counts confirmado_en of the month and skips cancelado, so a
// shipment that is only cotizado or that was cancelado stays out, and the
// confirmado one belongs to María, who has no business.
const (
	idEnvioConfirmado = "f6000004-0000-4000-8000-000000000004"
	idEnvioCotizadoSF = "f6000005-0000-4000-8000-000000000005"
	idEnvioCancelado  = "f6000006-0000-4000-8000-000000000006"

	idCotizacionConfirmado = "e5000004-0000-4000-8000-000000000004"
	idCotizacionCotizadoSF = "e5000005-0000-4000-8000-000000000005"
	idCotizacionCancelado  = "e5000006-0000-4000-8000-000000000006"

	// DemoPinConfirmado is the PIN of YVO-7R3D, the confirmado shipment left
	// for the route simulator. It is a demo value, not a secret.
	DemoPinConfirmado = "3917"
)

// SembrarExtras writes the extra demo shipments that are not there yet:
//
//   - YVO-7R3D confirmado, of María, unassigned: the one the simulator drives
//     (POST /api/v1/demo/simulador/iniciar) with José.
//   - YVO-5N8W cotizado, of Ana for the San Francisco branch.
//   - YVO-3T6P cancelado, of Ana for the Obarrio branch.
//
// It looks each one up by code, so it is safe to run again. Feature tests reuse it.
func SembrarExtras(ctx context.Context, db *sql.DB, now time.Time) error {
	negocio, obarrio, sanFran := idNegocio, idObarrio, idSanFran
	ana := tariff.Actor{UsuarioID: idAna, Rol: "negocio", NegocioID: &negocio}
	maria := tariff.Actor{UsuarioID: idMaria, Rol: "persona"}
	door := demoPuertas()

	confirmado := now.Add(-3 * time.Minute)
	cotizado := now.Add(-40 * time.Minute)
	cancelado := dentroDelMes(now, now.Add(-3*time.Hour))

	todas := []cotizacionDemo{
		{idCotizacionConfirmado, maria, confirmado.Add(-2 * time.Minute), tariff.Solicitud{Origen: door.sanFrancisco, Destino: door.obarrio, Tamano: "pequeno", ValorDeclarado: "0.00"}},
		{idCotizacionCotizadoSF, ana, cotizado, tariff.Solicitud{Origen: door.sanFrancisco, Destino: door.obarrio, Tamano: "pequeno", ValorDeclarado: "0.00", SucursalID: &sanFran}},
		{idCotizacionCancelado, ana, cancelado, tariff.Solicitud{Origen: door.obarrio, Destino: door.casco, Tamano: "sobre", ValorDeclarado: "0.00", SucursalID: &obarrio}},
	}
	pendientes, err := faltantes(ctx, db, map[string]string{
		"YVO-7R3D": idCotizacionConfirmado, "YVO-5N8W": idCotizacionCotizadoSF, "YVO-3T6P": idCotizacionCancelado,
	})
	if err != nil {
		return err
	}
	if len(pendientes) == 0 {
		return nil
	}
	var cotizar []cotizacionDemo
	for _, q := range todas {
		if pendientes[q.id] {
			cotizar = append(cotizar, q)
		}
	}
	if err := cotizarDemo(ctx, db, now, cotizar); err != nil {
		return err
	}

	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	contacto := func(d tariff.Direccion, nombre, telefono string) string {
		d.ContactoNombre, d.ContactoTelefono = &nombre, &telefono
		raw, _ := json.Marshal(d)
		return string(raw)
	}
	sinReferencia := func(d tariff.Direccion) tariff.Direccion {
		d.Referencia = nil
		return d
	}
	var eventos []evento
	anaID, mariaID := idAna, idMaria

	if pendientes[idCotizacionConfirmado] {
		pin, err := bcrypt.GenerateFromPassword([]byte(DemoPinConfirmado), shipments.PinCosto)
		if err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO envios (id, codigo, token_rastreo, cotizacion_id, tarifa_id, usuario_id,
				estado, origen, destino, destinatario_nombre, destinatario_telefono, contenido, tamano, valor_declarado, quiere_seguro,
				monto_total, moneda, pin_hash, confirmado_en, creado_en, actualizado_en)
			SELECT $1, 'YVO-7R3D', 'trk_R3dPq7Lm2XvB9sK4tN8wYc', c.id, c.tarifa_id, $2,
				'confirmado', $3::jsonb, $4::jsonb, 'Ana Pérez', '+50760002222', 'Paquete con un cargador', c.tamano, c.valor_declarado, c.quiere_seguro,
				c.monto_total, 'PAB', $5, $6, $7, $6
			FROM cotizaciones c WHERE c.id = $8`,
			idEnvioConfirmado, idMaria, contacto(door.sanFrancisco, "María Delgado", "+50760001111"),
			contacto(sinReferencia(door.obarrio), "Ana Pérez", "+50760002222"), string(pin), confirmado, confirmado.Add(-2*time.Minute), idCotizacionConfirmado); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO pagos (id, envio_id, usuario_id, proveedor, modo, monto, moneda, estado, creado_en, actualizado_en)
			SELECT gen_random_uuid(), e.id, e.usuario_id, 'stripe', 'mock', e.monto_total, 'PAB', 'pagado', e.confirmado_en, e.confirmado_en
			FROM envios e WHERE e.id = $1`, idEnvioConfirmado); err != nil {
			return err
		}
		eventos = append(eventos,
			evento{idEnvioConfirmado, "cotizado", "persona", "__tarifa__", &mariaID, confirmado.Add(-2 * time.Minute), "{}"},
			evento{idEnvioConfirmado, "confirmado", "persona", "Estamos buscando un repartidor.", &mariaID, confirmado, "{}"},
		)
	}
	if pendientes[idCotizacionCotizadoSF] {
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO envios (id, codigo, cotizacion_id, tarifa_id, usuario_id, negocio_id, sucursal_id,
				estado, origen, destino, destinatario_nombre, destinatario_telefono, contenido, tamano, valor_declarado, quiere_seguro,
				monto_total, moneda, creado_en, actualizado_en)
			SELECT $1, 'YVO-5N8W', c.id, c.tarifa_id, $2, $3, $4,
				'cotizado', $5::jsonb, $6::jsonb, 'Luis Chen', '+50760004444', 'Rollo de cinta y brochas', c.tamano, c.valor_declarado, c.quiere_seguro,
				c.monto_total, 'PAB', $7, $7
			FROM cotizaciones c WHERE c.id = $8`,
			idEnvioCotizadoSF, idAna, idNegocio, idSanFran,
			contacto(door.sanFrancisco, "Ana Pérez", "+50760002222"), contacto(sinReferencia(door.obarrio), "Luis Chen", "+50760004444"), cotizado, idCotizacionCotizadoSF); err != nil {
			return err
		}
		eventos = append(eventos, evento{idEnvioCotizadoSF, "cotizado", "negocio", "__tarifa__", &anaID, cotizado, "{}"})
	}
	if pendientes[idCotizacionCancelado] {
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO envios (id, codigo, cotizacion_id, tarifa_id, usuario_id, negocio_id, sucursal_id,
				estado, origen, destino, destinatario_nombre, destinatario_telefono, contenido, tamano, valor_declarado, quiere_seguro,
				monto_total, moneda, motivo_cancelacion, cancelado_en, creado_en, actualizado_en)
			SELECT $1, 'YVO-3T6P', c.id, c.tarifa_id, $2, $3, $4,
				'cancelado', $5::jsonb, $6::jsonb, 'Luis Gómez', '+50760003333', 'Sobre con planos', c.tamano, c.valor_declarado, c.quiere_seguro,
				c.monto_total, 'PAB', 'El cliente ya no lo necesita.', $7, $8, $7
			FROM cotizaciones c WHERE c.id = $9`,
			idEnvioCancelado, idAna, idNegocio, idObarrio,
			contacto(door.obarrio, "Ana Pérez", "+50760002222"), contacto(door.casco, "Luis Gómez", "+50760003333"), cancelado.Add(10*time.Minute), cancelado, idCotizacionCancelado); err != nil {
			return err
		}
		eventos = append(eventos,
			evento{idEnvioCancelado, "cotizado", "negocio", "__tarifa__", &anaID, cancelado, "{}"},
			evento{idEnvioCancelado, "cancelado", "negocio", "Este envío se canceló.", &anaID, cancelado.Add(10 * time.Minute), "{}"},
		)
	}
	if _, err := tx.ExecContext(ctx, `UPDATE cotizaciones SET estado = 'usada' WHERE id IN ($1, $2, $3)`,
		idCotizacionConfirmado, idCotizacionCotizadoSF, idCotizacionCancelado); err != nil {
		return err
	}
	for _, e := range eventos {
		mensaje := e.mensaje
		if mensaje == "__tarifa__" {
			// The text of a quoted shipment carries its price: "La tarifa quedó en B/. 3.50."
			var monto string
			if err := tx.QueryRowContext(ctx, `SELECT monto_total::text FROM envios WHERE id = $1`, e.envio).Scan(&monto); err != nil {
				return err
			}
			mensaje = "La tarifa quedó en B/. " + monto + "."
		}
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO eventos_envio (envio_id, tipo, actor_id, actor_rol, mensaje, publico, metadatos, ocurrido_en)
			VALUES ($1, $2, $3, $4, $5, true, $6::jsonb, $7)`,
			e.envio, e.tipo, e.actor, e.rol, mensaje, e.meta, e.at); err != nil {
			return err
		}
	}
	return tx.Commit()
}

type evento struct {
	envio, tipo, rol, mensaje string
	actor                     *string
	at                        time.Time
	meta                      string
}

// faltantes returns the quote ids whose shipment code is not in envios yet.
func faltantes(ctx context.Context, db *sql.DB, codigos map[string]string) (map[string]bool, error) {
	out := map[string]bool{}
	for codigo, cotizacion := range codigos {
		var existe bool
		if err := db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM envios WHERE codigo = $1)`, codigo).Scan(&existe); err != nil {
			return nil, err
		}
		if !existe {
			out[cotizacion] = true
		}
	}
	return out, nil
}

// demoQuoteLife is how long the quote of a still-cotizado demo shipment stays
// open after every run of the seeder, so the demo can confirm it.
const demoQuoteLife = 24 * time.Hour

// renovarCotizaciones reopens the quotes of the demo shipments that are still
// cotizado. A real quote lives 30 minutes, which would leave YVO-2B9Q and
// YVO-5N8W impossible to confirm a few minutes after seeding. The creation
// dates and the prices are kept.
func renovarCotizaciones(ctx context.Context, db *sql.DB, now time.Time) error {
	_, err := db.ExecContext(ctx, `
		UPDATE cotizaciones SET vence_en = $1
		WHERE id IN (SELECT cotizacion_id FROM envios WHERE codigo IN ('YVO-2B9Q', 'YVO-5N8W') AND estado = 'cotizado')
		AND vence_en < $1`, now.Add(demoQuoteLife))
	return err
}
