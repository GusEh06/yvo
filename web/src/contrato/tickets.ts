import { ApiError } from '@/api/errors'
import { obtenerEnvio } from '@/contrato/envios'
import type {
  CambiarTicket,
  FiltroTickets,
  MensajeTicket,
  PedirAyuda,
  AutorTicket,
  PersonaTicket,
  RolAutor,
  Ticket,
} from '@/contrato/tipos'
import { usuarioActual } from '@/session/sesion'
import {
  categoriaValida,
  MENSAJE_YA_HAY_ABIERTO,
  otroAbiertoDelEnvio,
  estaAbierto,
  estadoTrasMensaje,
  etiquetaEstado,
  siguientesEstados,
  validarMensaje,
} from '@/tickets/reglas'

/**
 * Mock de tickets. Sigue specs/business-rules.md y specs/api.md:
 * un solo ticket abierto por envío, soporte mueve el estado y quien lo abrió puede reabrirlo.
 */

export type Actor = PersonaTicket & { rol: RolAutor }

export const ANA: Actor = { id: 'a1000002-0000-4000-8000-000000000002', nombre: 'Ana', rol: 'negocio' }
export const CARLA: Actor = { id: 'a1000005-0000-4000-8000-000000000005', nombre: 'Carla', rol: 'soporte' }
export const ADMIN: Actor = { id: 'a1000006-0000-4000-8000-000000000006', nombre: 'Admin', rol: 'admin' }

const PERSONAL: Record<string, PersonaTicket> = {
  [CARLA.id]: { id: CARLA.id, nombre: CARLA.nombre },
  [ADMIN.id]: { id: ADMIN.id, nombre: ADMIN.nombre },
}

const CLAVE = 'yvo.contrato.tickets.v3'

type Base = { tickets: Ticket[] }

let base: Base | null = null

/** Quien está en la sesión. Sin sesión, Ana, la de la demo. */
export function actorDeMock(): Actor {
  const yo = usuarioActual()
  return yo ? { id: yo.id, nombre: yo.nombre, rol: yo.rol } : ANA
}

function esEquipo(actor: Actor) {
  return actor.rol === 'soporte' || actor.rol === 'admin'
}

function ahoraIso() {
  return new Date().toISOString()
}

function haceMinutos(minutos: number) {
  return new Date(Date.now() - minutos * 60_000).toISOString()
}

function id(prefijo: string) {
  return prefijo + '_' + Math.random().toString(36).slice(2, 10)
}

function persona(actor: Actor): PersonaTicket {
  return { id: actor.id, nombre: actor.nombre }
}

/** El autor de un mensaje lleva su rol, como en specs/api.md; abierto_por y asignado_a no. */
function autorDe(actor: Actor): AutorTicket {
  return { id: actor.id, nombre: actor.nombre, rol: actor.rol }
}

function mensaje(quien: Actor, cuerpo: string, minutos: number): MensajeTicket {
  return { id: id('msg'), autor: autorDe(quien), cuerpo, creado_en: haceMinutos(minutos) }
}

