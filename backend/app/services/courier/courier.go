package courier

import (
	"context"
	"database/sql"
	"errors"
	"math"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/recorrido"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// PinIntentosMax is pin_intentos_max of business-rules: the fifth wrong PIN blocks it.
const PinIntentosMax = 5

// UbicacionIntervaloMin is the minimum gap between two stored GPS points.
const UbicacionIntervaloMin = 4 * time.Second

// MotivoDemasiadoPronto is the motivo of a GPS point that was not stored.
const MotivoDemasiadoPronto = "demasiado_pronto"

// Service runs the courier flow.
type Service struct {
	envios *shipments.Service
	fotos  Almacen
}

// New is the production service: PostgreSQL and photos on local disk.
func New() *Service { return NewService(shipments.New(), Disco{}) }

// NewService builds the service.
func NewService(envios *shipments.Service, fotos Almacen) *Service {
	if envios == nil {
		envios = shipments.New()
	}
	if fotos == nil {
		fotos = Disco{}
	}
	return &Service{envios: envios, fotos: fotos}
}

// Foto is an uploaded jpeg or png, already checked by the HTTP layer.
type Foto struct {
	Datos []byte
	Tipo  string // image/jpeg or image/png
}

// Punto is the lat/lng that comes with a photo.
type Punto struct {
	Lat, Lng float64
}

// UbicacionInput is POST /envios/{id}/ubicacion.
type UbicacionInput struct {
	Lat   *float64 `json:"lat"`
	Lng   *float64 `json:"lng"`
	Rumbo *float64 `json:"rumbo"`
	// Heading is the bearing under the name the map uses (specs/api.md); rumbo
	// is its older alias. Heading wins if both come. Without either the server
	// computes it.
	Heading      *float64 `json:"heading"`
	VelocidadKmh *float64 `json:"velocidad_kmh"`
	PrecisionM   *float64 `json:"precision_m"`
	RegistradoEn *string  `json:"registrado_en"`
}

// ResultadoUbicacion is the body of POST /ubicacion.
type ResultadoUbicacion struct {
	Guardada  bool                 `json:"guardada"`
	Motivo    string               `json:"motivo,omitempty"`
	Ubicacion *shipments.Ubicacion `json:"ubicacion"`
}

// PinNuevo is the body of POST /pin/regenerar: shown once.
type PinNuevo struct {
	Pin      string `json:"pin"`
	PinAviso string `json:"pin_aviso"`
}

func errPinInvalido(restantes int) *shipments.Error {
	mensaje := "Ese PIN no es. Te quedan " + strconv.Itoa(restantes) + " intentos."
	if restantes == 1 {
		mensaje = "Ese PIN no es. Te queda 1 intento."
	}
	return &shipments.Error{Status: 422, Code: "PIN_INVALIDO", Message: mensaje, Details: map[string]int{"intentos_restantes": restantes}}
}

func errPinBloqueado() *shipments.Error {
	return &shipments.Error{
		Status: 423, Code: "PIN_BLOQUEADO",
		Message: "Se acabaron los intentos del PIN. Pide a soporte que lo regenere.",
		Details: map[string]int{"intentos_restantes": 0},
	}
}

var estadosActivos = []string{"aceptado", "recogido", "en_camino", "incidencia"}

// EnvioActivo is GET /repartidor/envio-activo: the courier's shipment in
// aceptado, recogido, en_camino or incidencia, or nil.
func (s *Service) EnvioActivo(ctx context.Context, actor shipments.Actor) (*shipments.Envio, error) {
	db, err := s.envios.DB(ctx)
	if err != nil {
		return nil, err
	}
	var id string
	err = db.QueryRowContext(ctx, `
		SELECT id::text FROM envios WHERE repartidor_id = $1 AND estado = ANY($2::text[])
		ORDER BY aceptado_en DESC NULLS LAST, creado_en DESC LIMIT 1`, actor.UsuarioID, estadosActivos).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	envio, err := s.envios.Ver(ctx, actor, id)
	if err != nil {
		return nil, err
	}
	return &envio, nil
}

func extension(tipo string) string {
	if tipo == "image/png" {
		return ".png"
	}
	return ".jpg"
}

// moverRepartidor stores the courier's last known position.
func moverRepartidor(ctx context.Context, tx *sql.Tx, repartidorID string, lat, lng float64, at time.Time) error {
	cell, err := domain.CeldaH3(lat, lng)
	if err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, `UPDATE repartidores SET lat = $2, lng = $3, h3 = $4, ubicacion_en = $5 WHERE usuario_id = $1`,
		repartidorID, redondear(lat, 6), redondear(lng, 6), cell, at)
	return err
}

