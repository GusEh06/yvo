package shipments

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"math"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/models"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// PinCosto is the bcrypt cost for the delivery PIN (business-rules: costo 10).
const PinCosto = 10

// Service runs every shipment use case against PostgreSQL.
type Service struct {
	db  DBFunc
	now func() time.Time
}

// NewService builds a service. A nil db uses DefaultDB and a nil now uses time.Now.
func NewService(db DBFunc, now func() time.Time) *Service {
	if db == nil {
		db = DefaultDB
	}
	if now == nil {
		now = time.Now
	}
	return &Service{db: db, now: now}
}

// New is the production service.
func New() *Service { return NewService(nil, nil) }

// ActorDe turns the authenticated account into an Actor. Branch membership
// is read from miembros_sucursal.
func (s *Service) ActorDe(ctx context.Context, user models.Usuario) (Actor, error) {
	actor := Actor{UsuarioID: user.ID.String(), Rol: user.Rol, Nombre: user.Nombre}
	if user.NegocioID != nil {
		id := user.NegocioID.String()
		actor.NegocioID = &id
	}
	if user.Rol != string(domain.RoleSucursal) {
		return actor, nil
	}
	db, err := s.db(ctx)
	if err != nil {
		return Actor{}, err
	}
	rows, err := db.QueryContext(ctx, `
		SELECT m.sucursal_id::text FROM miembros_sucursal m
		JOIN sucursales su ON su.id = m.sucursal_id
		WHERE m.usuario_id = $1 AND su.negocio_id = $2
		ORDER BY m.sucursal_id`, actor.UsuarioID, actor.NegocioID)
	if err != nil {
		return Actor{}, err
	}
	defer func() { _ = rows.Close() }()
	actor.SucursalIDs = []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return Actor{}, err
		}
		actor.SucursalIDs = append(actor.SucursalIDs, id)
	}
	return actor, rows.Err()
}

// CrearInput is the body of POST /api/v1/envios. Without cotizacion_id the
// shipment is born borrador and the address, size and insurance fields are
// required.
type CrearInput struct {
	CotizacionID         *string    `json:"cotizacion_id"`
	DestinatarioNombre   string     `json:"destinatario_nombre"`
	DestinatarioTelefono string     `json:"destinatario_telefono"`
	Contenido            string     `json:"contenido"`
	Notas                *string    `json:"notas"`
	Origen               *Direccion `json:"origen"`
	Destino              *Direccion `json:"destino"`
	Tamano               string     `json:"tamano"`
	ValorDeclarado       string     `json:"valor_declarado"`
	QuiereSeguro         bool       `json:"quiere_seguro"`
	SucursalID           *string    `json:"sucursal_id"`
}

// ParcheInput is PATCH /api/v1/envios/{id}. A nil pointer is "not sent".
// NotasEnviada distinguishes "notas": null from a missing key.
type ParcheInput struct {
	DestinatarioNombre   *string
	DestinatarioTelefono *string
	Contenido            *string
	Notas                *string
	NotasEnviada         bool
}

// AsignarInput is POST /api/v1/envios/{id}/asignar.
type AsignarInput struct {
	Modo         string  `json:"modo"`
	RepartidorID *string `json:"repartidor_id"`
}

var telefonoRe = regexp.MustCompile(`^\+?[0-9][0-9 -]{6,19}$`)

var tamanos = map[string]bool{"sobre": true, "pequeno": true, "mediano": true, "grande": true}

func validarDestinatario(nombre, telefono string, campos []Campo) []Campo {
	nombre = strings.TrimSpace(nombre)
	if nombre == "" || utf8.RuneCountInString(nombre) > 120 {
		campos = append(campos, Campo{Campo: "destinatario_nombre", Mensaje: "Escribe el nombre de quien recibe."})
	}
	if !telefonoRe.MatchString(strings.TrimSpace(telefono)) {
		campos = append(campos, Campo{Campo: "destinatario_telefono", Mensaje: "Escribe un teléfono válido de quien recibe."})
	}
	return campos
}

func validarContenido(contenido string, campos []Campo) []Campo {
	n := utf8.RuneCountInString(strings.TrimSpace(contenido))
	if n < 1 || n > 140 {
		campos = append(campos, Campo{Campo: "contenido", Mensaje: "Describe el contenido en 1 a 140 caracteres."})
	}
	return campos
}

func validarNotas(notas *string, campos []Campo) []Campo {
	if notas != nil && utf8.RuneCountInString(*notas) > 500 {
		campos = append(campos, Campo{Campo: "notas", Mensaje: "Las notas van hasta 500 caracteres."})
	}
	return campos
}

func limpiarNotas(notas *string) *string {
	if notas == nil {
		return nil
	}
	value := strings.TrimSpace(*notas)
	if value == "" {
		return nil
	}
	return &value
}

