package tracking

import (
	"context"

	"github.com/GusEh06/yvo/backend/app/services/tickets"
)

// MensajeDeTicket is the payload of ticket.mensaje.
type MensajeDeTicket = tickets.MensajeEvento

// TicketCambio implements tickets.Listener: it turns each committed ticket
// change into the frames of specs/api.md.
//
//	ticket.creado  -> soporte, envio.{envio_id}, ticket.{id}   (the Ticket)
//	ticket.mensaje -> ticket.{id}, soporte                     (the message)
//	ticket.estado  -> ticket.{id}, soporte                     (the Ticket)
func (d *Difusor) TicketCambio(_ context.Context, c tickets.Cambio) {
	t := c.Ticket
	canalTicket := CanalTicket + "." + t.ID
	switch c.Tipo {
	case tickets.EventoCreado:
		for _, canal := range []string{CanalSoporte, CanalEnvio + "." + t.EnvioID, canalTicket} {
			d.hub.Publicar(canal, c.Tipo, t.CreadoEn, t)
		}
	case tickets.EventoMensaje:
		if c.Mensaje == nil {
			return
		}
		datos := MensajeDeTicket{Mensaje: *c.Mensaje, TicketID: t.ID}
		for _, canal := range []string{canalTicket, CanalSoporte} {
			d.hub.Publicar(canal, c.Tipo, c.Mensaje.CreadoEn, datos)
		}
	case tickets.EventoEstado:
		for _, canal := range []string{canalTicket, CanalSoporte} {
			d.hub.Publicar(canal, c.Tipo, t.ActualizadoEn, t)
		}
	}
}
