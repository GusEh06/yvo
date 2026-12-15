package seeders

import (
	"context"
	"database/sql"
	"time"
)

// liberarAJose repairs a database seeded before #55, where José (the simulated
// courier) carried YVO-4K7M and was ocupado: the route simulator answered 409.
// The shipment, its offer, its GPS points and its timeline pass to Ricardo, and
// José is left disponible at the simulated route's origin if he has no other
// active shipment. It does nothing when the shipment is already Ricardo's.
func liberarAJose(ctx context.Context, db *sql.DB, now time.Time) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	res, err := tx.ExecContext(ctx, `
		UPDATE envios SET repartidor_id = $2 WHERE id = $1 AND repartidor_id = $3 AND estado = 'en_camino'`,
		idEnvioEnCamino, idRicardo, idJose)
	if err != nil {
		return err
	}
	if movidas, _ := res.RowsAffected(); movidas > 0 {
		for _, q := range []string{
			`UPDATE asignaciones SET repartidor_id = $2 WHERE envio_id = $1 AND repartidor_id = $3`,
			`UPDATE ubicaciones SET repartidor_id = $2 WHERE envio_id = $1 AND repartidor_id = $3`,
			`UPDATE eventos_envio SET actor_id = $2 WHERE envio_id = $1 AND actor_id = $3`,
		} {
			if _, err := tx.ExecContext(ctx, q, idEnvioEnCamino, idRicardo, idJose); err != nil {
				return err
			}
		}
		if _, err := tx.ExecContext(ctx, `
			UPDATE eventos_envio SET mensaje = replace(mensaje, 'José', 'Ricardo') WHERE envio_id = $1 AND mensaje LIKE '%José%'`,
			idEnvioEnCamino); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `UPDATE repartidores SET estado_operativo = 'ocupado' WHERE usuario_id = $1`, idRicardo); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `UPDATE repartidores SET lat = NULL, lng = NULL, h3 = NULL, ubicacion_en = NULL WHERE usuario_id IN ($1, $2)`, idJose, idRicardo); err != nil {
			return err
		}
		if err := ubicarEnTx(ctx, tx, idRicardo, latEnCamino, lngEnCamino, now); err != nil {
			return err
		}
		if err := ubicarEnTx(ctx, tx, idJose, latJose, lngJose, now); err != nil {
			return err
		}
	}
	// José is the simulated courier: free unless a real shipment holds him.
	if _, err := tx.ExecContext(ctx, `
		UPDATE repartidores SET estado_operativo = 'disponible'
		WHERE usuario_id = $1 AND estado_operativo = 'ocupado'
		AND NOT EXISTS (SELECT 1 FROM envios WHERE repartidor_id = $1 AND estado IN ('aceptado', 'recogido', 'en_camino', 'incidencia'))`, idJose); err != nil {
		return err
	}
	return tx.Commit()
}
