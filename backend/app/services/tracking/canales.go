package tracking

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"github.com/google/uuid"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

// Channel kinds of specs/api.md.
const (
	CanalUsuario    = "usuario"
	CanalEnvio      = "envio"
	CanalRastreo    = "rastreo"
	CanalRepartidor = "repartidor"
	CanalNegocio    = "negocio"
	CanalSucursal   = "sucursal"
	CanalTicket     = "ticket"
	CanalSoporte    = "soporte"
)

// Canal is a parsed channel name: kind and id (the token for rastreo).
type Canal struct {
	Tipo string
	ID   string
}

// String is the canonical name, the one frames carry.
func (c Canal) String() string {
	if c.Tipo == CanalSoporte {
		return CanalSoporte
	}
	return c.Tipo + "." + c.ID
}

// ParseCanal reads "tipo.id" and "soporte". Ids are UUIDs (lower-cased, so
// the name matches the one the broadcaster builds) and the rastreo id is a
// token.
func ParseCanal(raw string) (Canal, bool) {
	if raw == CanalSoporte {
		return Canal{Tipo: CanalSoporte}, true
	}
	tipo, id, found := strings.Cut(raw, ".")
	if !found || id == "" {
		return Canal{}, false
	}
	switch tipo {
	case CanalRastreo:
		if !TokenValido(id) {
			return Canal{}, false
		}
		return Canal{Tipo: tipo, ID: id}, true
	case CanalUsuario, CanalEnvio, CanalRepartidor, CanalNegocio, CanalSucursal, CanalTicket:
		parsed, err := uuid.Parse(id)
		if err != nil || len(id) != 36 {
			return Canal{}, false
		}
		return Canal{Tipo: tipo, ID: parsed.String()}, true
	}
	return Canal{}, false
}

func esMesa(a shipments.Actor) bool {
	return a.Rol == string(domain.RoleSoporte) || a.Rol == string(domain.RoleAdmin)
}

// autorizar answers who may subscribe to what (specs/api.md, Canales). A
// public socket may hold its own rastreo channel and nothing else. The
// error is for failures of the check itself, not for a "no".
func (s *Servicio) autorizar(ctx context.Context, ses Sesion, c Canal) (bool, error) {
	if ses.Actor == nil {
		return c.Tipo == CanalRastreo && ses.Token != "" && c.ID == ses.Token, nil
	}
	a := *ses.Actor
	switch c.Tipo {
	case CanalUsuario:
		return c.ID == a.UsuarioID, nil
	case CanalRepartidor:
		return a.Rol == string(domain.RoleRepartidor) && c.ID == a.UsuarioID, nil
	case CanalSoporte:
		return esMesa(a), nil
	case CanalTicket:
		// The desk follows any ticket. The others only one of a shipment they
		// take part in (or one they opened); an unknown ticket is a "no".
		if esMesa(a) {
			return true, nil
		}
		return s.tickets.PuedeVer(ctx, a, c.ID)
	case CanalNegocio:
		if esMesa(a) {
			return true, nil
		}
		return a.Rol == string(domain.RoleNegocio) && a.NegocioID != nil && *a.NegocioID == c.ID, nil
	case CanalSucursal:
		return s.puedeSucursal(ctx, a, c.ID)
	case CanalRastreo:
		// Whoever holds the token, signed in or not.
		_, err := s.envios.PorToken(ctx, c.ID)
		return noEsNoEncontrado(err)
	case CanalEnvio:
		_, err := s.envios.Ver(ctx, a, c.ID)
		return noEsNoEncontrado(err)
	}
	return false, nil
}

func (s *Servicio) puedeSucursal(ctx context.Context, a shipments.Actor, id string) (bool, error) {
	if esMesa(a) {
		return true, nil
	}
	switch domain.Role(a.Rol) {
	case domain.RoleSucursal:
		for _, mine := range a.SucursalIDs {
			if mine == id {
				return true, nil
			}
		}
	case domain.RoleNegocio:
		if a.NegocioID == nil {
			return false, nil
		}
		db, err := s.envios.DB(ctx)
		if err != nil {
			return false, err
		}
		var one int
		err = db.QueryRowContext(ctx, `SELECT 1 FROM sucursales WHERE id = $1 AND negocio_id = $2`, id, *a.NegocioID).Scan(&one)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return false, nil
			}
			return false, err
		}
		return true, nil
	}
	return false, nil
}

// noEsNoEncontrado turns the 404 of a shipment the caller cannot see into a
// plain "no".
func noEsNoEncontrado(err error) (bool, error) {
	if err == nil {
		return true, nil
	}
	var se *shipments.Error
	if errors.As(err, &se) && se.Status == 404 {
		return false, nil
	}
	return false, err
}