func validarPuerta(nombre string, d *Direccion, campos []Campo) []Campo {
	if d == nil {
		return append(campos, Campo{Campo: nombre, Mensaje: "Falta la dirección."})
	}
	if strings.TrimSpace(d.Direccion) == "" {
		campos = append(campos, Campo{Campo: nombre + ".direccion", Mensaje: "Escribe la dirección."})
	}
	if d.Lat < -90 || d.Lat > 90 || d.Lng < -180 || d.Lng > 180 || (d.Lat == 0 && d.Lng == 0) {
		campos = append(campos, Campo{Campo: nombre + ".lat", Mensaje: "Las coordenadas no son válidas."})
	}
	return campos
}

// Crear is POST /api/v1/envios.
func (s *Service) Crear(ctx context.Context, actor Actor, in CrearInput) (Envio, error) {
	if !actor.canCreate() {
		return Envio{}, errProhibido("Un repartidor no crea envíos.")
	}
	var campos []Campo
	campos = validarDestinatario(in.DestinatarioNombre, in.DestinatarioTelefono, campos)
	campos = validarContenido(in.Contenido, campos)
	campos = validarNotas(in.Notas, campos)
	conCotizacion := in.CotizacionID != nil && strings.TrimSpace(*in.CotizacionID) != ""
	var valor tariff.Decimal
	if !conCotizacion {
		campos = validarPuerta("origen", in.Origen, campos)
		campos = validarPuerta("destino", in.Destino, campos)
		if !tamanos[strings.TrimSpace(in.Tamano)] {
			campos = append(campos, Campo{Campo: "tamano", Mensaje: "Elige sobre, pequeño, mediano o grande."})
		}
		raw := strings.TrimSpace(in.ValorDeclarado)
		if raw == "" {
			raw = "0"
		}
		parsed, err := tariff.Parse(raw)
		switch {
		case err != nil || parsed.Sign() < 0 || parsed.Cmp(tariff.MustParse("1000")) > 0:
			campos = append(campos, Campo{Campo: "valor_declarado", Mensaje: "El valor declarado va de 0.00 a 1000.00."})
		case in.QuiereSeguro && parsed.Sign() == 0:
			campos = append(campos, Campo{Campo: "valor_declarado", Mensaje: "Con seguro, el valor declarado tiene que ser mayor que 0."})
		default:
			valor = parsed.Round(2)
		}
	}
	if len(campos) > 0 {
		return Envio{}, errCampos(campos)
	}

	db, err := s.db(ctx)
	if err != nil {
		return Envio{}, err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return Envio{}, err
	}
	defer func() { _ = tx.Rollback() }()
	now := s.now()

	row := nuevoEnvio{
		ID: uuid.NewString(), UsuarioID: actor.UsuarioID,
		DestinatarioNombre:   strings.TrimSpace(in.DestinatarioNombre),
		DestinatarioTelefono: strings.TrimSpace(in.DestinatarioTelefono),
		Contenido:            strings.TrimSpace(in.Contenido),
		Notas:                limpiarNotas(in.Notas),
	}
	if conCotizacion {
		quote, err := usarCotizacion(ctx, tx, actor, strings.TrimSpace(*in.CotizacionID), now)
		if err != nil {
			return Envio{}, err
		}
		negocio, sucursal, err := resolverSucursal(ctx, tx, actor, quote.SucursalID, false)
		if err != nil {
			return Envio{}, err
		}
		row.Estado = domain.ShipmentQuoted
		row.CotizacionID, row.TarifaID = &quote.ID, &quote.TarifaID
		row.NegocioID, row.SucursalID = negocio, sucursal
		row.Origen, row.Destino = quote.Origen, quote.Destino
		row.Tamano, row.Valor, row.Seguro = quote.Tamano, quote.Valor, quote.Seguro
		row.Monto = &quote.Monto
	} else {
		negocio, sucursal, err := resolverSucursal(ctx, tx, actor, in.SucursalID, true)
		if err != nil {
			return Envio{}, err
		}
		origen, err := conCelda(*in.Origen)
		if err != nil {
			return Envio{}, errCampo("origen.lat", "Las coordenadas no son válidas.")
		}
		destino, err := conCelda(*in.Destino)
		if err != nil {
			return Envio{}, errCampo("destino.lat", "Las coordenadas no son válidas.")
		}
		row.Estado = domain.ShipmentDraft
		row.NegocioID, row.SucursalID = negocio, sucursal
		row.Origen, row.Destino = origen, destino
		row.Tamano, row.Valor, row.Seguro = strings.TrimSpace(in.Tamano), valor.StringN(2), in.QuiereSeguro
	}
	if err := insertarEnvio(ctx, tx, row, now); err != nil {
		return Envio{}, err
	}
	var cambios []Cambio
	if row.Estado == domain.ShipmentQuoted {
		cambio, err := registrar(ctx, tx, row.ID, "", domain.ShipmentQuoted, domain.EventoCotizado, actor, nil, now)
		if err != nil {
			return Envio{}, err
		}
		cambios = append(cambios, cambio)
	}
	envio, err := loadEnvio(ctx, tx, row.ID)
	if err != nil {
		return Envio{}, err
	}
	if err := tx.Commit(); err != nil {
		return Envio{}, err
	}
	publicar(ctx, cambios)
	return envio, nil
}