function sembrar(): Base {
  const donde: Ticket = {
    id: 'tk_demo_donde',
    envio_id: 'env_demo_4k7m',
    codigo_envio: 'YVO-4K7M',
    asunto: 'Ayuda con YVO-4K7M',
    categoria: 'donde_esta',
    estado: 'abierto',
    prioridad: 'normal',
    abierto_por: persona(ANA),
    asignado_a: null,
    mensajes: [mensaje(ANA, 'Lleva un rato sin moverse en el mapa.', 14)],
    creado_en: haceMinutos(14),
    actualizado_en: haceMinutos(14),
  }
  const espera: Ticket = {
    id: 'tk_demo_espera',
    envio_id: 'env_demo_espera',
    codigo_envio: 'YVO-2219',
    asunto: 'Ayuda con YVO-2219',
    categoria: 'otro',
    estado: 'en_atencion',
    prioridad: 'alta',
    abierto_por: persona(ANA),
    asignado_a: persona(CARLA),
    mensajes: [
      mensaje(ANA, 'Lo confirmé hace rato y todavía no tiene repartidor.', 52),
      mensaje(CARLA, 'Hola, Ana. Ya lo estoy viendo: estamos buscando quién lo recoja cerca de Casco Antiguo.', 44),
    ],
    creado_en: haceMinutos(52),
    actualizado_en: haceMinutos(44),
  }
  const pago: Ticket = {
    id: 'tk_demo_pago',
    envio_id: 'env_YVO-8D4C',
    codigo_envio: 'YVO-8D4C',
    asunto: 'Ayuda con YVO-8D4C',
    categoria: 'pago',
    estado: 'resuelto',
    prioridad: 'normal',
    abierto_por: persona(ANA),
    asignado_a: persona(CARLA),
    mensajes: [
      mensaje(ANA, 'Me llegó un aviso de cobro doble.', 60 * 24 * 3),
      mensaje(CARLA, 'Lo revisamos: fue una retención temporal del banco y ya se liberó. No se cobró dos veces.', 60 * 24 * 3 - 30),
    ],
    creado_en: haceMinutos(60 * 24 * 3),
    actualizado_en: haceMinutos(60 * 24 * 3 - 30),
  }
  return { tickets: [donde, espera, pago] }
}

function cargar(): Base {
  try {
    localStorage.removeItem('yvo.contrato.tickets.v1')
    localStorage.removeItem('yvo.contrato.tickets.v2')
  } catch {
    /* sin almacenamiento */
  }
  try {
    if (typeof localStorage === 'undefined') return sembrar()
    const crudo = localStorage.getItem(CLAVE)
    if (!crudo) return sembrar()
    const parsed = JSON.parse(crudo) as Base
    if (!Array.isArray(parsed.tickets)) return sembrar()
    return parsed
  } catch {
    return sembrar()
  }
}

function guardar() {
  if (!base || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(CLAVE, JSON.stringify(base))
  } catch {
    /* seguimos en memoria */
  }
}

function db() {
  if (!base) {
    base = cargar()
    guardar()
  }
  return base
}

export function resetTicketsForTests() {
  base = null
}

function copia(ticket: Ticket): Ticket {
  return structuredClone(ticket)
}

/**
 * Quién participa en un envío del mock. Los envíos de la demo son de Ana, así que ella participa en todos.
 * Otra persona solo si ya abrió un ticket de ese envío. El API real lo decide por el creador, el negocio,
 * la sucursal y el repartidor asignado. Soporte y admin no preguntan.
 */
function participa(actor: Actor, envioId: string) {
  if (esEquipo(actor) || actor.rol === 'sucursal') return true
  return actor.id === ANA.id || db().tickets.some((item) => item.envio_id === envioId && item.abierto_por.id === actor.id)
}

/** Una persona ve los tickets de los envíos en los que participa, aunque los haya abierto otra. Lo que no ve, no existe. */
function visible(actor: Actor, ticket: Ticket) {
  return participa(actor, ticket.envio_id)
}

function buscar(actor: Actor, ticketId: string) {
  const ticket = db().tickets.find((item) => item.id === ticketId)
  if (!ticket || !visible(actor, ticket)) throw new ApiError('Ese ticket no está.')
  return ticket
}

export function listarTickets(actor: Actor, filtro: FiltroTickets = {}): Ticket[] {
  return db()
    .tickets.filter((item) => visible(actor, item))
    .filter((item) => !filtro.estado || item.estado === filtro.estado)
    .sort((a, b) => b.actualizado_en.localeCompare(a.actualizado_en))
    .map(copia)
}

export function obtenerTicket(actor: Actor, ticketId: string): Ticket {
  return copia(buscar(actor, ticketId))
}

/**
 * Si el envío ya tiene un ticket abierto o en atención, devuelve ese y no crea otro (200 en el API real, 201 si es nuevo).
 * Quien no participa en el envío recibe NO_ENCONTRADO, como si el envío no existiera.
 */
