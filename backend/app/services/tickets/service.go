package tickets

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// Service runs the ticket use cases against PostgreSQL. It shares the
// connection and the clock of the shipments service.
type Service struct {
	envios *shipments.Service
}

// NewService builds a service over a shipments service. A nil envios uses
// the production one.
func NewService(envios *shipments.Service) *Service {
	if envios == nil {
		envios = shipments.New()
	}
	return &Service{envios: envios}
}

// New is the production service.
func New() *Service { return NewService(nil) }

// MensajeInput is the body of POST /api/v1/tickets/{ticket_id}/mensajes.
type MensajeInput struct {
	Cuerpo string `json:"cuerpo"`
}

const mensajeAbiertoPorSoporte = "Pide ayuda quien participa en el envío. Soporte atiende desde la bandeja."

// PedirAyuda is POST /api/v1/envios/{envio_id}/ayuda. Only a participant of
// the shipment opens a ticket: not support, and never the public link (it has
// no account). A shipment that already has an abierto or en_atencion ticket
// answers that one and creates nothing; creado tells the two cases apart
// (201 and 200). The message of that second request is not stored.
func (s *Service) PedirAyuda(ctx context.Context, actor shipments.Actor, envioID string, in AyudaInput) (Ticket, bool, error) {
	if esMesa(actor) {
		return Ticket{}, false, errProhibido(mensajeAbiertoPorSoporte)
	}
	categoria, cuerpo, verr := validarAyuda(in)
	if verr != nil {
		return Ticket{}, false, verr
	}
	var (
		out    Ticket
		creado bool
	)
	// Operar locks the shipment row: two requests for the same shipment
	// take turns, so the second finds the ticket of the first.
	_, err := s.envios.Operar(ctx, actor, false, envioID, func(tx *sql.Tx, cur shipments.Envio, now time.Time) ([]shipments.Paso, error) {
		args := &sqlArgs{}
		idArg := args.add(cur.ID)
		clause := participa(actor, args)
		var one int
		err := tx.QueryRowContext(ctx, "SELECT 1 FROM envios e WHERE e.id = "+idArg+"::uuid AND "+clause, args.vals...).Scan(&one)
		if errors.Is(err, sql.ErrNoRows) {
			return nil, shipments.ErrNoEncontrado()
		}
		if err != nil {
			return nil, err
		}
		var abierto string
		err = tx.QueryRowContext(ctx, `
			SELECT id::text FROM tickets WHERE envio_id = $1::uuid AND estado IN ('abierto', 'en_atencion')`, cur.ID).Scan(&abierto)
		if err == nil {
			out, err = cargar(ctx, tx, abierto)
			return nil, err
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return nil, err
		}
		id := uuid.NewString()
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO tickets (id, envio_id, abierto_por, asignado_a, asunto, categoria, estado, prioridad, creado_en, actualizado_en)
			VALUES ($1, $2, $3, NULL, $4, $5, 'abierto', 'normal', $6, $6)`,
			id, cur.ID, actor.UsuarioID, "Ayuda con "+cur.Codigo, categoria, now); err != nil {
			return nil, err
		}
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO mensajes_ticket (id, ticket_id, autor_id, cuerpo, creado_en) VALUES ($1, $2, $3, $4, $5)`,
			uuid.NewString(), id, actor.UsuarioID, cuerpo, now); err != nil {
			return nil, err
		}
		if out, err = cargar(ctx, tx, id); err != nil {
			return nil, err
		}
		creado = true
		estado := domain.ShipmentStatus(cur.Estado)
		// The ticket does not move the shipment: same state before and after.
		return []shipments.Paso{{
			Desde: estado, Hacia: estado, Tipo: domain.EventoTicketAbierto,
			Metadatos: map[string]any{"ticket_id": id, "categoria": categoria},
		}}, nil
	})
	if err != nil {
		return Ticket{}, false, err
	}
	if creado {
		publicar(ctx, Cambio{Tipo: EventoCreado, Ticket: out})
	}
	return out, creado, nil
}

