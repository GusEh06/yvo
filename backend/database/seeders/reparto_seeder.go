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

// idPedro is a second, free demo courier (not in the specs cast): José stays
// ocupado with YVO-4K7M, so the demo needs someone disponible to assign.
const idPedro = "a1000007-0000-4000-8000-000000000007"

// Last GPS point of YVO-4K7M, the ubicacion_actual of the contract mock.
const (
	latEnCamino = 8.9748
	lngEnCamino = -79.5382
)

// RepartoSeeder adds the courier data of #10 and #11: Pedro Castillo,
// disponible near Obarrio with a known position, José's last position and
// the GPS point of YVO-4K7M. It is idempotent and also fills a database that
// was seeded before these issues. It runs after UserSeeder and ShipmentSeeder.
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
	var exists bool
	if err := db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM usuarios WHERE id = $1)`, idPedro).Scan(&exists); err != nil {
		return err
	}
	hashed := ""
	if !exists {
		if hashed, err = facades.Hash().Make(password); err != nil {
			return err
		}
	}
	return SembrarReparto(ctx, db, hashed, time.Now().Truncate(time.Second))
}

// SembrarReparto writes the courier demo data. hashed is Pedro's password
// hash; empty skips creating him. Feature tests reuse it.
func SembrarReparto(ctx context.Context, db *sql.DB, hashed string, now time.Time) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	if hashed != "" {
		pedroLat, pedroLng := 8.9810, -79.5210
		cell, err := domain.CeldaH3(pedroLat, pedroLng)
		if err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO usuarios (id, correo, telefono, nombre, apellido, hash_contrasena, rol, estado, creado_en, actualizado_en)
			VALUES ($1, 'pedro.castillo@yvo.pa', '+50760008888', 'Pedro', 'Castillo', $2, 'repartidor', 'activo', $3, $3)
			ON CONFLICT (id) DO NOTHING`, idPedro, hashed, now); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO repartidores (usuario_id, vehiculo, placa, estado_operativo, es_simulado, lat, lng, h3, ubicacion_en, aprobado_en)
			SELECT $1, 'moto', 'M654321', 'disponible', false, $2, $3, $4, $5, $5
			WHERE EXISTS (SELECT 1 FROM usuarios WHERE id = $1)
			ON CONFLICT (usuario_id) DO NOTHING`, idPedro, pedroLat, pedroLng, cell, now); err != nil {
			return err
		}
	}
	cell, err := domain.CeldaH3(latEnCamino, lngEnCamino)
	if err != nil {
		return err
	}
	punto := now.Add(-time.Minute)
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO ubicaciones (envio_id, repartidor_id, lat, lng, rumbo, velocidad_kmh, precision_m, registrado_en, recibido_en)
		SELECT e.id, e.repartidor_id, $2, $3, 200.0, 28.0, 8.0, $4, $4
		FROM envios e
		WHERE e.id = $1 AND e.estado = 'en_camino' AND e.repartidor_id IS NOT NULL
		AND NOT EXISTS (SELECT 1 FROM ubicaciones u WHERE u.envio_id = e.id)`,
		idEnvioEnCamino, latEnCamino, lngEnCamino, punto); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `
		UPDATE repartidores SET lat = $2, lng = $3, h3 = $4, ubicacion_en = $5
		WHERE usuario_id = $1 AND lat IS NULL`, idJose, latEnCamino, lngEnCamino, cell, punto); err != nil {
		return err
	}
	return tx.Commit()
}
