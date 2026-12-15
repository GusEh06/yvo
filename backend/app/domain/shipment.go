package domain

// ShipmentStatus is one of the ten shipment states in specs/business-rules.md.
type ShipmentStatus string

const (
	ShipmentDraft     ShipmentStatus = "borrador"
	ShipmentQuoted    ShipmentStatus = "cotizado"
	ShipmentConfirmed ShipmentStatus = "confirmado"
	ShipmentAssigned  ShipmentStatus = "asignado"
	ShipmentAccepted  ShipmentStatus = "aceptado"
	ShipmentPickedUp  ShipmentStatus = "recogido"
	ShipmentInTransit ShipmentStatus = "en_camino"
	ShipmentDelivered ShipmentStatus = "entregado"
	ShipmentCancelled ShipmentStatus = "cancelado"
	ShipmentIncident  ShipmentStatus = "incidencia"
)

// AllShipmentStatuses returns the ten states in lifecycle order.
func AllShipmentStatuses() []ShipmentStatus {
	return []ShipmentStatus{
		ShipmentDraft,
		ShipmentQuoted,
		ShipmentConfirmed,
		ShipmentAssigned,
		ShipmentAccepted,
		ShipmentPickedUp,
		ShipmentInTransit,
		ShipmentDelivered,
		ShipmentCancelled,
		ShipmentIncident,
	}
}

// Valid reports whether s is one of the ten states.
func (s ShipmentStatus) Valid() bool {
	for _, status := range AllShipmentStatuses() {
		if s == status {
			return true
		}
	}
	return false
}

// Final is true for entregado and cancelado: they never move again.
func (s ShipmentStatus) Final() bool {
	return s == ShipmentDelivered || s == ShipmentCancelled
}

// shipmentTransitions is the "Transiciones válidas" table. Anything else is
// a 409 TRANSICION_INVALIDA.
var shipmentTransitions = map[ShipmentStatus][]ShipmentStatus{
	ShipmentDraft:     {ShipmentQuoted, ShipmentCancelled},
	ShipmentQuoted:    {ShipmentQuoted, ShipmentConfirmed, ShipmentCancelled},
	ShipmentConfirmed: {ShipmentAssigned, ShipmentCancelled},
	ShipmentAssigned:  {ShipmentAccepted, ShipmentConfirmed, ShipmentCancelled},
	ShipmentAccepted:  {ShipmentPickedUp, ShipmentConfirmed, ShipmentCancelled},
	ShipmentPickedUp:  {ShipmentInTransit, ShipmentIncident},
	ShipmentInTransit: {ShipmentDelivered, ShipmentIncident},
	ShipmentIncident:  {ShipmentInTransit, ShipmentCancelled},
}

// CanTransition reports whether the state machine has the edge from -> to,
// regardless of who asks.
func CanTransition(from, to ShipmentStatus) bool {
	for _, next := range shipmentTransitions[from] {
		if next == to {
			return true
		}
	}
	return false
}

// ShipmentActor says how a caller relates to one shipment.
type ShipmentActor struct {
	Role     Role
	Creator  bool // usuario_id of the shipment
	Business bool // rol negocio and owner of the shipment's negocio
	Branch   bool // rol sucursal and member of the shipment's sucursal
	Courier  bool // rol repartidor with the open offer or the assignment
	System   bool // timers and the automatic assignment
}

func (a ShipmentActor) staff() bool {
	return a.Role == RoleSoporte || a.Role == RoleAdmin
}

// owners is "creador, negocio, sucursal del envío": the people who may cancel
// before anyone accepted.
func (a ShipmentActor) owners() bool {
	return a.Creator || a.Business || a.Branch
}

// TransitionAllowed applies the "Quién" and "Condición" columns of the
// transition table. hasPickupPhoto is true once foto_recogida_url is set.
//
// Confirmar also follows the role matrix: the owner confirms the business's
// shipments and a branch user the ones of its branch.
func TransitionAllowed(from, to ShipmentStatus, who ShipmentActor, hasPickupPhoto bool) bool {
	if !CanTransition(from, to) {
		return false
	}
	courier := who.Courier && who.Role == RoleRepartidor
	switch from {
	case ShipmentDraft:
		if to == ShipmentQuoted {
			return who.Creator
		}
		return who.owners() || who.staff()
	case ShipmentQuoted:
		switch to {
		case ShipmentQuoted:
			return who.Creator
		case ShipmentConfirmed:
			return who.owners() || who.Role == RoleAdmin
		default:
			return who.owners() || who.staff()
		}
	case ShipmentConfirmed:
		if to == ShipmentAssigned {
			return who.staff() || who.System
		}
		return who.owners() || who.staff()
	case ShipmentAssigned:
		switch to {
		case ShipmentAccepted:
			return courier
		case ShipmentConfirmed:
			return courier || who.System || who.staff()
		default:
			return who.owners() || who.staff()
		}
	case ShipmentAccepted:
		if to == ShipmentPickedUp {
			return courier
		}
		return who.staff() && !hasPickupPhoto
	case ShipmentPickedUp, ShipmentInTransit:
		if to == ShipmentIncident {
			return courier || who.staff()
		}
		return courier
	case ShipmentIncident:
		if to == ShipmentInTransit {
			return who.staff()
		}
		return who.Role == RoleAdmin
	}
	return false
}

// Timeline event types of eventos_envio.tipo.
const (
	EventoCotizado           = "cotizado"
	EventoConfirmado         = "confirmado"
	EventoAsignado           = "asignado"
	EventoAceptado           = "aceptado"
	EventoRechazado          = "rechazado"
	EventoRecogido           = "recogido"
	EventoEnCamino           = "en_camino"
	EventoEntregado          = "entregado"
	EventoCancelado          = "cancelado"
	EventoIncidencia         = "incidencia"
	EventoIncidenciaResuelta = "incidencia_resuelta"
	EventoPinRegenerado      = "pin_regenerado"
	EventoTicketAbierto      = "ticket_abierto"
)