func redondear(v float64, decimales int) float64 {
	p := math.Pow(10, float64(decimales))
	return math.Round(v*p) / p
}

func redondearPtr(v *float64, decimales int) *float64 {
	if v == nil {
		return nil
	}
	r := redondear(*v, decimales)
	return &r
}

// Recoger is POST /envios/{id}/recogida: aceptado to recogido with the photo.
func (s *Service) Recoger(ctx context.Context, actor shipments.Actor, id string, foto Foto, punto Punto) (shipments.Envio, error) {
	nombre := "recogida-" + uuid.NewString() + extension(foto.Tipo)
	url, err := s.fotos.Guardar(ctx, nombre, foto.Datos)
	if err != nil {
		return shipments.Envio{}, err
	}
	envio, err := s.envios.Operar(ctx, actor, false, id, func(tx *sql.Tx, cur shipments.Envio, now time.Time) ([]shipments.Paso, error) {
		desde := domain.ShipmentStatus(cur.Estado)
		if !domain.TransitionAllowed(desde, domain.ShipmentPickedUp, shipments.Relacion(actor, cur), cur.FotoRecogidaURL != nil) {
			return nil, shipments.ErrTransicion(desde, domain.ShipmentPickedUp)
		}
		if err := shipments.ActualizarEstado(ctx, tx, cur.ID, desde, domain.ShipmentPickedUp, now, map[string]any{"foto_recogida_url": url}); err != nil {
			return nil, err
		}
		if err := moverRepartidor(ctx, tx, actor.UsuarioID, punto.Lat, punto.Lng, now); err != nil {
			return nil, err
		}
		return []shipments.Paso{{Desde: desde, Hacia: domain.ShipmentPickedUp, Tipo: domain.EventoRecogido}}, nil
	})
	if err != nil {
		s.fotos.Borrar(nombre)
		return shipments.Envio{}, err
	}
	return envio, nil
}

// EnCamino is POST /envios/{id}/en-camino: recogido to en_camino.
func (s *Service) EnCamino(ctx context.Context, actor shipments.Actor, id string) (shipments.Envio, error) {
	return s.envios.Transicionar(ctx, actor, false, id, domain.ShipmentInTransit, domain.EventoEnCamino, nil)
}

// ValidarUbicacion checks the body and returns the point time (now when absent).
func ValidarUbicacion(in UbicacionInput, now time.Time) (time.Time, error) {
	var campos []shipments.Campo
	if in.Lat == nil || math.IsNaN(*in.Lat) || *in.Lat < -90 || *in.Lat > 90 {
		campos = append(campos, shipments.Campo{Campo: "lat", Mensaje: "La latitud va de -90 a 90."})
	}
	if in.Lng == nil || math.IsNaN(*in.Lng) || *in.Lng < -180 || *in.Lng > 180 {
		campos = append(campos, shipments.Campo{Campo: "lng", Mensaje: "La longitud va de -180 a 180."})
	}
	if in.Rumbo != nil && (math.IsNaN(*in.Rumbo) || *in.Rumbo < 0 || *in.Rumbo > 360) {
		campos = append(campos, shipments.Campo{Campo: "rumbo", Mensaje: "El rumbo va de 0 a 360 grados."})
	}
	if in.Heading != nil && (math.IsNaN(*in.Heading) || *in.Heading < 0 || *in.Heading > 360) {
		campos = append(campos, shipments.Campo{Campo: "heading", Mensaje: "El heading va de 0 a 360 grados."})
	}
	if in.VelocidadKmh != nil && (math.IsNaN(*in.VelocidadKmh) || *in.VelocidadKmh < 0 || *in.VelocidadKmh > 9999) {
		campos = append(campos, shipments.Campo{Campo: "velocidad_kmh", Mensaje: "La velocidad no puede ser negativa."})
	}
	if in.PrecisionM != nil && (math.IsNaN(*in.PrecisionM) || *in.PrecisionM < 0 || *in.PrecisionM > 99999) {
		campos = append(campos, shipments.Campo{Campo: "precision_m", Mensaje: "La precisión no puede ser negativa."})
	}
	at := now
	if in.RegistradoEn != nil && strings.TrimSpace(*in.RegistradoEn) != "" {
		parsed, err := time.Parse(time.RFC3339, strings.TrimSpace(*in.RegistradoEn))
		switch {
		case err != nil:
			campos = append(campos, shipments.Campo{Campo: "registrado_en", Mensaje: "Usa una fecha ISO-8601 con zona."})
		case parsed.After(now.Add(30 * time.Second)):
			campos = append(campos, shipments.Campo{Campo: "registrado_en", Mensaje: "La fecha del punto está en el futuro."})
		default:
			at = parsed
		}
	}
	if len(campos) > 0 {
		return time.Time{}, shipments.ErrCampos(campos)
	}
	return at, nil
}

