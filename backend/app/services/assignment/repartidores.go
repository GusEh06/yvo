package assignment

import (
	"context"
	"database/sql"
	"errors"
	"math"
	"sort"
	"strconv"
	"strings"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

// Perfil is GET /repartidor/yo and the profile part of the admin list.
type Perfil struct {
	UsuarioID       string  `json:"usuario_id"`
	Nombre          string  `json:"nombre"`
	Vehiculo        string  `json:"vehiculo"`
	Placa           *string `json:"placa"`
	EstadoOperativo string  `json:"estado_operativo"`
	EsSimulado      bool    `json:"es_simulado"`
}

// Disponible is one item of GET /admin/repartidores/disponibles.
// distancia_km is null when the point or the courier position is unknown.
type Disponible struct {
	Perfil
	DistanciaKm *string `json:"distancia_km"`
}

// DisponibilidadInput is PATCH /repartidor/disponibilidad. lat and lng are
// optional and, when sent together, update the last known position the
// automatic assignment uses.
type DisponibilidadInput struct {
	EstadoOperativo string   `json:"estado_operativo"`
	Lat             *float64 `json:"lat"`
	Lng             *float64 `json:"lng"`
}

func errSinPerfil() *shipments.Error {
	return &shipments.Error{Status: 404, Code: "NO_ENCONTRADO", Message: "No encontramos tu perfil de repartidor."}
}

func errPendiente() *shipments.Error {
	return &shipments.Error{Status: 403, Code: "CUENTA_PENDIENTE", Message: "Tu cuenta de repartidor todavía está pendiente."}
}

const perfilSelect = `
SELECT u.id::text, u.nombre, r.vehiculo, r.placa, r.estado_operativo, r.es_simulado, r.lat::float8, r.lng::float8
FROM usuarios u JOIN repartidores r ON r.usuario_id = u.id`

type perfilFila struct {
	Perfil
	lat, lng sql.NullFloat64
}

func scanPerfil(row interface{ Scan(...any) error }) (perfilFila, error) {
	var (
		p     perfilFila
		placa sql.NullString
	)
	if err := row.Scan(&p.UsuarioID, &p.Nombre, &p.Vehiculo, &placa, &p.EstadoOperativo, &p.EsSimulado, &p.lat, &p.lng); err != nil {
		return perfilFila{}, err
	}
	if placa.Valid {
		v := placa.String
		p.Placa = &v
	}
	return p, nil
}

// Perfil is the courier profile of usuarioID.
func (s *Service) Perfil(ctx context.Context, usuarioID string) (Perfil, error) {
	db, err := s.envios.DB(ctx)
	if err != nil {
		return Perfil{}, err
	}
	p, err := scanPerfil(db.QueryRowContext(ctx, perfilSelect+` WHERE u.id = $1`, usuarioID))
	if errors.Is(err, sql.ErrNoRows) {
		return Perfil{}, errSinPerfil()
	}
	if err != nil {
		return Perfil{}, err
	}
	return p.Perfil, nil
}

func validarPunto(lat, lng *float64) []shipments.Campo {
	var campos []shipments.Campo
	if (lat == nil) != (lng == nil) {
		return []shipments.Campo{{Campo: "lat", Mensaje: "Manda lat y lng juntos."}}
	}
	if lat != nil && (math.IsNaN(*lat) || *lat < -90 || *lat > 90) {
		campos = append(campos, shipments.Campo{Campo: "lat", Mensaje: "La latitud va de -90 a 90."})
	}
	if lng != nil && (math.IsNaN(*lng) || *lng < -180 || *lng > 180) {
		campos = append(campos, shipments.Campo{Campo: "lng", Mensaje: "La longitud va de -180 a 180."})
	}
	return campos
}

// CambiarDisponibilidad is PATCH /repartidor/disponibilidad. The courier may
// set disponible or fuera_de_turno; ocupado belongs to the server. With an
// active shipment the answer is 409 CONFLICTO. Going off shift withdraws the
// courier's open offers (each shipment goes back to confirmado).
func (s *Service) CambiarDisponibilidad(ctx context.Context, actor shipments.Actor, in DisponibilidadInput) (Perfil, error) {
	estado := strings.TrimSpace(in.EstadoOperativo)
	var campos []shipments.Campo
	if estado != domain.EstadoOperativoDisponible && estado != domain.EstadoOperativoFueraDeTurno {
		campos = append(campos, shipments.Campo{Campo: "estado_operativo", Mensaje: "Puedes ponerte disponible o fuera_de_turno."})
	}
	campos = append(campos, validarPunto(in.Lat, in.Lng)...)
	if len(campos) > 0 {
		return Perfil{}, shipments.ErrCampos(campos)
	}
	db, err := s.envios.DB(ctx)
	if err != nil {
		return Perfil{}, err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return Perfil{}, err
	}
	defer func() { _ = tx.Rollback() }()
	var operativo string
	err = tx.QueryRowContext(ctx, `SELECT estado_operativo FROM repartidores WHERE usuario_id = $1 FOR UPDATE`, actor.UsuarioID).Scan(&operativo)
	if errors.Is(err, sql.ErrNoRows) {
		return Perfil{}, errSinPerfil()
	}
	if err != nil {
		return Perfil{}, err
	}
	if operativo == domain.EstadoOperativoPendiente {
		return Perfil{}, errPendiente()
	}
	activo, err := tieneActivo(ctx, tx, actor.UsuarioID)
	if err != nil {
		return Perfil{}, err
	}
	if activo {
		return Perfil{}, errConflicto("Tienes un envío activo. Termínalo antes de cambiar tu estado.")
	}
	now := s.envios.Ahora()
	if in.Lat != nil {
		cell, err := domain.CeldaH3(*in.Lat, *in.Lng)
		if err != nil {
			return Perfil{}, shipments.ErrCampo("lat", "No pudimos ubicar ese punto.")
		}
		if _, err := tx.ExecContext(ctx, `
			UPDATE repartidores SET estado_operativo = $2, lat = $3, lng = $4, h3 = $5, ubicacion_en = $6
			WHERE usuario_id = $1`, actor.UsuarioID, estado, *in.Lat, *in.Lng, cell, now); err != nil {
			return Perfil{}, err
		}
	} else if _, err := tx.ExecContext(ctx, `UPDATE repartidores SET estado_operativo = $2 WHERE usuario_id = $1`, actor.UsuarioID, estado); err != nil {
		return Perfil{}, err
	}
	var abiertas []string
	if estado == domain.EstadoOperativoFueraDeTurno {
		rows, err := tx.QueryContext(ctx, `SELECT envio_id::text FROM asignaciones WHERE repartidor_id = $1 AND estado = 'ofrecida' ORDER BY ofrecida_en`, actor.UsuarioID)
		if err != nil {
			return Perfil{}, err
		}
		for rows.Next() {
			var id string
			if err := rows.Scan(&id); err != nil {
				_ = rows.Close()
				return Perfil{}, err
			}
			abiertas = append(abiertas, id)
		}
		if err := rows.Close(); err != nil {
			return Perfil{}, err
		}
	}
	if err := tx.Commit(); err != nil {
		return Perfil{}, err
	}
	// After commit, in their own transactions: the shipment row is always
	// locked before the courier row, never the other way around.
	for _, id := range abiertas {
		err := s.Rechazar(ctx, actor, id, MotivoFueraDeTurno)
		var se *shipments.Error
		if err != nil && !errors.As(err, &se) {
			return Perfil{}, err
		}
	}
	return s.Perfil(ctx, actor.UsuarioID)
}

// Disponibles is GET /admin/repartidores/disponibles: active, disponible
// couriers ordered by straight-line distance to (lat, lng), ties by
// usuario_id; those without a known position go last with distancia_km null.
func (s *Service) Disponibles(ctx context.Context, lat, lng *float64) ([]Disponible, error) {
	if campos := validarPunto(lat, lng); len(campos) > 0 {
		return nil, shipments.ErrCampos(campos)
	}
	db, err := s.envios.DB(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := db.QueryContext(ctx, perfilSelect+`
		WHERE u.rol = 'repartidor' AND u.estado = 'activo' AND r.estado_operativo = 'disponible'
		ORDER BY u.id`)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	type item struct {
		d      Disponible
		metros int64
		conDis bool
	}
	var items []item
	for rows.Next() {
		p, err := scanPerfil(rows)
		if err != nil {
			return nil, err
		}
		it := item{d: Disponible{Perfil: p.Perfil}}
		if lat != nil && p.lat.Valid && p.lng.Valid {
			it.metros = domain.MetrosRedondeados(domain.DistanciaKm(*lat, *lng, p.lat.Float64, p.lng.Float64))
			km := strconv.FormatFloat(float64(it.metros)/1000, 'f', 3, 64)
			it.d.DistanciaKm = &km
			it.conDis = true
		}
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	sort.SliceStable(items, func(i, j int) bool {
		a, b := items[i], items[j]
		if a.conDis != b.conDis {
			return a.conDis
		}
		if a.metros != b.metros {
			return a.metros < b.metros
		}
		return a.d.UsuarioID < b.d.UsuarioID
	})
	out := make([]Disponible, 0, len(items))
	for _, it := range items {
		out = append(out, it.d)
	}
	return out, nil
}
