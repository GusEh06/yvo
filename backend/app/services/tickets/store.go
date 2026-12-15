package tickets

import (
	"context"
	"database/sql"
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

type querier interface {
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

type scanner interface {
	Scan(dest ...any) error
}

// sqlArgs numbers positional parameters while a query is built.
type sqlArgs struct {
	vals []any
}

func (s *sqlArgs) add(v any) string {
	s.vals = append(s.vals, v)
	return "$" + strconv.Itoa(len(s.vals))
}

func esMesa(a shipments.Actor) bool {
	return a.Rol == string(domain.RoleSoporte) || a.Rol == string(domain.RoleAdmin)
}

// participa is the SQL form of "participates in the shipment" over alias e:
// the creator, the business, the branch and the courier assigned. A courier
// that only holds an offer does not take part yet. Soporte and admin are not
// participants but they see every ticket, so they get TRUE here.
func participa(a shipments.Actor, args *sqlArgs) string {
	if esMesa(a) {
		return "TRUE"
	}
	if a.UsuarioID == "" {
		return "FALSE"
	}
	me := args.add(a.UsuarioID)
	switch domain.Role(a.Rol) {
	case domain.RoleNegocio:
		if a.NegocioID != nil {
			return "(e.usuario_id = " + me + " OR e.negocio_id = " + args.add(*a.NegocioID) + ")"
		}
	case domain.RoleSucursal:
		ids := a.SucursalIDs
		if ids == nil {
			ids = []string{}
		}
		return "(e.usuario_id = " + me + " OR e.sucursal_id::text = ANY(" + args.add(ids) + "::text[]))"
	case domain.RoleRepartidor:
		return "e.repartidor_id = " + me
	}
	return "e.usuario_id = " + me
}

// visibilidad is who sees a ticket over aliases t and e: the participants of
// the shipment, the opener (even after losing the shipment) and the desk.
func visibilidad(a shipments.Actor, args *sqlArgs) string {
	if esMesa(a) {
		return "TRUE"
	}
	if a.UsuarioID == "" {
		return "FALSE"
	}
	return "(" + participa(a, args) + " OR t.abierto_por = " + args.add(a.UsuarioID) + ")"
}

// fila is what a write needs to know before it locks.
type fila struct {
	EnvioID    string
	Estado     string
	AbiertoPor string
}

// acceso answers 404 for a bad id, a missing ticket and one the actor cannot see.
func acceso(ctx context.Context, q querier, actor shipments.Actor, ticketID string) (fila, error) {
	if _, err := uuid.Parse(ticketID); err != nil || len(ticketID) != 36 {
		return fila{}, errNoEncontrado()
	}
	args := &sqlArgs{}
	idArg := args.add(ticketID)
	clause := visibilidad(actor, args)
	var f fila
	err := q.QueryRowContext(ctx, `
		SELECT t.envio_id::text, t.estado, t.abierto_por::text
		FROM tickets t JOIN envios e ON e.id = t.envio_id
		WHERE t.id = `+idArg+`::uuid AND `+clause, args.vals...).Scan(&f.EnvioID, &f.Estado, &f.AbiertoPor)
	if errors.Is(err, sql.ErrNoRows) {
		return fila{}, errNoEncontrado()
	}
	return f, err
}

const ticketSelect = `
SELECT t.id::text, t.envio_id::text, e.codigo, t.asunto, t.categoria, t.estado, t.prioridad,
	t.abierto_por::text, ou.nombre, t.asignado_a::text, au.nombre, t.creado_en, t.actualizado_en
FROM tickets t
JOIN envios e ON e.id = t.envio_id
JOIN usuarios ou ON ou.id = t.abierto_por
LEFT JOIN usuarios au ON au.id = t.asignado_a`

func scanTicket(row scanner) (Ticket, error) {
	var (
		t                   Ticket
		asignadoID, asigNom sql.NullString
		creado, actualizado time.Time
	)
	err := row.Scan(&t.ID, &t.EnvioID, &t.CodigoEnvio, &t.Asunto, &t.Categoria, &t.Estado, &t.Prioridad,
		&t.AbiertoPor.ID, &t.AbiertoPor.Nombre, &asignadoID, &asigNom, &creado, &actualizado)
	if err != nil {
		return Ticket{}, err
	}
	if asignadoID.Valid {
		t.AsignadoA = &Persona{ID: asignadoID.String, Nombre: asigNom.String}
	}
	t.CreadoEn = tariff.FormatTime(creado)
	t.ActualizadoEn = tariff.FormatTime(actualizado)
	t.Mensajes = []Mensaje{}
	return t, nil
}

// cargarMensajes fills the messages of the tickets, oldest first.
func cargarMensajes(ctx context.Context, q querier, items []Ticket) error {
	if len(items) == 0 {
		return nil
	}
	ids := make([]string, len(items))
	pos := make(map[string]int, len(items))
	for i, t := range items {
		ids[i] = t.ID
		pos[t.ID] = i
	}
	rows, err := q.QueryContext(ctx, `
		SELECT m.id::text, m.ticket_id::text, m.autor_id::text, u.nombre, u.rol, m.cuerpo, m.creado_en
		FROM mensajes_ticket m JOIN usuarios u ON u.id = m.autor_id
		WHERE m.ticket_id = ANY(SELECT unnest($1::text[])::uuid)
		ORDER BY m.creado_en, m.id`, ids)
	if err != nil {
		return err
	}
	defer func() { _ = rows.Close() }()
	for rows.Next() {
		var (
			m      Mensaje
			ticket string
			creado time.Time
		)
		if err := rows.Scan(&m.ID, &ticket, &m.Autor.ID, &m.Autor.Nombre, &m.Autor.Rol, &m.Cuerpo, &creado); err != nil {
			return err
		}
		m.CreadoEn = tariff.FormatTime(creado)
		i := pos[ticket]
		items[i].Mensajes = append(items[i].Mensajes, m)
	}
	return rows.Err()
}

// cargar reads one ticket with its messages.
func cargar(ctx context.Context, q querier, id string) (Ticket, error) {
	t, err := scanTicket(q.QueryRowContext(ctx, ticketSelect+" WHERE t.id = $1::uuid", id))
	if errors.Is(err, sql.ErrNoRows) {
		return Ticket{}, errNoEncontrado()
	}
	if err != nil {
		return Ticket{}, err
	}
	items := []Ticket{t}
	if err := cargarMensajes(ctx, q, items); err != nil {
		return Ticket{}, err
	}
	return items[0], nil
}

// bloquear takes the row locks of a write: the shipment first (the order
// shipments.Operar uses, so the two never wait on each other) and then the
// ticket. It returns the state under the lock.
func bloquear(ctx context.Context, tx *sql.Tx, envioID, ticketID string) (string, error) {
	var one int
	if err := tx.QueryRowContext(ctx, `SELECT 1 FROM envios WHERE id = $1::uuid FOR UPDATE`, envioID).Scan(&one); err != nil {
		return "", err
	}
	var estado string
	err := tx.QueryRowContext(ctx, `SELECT estado FROM tickets WHERE id = $1::uuid FOR UPDATE`, ticketID).Scan(&estado)
	if errors.Is(err, sql.ErrNoRows) {
		return "", errNoEncontrado()
	}
	return estado, err
}

// otroAbierto returns the id of another open ticket of the shipment, or "".
func otroAbierto(ctx context.Context, q querier, envioID, ticketID string) (string, error) {
	var id string
	err := q.QueryRowContext(ctx, `
		SELECT id::text FROM tickets
		WHERE envio_id = $1::uuid AND id <> $2::uuid AND estado IN ('abierto', 'en_atencion')
		LIMIT 1`, envioID, ticketID).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return id, err
}

// Filtro is the query of GET /api/v1/tickets.
type Filtro struct {
	Estados   []string
	EnvioID   *string
	Pagina    int
	PorPagina int
	Orden     string
	Dir       string
}

var ordenes = map[string]string{
	"creado_en":      "t.creado_en",
	"actualizado_en": "t.actualizado_en",
	"estado":         "t.estado",
	"prioridad":      "t.prioridad",
}

// ParseFiltro reads the list query. get returns "" for a missing key.
func ParseFiltro(get func(string) string) (Filtro, error) {
	f := Filtro{Pagina: 1, PorPagina: 20, Orden: "creado_en", Dir: "desc"}
	var campos []shipments.Campo
	if raw := strings.TrimSpace(get("pagina")); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 {
			campos = append(campos, shipments.Campo{Campo: "pagina", Mensaje: "La página empieza en 1."})
		} else {
			f.Pagina = n
		}
	}
	if raw := strings.TrimSpace(get("por_pagina")); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 || n > 100 {
			campos = append(campos, shipments.Campo{Campo: "por_pagina", Mensaje: "por_pagina va de 1 a 100."})
		} else {
			f.PorPagina = n
		}
	}
	if raw := strings.TrimSpace(get("orden")); raw != "" {
		if _, ok := ordenes[raw]; !ok {
			campos = append(campos, shipments.Campo{Campo: "orden", Mensaje: "Ese orden no existe."})
		} else {
			f.Orden = raw
		}
	}
	if raw := strings.ToLower(strings.TrimSpace(get("dir"))); raw != "" {
		if raw != "asc" && raw != "desc" {
			campos = append(campos, shipments.Campo{Campo: "dir", Mensaje: "dir es asc o desc."})
		} else {
			f.Dir = raw
		}
	}
	if raw := strings.TrimSpace(get("estado")); raw != "" {
		for _, part := range strings.Split(raw, ",") {
			estado := strings.TrimSpace(part)
			if !estados[estado] {
				campos = append(campos, shipments.Campo{Campo: "estado", Mensaje: "Ese estado no existe."})
				break
			}
			f.Estados = append(f.Estados, estado)
		}
	}
	if raw := strings.TrimSpace(get("envio_id")); raw != "" {
		parsed, err := uuid.Parse(raw)
		if err != nil || len(raw) != 36 {
			campos = append(campos, shipments.Campo{Campo: "envio_id", Mensaje: "Tiene que ser un id de envío."})
		} else {
			id := parsed.String()
			f.EnvioID = &id
		}
	}
	if len(campos) > 0 {
		return Filtro{}, shipments.ErrCampos(campos)
	}
	return f, nil
}

func (f Filtro) where(args *sqlArgs) []string {
	var conds []string
	if len(f.Estados) > 0 {
		conds = append(conds, "t.estado = ANY("+args.add(f.Estados)+"::text[])")
	}
	if f.EnvioID != nil {
		conds = append(conds, "t.envio_id = "+args.add(*f.EnvioID)+"::uuid")
	}
	return conds
}

func (f Filtro) orderBy() string {
	dir := "DESC"
	if f.Dir == "asc" {
		dir = "ASC"
	}
	return ordenes[f.Orden] + " " + dir + ", t.id " + dir
}
