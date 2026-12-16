package shipments

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"os"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// DBFunc resolves the connection for one call.
type DBFunc func(ctx context.Context) (*sql.DB, error)

// DefaultDB is the Goravel PostgreSQL connection.
func DefaultDB(ctx context.Context) (*sql.DB, error) {
	orm := facades.Orm()
	if orm == nil {
		return nil, errors.New("database is not available")
	}
	query := orm.WithContext(ctx).Query()
	if query == nil {
		return nil, errors.New("database query is not available")
	}
	return query.DB()
}

type querier interface {
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

type scanner interface {
	Scan(dest ...any) error
}

// envioSelect loads an Envio. The open offer gives the courier name while
// the shipment is asignado. It cannot carry FOR UPDATE (outer joins).
const envioSelect = `
SELECT e.id::text, e.codigo, e.token_rastreo, e.cotizacion_id::text, t.version, e.estado,
	e.usuario_id::text, e.negocio_id::text, e.sucursal_id::text, e.repartidor_id::text,
	ru.nombre, rp.vehiculo, oferta.repartidor_id::text, oferta.nombre,
	e.origen, e.destino, e.destinatario_nombre, e.destinatario_telefono, e.contenido, e.notas,
	e.tamano, e.valor_declarado::text, e.quiere_seguro, e.monto_total::text, e.moneda,
	e.pin_bloqueado, e.pin_intentos, e.foto_recogida_url, e.foto_entrega_url,
	e.confirmado_en, e.creado_en, e.actualizado_en,
	ub.lat::float8, ub.lng::float8, ub.rumbo::float8, ub.velocidad_kmh::float8, ub.precision_m::float8, ub.registrado_en,
	ub.distancia_restante_m, ub.eta_segundos
FROM envios e
LEFT JOIN tarifas t ON t.id = e.tarifa_id
LEFT JOIN usuarios ru ON ru.id = e.repartidor_id
LEFT JOIN repartidores rp ON rp.usuario_id = e.repartidor_id
LEFT JOIN LATERAL (
	SELECT a.repartidor_id, u.nombre
	FROM asignaciones a JOIN usuarios u ON u.id = a.repartidor_id
	WHERE a.envio_id = e.id AND a.estado = 'ofrecida'
	ORDER BY a.ofrecida_en DESC LIMIT 1
) oferta ON TRUE
LEFT JOIN LATERAL (
	SELECT u.lat, u.lng, u.rumbo, u.velocidad_kmh, u.precision_m, u.registrado_en, u.distancia_restante_m, u.eta_segundos
	FROM ubicaciones u WHERE u.envio_id = e.id
	ORDER BY u.registrado_en DESC, u.id ASC LIMIT 1
) ub ON TRUE`

func scanEnvio(row scanner) (Envio, error) {
	var (
		e                                    Envio
		token, cotizacion, negocio, sucursal sql.NullString
		repartidor, repNombre, vehiculo      sql.NullString
		ofertaID, ofertaNombre, notas, monto sql.NullString
		fotoRecogida, fotoEntrega            sql.NullString
		version                              sql.NullInt64
		origen, destino                      []byte
		valor, moneda                        string
		confirmado                           sql.NullTime
		creado, actualizado                  time.Time
		ubLat, ubLng                         sql.NullFloat64
		ubRumbo, ubVelocidad, ubPrecision    sql.NullFloat64
		ubRegistrado                         sql.NullTime
		ubRestante, ubEta                    sql.NullInt64
	)
	err := row.Scan(
		&e.ID, &e.Codigo, &token, &cotizacion, &version, &e.Estado,
		&e.UsuarioID, &negocio, &sucursal, &repartidor,
		&repNombre, &vehiculo, &ofertaID, &ofertaNombre,
		&origen, &destino, &e.DestinatarioNombre, &e.DestinatarioTelefono, &e.Contenido, &notas,
		&e.Tamano, &valor, &e.QuiereSeguro, &monto, &moneda,
		&e.PinBloqueado, &e.PinIntentos, &fotoRecogida, &fotoEntrega,
		&confirmado, &creado, &actualizado,
		&ubLat, &ubLng, &ubRumbo, &ubVelocidad, &ubPrecision, &ubRegistrado,
		&ubRestante, &ubEta,
	)
	if err != nil {
		return Envio{}, err
	}
	if err := json.Unmarshal(origen, &e.Origen); err != nil {
		return Envio{}, err
	}
	if err := json.Unmarshal(destino, &e.Destino); err != nil {
		return Envio{}, err
	}
	e.TokenRastreo = nullable(token)
	e.CotizacionID = nullable(cotizacion)
	e.NegocioID = nullable(negocio)
	e.SucursalID = nullable(sucursal)
	e.RepartidorID = nullable(repartidor)
	e.OfertaRepartidorID = nullable(ofertaID)
	e.Notas = nullable(notas)
	e.FotoRecogidaURL = nullable(fotoRecogida)
	e.FotoEntregaURL = nullable(fotoEntrega)
	if version.Valid {
		v := int(version.Int64)
		e.TarifaVersion = &v
	}
	e.ValorDeclarado = scale2(valor)
	if monto.Valid {
		m := scale2(monto.String)
		e.MontoTotal = &m
	}
	e.Moneda = strings.TrimSpace(moneda)
	if confirmado.Valid {
		c := tariff.FormatTime(confirmado.Time)
		e.ConfirmadoEn = &c
	}
	e.CreadoEn = tariff.FormatTime(creado)
	e.ActualizadoEn = tariff.FormatTime(actualizado)
	if e.RepartidorID != nil {
		e.Repartidor = &Repartidor{ID: *e.RepartidorID, Nombre: PrimerNombre(repNombre.String), Vehiculo: vehiculo.String}
		if e.Repartidor.Vehiculo == "" {
			e.Repartidor.Vehiculo = "moto"
		}
	}
	if e.TokenRastreo != nil {
		link := urlPublica() + "/r/" + *e.TokenRastreo
		e.Enlace = &link
	}
	nombre := ""
	if e.Repartidor != nil {
		nombre = e.Repartidor.Nombre
	} else if ofertaNombre.Valid {
		nombre = PrimerNombre(ofertaNombre.String)
	}
	barrio := ""
	if e.Destino.Barrio != nil {
		barrio = *e.Destino.Barrio
	}
	cerca := false
	if ubLat.Valid && ubLng.Valid && ubRegistrado.Valid {
		e.UbicacionActual = &Ubicacion{
			Lat: ubLat.Float64, Lng: ubLng.Float64,
			Rumbo: nullFloat(ubRumbo), Heading: nullFloat(ubRumbo), VelocidadKmh: nullFloat(ubVelocidad), PrecisionM: nullFloat(ubPrecision),
			DistanciaRestanteM: nullInt(ubRestante), EtaSegundos: nullInt(ubEta),
			RegistradoEn: tariff.FormatTime(ubRegistrado.Time),
		}
		km := domain.DistanciaKm(ubLat.Float64, ubLng.Float64, e.Destino.Lat, e.Destino.Lng)
		cerca = domain.MetrosRedondeados(km) <= domain.MetrosRedondeados(kmCerca())
	}
	e.FaseMapa, e.EstadoTexto = FaseYTexto(domain.ShipmentStatus(e.Estado), e.MontoTotal, nombre, barrio, cerca)
	return e, nil
}

func loadEnvio(ctx context.Context, q querier, id string) (Envio, error) {
	return scanEnvio(q.QueryRowContext(ctx, envioSelect+` WHERE e.id = $1`, id))
}

// tiempoDeEstado is the column stamped when a shipment enters a state.
var tiempoDeEstado = map[domain.ShipmentStatus]string{
	domain.ShipmentConfirmed: "confirmado_en",
	domain.ShipmentAssigned:  "asignado_en",
	domain.ShipmentAccepted:  "aceptado_en",
	domain.ShipmentPickedUp:  "recogido_en",
	domain.ShipmentInTransit: "en_camino_en",
	domain.ShipmentDelivered: "entregado_en",
	domain.ShipmentCancelled: "cancelado_en",
}

// actualizarEstado is the conditional UPDATE ... WHERE estado = desde. It
// fails with TRANSICION_INVALIDA when another request moved the row first.
// sets holds extra columns; the keys are trusted column names.
func actualizarEstado(ctx context.Context, q querier, id string, desde, hacia domain.ShipmentStatus, now time.Time, sets map[string]any) error {
	args := &sqlArgs{}
	parts := []string{"estado = " + args.add(string(hacia)), "actualizado_en = " + args.add(now)}
	if col, ok := tiempoDeEstado[hacia]; ok && desde != hacia {
		// The first time wins: a rejected or expired offer must not move
		// confirmado_en, the date the monthly spend uses.
		parts = append(parts, col+" = COALESCE("+col+", "+args.add(now)+")")
	}
	keys := make([]string, 0, len(sets))
	for k := range sets {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		value := sets[k]
		if raw, ok := value.(jsonValue); ok {
			parts = append(parts, k+" = "+args.add(string(raw))+"::jsonb")
			continue
		}
		parts = append(parts, k+" = "+args.add(value))
	}
	query := "UPDATE envios SET " + strings.Join(parts, ", ") + " WHERE id = " + args.add(id) + " AND estado = " + args.add(string(desde))
	res, err := q.ExecContext(ctx, query, args.vals...)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n != 1 {
		return ErrTransicion(desde, hacia)
	}
	return nil
}

// jsonValue marks a sets value that goes into a jsonb column.
type jsonValue string

func insertarEvento(ctx context.Context, q querier, envioID, tipo string, actor Actor, mensaje string, publico bool, metadatos map[string]any, now time.Time) (Evento, error) {
	if metadatos == nil {
		metadatos = map[string]any{}
	}
	raw, err := json.Marshal(metadatos)
	if err != nil {
		return Evento{}, err
	}
	var actorID, actorRol any
	if actor.UsuarioID != "" {
		actorID = actor.UsuarioID
	}
	rol := actor.Rol
	if rol == "" {
		rol = "sistema"
	}
	actorRol = rol
	var id int64
	err = q.QueryRowContext(ctx, `
		INSERT INTO eventos_envio (envio_id, tipo, actor_id, actor_rol, mensaje, publico, metadatos, ocurrido_en)
		VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8) RETURNING id`,
		envioID, tipo, actorID, actorRol, mensaje, publico, string(raw), now).Scan(&id)
	if err != nil {
		return Evento{}, err
	}
	return Evento{
		ID: strconv.FormatInt(id, 10), Tipo: tipo, Mensaje: mensaje, Publico: publico,
		ActorRol: &rol, OcurridoEn: tariff.FormatTime(now), Metadatos: metadatos,
	}, nil
}

func listarEventos(ctx context.Context, q querier, envioID string) ([]Evento, error) {
	rows, err := q.QueryContext(ctx, `
		SELECT id, tipo, mensaje, publico, actor_rol, metadatos, ocurrido_en
		FROM eventos_envio WHERE envio_id = $1 ORDER BY ocurrido_en ASC, id ASC`, envioID)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	out := []Evento{}
	for rows.Next() {
		var (
			ev       Evento
			id       int64
			rol      sql.NullString
			raw      []byte
			ocurrido time.Time
		)
		if err := rows.Scan(&id, &ev.Tipo, &ev.Mensaje, &ev.Publico, &rol, &raw, &ocurrido); err != nil {
			return nil, err
		}
		ev.ID = strconv.FormatInt(id, 10)
		ev.ActorRol = nullable(rol)
		ev.OcurridoEn = tariff.FormatTime(ocurrido)
		ev.Metadatos = map[string]any{}
		if len(raw) > 0 {
			if err := json.Unmarshal(raw, &ev.Metadatos); err != nil {
				return nil, err
			}
		}
		out = append(out, ev)
	}
	return out, rows.Err()
}

// liberarRepartidor puts a courier back to disponible when no other active
// shipment keeps them ocupado.
func liberarRepartidor(ctx context.Context, q querier, repartidorID, envioID string) error {
	_, err := q.ExecContext(ctx, `
		UPDATE repartidores SET estado_operativo = 'disponible'
		WHERE usuario_id = $1 AND estado_operativo = 'ocupado'
		AND NOT EXISTS (
			SELECT 1 FROM envios
			WHERE repartidor_id = $1 AND id <> $2
			AND estado IN ('aceptado', 'recogido', 'en_camino', 'incidencia')
		)`, repartidorID, envioID)
	return err
}

func nullInt(v sql.NullInt64) *int {
	if !v.Valid {
		return nil
	}
	n := int(v.Int64)
	return &n
}

func nullFloat(v sql.NullFloat64) *float64 {
	if !v.Valid {
		return nil
	}
	f := v.Float64
	return &f
}

// kmCerca is KM_CERCA (0.400 by default): at that distance or less from the
// destination door an en_camino shipment shows the "cerca" phase.
func kmCerca() float64 {
	raw := strings.TrimSpace(os.Getenv("KM_CERCA"))
	v, err := strconv.ParseFloat(raw, 64)
	if err != nil || v < 0 {
		return 0.4
	}
	return v
}

func nullable(v sql.NullString) *string {
	if !v.Valid {
		return nil
	}
	s := v.String
	return &s
}

func scale2(raw string) string {
	d, err := tariff.Parse(raw)
	if err != nil {
		return raw
	}
	return d.StringN(2)
}

func urlPublica() string {
	value := strings.TrimRight(strings.TrimSpace(os.Getenv("URL_PUBLICA")), "/")
	if value == "" {
		return "http://localhost:5173"
	}
	return value
}

func ofertaDuracion() time.Duration {
	raw := strings.TrimSpace(os.Getenv("OFERTA_SEGUNDOS"))
	n, err := strconv.Atoi(raw)
	if err != nil || n <= 0 {
		return 180 * time.Second
	}
	return time.Duration(n) * time.Second
}

func proveedorPagos() string {
	value := strings.ToLower(strings.TrimSpace(os.Getenv("PAYMENTS_PROVIDER")))
	if value == "" {
		return "mock"
	}
	return value
}
