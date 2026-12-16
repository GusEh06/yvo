package shipments

import (
	"strings"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// Direccion is the contract address. It is the same shape the quote uses.
type Direccion = tariff.Direccion

// Repartidor is the courier block of an Envio. It is null before accepting.
type Repartidor struct {
	ID       string `json:"id"`
	Nombre   string `json:"nombre"`
	Vehiculo string `json:"vehiculo"`
}

// Ubicacion is a stored GPS point. ubicacion_actual is the newest one of the
// shipment (#11); #12 broadcasts it.
type Ubicacion struct {
	Lat   float64  `json:"lat"`
	Lng   float64  `json:"lng"`
	Rumbo *float64 `json:"rumbo"`
	// Heading is the same bearing as Rumbo (0 to 360), the name the map uses.
	Heading            *float64 `json:"heading"`
	VelocidadKmh       *float64 `json:"velocidad_kmh"`
	PrecisionM         *float64 `json:"precision_m"`
	DistanciaRestanteM *int     `json:"distancia_restante_m"`
	EtaSegundos        *int     `json:"eta_segundos"`
	RegistradoEn       string   `json:"registrado_en"`
}

// Envio is the Envio schema of specs/api.md. The PIN never leaves here.
type Envio struct {
	ID                   string      `json:"id"`
	Codigo               string      `json:"codigo"`
	TokenRastreo         *string     `json:"token_rastreo"`
	CotizacionID         *string     `json:"cotizacion_id"`
	TarifaVersion        *int        `json:"tarifa_version"`
	Estado               string      `json:"estado"`
	FaseMapa             string      `json:"fase_mapa"`
	EstadoTexto          string      `json:"estado_texto"`
	UsuarioID            string      `json:"usuario_id"`
	NegocioID            *string     `json:"negocio_id"`
	SucursalID           *string     `json:"sucursal_id"`
	Repartidor           *Repartidor `json:"repartidor"`
	Origen               Direccion   `json:"origen"`
	Destino              Direccion   `json:"destino"`
	DestinatarioNombre   string      `json:"destinatario_nombre"`
	DestinatarioTelefono string      `json:"destinatario_telefono"`
	Contenido            string      `json:"contenido"`
	Notas                *string     `json:"notas"`
	Tamano               string      `json:"tamano"`
	ValorDeclarado       string      `json:"valor_declarado"`
	QuiereSeguro         bool        `json:"quiere_seguro"`
	MontoTotal           *string     `json:"monto_total"`
	Moneda               string      `json:"moneda"`
	PinBloqueado         bool        `json:"pin_bloqueado"`
	PinIntentos          int         `json:"pin_intentos"`
	FotoRecogidaURL      *string     `json:"foto_recogida_url"`
	FotoEntregaURL       *string     `json:"foto_entrega_url"`
	Enlace               *string     `json:"enlace"`
	UbicacionActual      *Ubicacion  `json:"ubicacion_actual"`
	Ruta                 *Ruta       `json:"ruta"`
	ConfirmadoEn         *string     `json:"confirmado_en"`
	CreadoEn             string      `json:"creado_en"`
	ActualizadoEn        string      `json:"actualizado_en"`

	// RepartidorID is the assigned courier, kept for participant checks.
	RepartidorID *string `json:"-"`
	// OfertaRepartidorID is the courier of the open offer, if any.
	OfertaRepartidorID *string `json:"-"`
}

// Evento is one row of the timeline.
type Evento struct {
	ID         string         `json:"id"`
	Tipo       string         `json:"tipo"`
	Mensaje    string         `json:"mensaje"`
	Publico    bool           `json:"publico"`
	ActorRol   *string        `json:"actor_rol"`
	OcurridoEn string         `json:"ocurrido_en"`
	Metadatos  map[string]any `json:"metadatos"`
}

// Confirmacion is the body of a successful confirmar: the PIN is shown once.
type Confirmacion struct {
	Envio    Envio  `json:"envio"`
	Pin      string `json:"pin"`
	PinAviso string `json:"pin_aviso"`
}

// PinAviso is the fixed warning that goes with a PIN.
const PinAviso = "Díselo solo a quien recibe. No vuelve a mostrarse."

// FaseYTexto builds fase_mapa and estado_texto, which are never stored.
// nombre is the courier's first name (assigned, or the open offer's).
// cerca is true while en_camino and at km_cerca or less from the door.
func FaseYTexto(estado domain.ShipmentStatus, montoTotal *string, nombre string, barrio string, cerca bool) (string, string) {
	if strings.TrimSpace(nombre) == "" {
		nombre = "El repartidor"
	}
	if strings.TrimSpace(barrio) == "" {
		barrio = "su destino"
	}
	switch estado {
	case domain.ShipmentDraft:
		return "reposo", "Este envío todavía es un borrador."
	case domain.ShipmentQuoted:
		monto := ""
		if montoTotal != nil {
			monto = *montoTotal
		}
		return "reposo", "La tarifa quedó en B/. " + monto + "."
	case domain.ShipmentConfirmed:
		return "buscando", "Estamos buscando un repartidor."
	case domain.ShipmentAssigned:
		return "buscando", "Le ofrecimos el envío a " + nombre + "."
	case domain.ShipmentAccepted:
		return "va_al_origen", nombre + " va hacia el punto de recogida."
	case domain.ShipmentPickedUp:
		return "recogido", nombre + " ya recogió el paquete."
	case domain.ShipmentInTransit:
		if cerca {
			return "cerca", nombre + " está llegando."
		}
		return "en_camino", nombre + " va en camino a " + barrio + "."
	case domain.ShipmentIncident:
		return "retraso", "Hay un problema con este envío."
	case domain.ShipmentDelivered:
		return "entregado", "Entregado."
	case domain.ShipmentCancelled:
		return "reposo", "Este envío se canceló."
	}
	return "reposo", ""
}

// PrimerNombre is the first word of a name, as the texts use it.
func PrimerNombre(nombre string) string {
	fields := strings.Fields(nombre)
	if len(fields) == 0 {
		return ""
	}
	return fields[0]
}
