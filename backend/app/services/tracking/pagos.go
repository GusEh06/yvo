package tracking

import (
	"context"

	"github.com/GusEh06/yvo/backend/app/services/payments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// PagoCambio implements payments.Listener: pago.actualizado goes to
// usuario.{creador} and envio.{envio_id}, without client_secret.
func (d *Difusor) PagoCambio(_ context.Context, c payments.Cambio) {
	p := c.Pago.SinSecreto()
	ocurrido := Ahora()
	if !p.ActualizadoEn.IsZero() {
		ocurrido = tariff.FormatTime(p.ActualizadoEn)
	}
	for _, canal := range []string{CanalUsuario + "." + p.UsuarioID, CanalEnvio + "." + p.EnvioID} {
		d.hub.Publicar(canal, payments.EventoActualizado, ocurrido, p)
	}
}
