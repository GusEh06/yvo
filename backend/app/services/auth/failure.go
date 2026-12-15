package auth

import "net/http"

// Campo is one entry of error.detalles.campos.
type Campo struct {
	Campo   string `json:"campo"`
	Mensaje string `json:"mensaje"`
}

// Failure is a contract error the controller can write as JSON.
type Failure struct {
	Status   int
	Codigo   string
	Mensaje  string
	Campos   []Campo
	Detalles any
}

func (f *Failure) Error() string {
	if f == nil {
		return ""
	}
	return f.Codigo
}

func validacion(campos []Campo) *Failure {
	return &Failure{
		Status:  http.StatusUnprocessableEntity,
		Codigo:  "VALIDACION",
		Mensaje: "Revisa los campos marcados.",
		Campos:  campos,
	}
}

func fallo(status int, codigo, mensaje string) *Failure {
	return &Failure{Status: status, Codigo: codigo, Mensaje: mensaje}
}
