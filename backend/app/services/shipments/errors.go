package shipments

import "github.com/GusEh06/yvo/backend/app/domain"

// Error is a contract failure the HTTP layer writes as-is.
type Error struct {
	Status  int
	Code    string
	Message string
	Details any
}

func (e *Error) Error() string {
	if e == nil {
		return ""
	}
	return e.Code + ": " + e.Message
}

// Campo is one entry of detalles.campos.
type Campo struct {
	Campo   string `json:"campo"`
	Mensaje string `json:"mensaje"`
}

func errNoEncontrado() *Error {
	return &Error{Status: 404, Code: "NO_ENCONTRADO", Message: "No encontramos ese envío."}
}

func errProhibido(message string) *Error {
	return &Error{Status: 403, Code: "PROHIBIDO", Message: message}
}

// ErrTransicion is the 409 for a jump the state machine or the role does not allow.
func ErrTransicion(desde, hacia domain.ShipmentStatus) *Error {
	return &Error{
		Status: 409, Code: "TRANSICION_INVALIDA",
		Message: "Ese cambio de estado no está permitido.",
		Details: map[string]string{"desde": string(desde), "hacia": string(hacia)},
	}
}

func errVencida() *Error {
	return &Error{Status: 409, Code: "COTIZACION_VENCIDA", Message: "La cotización venció. Cotiza de nuevo."}
}

func errDesactualizada(message string) *Error {
	return &Error{Status: 409, Code: "COTIZACION_DESACTUALIZADA", Message: message}
}

func errCampos(campos []Campo) *Error {
	return &Error{
		Status: 422, Code: "VALIDACION", Message: "Revisa los campos marcados.",
		Details: map[string]any{"campos": campos},
	}
}

func errCampo(campo, mensaje string) *Error {
	return errCampos([]Campo{{Campo: campo, Mensaje: mensaje}})
}

// ErrPagoPendiente is what confirmar returns with PAYMENTS_PROVIDER=stripe
// while the pago is not pagado. The HTTP layer turns it into the 402
// PAGO_REQUERIDO with the PaymentIntent (issue #20).
var ErrPagoPendiente = &Error{Status: 402, Code: "PAGO_REQUERIDO", Message: "Para confirmar este envío falta el pago."}

func errProveedor(message string) *Error {
	return &Error{Status: 503, Code: "PROVEEDOR_NO_DISPONIBLE", Message: message}
}
