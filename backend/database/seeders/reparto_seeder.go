package seeders

import (
	"context"
	"database/sql"
	"errors"
	"time"
	"unicode/utf8"

	"github.com/spf13/cast"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
)

// Couriers that are not in the specs cast. José (idJose, es_simulado) is the
// one the route simulator drives, so the demo leaves him disponible with no
// active shipment (#52, #55). YVO-4K7M goes to Ricardo, a real, non-simulated
// courier. Pedro stays disponible so the demo can assign a shipment to a
// courier who is not the simulated one.
const (
	idPedro   = "a1000007-0000-4000-8000-000000000007"
	idRicardo = "a1000008-0000-4000-8000-000000000008"
)

// Positions of the demo couriers. José waits at the Obarrio branch, where the
// simulated route starts. Ricardo is at the last GPS point of YVO-4K7M, the
// ubicacion_actual of the contract mock.
const (
	latEnCamino = 8.9748
	lngEnCamino = -79.5382
	latJose     = 8.9824
	lngJose     = -79.5196
	latPedro    = 8.9810
	lngPedro    = -79.5210
)

// RepartoSeeder adds the couriers of the demo: Pedro Castillo (disponible
// near Obarrio), Ricardo Vega (the one who carries YVO-4K7M, ocupado once the
// shipment is seeded) and José's waiting position. It is idempotent, never
// moves a courier that already has a position, and runs after UserSeeder and
// before ShipmentSeeder, which needs Ricardo.
type RepartoSeeder struct{}

func (s *RepartoSeeder) Signature() string { return "RepartoSeeder" }

func (s *RepartoSeeder) Run() error {
	if facades.Config().GetString("app.env") == "production" {
		return errors.New("el seeder de reparto de desarrollo no corre en production")
	}
	password := cast.ToString(facades.Config().Env("SEED_USER_PASSWORD", demoPasswordDefault))
	if utf8.RuneCountInString(password) < 8 {
		return errors.New("SEED_USER_PASSWORD necesita al menos 8 caracteres")
	}
	db, err := facades.Orm().Query().DB()
	if err != nil {
		return err
	}
	ctx := context.Background()
	var falta bool
	if err := db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM (VALUES ($1::uuid), ($2::uuid)) v(id) WHERE NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = v.id))`, idPedro, idRicardo).Scan(&falta); err != nil {
		return err
	}
	hashed := ""
	if falta {
		if hashed, err = facades.Hash().Make(password); err != nil {
			return err
		}
	}
	return SembrarReparto(ctx, db, hashed, time.Now().Truncate(time.Second))
}

// SembrarReparto writes the courier demo data. hashed is the password hash of
// Pedro and Ricardo; empty skips creating them. Feature tests reuse it.
func SembrarReparto(ctx context.Context, db *sql.DB, hashed string, now time.Time) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	if hashed != "" {
		cuentas := []struct {
			id, correo, telefono, nombre, apellido, placa string
		}{
			{idPedro, "pedro.castillo@yvo.pa", "+50760008888", "Pedro", "Castillo", "M654321"},
			{idRicardo, "ricardo.vega@yvo.pa", "+50760009999", "Ricardo", "Vega", "M987654"},
		}
		for _, c := range cuentas {
			if _, err := tx.ExecContext(ctx, `
				INSERT INTO usuarios (id, correo, telefono, nombre, apellido, hash_contrasena, rol, estado, creado_en, actualizado_en)
				VALUES ($1, $2, $3, $4, $5, $6, 'repartidor', 'activo', $7, $7)
				ON CONFLICT (id) DO NOTHING`, c.id, c.correo, c.telefono, c.nombre, c.apellido, hashed, now); err != nil {
				return err
			}
			if _, err := tx.ExecContext(ctx, `
				INSERT INTO repartidores (usuario_id, vehiculo, placa, estado_operativo, es_simulado, aprobado_en)
				SELECT $1, 'moto', $2, 'disponible', false, $3
				WHERE EXISTS (SELECT 1 FROM usuarios WHERE id = $1)
				ON CONFLICT (usuario_id) DO NOTHING`, c.id, c.placa, now); err != nil {
				return err
			}
		}
	}
	// Pedro is disponible near Obarrio; José waits at the simulated route's
	// origin. Ricardo gets his position with YVO-4K7M. Only couriers with no
	// position yet are placed, so a second run (or a moved courier) is kept.
	for _, p := range []struct {
		id       string
		lat, lng float64
	}{{idPedro, latPedro, lngPedro}, {idJose, latJose, lngJose}} {
		if err := ubicarEnTx(ctx, tx, p.id, p.lat, p.lng, now); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// ubicarEnTx sets the current position of a courier that has none yet.
func ubicarEnTx(ctx context.Context, tx *sql.Tx, id string, lat, lng float64, at time.Time) error {
	cell, err := domain.CeldaH3(lat, lng)
	if err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, `
		UPDATE repartidores SET lat = $2, lng = $3, h3 = $4, ubicacion_en = $5
		WHERE usuario_id = $1 AND lat IS NULL`, id, lat, lng, cell, at)
	return err
}