// Listar is GET /api/v1/tickets: the tickets of the shipments the actor takes
// part in (soporte and admin: all), newest first.
func (s *Service) Listar(ctx context.Context, actor shipments.Actor, f Filtro) ([]Ticket, int, error) {
	db, err := s.envios.DB(ctx)
	if err != nil {
		return nil, 0, err
	}
	args := &sqlArgs{}
	conds := []string{visibilidad(actor, args)}
	conds = append(conds, f.where(args)...)
	where := " WHERE " + strings.Join(conds, " AND ")
	var total int
	if err := db.QueryRowContext(ctx, "SELECT count(*) FROM tickets t JOIN envios e ON e.id = t.envio_id"+where, args.vals...).Scan(&total); err != nil {
		return nil, 0, err
	}
	limit := args.add(f.PorPagina)
	offset := args.add((f.Pagina - 1) * f.PorPagina)
	rows, err := db.QueryContext(ctx, ticketSelect+where+" ORDER BY "+f.orderBy()+" LIMIT "+limit+" OFFSET "+offset, args.vals...)
	if err != nil {
		return nil, 0, err
	}
	defer func() { _ = rows.Close() }()
	out := []Ticket{}
	for rows.Next() {
		t, err := scanTicket(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, t)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	_ = rows.Close()
	if err := cargarMensajes(ctx, db, out); err != nil {
		return nil, 0, err
	}
	return out, total, nil
}

// Ver is GET /api/v1/tickets/{ticket_id}. A ticket the actor cannot see is 404.
func (s *Service) Ver(ctx context.Context, actor shipments.Actor, id string) (Ticket, error) {
	db, err := s.envios.DB(ctx)
	if err != nil {
		return Ticket{}, err
	}
	if _, err := acceso(ctx, db, actor, id); err != nil {
		return Ticket{}, err
	}
	return cargar(ctx, db, id)
}

// PuedeVer tells whether the actor may follow the channel ticket.{id}: the
// desk always, the participants of the shipment and the opener if the ticket
// exists. An unknown ticket is a plain "no".
func (s *Service) PuedeVer(ctx context.Context, actor shipments.Actor, id string) (bool, error) {
	if esMesa(actor) {
		return true, nil
	}
	db, err := s.envios.DB(ctx)
	if err != nil {
		return false, err
	}
	_, err = acceso(ctx, db, actor, id)
	var se *shipments.Error
	if errors.As(err, &se) && se.Status == 404 {
		return false, nil
	}
	return err == nil, err
}

// Escribir is POST /api/v1/tickets/{ticket_id}/mensajes.
//
//   - Support writing on an abierto ticket takes it to en_atencion.
//   - The opener writing on a resuelto or cerrado one reopens it (abierto).
//     If the shipment already has another abierto or en_atencion ticket the
//     answer is 409 CONFLICTO and nothing is stored.
//   - On a cerrado ticket nobody else writes: 409 TRANSICION_INVALIDA.
func (s *Service) Escribir(ctx context.Context, actor shipments.Actor, ticketID string, in MensajeInput) (Mensaje, error) {
	cuerpo, problema := revisarCuerpo(in.Cuerpo)
	if problema != "" {
		return Mensaje{}, shipments.ErrCampo("cuerpo", problema)
	}
	db, err := s.envios.DB(ctx)
	if err != nil {
		return Mensaje{}, err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return Mensaje{}, err
	}
	defer func() { _ = tx.Rollback() }()
	f, err := acceso(ctx, tx, actor, ticketID)
	if err != nil {
		return Mensaje{}, err
	}
	estado, err := bloquear(ctx, tx, f.EnvioID, ticketID)
	if err != nil {
		return Mensaje{}, err
	}
	nuevo, reabre := EstadoTrasMensaje(estado, esMesa(actor), actor.UsuarioID == f.AbiertoPor)
	switch {
	case reabre:
		other, err := otroAbierto(ctx, tx, f.EnvioID, ticketID)
		if err != nil {
			return Mensaje{}, err
		}
		if other != "" {
			return Mensaje{}, errConflicto(other)
		}
	case estado == EstadoCerrado:
		return Mensaje{}, errTransicion(estado, "", "Este ticket está cerrado. Solo quien lo abrió puede reabrirlo.")
	}
	now := s.envios.Ahora()
	msg := Mensaje{
		ID:       uuid.NewString(),
		Autor:    AutorMensaje{Persona: Persona{ID: actor.UsuarioID, Nombre: actor.Nombre}, Rol: actor.Rol},
		Cuerpo:   cuerpo,
		CreadoEn: tariff.FormatTime(now),
	}
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO mensajes_ticket (id, ticket_id, autor_id, cuerpo, creado_en) VALUES ($1, $2, $3, $4, $5)`,
		msg.ID, ticketID, actor.UsuarioID, cuerpo, now); err != nil {
		return Mensaje{}, err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE tickets SET estado = $2, actualizado_en = $3 WHERE id = $1::uuid`,
		ticketID, nuevo, now); err != nil {
		return Mensaje{}, err
	}
	ticket, err := cargar(ctx, tx, ticketID)
	if err != nil {
		return Mensaje{}, err
	}
	if err := tx.Commit(); err != nil {
		return Mensaje{}, err
	}
	cambios := []Cambio{{Tipo: EventoMensaje, Ticket: ticket, Mensaje: &msg}}
	if nuevo != estado {
		cambios = append(cambios, Cambio{Tipo: EventoEstado, Ticket: ticket})
	}
	publicar(ctx, cambios...)
	return msg, nil
}

// PuedeCambiar says whether the caller may move tickets at all: soporte and
// admin. The controller asks it before it reads the body, so a caller without
// permission gets 403 PROHIBIDO and never a 422 about the fields.
func (s *Service) PuedeCambiar(actor shipments.Actor) error {
	if !esMesa(actor) {
		return errProhibido("Solo soporte y admin mueven un ticket.")
	}
	return nil
}

