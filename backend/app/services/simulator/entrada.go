package simulator

import (
	"strings"

	"github.com/google/uuid"

	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

// States of a session (sesiones_simulador.estado).
const (
	EstadoCorriendo  = "corriendo"
	EstadoDetenido   = "detenido"
	EstadoCompletado = "completado"
)

// Where a session stops (sesiones_simulador.hasta).
const (
	HastaRecogido = "recogido"
	HastaEnCamino = "en_camino"
)

// The interval of the points. 2 s is the contract; the range keeps an admin
// from flooding the database or leaving a session idle for hours.
const (
	IntervaloPorDefectoMS = 2000
	IntervaloMinMS        = 100
	IntervaloMaxMS        = 60000
)

// The speed of the simulated courier along the street route.
const (
	VelocidadPorDefectoKmh = 35
	VelocidadMinKmh        = 5
	VelocidadMaxKmh        = 120
)

// IniciarInput is POST /demo/simulador/iniciar.
type IniciarInput struct {
	EnvioID     string `json:"envio_id"`
	AutoAceptar *bool  `json:"auto_aceptar"`
	IntervaloMS *int   `json:"intervalo_ms"`
	Hasta       string `json:"hasta"`
	// VelocidadKmh sets how far each point moves along the route.
	VelocidadKmh *int `json:"velocidad_kmh"`
}

// DetenerInput is POST /demo/simulador/detener.
type DetenerInput struct {
	EnvioID string `json:"envio_id"`
}

// Parametros are the validated and defaulted fields of IniciarInput.
type Parametros struct {
	EnvioID      string
	AutoAceptar  bool
	IntervaloMS  int
	Hasta        string
	VelocidadKmh int
}

// Validar checks the body and applies the defaults: auto_aceptar true,
// intervalo_ms 2000, hasta en_camino and velocidad_kmh 35.
func (in IniciarInput) Validar() (Parametros, error) {
	var campos []shipments.Campo
	p := Parametros{AutoAceptar: true, IntervaloMS: IntervaloPorDefectoMS, Hasta: HastaEnCamino, VelocidadKmh: VelocidadPorDefectoKmh}
	id, err := idEnvio(in.EnvioID)
	if err != nil {
		campos = append(campos, shipments.Campo{Campo: "envio_id", Mensaje: "Elige un envío."})
	}
	p.EnvioID = id
	if in.AutoAceptar != nil {
		p.AutoAceptar = *in.AutoAceptar
	}
	if in.IntervaloMS != nil {
		p.IntervaloMS = *in.IntervaloMS
		if p.IntervaloMS < IntervaloMinMS || p.IntervaloMS > IntervaloMaxMS {
			campos = append(campos, shipments.Campo{Campo: "intervalo_ms", Mensaje: "El intervalo va de 100 a 60000 milisegundos."})
		}
	}
	if in.VelocidadKmh != nil {
		p.VelocidadKmh = *in.VelocidadKmh
		if p.VelocidadKmh < VelocidadMinKmh || p.VelocidadKmh > VelocidadMaxKmh {
			campos = append(campos, shipments.Campo{Campo: "velocidad_kmh", Mensaje: "La velocidad va de 5 a 120 km/h."})
		}
	}
	switch h := strings.TrimSpace(in.Hasta); h {
	case "":
	case HastaRecogido, HastaEnCamino:
		p.Hasta = h
	default:
		campos = append(campos, shipments.Campo{Campo: "hasta", Mensaje: "Hasta es recogido o en_camino."})
	}
	if len(campos) > 0 {
		return Parametros{}, shipments.ErrCampos(campos)
	}
	return p, nil
}

// Validar checks the body of POST /demo/simulador/detener.
func (in DetenerInput) Validar() (string, error) {
	id, err := idEnvio(in.EnvioID)
	if err != nil {
		return "", shipments.ErrCampo("envio_id", "Elige un envío.")
	}
	return id, nil
}

func idEnvio(raw string) (string, error) {
	parsed, err := uuid.Parse(strings.TrimSpace(raw))
	if err != nil {
		return "", err
	}
	return parsed.String(), nil
}