// Listar is GET /api/v1/envios. todos skips the visibility filter for
// GET /api/v1/admin/envios.
func (s *Service) Listar(ctx context.Context, actor Actor, f Filtro, todos bool) ([]Envio, int, error) {
	if !todos && actor.Rol == string(domain.RoleSucursal) && f.SucursalID != nil && !actor.hasSucursal(*f.SucursalID) {
		return nil, 0, errProhibido("Esa sucursal no es tuya.")
	}
	db, err := s.db(ctx)
	if err != nil {
		return nil, 0, err
	}
	args := &sqlArgs{}
	conds := []string{}
	if !todos {
		conds = append(conds, visibilidad(actor, args))
	}
	conds = append(conds, f.where(args)...)
	where := ""
	if len(conds) > 0 {
		where = " WHERE " + strings.Join(conds, " AND ")
	}
	var total int
	if err := db.QueryRowContext(ctx, "SELECT count(*) FROM envios e"+where, args.vals...).Scan(&total); err != nil {
		return nil, 0, err
	}
	limit := args.add(f.PorPagina)
	offset := args.add((f.Pagina - 1) * f.PorPagina)
	rows, err := db.QueryContext(ctx, envioSelect+where+" ORDER BY "+f.orderBy()+" LIMIT "+limit+" OFFSET "+offset, args.vals...)
	if err != nil {
		return nil, 0, err
	}
	defer func() { _ = rows.Close() }()
	out := []Envio{}
	for rows.Next() {
		e, err := scanEnvio(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, e)
	}
	return out, total, rows.Err()
}

// Ver is GET /api/v1/envios/{id}. A shipment the actor cannot see is 404.
func (s *Service) Ver(ctx context.Context, actor Actor, id string) (Envio, error) {
	db, err := s.db(ctx)
	if err != nil {
		return Envio{}, err
	}
	if err := visible(ctx, db, actor, id); err != nil {
		return Envio{}, err
	}
	return loadEnvio(ctx, db, id)
}

// LineaDeTiempo is GET /api/v1/envios/{id}/linea-de-tiempo, oldest first,
// including the non-public events.
func (s *Service) LineaDeTiempo(ctx context.Context, actor Actor, id string) ([]Evento, error) {
	db, err := s.db(ctx)
	if err != nil {
		return nil, err
	}
	if err := visible(ctx, db, actor, id); err != nil {
		return nil, err
	}
	return listarEventos(ctx, db, id)
}

// Parchar is PATCH /api/v1/envios/{id}. Recipient fields change only before
// confirmar; contenido and notas until recogido.
func (s *Service) Parchar(ctx context.Context, actor Actor, id string, in ParcheInput) (Envio, error) {
	var campos []Campo
	if in.DestinatarioNombre == nil && in.DestinatarioTelefono == nil && in.Contenido == nil && !in.NotasEnviada {
		return Envio{}, errCampo("cuerpo", "Manda al menos un campo para cambiar.")
	}
	if in.DestinatarioNombre != nil || in.DestinatarioTelefono != nil {
		nombre, telefono := "x", "+50760000000"
		if in.DestinatarioNombre != nil {
			nombre = *in.DestinatarioNombre
		}
		if in.DestinatarioTelefono != nil {
			telefono = *in.DestinatarioTelefono
		}
		campos = validarDestinatario(nombre, telefono, campos)
	}
	if in.Contenido != nil {
		campos = validarContenido(*in.Contenido, campos)
	}
	campos = validarNotas(in.Notas, campos)
	if len(campos) > 0 {
		return Envio{}, errCampos(campos)
	}
	return s.mover(ctx, actor, id, func(tx *sql.Tx, cur Envio, now time.Time) ([]paso, error) {
		if !Relacion(actor, cur).Creator {
			return nil, errProhibido("Solo quien creó el envío lo puede editar.")
		}
		estado := domain.ShipmentStatus(cur.Estado)
		antesDeConfirmar := estado == domain.ShipmentDraft || estado == domain.ShipmentQuoted
		antesDeRecoger := antesDeConfirmar || estado == domain.ShipmentConfirmed || estado == domain.ShipmentAssigned || estado == domain.ShipmentAccepted
		destinatario := in.DestinatarioNombre != nil || in.DestinatarioTelefono != nil
		if !antesDeRecoger || (destinatario && !antesDeConfirmar) {
			return nil, ErrTransicion(estado, estado)
		}
		sets := map[string]any{}
		if in.DestinatarioNombre != nil {
			sets["destinatario_nombre"] = strings.TrimSpace(*in.DestinatarioNombre)
		}
		if in.DestinatarioTelefono != nil {
			sets["destinatario_telefono"] = strings.TrimSpace(*in.DestinatarioTelefono)
		}
		if in.Contenido != nil {
			sets["contenido"] = strings.TrimSpace(*in.Contenido)
		}
		if in.NotasEnviada {
			sets["notas"] = limpiarNotas(in.Notas)
		}
		if err := actualizarEstado(ctx, tx, cur.ID, estado, estado, now, sets); err != nil {
			return nil, err
		}
		return []paso{{desde: estado, hacia: estado}}, nil
	})
}

