package domain

// ShipmentStatus is the lifecycle vocabulary from issue #9.
// The transition rules themselves are not implemented in F0.
type ShipmentStatus string

const (
	ShipmentCreated   ShipmentStatus = "creado"
	ShipmentAssigned  ShipmentStatus = "asignado"
	ShipmentAccepted  ShipmentStatus = "aceptado"
	ShipmentPickedUp  ShipmentStatus = "recogido"
	ShipmentInTransit ShipmentStatus = "en_camino"
	ShipmentDelivered ShipmentStatus = "entregado"
	ShipmentCancelled ShipmentStatus = "cancelado"
)

// AllShipmentStatuses returns the statuses named in issue #9.
func AllShipmentStatuses() []ShipmentStatus {
	return []ShipmentStatus{
		ShipmentCreated,
		ShipmentAssigned,
		ShipmentAccepted,
		ShipmentPickedUp,
		ShipmentInTransit,
		ShipmentDelivered,
		ShipmentCancelled,
	}
}
