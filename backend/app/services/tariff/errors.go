package tariff

import "fmt"

// Error is a failure the HTTP layer can show as-is.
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

// ErrOutOfCoverage marks a straight-line distance past km_max.
var ErrOutOfCoverage = fmt.Errorf("tariff: out of coverage")

// ErrNoTariff means no open tariff version is stored.
var ErrNoTariff = fmt.Errorf("tariff: no active version")

// Campo is one validation message in the contract envelope.
type Campo struct {
	Campo   string `json:"campo"`
	Mensaje string `json:"mensaje"`
}

func errField(field, message string) *Error {
	return &Error{
		Status:  422,
		Code:    "VALIDACION",
		Message: "Revisa los campos marcados.",
		Details: map[string]any{
			"campos": []Campo{{Campo: field, Mensaje: message}},
		},
	}
}

func errVigenteDesde() *Error {
	return errField("vigente_desde", "La vigencia tiene que empezar después de la versión abierta.")
}

// VigenteDesdeError rejects a new version that does not start after the open one.
func VigenteDesdeError() *Error { return errVigenteDesde() }

// CoverageError is the 422 body for a pair outside the rings.
func CoverageError(kmRecta, kmMax, originCell, destCell string) *Error {
	message := "Esa ruta se pasa de 15 km en línea recta. Por ahora no la cubrimos."
	if kmMax != "15.000" {
		message = "Esa ruta se pasa de " + kmMax + " km en línea recta. Por ahora no la cubrimos."
	}
	return &Error{
		Status:  422,
		Code:    "FUERA_DE_COBERTURA",
		Message: message,
		Details: map[string]string{
			"km_recta":   kmRecta,
			"km_max":     kmMax,
			"h3_origen":  originCell,
			"h3_destino": destCell,
		},
	}
}