// Cotizar is POST /api/v1/envios/{id}/cotizar: borrador or cotizado to
// cotizado with the quote's fixed price.
func (s *Service) Cotizar(ctx context.Context, actor Actor, id, cotizacionID string) (Envio, error) {
	if strings.TrimSpace(cotizacionID) == "" {
		return Envio{}, errCampo("cotizacion_id", "Elige una cotización.")
	}
	return s.mover(ctx, actor, id, func(tx *sql.Tx, cur Envio, now time.Time) ([]paso, error) {
		desde := domain.ShipmentStatus(cur.Estado)
		if !domain.TransitionAllowed(desde, domain.ShipmentQuoted, Relacion(actor, cur), cur.FotoRecogidaURL != nil) {
			return nil, ErrTransicion(desde, domain.ShipmentQuoted)
		}
		quote, err := usarCotizacion(ctx, tx, actor, strings.TrimSpace(cotizacionID), now)
		if err != nil {
			return nil, err
		}
		if desde == domain.ShipmentDraft {
			var origen, destino Direccion
			if err := json.Unmarshal([]byte(quote.Origen), &origen); err != nil {
				return nil, err
			}
			if err := json.Unmarshal([]byte(quote.Destino), &destino); err != nil {
				return nil, err
			}
			if !mismaPuerta(origen, cur.Origen) || !mismaPuerta(destino, cur.Destino) {
				return nil, errDesactualizada("La cotización no corresponde a esas puertas.")
			}
		}
		sets := map[string]any{
			"cotizacion_id": quote.ID, "tarifa_id": quote.TarifaID,
			"origen": jsonValue(quote.Origen), "destino": jsonValue(quote.Destino),
			"tamano": quote.Tamano, "valor_declarado": quote.Valor,
			"quiere_seguro": quote.Seguro, "monto_total": quote.Monto,
		}
		if err := actualizarEstado(ctx, tx, cur.ID, desde, domain.ShipmentQuoted, now, sets); err != nil {
			return nil, err
		}
		return []paso{{desde: desde, hacia: domain.ShipmentQuoted, tipo: domain.EventoCotizado}}, nil
	})
}

// Confirmar is POST /api/v1/envios/{id}/confirmar. It settles the payment
// (mock or monthly invoice), creates the tracking token and the PIN, and
// returns the PIN once.
func (s *Service) Confirmar(ctx context.Context, actor Actor, id string) (Confirmacion, error) {
	var pin string
	envio, err := s.mover(ctx, actor, id, func(tx *sql.Tx, cur Envio, now time.Time) ([]paso, error) {
		desde := domain.ShipmentStatus(cur.Estado)
		if !domain.TransitionAllowed(desde, domain.ShipmentConfirmed, Relacion(actor, cur), cur.FotoRecogidaURL != nil) {
			return nil, ErrTransicion(desde, domain.ShipmentConfirmed)
		}
		if cur.CotizacionID == nil || cur.MontoTotal == nil {
			return nil, ErrTransicion(desde, domain.ShipmentConfirmed)
		}
		var vence time.Time
		if err := tx.QueryRowContext(ctx, `SELECT vence_en FROM cotizaciones WHERE id = $1`, *cur.CotizacionID).Scan(&vence); err != nil {
			return nil, err
		}
		if !now.Before(vence) {
			return nil, errVencida()
		}
		if err := asegurarPago(ctx, tx, cur, now); err != nil {
			return nil, err
		}
		nuevo, err := NuevoPin()
		if err != nil {
			return nil, err
		}
		hash, err := bcrypt.GenerateFromPassword([]byte(nuevo), PinCosto)
		if err != nil {
			return nil, err
		}
		token, err := NuevoTokenRastreo()
		if err != nil {
			return nil, err
		}
		sets := map[string]any{"token_rastreo": token, "pin_hash": string(hash), "pin_intentos": 0, "pin_bloqueado": false}
		if err := actualizarEstado(ctx, tx, cur.ID, desde, domain.ShipmentConfirmed, now, sets); err != nil {
			return nil, err
		}
		pin = nuevo
		return []paso{{desde: desde, hacia: domain.ShipmentConfirmed, tipo: domain.EventoConfirmado}}, nil
	})
	if err != nil {
		return Confirmacion{}, err
	}
	return Confirmacion{Envio: envio, Pin: pin, PinAviso: PinAviso}, nil
}

