package negocios

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"time"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

// panama has no daylight saving time, so a fixed offset is the same zone.
var panama = time.FixedZone("America/Panama", -5*60*60)

// Negocio is the object inside datos of GET /negocios/mio.
type Negocio struct {
	ID                string  `json:"id"`
	NombreComercial   string  `json:"nombre_comercial"`
	RUC               *string `json:"ruc"`
	ModoFacturacion   string  `json:"modo_facturacion"`
	CorreoFacturacion string  `json:"correo_facturacion"`
	DuenoID           string  `json:"dueno_id"`
}

// FilaSucursal is one branch of the monthly summary.
type FilaSucursal struct {
	SucursalID string `json:"sucursal_id"`
	Nombre     string `json:"nombre"`
	Monto      string `json:"monto"`
	Envios     int    `json:"envios"`
}

// Resumen is the object inside datos of GET /negocios/mio/resumen.
type Resumen struct {
	Mes            string         `json:"mes"`
	Moneda         string         `json:"moneda"`
	MontoTotal     string         `json:"monto_total"`
	EnviosContados int            `json:"envios_contados"`
	PorSucursal    []FilaSucursal `json:"por_sucursal"`
}

// Service reads the business panel from PostgreSQL.
type Service struct {
	db  shipments.DBFunc
	now func() time.Time
}

// New wires the Goravel PostgreSQL connection and the clock.
func New() *Service {
	return &Service{db: shipments.DefaultDB, now: time.Now}
}

// Mio returns the caller's own business. Only an account with a negocio_id has one.
func (s *Service) Mio(ctx context.Context, actor shipments.Actor) (Negocio, error) {
	if actor.NegocioID == nil {
		return Negocio{}, noEncontrado()
	}
	db, err := s.db(ctx)
	if err != nil {
		return Negocio{}, err
	}
	var out Negocio
	err = db.QueryRowContext(ctx, `
		SELECT id::text, nombre_comercial, ruc, modo_facturacion, correo_facturacion::text, dueno_id::text
		FROM negocios WHERE id = $1`, *actor.NegocioID).
		Scan(&out.ID, &out.NombreComercial, &out.RUC, &out.ModoFacturacion, &out.CorreoFacturacion, &out.DuenoID)
	if errors.Is(err, sql.ErrNoRows) {
		return Negocio{}, noEncontrado()
	}
	return out, err
}

// Resumen is the monthly spend (business-rules.md): the sum of monto_total of
// the shipments with confirmado_en inside the month, in Panamá time, and a
// state other than cancelado. A quoted shipment has no confirmado_en, so it
// does not count. mes is AAAA-MM; empty means the current month in Panamá.
// The owner sees the whole business; a sucursal user only
// the branches they belong to, and the total is the sum of those rows.
// Soporte and admin have no negocio_id, so they get 404 NO_ENCONTRADO: they
// do not see the whole business.
func (s *Service) Resumen(ctx context.Context, actor shipments.Actor, mes string) (Resumen, error) {
	inicio, fin, etiqueta, err := RangoDelMes(mes, s.now())
	if err != nil {
		return Resumen{}, err
	}
	if actor.NegocioID == nil {
		return Resumen{}, noEncontrado()
	}
	db, err := s.db(ctx)
	if err != nil {
		return Resumen{}, err
	}
	soloSucursales := actor.Rol == string(domain.RoleSucursal)
	sucursalIDs := actor.SucursalIDs
	if sucursalIDs == nil {
		sucursalIDs = []string{}
	}

	out := Resumen{Mes: etiqueta, Moneda: "PAB", PorSucursal: []FilaSucursal{}}
	rows, err := db.QueryContext(ctx, `
		SELECT su.id::text, su.nombre, coalesce(sum(e.monto_total), 0)::numeric(12,2)::text, count(e.id)
		FROM sucursales su
		LEFT JOIN envios e ON e.sucursal_id = su.id AND e.negocio_id = su.negocio_id
			AND e.estado <> 'cancelado' AND e.confirmado_en >= $2 AND e.confirmado_en < $3
		WHERE su.negocio_id = $1 AND (NOT $4::boolean OR su.id::text = ANY($5::text[]))
		GROUP BY su.id, su.nombre, su.es_principal, su.creado_en
		ORDER BY su.es_principal DESC, su.creado_en, su.nombre, su.id`,
		*actor.NegocioID, inicio, fin, soloSucursales, sucursalIDs)
	if err != nil {
		return Resumen{}, err
	}
	defer func() { _ = rows.Close() }()
	for rows.Next() {
		var fila FilaSucursal
		if err := rows.Scan(&fila.SucursalID, &fila.Nombre, &fila.Monto, &fila.Envios); err != nil {
			return Resumen{}, err
		}
		out.PorSucursal = append(out.PorSucursal, fila)
	}
	if err := rows.Err(); err != nil {
		return Resumen{}, err
	}

	// The total of the business counts every shipment of the negocio, even one
	// created without a branch. A branch user gets the total of their rows.
	err = db.QueryRowContext(ctx, `
		SELECT coalesce(sum(monto_total), 0)::numeric(12,2)::text, count(*)
		FROM envios
		WHERE negocio_id = $1 AND estado <> 'cancelado' AND confirmado_en >= $2 AND confirmado_en < $3
			AND (NOT $4::boolean OR sucursal_id::text = ANY($5::text[]))`,
		*actor.NegocioID, inicio, fin, soloSucursales, sucursalIDs).
		Scan(&out.MontoTotal, &out.EnviosContados)
	return out, err
}

// RangoDelMes returns the half-open interval [inicio, fin) of a month in
// Panamá time and its AAAA-MM label. An empty mes is the month of now.
func RangoDelMes(mes string, now time.Time) (inicio, fin time.Time, etiqueta string, err error) {
	if mes == "" {
		local := now.In(panama)
		inicio = time.Date(local.Year(), local.Month(), 1, 0, 0, 0, 0, panama)
	} else {
		parsed, parseErr := time.ParseInLocation("2006-01", mes, panama)
		if parseErr != nil || len(mes) != len("2006-01") {
			return time.Time{}, time.Time{}, "", campo("mes", "El mes tiene que ser AAAA-MM, por ejemplo 2026-12.")
		}
		inicio = parsed
	}
	return inicio, inicio.AddDate(0, 1, 0), inicio.Format("2006-01"), nil
}

func noEncontrado() *shipments.Error {
	return &shipments.Error{Status: http.StatusNotFound, Code: "NO_ENCONTRADO", Message: "No encontramos ese negocio."}
}

func campo(name, message string) *shipments.Error {
	return &shipments.Error{
		Status: http.StatusUnprocessableEntity, Code: "VALIDACION", Message: "Revisa los campos marcados.",
		Details: map[string]any{"campos": []shipments.Campo{{Campo: name, Mensaje: message}}},
	}
}
