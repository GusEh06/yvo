package tickets

import "github.com/GusEh06/yvo/backend/app/services/shipments"

func errNoEncontrado() *shipments.Error {
	return &shipments.Error{Status: 404, Code: "NO_ENCONTRADO", Message: "No encontramos ese ticket."}
}

func errProhibido(message string) *shipments.Error {
	return &shipments.Error{Status: 403, Code: "PROHIBIDO", Message: message}
}

// errConflicto is the 409 for a second open ticket of a shipment. ticketID
// is the one that is already open.
func errConflicto(ticketID string) *shipments.Error {
	return &shipments.Error{
		Status: 409, Code: "CONFLICTO",
		Message: "Ya hay otra ayuda abierta de este envío. Escribe ahí y no hace falta reabrir esta.",
		Details: map[string]string{"ticket_id": ticketID},
	}
}

// errTransicion is the 409 for a state change the flow does not allow.
// hacia is empty when the request does not name a target state.
func errTransicion(desde, hacia, message string) *shipments.Error {
	details := map[string]string{"desde": desde}
	if hacia != "" {
		details["hacia"] = hacia
	}
	return &shipments.Error{Status: 409, Code: "TRANSICION_INVALIDA", Message: message, Details: details}
}