// Cancelar is POST /api/v1/envios/{id}/cancelar with the role matrix of
// business-rules. A forbidden jump for the role is 409 TRANSICION_INVALIDA.
func (s *Service) Cancelar(ctx context.Context, actor Actor, id, motivo string) (Envio, error) {
	motivo = strings.TrimSpace(motivo)
	if utf8.RuneCountInString(motivo) > 280 {
		return Envio{}, errCampo("motivo", "El motivo va hasta 280 caracteres.")
	}
	return s.mover(ctx, actor, id, func(tx *sql.Tx, cur Envio, now time.Time) ([]paso, error) {
		desde := domain.ShipmentStatus(cur.Estado)
		if !domain.TransitionAllowed(desde, domain.ShipmentCancelled, Relacion(actor, cur), cur.FotoRecogidaURL != nil) {
			return nil, ErrTransicion(desde, domain.ShipmentCancelled)
		}
		sets := map[string]any{}
		if motivo != "" {
			sets["motivo_cancelacion"] = motivo
		}
		if err := actualizarEstado(ctx, tx, cur.ID, desde, domain.ShipmentCancelled, now, sets); err != nil {
			return nil, err
		}
		if _, err := tx.ExecContext(ctx, `
			UPDATE asignaciones SET estado = 'cancelada', responde_en = $2, motivo = 'envio_cancelado'
			WHERE envio_id = $1 AND estado = 'ofrecida'`, cur.ID, now); err != nil {
			return nil, err
		}
		if cur.RepartidorID != nil {
			if err := liberarRepartidor(ctx, tx, *cur.RepartidorID, cur.ID); err != nil {
				return nil, err
			}
		}
		return []paso{{desde: desde, hacia: domain.ShipmentCancelled, tipo: domain.EventoCancelado}}, nil
	})
}