// Ubicar is POST /envios/{id}/ubicacion. The assigned courier sends points
// while aceptado, recogido or en_camino. A point less than 4 s after the
// previous one is not stored (guardada false, motivo demasiado_pronto, no
// event). The gap is measured with the server clock against the reception
// time of the last stored point (recibido_en), never with the client's
// registrado_en, which only labels the point. The first point while recogido
// moves the shipment to en_camino. A point whose registrado_en is not newer
// than the latest stored one is kept but does not become the current
// position: ubicacion_actual, the courier's position and the WebSocket
// ignore it.
func (s *Service) Ubicar(ctx context.Context, actor shipments.Actor, id string, in UbicacionInput) (ResultadoUbicacion, error) {
	return s.ubicar(ctx, actor, id, in, true)
}

// UbicarSimulado is Ubicar for the server-side simulator (#52): the same
// transition, storage and broadcast, without the 4 s minimum gap, because
// the simulator sets its own pace (2 s by default). Nothing in the HTTP
// layer calls it.
func (s *Service) UbicarSimulado(ctx context.Context, actor shipments.Actor, id string, in UbicacionInput) (ResultadoUbicacion, error) {
	return s.ubicar(ctx, actor, id, in, false)
}

func (s *Service) ubicar(ctx context.Context, actor shipments.Actor, id string, in UbicacionInput, limitar bool) (ResultadoUbicacion, error) {
	at, err := ValidarUbicacion(in, s.envios.Ahora())
	if err != nil {
		return ResultadoUbicacion{}, err
	}
	res := ResultadoUbicacion{}
	_, err = s.envios.Operar(ctx, actor, false, id, func(tx *sql.Tx, cur shipments.Envio, now time.Time) ([]shipments.Paso, error) {
		estado := domain.ShipmentStatus(cur.Estado)
		asignado := actor.Rol == string(domain.RoleRepartidor) && cur.RepartidorID != nil && *cur.RepartidorID == actor.UsuarioID
		if !asignado || (estado != domain.ShipmentAccepted && estado != domain.ShipmentPickedUp && estado != domain.ShipmentInTransit) {
			return nil, shipments.ErrTransicion(estado, estado)
		}
		var ultimo, ultimoRegistrado sql.NullTime
		if err := tx.QueryRowContext(ctx, `SELECT max(recibido_en), max(registrado_en) FROM ubicaciones WHERE envio_id = $1`, cur.ID).Scan(&ultimo, &ultimoRegistrado); err != nil {
			return nil, err
		}
		if limitar && ultimo.Valid && now.Sub(ultimo.Time) < UbicacionIntervaloMin {
			res = ResultadoUbicacion{Guardada: false, Motivo: MotivoDemasiadoPronto}
			return nil, nil
		}
		rumbo := in.Heading
		if rumbo == nil {
			rumbo = in.Rumbo
		}
		u := shipments.Ubicacion{
			Lat: redondear(*in.Lat, 6), Lng: redondear(*in.Lng, 6),
			Rumbo: redondearPtr(rumbo, 1), VelocidadKmh: redondearPtr(in.VelocidadKmh, 1), PrecisionM: redondearPtr(in.PrecisionM, 1),
			RegistradoEn: tariff.FormatTime(at),
		}
		if u.Rumbo == nil {
			// Without a bearing from the client: from the previous point,
			// if the courier moved at least 3 m; otherwise the route's.
			var pLat, pLng float64
			err := tx.QueryRowContext(ctx, `
				SELECT lat::float8, lng::float8 FROM ubicaciones WHERE envio_id = $1
				ORDER BY registrado_en DESC, id DESC LIMIT 1`, cur.ID).Scan(&pLat, &pLng)
			if err != nil && !errors.Is(err, sql.ErrNoRows) {
				return nil, err
			}
			if err == nil {
				prev, next := tariff.LatLng{Lat: pLat, Lng: pLng}, tariff.LatLng{Lat: u.Lat, Lng: u.Lng}
				if recorrido.Distancia(prev, next) >= 3 {
					r := recorrido.Rumbo(prev, next)
					u.Rumbo = &r
				}
			}
		}
		ruta, err := shipments.RutaDe(ctx, tx, cur)
		if err != nil {
			return nil, err
		}
		shipments.Progreso(ruta, &u)
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO ubicaciones (envio_id, repartidor_id, lat, lng, rumbo, velocidad_kmh, precision_m, registrado_en, recibido_en,
				distancia_restante_m, eta_segundos)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
			cur.ID, actor.UsuarioID, u.Lat, u.Lng, u.Rumbo, u.VelocidadKmh, u.PrecisionM, at, now,
			u.DistanciaRestanteM, u.EtaSegundos); err != nil {
			return nil, err
		}
		// Only a point newer than the latest stored registrado_en moves the
		// current position. An old one (a late retry, a client clock behind)
		// is stored but is neither the courier's position nor broadcast.
		actual := !ultimoRegistrado.Valid || at.After(ultimoRegistrado.Time)
		if actual {
			if err := moverRepartidor(ctx, tx, actor.UsuarioID, u.Lat, u.Lng, at); err != nil {
				return nil, err
			}
		}
		var pasos []shipments.Paso
		if estado == domain.ShipmentPickedUp {
			if err := shipments.ActualizarEstado(ctx, tx, cur.ID, estado, domain.ShipmentInTransit, now, nil); err != nil {
				return nil, err
			}
			pasos = append(pasos, shipments.Paso{Desde: estado, Hacia: domain.ShipmentInTransit, Tipo: domain.EventoEnCamino})
			estado = domain.ShipmentInTransit
		}
		if actual {
			pasos = append(pasos, shipments.Paso{Desde: estado, Hacia: estado, Ubicacion: &u})
		}
		res = ResultadoUbicacion{Guardada: true, Ubicacion: &u}
		return pasos, nil
	})
	if err != nil {
		return ResultadoUbicacion{}, err
	}
	return res, nil
}

