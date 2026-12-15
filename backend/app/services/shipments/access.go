package shipments

import (
	"strconv"

	"github.com/GusEh06/yvo/backend/app/domain"
)

// Actor is the caller. NegocioID and SucursalIDs come from the database, not
// from the token, so a membership change takes effect at once.
type Actor struct {
	UsuarioID   string
	Rol         string
	Nombre      string
	NegocioID   *string
	SucursalIDs []string
}

func (a Actor) role() domain.Role { return domain.Role(a.Rol) }

func (a Actor) staff() bool {
	return a.Rol == string(domain.RoleSoporte) || a.Rol == string(domain.RoleAdmin)
}

func (a Actor) hasSucursal(id string) bool {
	for _, item := range a.SucursalIDs {
		if item == id {
			return true
		}
	}
	return false
}

// canCreate is "Crear y cotizar" in the role matrix.
func (a Actor) canCreate() bool {
	switch a.role() {
	case domain.RolePersona, domain.RoleNegocio, domain.RoleSucursal, domain.RoleSoporte, domain.RoleAdmin:
		return true
	}
	return false
}

// Relacion returns how the actor relates to the shipment.
func Relacion(a Actor, e Envio) domain.ShipmentActor {
	who := domain.ShipmentActor{Role: a.role()}
	who.Creator = a.UsuarioID != "" && a.UsuarioID == e.UsuarioID
	if a.role() == domain.RoleNegocio && a.NegocioID != nil && e.NegocioID != nil && *a.NegocioID == *e.NegocioID {
		who.Business = true
	}
	if a.role() == domain.RoleSucursal && e.SucursalID != nil && a.hasSucursal(*e.SucursalID) {
		who.Branch = true
	}
	if a.role() == domain.RoleRepartidor {
		if e.RepartidorID != nil && *e.RepartidorID == a.UsuarioID {
			who.Courier = true
		}
		if e.OfertaRepartidorID != nil && *e.OfertaRepartidorID == a.UsuarioID {
			who.Courier = true
		}
	}
	return who
}

// PuedeVer is the "Ver envíos" row: participants, soporte and admin.
func PuedeVer(a Actor, e Envio) bool {
	if a.staff() {
		return true
	}
	who := Relacion(a, e)
	return who.Creator || who.Business || who.Branch || who.Courier
}

// sqlArgs numbers positional parameters while a query is built.
type sqlArgs struct {
	vals []any
}

func (s *sqlArgs) add(v any) string {
	s.vals = append(s.vals, v)
	return "$" + strconv.Itoa(len(s.vals))
}

// visibilidad is the SQL form of PuedeVer over alias e. The creator always
// sees their own shipment.
func visibilidad(a Actor, args *sqlArgs) string {
	if a.staff() {
		return "TRUE"
	}
	if a.UsuarioID == "" {
		return "FALSE"
	}
	me := args.add(a.UsuarioID)
	switch a.role() {
	case domain.RoleNegocio:
		if a.NegocioID != nil {
			return "(e.usuario_id = " + me + " OR e.negocio_id = " + args.add(*a.NegocioID) + ")"
		}
	case domain.RoleSucursal:
		ids := a.SucursalIDs
		if ids == nil {
			ids = []string{}
		}
		return "(e.usuario_id = " + me + " OR e.sucursal_id::text = ANY(" + args.add(ids) + "::text[]))"
	case domain.RoleRepartidor:
		return "(e.repartidor_id = " + me + " OR EXISTS (SELECT 1 FROM asignaciones a WHERE a.envio_id = e.id AND a.repartidor_id = " + me + " AND a.estado = 'ofrecida'))"
	}
	return "e.usuario_id = " + me
}