// Asignar is POST /api/v1/envios/{id}/asignar. Only the manual mode is
// implemented: the automatic policy is issue #10.
func (s *Service) Asignar(ctx context.Context, actor Actor, id string, in AsignarInput) (Envio, error) {
	switch strings.TrimSpace(in.Modo) {
	case "manual":
	case "automatico":
		return Envio{}, errCampo("modo", "La asignación automática todavía no está disponible. Elige un repartidor con modo manual.")
	default:
		return Envio{}, errCampo("modo", "El modo es manual o automatico.")
	}
	if in.RepartidorID == nil {
		return Envio{}, errCampo("repartidor_id", "Elige un repartidor.")
	}
	repartidorID := strings.TrimSpace(*in.RepartidorID)
	if _, err := uuid.Parse(repartidorID); err != nil {
		return Envio{}, errCampo("repartidor_id", "No encontramos ese repartidor.")
	}
	return s.mover(ctx, actor, id, func(tx *sql.Tx, cur Envio, now time.Time) ([]paso, error) {
		desde := domain.ShipmentStatus(cur.Estado)
		if !domain.TransitionAllowed(desde, domain.ShipmentAssigned, Relacion(actor, cur), cur.FotoRecogidaURL != nil) {
			return nil, ErrTransicion(desde, domain.ShipmentAssigned)
		}
		var rol, estado, operativo string
		err := tx.QueryRowContext(ctx, `
			SELECT u.rol, u.estado, r.estado_operativo
			FROM usuarios u JOIN repartidores r ON r.usuario_id = u.id
			WHERE u.id = $1 FOR UPDATE OF r`, repartidorID).Scan(&rol, &estado, &operativo)
		if errors.Is(err, sql.ErrNoRows) || (err == nil && rol != string(domain.RoleRepartidor)) {
			return nil, errCampo("repartidor_id", "No encontramos ese repartidor.")
		}
		if err != nil {
			return nil, err
		}
		if estado != domain.EstadoActivo || operativo != domain.EstadoOperativoDisponible {
			return nil, errCampo("repartidor_id", "Ese repartidor no está disponible.")
		}
		if err := actualizarEstado(ctx, tx, cur.ID, desde, domain.ShipmentAssigned, now, nil); err != nil {
			return nil, err
		}
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO asignaciones (id, envio_id, repartidor_id, modo, estado, ofrecida_en, expira_en)
			VALUES ($1, $2, $3, 'manual', 'ofrecida', $4, $5)`,
			uuid.NewString(), cur.ID, repartidorID, now, now.Add(ofertaDuracion())); err != nil {
			return nil, err
		}
		return []paso{{desde: desde, hacia: domain.ShipmentAssigned, tipo: domain.EventoAsignado, metadatos: map[string]any{"modo": "manual"}}}, nil
	})
}

// Transicionar is the hook for #11: a locked, conditional state change with
// the role table of business-rules, extra columns written in the same
// transaction, a timeline event of type tipo and the Listener fan-out.
func (s *Service) Transicionar(ctx context.Context, actor Actor, system bool, id string, hacia domain.ShipmentStatus, tipo string, extra func(tx *sql.Tx, cur Envio, now time.Time) (map[string]any, error)) (Envio, error) {
	return s.mover(ctx, actor, id, func(tx *sql.Tx, cur Envio, now time.Time) ([]paso, error) {
		desde := domain.ShipmentStatus(cur.Estado)
		who := Relacion(actor, cur)
		who.System = system
		if !domain.TransitionAllowed(desde, hacia, who, cur.FotoRecogidaURL != nil) {
			return nil, ErrTransicion(desde, hacia)
		}
		var sets map[string]any
		if extra != nil {
			var err error
			if sets, err = extra(tx, cur, now); err != nil {
				return nil, err
			}
		}
		if err := actualizarEstado(ctx, tx, cur.ID, desde, hacia, now, sets); err != nil {
			return nil, err
		}
		return []paso{{desde: desde, hacia: hacia, tipo: tipo}}, nil
	})
}

// paso is one change to log after the row was updated.
type paso struct {
	desde, hacia domain.ShipmentStatus
	tipo         string // empty: no timeline row (PATCH)
	metadatos    map[string]any
}

// mover runs fn on a visible shipment locked with SELECT ... FOR UPDATE,
// writes the timeline, commits and then notifies the listeners.
func (s *Service) mover(ctx context.Context, actor Actor, id string, fn func(tx *sql.Tx, cur Envio, now time.Time) ([]paso, error)) (Envio, error) {
	db, err := s.db(ctx)
	if err != nil {
		return Envio{}, err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return Envio{}, err
	}
	defer func() { _ = tx.Rollback() }()
	if err := visible(ctx, tx, actor, id); err != nil {
		return Envio{}, err
	}
	if _, err := tx.ExecContext(ctx, `SELECT 1 FROM envios WHERE id = $1 FOR UPDATE`, id); err != nil {
		return Envio{}, err
	}
	cur, err := loadEnvio(ctx, tx, id)
	if err != nil {
		return Envio{}, err
	}
	now := s.now()
	pasos, err := fn(tx, cur, now)
	if err != nil {
		return Envio{}, err
	}
	var cambios []Cambio
	for _, p := range pasos {
		if p.tipo == "" {
			envio, err := loadEnvio(ctx, tx, id)
			if err != nil {
				return Envio{}, err
			}
			cambios = append(cambios, Cambio{Desde: p.desde, Hacia: p.hacia, Envio: envio, ActorID: actor.UsuarioID, ActorRol: actor.Rol})
			continue
		}
		cambio, err := registrar(ctx, tx, id, p.desde, p.hacia, p.tipo, actor, p.metadatos, now)
		if err != nil {
			return Envio{}, err
		}
		cambios = append(cambios, cambio)
	}
	envio, err := loadEnvio(ctx, tx, id)
	if err != nil {
		return Envio{}, err
	}
	if err := tx.Commit(); err != nil {
		return Envio{}, err
	}
	publicar(ctx, cambios)
	return envio, nil
}

// registrar writes the timeline row with the phrase shown at that moment.
func registrar(ctx context.Context, tx *sql.Tx, id string, desde, hacia domain.ShipmentStatus, tipo string, actor Actor, metadatos map[string]any, now time.Time) (Cambio, error) {
	envio, err := loadEnvio(ctx, tx, id)
	if err != nil {
		return Cambio{}, err
	}
	publico := tipo != domain.EventoPinRegenerado
	evento, err := insertarEvento(ctx, tx, id, tipo, actor, envio.EstadoTexto, publico, metadatos, now)
	if err != nil {
		return Cambio{}, err
	}
	return Cambio{Desde: desde, Hacia: hacia, Envio: envio, Evento: evento, ActorID: actor.UsuarioID, ActorRol: actor.Rol}, nil
}

// visible answers 404 for a bad id and for a shipment the actor cannot see.
func visible(ctx context.Context, q querier, actor Actor, id string) error {
	if _, err := uuid.Parse(id); err != nil {
		return errNoEncontrado()
	}
	args := &sqlArgs{}
	idArg := args.add(id)
	clause := visibilidad(actor, args)
	var one int
	err := q.QueryRowContext(ctx, "SELECT 1 FROM envios e WHERE e.id = "+idArg+" AND "+clause, args.vals...).Scan(&one)
	if errors.Is(err, sql.ErrNoRows) {
		return errNoEncontrado()
	}
	return err
}

type cotizacionUsada struct {
	ID, TarifaID    string
	SucursalID      *string
	Origen, Destino string
	Tamano, Valor   string
	Seguro          bool
	Monto           string
}

// usarCotizacion marks the caller's quote usada with a conditional UPDATE,
// so two requests cannot freeze the same quote twice.
func usarCotizacion(ctx context.Context, tx *sql.Tx, actor Actor, id string, now time.Time) (cotizacionUsada, error) {
	if _, err := uuid.Parse(id); err != nil {
		return cotizacionUsada{}, errCampo("cotizacion_id", "No encontramos esa cotización.")
	}
	var (
		q        cotizacionUsada
		sucursal sql.NullString
	)
	err := tx.QueryRowContext(ctx, `
		UPDATE cotizaciones SET estado = 'usada'
		WHERE id = $1 AND usuario_id = $2 AND estado = 'vigente' AND vence_en > $3
		RETURNING id::text, tarifa_id::text, sucursal_id::text, origen::text, destino::text,
			tamano, valor_declarado::text, quiere_seguro, monto_total::text`,
		id, actor.UsuarioID, now).Scan(&q.ID, &q.TarifaID, &sucursal, &q.Origen, &q.Destino, &q.Tamano, &q.Valor, &q.Seguro, &q.Monto)
	if err == nil {
		q.SucursalID = nullable(sucursal)
		q.Valor = scale2(q.Valor)
		q.Monto = scale2(q.Monto)
		return q, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return cotizacionUsada{}, err
	}
	var (
		owner, estado string
		vence         time.Time
	)
	err = tx.QueryRowContext(ctx, `SELECT usuario_id::text, estado, vence_en FROM cotizaciones WHERE id = $1`, id).Scan(&owner, &estado, &vence)
	if errors.Is(err, sql.ErrNoRows) {
		return cotizacionUsada{}, errCampo("cotizacion_id", "No encontramos esa cotización.")
	}
	if err != nil {
		return cotizacionUsada{}, err
	}
	switch {
	case owner != actor.UsuarioID:
		return cotizacionUsada{}, errDesactualizada("Esa cotización es de otra cuenta.")
	case estado == "usada":
		return cotizacionUsada{}, errDesactualizada("Esa cotización ya se usó en otro envío.")
	default:
		return cotizacionUsada{}, errVencida()
	}
}

// resolverSucursal applies "La sucursal solo crea envíos con un sucursal_id
// que sea suyo. El dueño puede elegir cualquiera de las suyas. La persona no
// manda sucursal." The owner falls back to the principal branch.
func resolverSucursal(ctx context.Context, tx *sql.Tx, actor Actor, requested *string, strictPersona bool) (*string, *string, error) {
	pedido := ""
	if requested != nil {
		pedido = strings.TrimSpace(*requested)
	}
	switch domain.Role(actor.Rol) {
	case domain.RoleNegocio:
		if actor.NegocioID == nil {
			return nil, nil, errProhibido("Tu cuenta no tiene negocio.")
		}
		if pedido == "" {
			var principal string
			err := tx.QueryRowContext(ctx, `SELECT id::text FROM sucursales WHERE negocio_id = $1 AND es_principal`, *actor.NegocioID).Scan(&principal)
			if errors.Is(err, sql.ErrNoRows) {
				return actor.NegocioID, nil, nil
			}
			if err != nil {
				return nil, nil, err
			}
			return actor.NegocioID, &principal, nil
		}
		if _, err := uuid.Parse(pedido); err != nil {
			return nil, nil, errCampo("sucursal_id", "La sucursal no es válida.")
		}
		var negocio string
		err := tx.QueryRowContext(ctx, `SELECT negocio_id::text FROM sucursales WHERE id = $1 AND activa`, pedido).Scan(&negocio)
		if errors.Is(err, sql.ErrNoRows) || (err == nil && negocio != *actor.NegocioID) {
			return nil, nil, errProhibido("Esa sucursal no es tuya.")
		}
		if err != nil {
			return nil, nil, err
		}
		return actor.NegocioID, &pedido, nil
	case domain.RoleSucursal:
		if pedido == "" {
			return nil, nil, errCampo("sucursal_id", "Elige la sucursal.")
		}
		if !actor.hasSucursal(pedido) {
			return nil, nil, errProhibido("Esa sucursal no es tuya.")
		}
		return actor.NegocioID, &pedido, nil
	case domain.RolePersona:
		if pedido != "" && strictPersona {
			return nil, nil, errCampo("sucursal_id", "Una persona no manda sucursal.")
		}
	}
	return nil, nil, nil
}

// asegurarPago settles the payment before confirmar. Monthly businesses do
// not pay now (no_aplica). With PAYMENTS_PROVIDER=mock the payment is pagado.
func asegurarPago(ctx context.Context, tx *sql.Tx, cur Envio, now time.Time) error {
	estadoPago := "pagado"
	if cur.NegocioID != nil {
		var modo string
		if err := tx.QueryRowContext(ctx, `SELECT modo_facturacion FROM negocios WHERE id = $1`, *cur.NegocioID).Scan(&modo); err != nil {
			return err
		}
		if modo == "mensual" {
			estadoPago = "no_aplica"
		}
	}
	proveedor := proveedorPagos()
	if estadoPago == "pagado" {
		var actual string
		err := tx.QueryRowContext(ctx, `SELECT estado FROM pagos WHERE envio_id = $1`, cur.ID).Scan(&actual)
		if err == nil && actual == "pagado" {
			return nil
		}
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		if proveedor != "mock" {
			// The PaymentIntent and the 402 PAGO_REQUERIDO body are issue #20.
			return errProveedor("Los pagos con Stripe todavía no están conectados.")
		}
	}
	modo := "mock"
	if proveedor == "stripe" {
		modo = "stripe"
	}
	_, err := tx.ExecContext(ctx, `
		INSERT INTO pagos (id, envio_id, usuario_id, proveedor, modo, monto, moneda, estado, creado_en, actualizado_en)
		VALUES ($1, $2, $3, 'stripe', $4, $5, 'PAB', $6, $7, $7)
		ON CONFLICT (envio_id) DO UPDATE SET
			estado = EXCLUDED.estado, modo = EXCLUDED.modo, monto = EXCLUDED.monto, actualizado_en = EXCLUDED.actualizado_en
		WHERE pagos.estado <> 'pagado'`,
		uuid.NewString(), cur.ID, cur.UsuarioID, modo, *cur.MontoTotal, estadoPago, now)
	return err
}

type nuevoEnvio struct {
	ID                   string
	Estado               domain.ShipmentStatus
	CotizacionID         *string
	TarifaID             *string
	UsuarioID            string
	NegocioID            *string
	SucursalID           *string
	Origen, Destino      string
	DestinatarioNombre   string
	DestinatarioTelefono string
	Contenido            string
	Notas                *string
	Tamano, Valor        string
	Seguro               bool
	Monto                *string
}

// insertarEnvio retries on the rare codigo collision.
func insertarEnvio(ctx context.Context, tx *sql.Tx, row nuevoEnvio, now time.Time) error {
	for intento := 0; intento < 10; intento++ {
		codigo, err := NuevoCodigo()
		if err != nil {
			return err
		}
		res, err := tx.ExecContext(ctx, `
			INSERT INTO envios (
				id, codigo, cotizacion_id, tarifa_id, usuario_id, negocio_id, sucursal_id, estado,
				origen, destino, destinatario_nombre, destinatario_telefono, contenido, notas,
				tamano, valor_declarado, quiere_seguro, monto_total, moneda, creado_en, actualizado_en
			) VALUES (
				$1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12, $13, $14,
				$15, $16, $17, $18, 'PAB', $19, $19
			) ON CONFLICT (codigo) DO NOTHING`,
			row.ID, codigo, row.CotizacionID, row.TarifaID, row.UsuarioID, row.NegocioID, row.SucursalID, string(row.Estado),
			row.Origen, row.Destino, row.DestinatarioNombre, row.DestinatarioTelefono, row.Contenido, row.Notas,
			row.Tamano, row.Valor, row.Seguro, row.Monto, now)
		if err != nil {
			return err
		}
		if n, err := res.RowsAffected(); err != nil || n == 1 {
			return err
		}
	}
	return errors.New("shipments: no free codigo after 10 tries")
}

// conCelda recomputes h3 on the server and returns the jsonb text.
func conCelda(d Direccion) (string, error) {
	cell, err := domain.CeldaH3(d.Lat, d.Lng)
	if err != nil {
		return "", err
	}
	d.Direccion = strings.TrimSpace(d.Direccion)
	d.H3 = cell
	raw, err := json.Marshal(d)
	return string(raw), err
}

func mismaPuerta(a, b Direccion) bool {
	return math.Round(a.Lat*1e6) == math.Round(b.Lat*1e6) && math.Round(a.Lng*1e6) == math.Round(b.Lng*1e6)
}