export function pedirAyuda(actor: Actor, envioId: string, ayuda: PedirAyuda): Ticket {
  if (esEquipo(actor)) {
    throw new ApiError('PROHIBIDO: pide ayuda quien participa en el envío, no soporte.')
  }
  if (!categoriaValida(ayuda.categoria)) throw new ApiError('Elige qué pasa.')
  const texto = validarMensaje(ayuda.mensaje)
  if (!texto.ok) throw new ApiError(texto.error)
  const envio = obtenerEnvio(envioId)
  if (!participa(actor, envio.id)) throw new ApiError('NO_ENCONTRADO: Ese envío no está.')
  const existente = db().tickets.find((item) => item.envio_id === envio.id && estaAbierto(item.estado))
  if (existente) return copia(existente)
  const momento = ahoraIso()
  const ticket: Ticket = {
    id: id('tk'),
    envio_id: envio.id,
    codigo_envio: envio.codigo,
    asunto: 'Ayuda con ' + envio.codigo,
    categoria: ayuda.categoria,
    estado: 'abierto',
    prioridad: 'normal',
    abierto_por: persona(actor),
    asignado_a: null,
    mensajes: [{ id: id('msg'), autor: autorDe(actor), cuerpo: texto.valor, creado_en: momento }],
    creado_en: momento,
    actualizado_en: momento,
  }
  db().tickets.unshift(ticket)
  guardar()
  return copia(ticket)
}

export function escribirEnTicket(actor: Actor, ticketId: string, cuerpo: string): Ticket {
  const ticket = buscar(actor, ticketId)
  const texto = validarMensaje(cuerpo)
  if (!texto.ok) throw new ApiError(texto.error)
  const esSoporte = esEquipo(actor)
  const reabre = !esSoporte && ticket.abierto_por.id === actor.id && (ticket.estado === 'resuelto' || ticket.estado === 'cerrado')
  if (reabre && otroAbiertoDelEnvio(db().tickets, ticket)) {
    throw new ApiError('CONFLICTO: ' + MENSAJE_YA_HAY_ABIERTO)
  }
  if (esSoporte && ticket.estado === 'cerrado') {
    throw new ApiError('TRANSICION_INVALIDA: este ticket está cerrado.')
  }
  const momento = ahoraIso()
  ticket.mensajes.push({ id: id('msg'), autor: autorDe(actor), cuerpo: texto.valor, creado_en: momento })
  ticket.estado = estadoTrasMensaje({
    estado: ticket.estado,
    esSoporte,
    esQuienAbrio: ticket.abierto_por.id === actor.id,
  })
  ticket.actualizado_en = momento
  guardar()
  return copia(ticket)
}

export function cambiarTicket(actor: Actor, ticketId: string, cambio: CambiarTicket): Ticket {
  if (!esEquipo(actor)) {
    throw new ApiError('PROHIBIDO: solo soporte y admin mueven un ticket.')
  }
  const ticket = buscar(actor, ticketId)
  if (cambio.estado && cambio.estado !== ticket.estado) {
    if (!siguientesEstados(ticket.estado).includes(cambio.estado)) {
      throw new ApiError(
        'TRANSICION_INVALIDA: un ticket ' + etiquetaEstado(ticket.estado).toLowerCase() + ' no pasa a ' + etiquetaEstado(cambio.estado).toLowerCase() + '.',
      )
    }
    ticket.estado = cambio.estado
  }
  if (cambio.prioridad) {
    if (cambio.prioridad !== 'normal' && cambio.prioridad !== 'alta') throw new ApiError('Esa prioridad no existe.')
    ticket.prioridad = cambio.prioridad
  }
  if (cambio.asignado_a !== undefined) {
    if (cambio.asignado_a === null) {
      ticket.asignado_a = null
    } else {
      const quien = PERSONAL[cambio.asignado_a]
      if (!quien) throw new ApiError('Esa persona no está en soporte.')
      ticket.asignado_a = { ...quien }
    }
  }
  ticket.actualizado_en = ahoraIso()
  guardar()
  return copia(ticket)
}