// Entregar is POST /envios/{id}/entrega: en_camino to entregado with the PIN
// (bcrypt, compared in constant time) and the photo. A wrong PIN counts an
// attempt and answers 422 PIN_INVALIDO; the fifth blocks it with 423
// PIN_BLOQUEADO until soporte or admin regenerates it. Delivering frees the
// courier (disponible).
func (s *Service) Entregar(ctx context.Context, actor shipments.Actor, id string, foto Foto, punto Punto, pin string) (shipments.Envio, error) {
	nombre := "entrega-" + uuid.NewString() + extension(foto.Tipo)
	url, err := s.fotos.Guardar(ctx, nombre, foto.Datos)
	if err != nil {
		return shipments.Envio{}, err
	}
	envio, err := s.envios.Operar(ctx, actor, false, id, func(tx *sql.Tx, cur shipments.Envio, now time.Time) ([]shipments.Paso, error) {
		desde := domain.ShipmentStatus(cur.Estado)
		if !domain.TransitionAllowed(desde, domain.ShipmentDelivered, shipments.Relacion(actor, cur), cur.FotoRecogidaURL != nil) {
			return nil, shipments.ErrTransicion(desde, domain.ShipmentDelivered)
		}
		if cur.PinBloqueado {
			return nil, errPinBloqueado()
		}
		var hash sql.NullString
		if err := tx.QueryRowContext(ctx, `SELECT pin_hash FROM envios WHERE id = $1`, cur.ID).Scan(&hash); err != nil {
			return nil, err
		}
		if !hash.Valid || bcrypt.CompareHashAndPassword([]byte(hash.String), []byte(pin)) != nil {
			intentos := cur.PinIntentos + 1
			bloqueado := intentos >= PinIntentosMax
			if _, err := tx.ExecContext(ctx, `UPDATE envios SET pin_intentos = $2, pin_bloqueado = $3, actualizado_en = $4 WHERE id = $1`,
				cur.ID, intentos, bloqueado, now); err != nil {
				return nil, err
			}
			if bloqueado {
				return []shipments.Paso{{Desde: desde, Hacia: desde}}, &shipments.TrasCommit{Err: errPinBloqueado()}
			}
			return nil, &shipments.TrasCommit{Err: errPinInvalido(PinIntentosMax - intentos)}
		}
		if err := shipments.ActualizarEstado(ctx, tx, cur.ID, desde, domain.ShipmentDelivered, now, map[string]any{"foto_entrega_url": url}); err != nil {
			return nil, err
		}
		if err := moverRepartidor(ctx, tx, actor.UsuarioID, punto.Lat, punto.Lng, now); err != nil {
			return nil, err
		}
		if err := shipments.LiberarRepartidor(ctx, tx, actor.UsuarioID, cur.ID); err != nil {
			return nil, err
		}
		return []shipments.Paso{{Desde: desde, Hacia: domain.ShipmentDelivered, Tipo: domain.EventoEntregado}}, nil
	})
	if err != nil {
		s.fotos.Borrar(nombre)
		return shipments.Envio{}, err
	}
	return envio, nil
}

