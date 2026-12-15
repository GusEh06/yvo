// Package tickets is the help desk of a shipment (issue #19, HU-11): the
// tickets a participant opens, the messages of both sides and the live
// events on the soporte and ticket channels.
package tickets

import (
	"strings"
	"unicode/utf8"

	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

// Categories, states and priorities of specs/business-rules.md.
const (
	CategoriaDondeEsta = "donde_esta"
	CategoriaDano      = "dano"
	CategoriaPago      = "pago"
	CategoriaOtro      = "otro"

	EstadoAbierto    = "abierto"
	EstadoEnAtencion = "en_atencion"
	EstadoResuelto   = "resuelto"
	EstadoCerrado    = "cerrado"

	PrioridadNormal = "normal"
	PrioridadAlta   = "alta"
)

// Largo del cuerpo de un mensaje, igual que el formulario de la web.
const (
	MinCuerpo = 3
	MaxCuerpo = 1000
)

var (
	categorias  = map[string]bool{CategoriaDondeEsta: true, CategoriaDano: true, CategoriaPago: true, CategoriaOtro: true}
	estados     = map[string]bool{EstadoAbierto: true, EstadoEnAtencion: true, EstadoResuelto: true, EstadoCerrado: true}
	prioridades = map[string]bool{PrioridadNormal: true, PrioridadAlta: true}
)

// Persona is who wrote or opened something: id and first name.
type Persona struct {
	ID     string `json:"id"`
	Nombre string `json:"nombre"`
}

// AutorMensaje is who wrote a message: id, first name and the role they have
// in usuarios (persona, negocio, sucursal, repartidor, soporte or admin).
type AutorMensaje struct {
	Persona
	Rol string `json:"rol"`
}

// Mensaje is one message of a ticket.
type Mensaje struct {
	ID       string       `json:"id"`
	Autor    AutorMensaje `json:"autor"`
	Cuerpo   string       `json:"cuerpo"`
	CreadoEn string       `json:"creado_en"`
}

// MensajeEvento is the payload of ticket.mensaje. The soporte channel mixes
// every ticket, so the frame names the one it belongs to.
type MensajeEvento struct {
	Mensaje
	TicketID string `json:"ticket_id"`
}

// Ticket is the Ticket schema of specs/api.md.
type Ticket struct {
	ID            string    `json:"id"`
	EnvioID       string    `json:"envio_id"`
	CodigoEnvio   string    `json:"codigo_envio"`
	Asunto        string    `json:"asunto"`
	Categoria     string    `json:"categoria"`
	Estado        string    `json:"estado"`
	Prioridad     string    `json:"prioridad"`
	AbiertoPor    Persona   `json:"abierto_por"`
	AsignadoA     *Persona  `json:"asignado_a"`
	Mensajes      []Mensaje `json:"mensajes"`
	CreadoEn      string    `json:"creado_en"`
	ActualizadoEn string    `json:"actualizado_en"`
}

// Abierto is true for abierto and en_atencion: of a shipment only one
// ticket may be in those states.
func Abierto(estado string) bool {
	return estado == EstadoAbierto || estado == EstadoEnAtencion
}

// SiguienteValido is the order support moves a ticket in: only forward.
// Going back to abierto is what the opener does by writing again.
func SiguienteValido(desde, hacia string) bool {
	switch desde {
	case EstadoAbierto:
		return hacia == EstadoEnAtencion || hacia == EstadoResuelto
	case EstadoEnAtencion:
		return hacia == EstadoResuelto
	case EstadoResuelto:
		return hacia == EstadoCerrado
	}
	return false
}

// EstadoTrasMensaje is the state a ticket has after a message. Support
// writing on an abierto takes it to en_atencion; the opener writing on a
// resuelto or cerrado reopens it. reabre says it is the second case.
func EstadoTrasMensaje(estado string, soporte, quienAbrio bool) (string, bool) {
	if soporte && estado == EstadoAbierto {
		return EstadoEnAtencion, false
	}
	if !soporte && quienAbrio && (estado == EstadoResuelto || estado == EstadoCerrado) {
		return EstadoAbierto, true
	}
	return estado, false
}

// AyudaInput is the body of POST /api/v1/envios/{envio_id}/ayuda.
type AyudaInput struct {
	Categoria string `json:"categoria"`
	Mensaje   string `json:"mensaje"`
}

// ParcheInput is PATCH /api/v1/tickets/{ticket_id}. A nil pointer is "not
// sent"; AsignadoEnviado tells "asignado_a": null from a missing key.
type ParcheInput struct {
	Estado          *string
	Prioridad       *string
	AsignadoA       *string
	AsignadoEnviado bool
}

// revisarCuerpo trims a message and says what is wrong with it, or "".
func revisarCuerpo(valor string) (string, string) {
	limpio := strings.TrimSpace(valor)
	n := utf8.RuneCountInString(limpio)
	switch {
	case n == 0:
		return "", "Escribe un mensaje."
	case n < MinCuerpo:
		return "", "Cuéntanos un poco más."
	case n > MaxCuerpo:
		return "", "Es muy largo: hasta 1000 caracteres."
	}
	return limpio, ""
}

func validarAyuda(in AyudaInput) (string, string, *shipments.Error) {
	var campos []shipments.Campo
	if !categorias[in.Categoria] {
		campos = append(campos, shipments.Campo{Campo: "categoria", Mensaje: "Elige donde_esta, dano, pago u otro."})
	}
	cuerpo, problema := revisarCuerpo(in.Mensaje)
	if problema != "" {
		campos = append(campos, shipments.Campo{Campo: "mensaje", Mensaje: problema})
	}
	if len(campos) > 0 {
		return "", "", shipments.ErrCampos(campos)
	}
	return in.Categoria, cuerpo, nil
}