// Cambiar is PATCH /api/v1/tickets/{ticket_id}, for soporte and admin.
//
//   - estado only moves forward: abierto to en_atencion or resuelto,
//     en_atencion to resuelto, resuelto to cerrado. Anything else is 409
//     TRANSICION_INVALIDA. Reopening is the opener's, by writing.
//   - asignado_a is the caller's own id or null. Assigning someone else is
//     403 PROHIBIDO; releasing a ticket that is another agent's too, unless
//     the caller is admin.
//
// The answer is the updated ticket. A request that changes nothing is 200
// and sends no event.
func (s *Service) Cambiar(ctx context.Context, actor shipments.Actor, ticketID string, in ParcheInput) (Ticket, error) {
	if !esMesa(actor) {
		return Ticket{}, errProhibido("Solo soporte y admin mueven un ticket.")
	}
	var campos []shipments.Campo
	if in.Estado == nil && in.Prioridad == nil && !in.AsignadoEnviado {
		campos = append(campos, shipments.Campo{Campo: "cuerpo", Mensaje: "Manda estado, prioridad o asignado_a."})
	}
	if in.Estado != nil && !estados[*in.Estado] {
		campos = append(campos, shipments.Campo{Campo: "estado", Mensaje: "Elige abierto, en_atencion, resuelto o cerrado."})
	}
	if in.Prioridad != nil && !prioridades[*in.Prioridad] {
		campos = append(campos, shipments.Campo{Campo: "prioridad", Mensaje: "Elige normal o alta."})
	}
	var asignado *string
	if in.AsignadoEnviado && in.AsignadoA != nil {
		parsed, err := uuid.Parse(*in.AsignadoA)
		if err != nil || len(*in.AsignadoA) != 36 {
			campos = append(campos, shipments.Campo{Campo: "asignado_a", Mensaje: "Tiene que ser el id de un usuario o null."})
		} else {
			id := parsed.String()
			asignado = &id
		}
	}
	if len(campos) > 0 {
		return Ticket{}, shipments.ErrCampos(campos)
	}
	db, err := s.envios.DB(ctx)
	if err != nil {
		return Ticket{}, err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return Ticket{}, err
	}
	defer func() { _ = tx.Rollback() }()
	f, err := acceso(ctx, tx, actor, ticketID)
	if err != nil {
		return Ticket{}, err
	}
	if _, err := bloquear(ctx, tx, f.EnvioID, ticketID); err != nil {
		return Ticket{}, err
	}
	cur, err := cargar(ctx, tx, ticketID)
	if err != nil {
		return Ticket{}, err
	}
	nuevo := cur
	if in.Estado != nil && *in.Estado != cur.Estado {
		if !SiguienteValido(cur.Estado, *in.Estado) {
			return Ticket{}, errTransicion(cur.Estado, *in.Estado, "Ese cambio de estado no está permitido.")
		}
		nuevo.Estado = *in.Estado
	}
	if in.Prioridad != nil {
		nuevo.Prioridad = *in.Prioridad
	}
	if in.AsignadoEnviado {
		switch {
		case asignado == nil:
			// Release: your own, an unassigned one (nothing to do) or any if admin.
			mio := cur.AsignadoA != nil && cur.AsignadoA.ID == actor.UsuarioID
			if cur.AsignadoA != nil && !mio && actor.Rol != string(domain.RoleAdmin) {
				return Ticket{}, errProhibido("Ese ticket lo atiende otra persona de soporte.")
			}
			nuevo.AsignadoA = nil
		case *asignado != actor.UsuarioID:
			return Ticket{}, errProhibido("Solo puedes tomar un ticket para ti. No puedes asignarlo a otra persona.")
		default:
			nuevo.AsignadoA = &Persona{ID: actor.UsuarioID, Nombre: actor.Nombre}
		}
	}
	mismoAsignado := (cur.AsignadoA == nil && nuevo.AsignadoA == nil) ||
		(cur.AsignadoA != nil && nuevo.AsignadoA != nil && cur.AsignadoA.ID == nuevo.AsignadoA.ID)
	if nuevo.Estado == cur.Estado && nuevo.Prioridad == cur.Prioridad && mismoAsignado {
		return cur, nil
	}
	var asignadoID any
	if nuevo.AsignadoA != nil {
		asignadoID = nuevo.AsignadoA.ID
	}
	now := s.envios.Ahora()
	if _, err := tx.ExecContext(ctx, `
		UPDATE tickets SET estado = $2, prioridad = $3, asignado_a = $4, actualizado_en = $5 WHERE id = $1::uuid`,
		ticketID, nuevo.Estado, nuevo.Prioridad, asignadoID, now); err != nil {
		return Ticket{}, err
	}
	out, err := cargar(ctx, tx, ticketID)
	if err != nil {
		return Ticket{}, err
	}
	if err := tx.Commit(); err != nil {
		return Ticket{}, err
	}
	publicar(ctx, Cambio{Tipo: EventoEstado, Ticket: out})
	return out, nil
}