// RegenerarPin is POST /envios/{id}/pin/regenerar (soporte, admin): a new
// PIN, attempts back to 0, unblocked. Allowed from confirmado until the
// shipment is delivered or cancelled. The timeline row is private.
func (s *Service) RegenerarPin(ctx context.Context, actor shipments.Actor, id string) (PinNuevo, error) {
	var pin string
	_, err := s.envios.Operar(ctx, actor, false, id, func(tx *sql.Tx, cur shipments.Envio, now time.Time) ([]shipments.Paso, error) {
		estado := domain.ShipmentStatus(cur.Estado)
		staff := actor.Rol == string(domain.RoleSoporte) || actor.Rol == string(domain.RoleAdmin)
		switch estado {
		case domain.ShipmentConfirmed, domain.ShipmentAssigned, domain.ShipmentAccepted, domain.ShipmentPickedUp, domain.ShipmentInTransit, domain.ShipmentIncident:
		default:
			return nil, shipments.ErrTransicion(estado, estado)
		}
		if !staff {
			return nil, shipments.ErrTransicion(estado, estado)
		}
		nuevo, err := shipments.NuevoPin()
		if err != nil {
			return nil, err
		}
		hash, err := bcrypt.GenerateFromPassword([]byte(nuevo), shipments.PinCosto)
		if err != nil {
			return nil, err
		}
		sets := map[string]any{"pin_hash": string(hash), "pin_intentos": 0, "pin_bloqueado": false}
		if err := shipments.ActualizarEstado(ctx, tx, cur.ID, estado, estado, now, sets); err != nil {
			return nil, err
		}
		pin = nuevo
		return []shipments.Paso{{Desde: estado, Hacia: estado, Tipo: domain.EventoPinRegenerado}}, nil
	})
	if err != nil {
		return PinNuevo{}, err
	}
	return PinNuevo{Pin: pin, PinAviso: shipments.PinAviso}, nil
}

func validarMotivo(motivo string) (string, error) {
	motivo = strings.TrimSpace(motivo)
	if utf8.RuneCountInString(motivo) > 280 {
		return "", shipments.ErrCampo("motivo", "El motivo va hasta 280 caracteres.")
	}
	return motivo, nil
}

// Incidencia moves recogido or en_camino to incidencia (the assigned
// courier, soporte or admin). The price does not change.
func (s *Service) Incidencia(ctx context.Context, actor shipments.Actor, id, motivo string) (shipments.Envio, error) {
	return s.conMotivo(ctx, actor, id, motivo, domain.ShipmentIncident, domain.EventoIncidencia)
}

// ResolverIncidencia moves incidencia back to en_camino with the same
// courier (soporte, admin).
func (s *Service) ResolverIncidencia(ctx context.Context, actor shipments.Actor, id, motivo string) (shipments.Envio, error) {
	return s.conMotivo(ctx, actor, id, motivo, domain.ShipmentInTransit, domain.EventoIncidenciaResuelta)
}

func (s *Service) conMotivo(ctx context.Context, actor shipments.Actor, id, motivo string, hacia domain.ShipmentStatus, tipo string) (shipments.Envio, error) {
	motivo, err := validarMotivo(motivo)
	if err != nil {
		return shipments.Envio{}, err
	}
	return s.envios.Operar(ctx, actor, false, id, func(tx *sql.Tx, cur shipments.Envio, now time.Time) ([]shipments.Paso, error) {
		desde := domain.ShipmentStatus(cur.Estado)
		if (hacia == domain.ShipmentInTransit && desde != domain.ShipmentIncident) ||
			!domain.TransitionAllowed(desde, hacia, shipments.Relacion(actor, cur), cur.FotoRecogidaURL != nil) {
			return nil, shipments.ErrTransicion(desde, hacia)
		}
		if err := shipments.ActualizarEstado(ctx, tx, cur.ID, desde, hacia, now, nil); err != nil {
			return nil, err
		}
		meta := map[string]any{}
		if motivo != "" {
			meta["motivo"] = motivo
		}
		return []shipments.Paso{{Desde: desde, Hacia: hacia, Tipo: tipo, Metadatos: meta}}, nil
	})
}
