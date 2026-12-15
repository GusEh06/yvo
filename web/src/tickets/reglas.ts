import type { CategoriaTicket, EstadoTicket, RolAutor, Ticket } from '@/contrato/tipos'

export const CATEGORIAS: { valor: CategoriaTicket; etiqueta: string; detalle: string }[] = [
  { valor: 'donde_esta', etiqueta: 'No sé dónde está', detalle: 'El mapa no se mueve o no llega.' },
  { valor: 'dano', etiqueta: 'Algo se dañó', detalle: 'El paquete llegó golpeado o abierto.' },
  { valor: 'pago', etiqueta: 'Un tema de pago', detalle: 'Un cobro que no cuadra o no pasó.' },
  { valor: 'otro', etiqueta: 'Otra cosa', detalle: 'Cuéntanos con tus palabras.' },
]

export const ESTADOS_FILTRO: { valor: '' | EstadoTicket; etiqueta: string }[] = [
  { valor: '', etiqueta: 'Todos' },
  { valor: 'abierto', etiqueta: 'Sin atender' },
  { valor: 'en_atencion', etiqueta: 'En atención' },
  { valor: 'resuelto', etiqueta: 'Resueltos' },
  { valor: 'cerrado', etiqueta: 'Cerrados' },
]

const ETIQUETA_ESTADO: Record<EstadoTicket, string> = {
  abierto: 'Sin atender',
  en_atencion: 'En atención',
  resuelto: 'Resuelto',
  cerrado: 'Cerrado',
}

const TEXTO_PERSONA: Record<EstadoTicket, string> = {
  abierto: 'Recibimos tu mensaje. Soporte te responde aquí mismo.',
  en_atencion: 'Soporte ya lo está viendo.',
  resuelto: 'Soporte lo dio por resuelto. Si sigue igual, escríbenos y lo reabrimos.',
  cerrado: 'Este caso se cerró. Si lo necesitas, escríbenos y lo reabrimos.',
}

/** Lo que soporte puede hacer con un ticket, en el orden del flujo. */
export const ACCION_ESTADO: Partial<Record<EstadoTicket, string>> = {
  en_atencion: 'Atenderlo',
  resuelto: 'Marcar resuelto',
  cerrado: 'Cerrarlo',
}

export const MIN_MENSAJE = 3
export const MAX_MENSAJE = 1000

export type ResultadoMensaje = { ok: true; valor: string } | { ok: false; error: string }

export function etiquetaCategoria(categoria: CategoriaTicket) {
  return CATEGORIAS.find((item) => item.valor === categoria)?.etiqueta ?? categoria
}

export function etiquetaEstado(estado: EstadoTicket) {
  return ETIQUETA_ESTADO[estado]
}

export function textoParaPersona(estado: EstadoTicket) {
  return TEXTO_PERSONA[estado]
}

export function categoriaValida(valor: string): valor is CategoriaTicket {
  return CATEGORIAS.some((item) => item.valor === valor)
}

/** Abierto o en atención: de un envío solo puede haber un ticket así a la vez. */
export function estaAbierto(estado: EstadoTicket) {
  return estado === 'abierto' || estado === 'en_atencion'
}

export function validarMensaje(texto: string): ResultadoMensaje {
  const valor = texto.trim()
  if (valor.length === 0) return { ok: false, error: 'Escribe un mensaje.' }
  if (valor.length < MIN_MENSAJE) return { ok: false, error: 'Cuéntanos un poco más.' }
  if (valor.length > MAX_MENSAJE) {
    return { ok: false, error: 'Es muy largo. Resúmelo en menos de ' + MAX_MENSAJE + ' caracteres.' }
  }
  return { ok: true, valor }
}

/** Flujo de soporte: abierto, en atención, resuelto y cerrado. Solo hacia adelante. */
export function siguientesEstados(estado: EstadoTicket): EstadoTicket[] {
  switch (estado) {
    case 'abierto':
      return ['en_atencion', 'resuelto']
    case 'en_atencion':
      return ['resuelto']
    case 'resuelto':
      return ['cerrado']
    case 'cerrado':
      return []
  }
}

/**
 * Qué estado queda después de un mensaje. Si soporte escribe en uno abierto, pasa a en atención.
 * Si quien lo abrió escribe en uno resuelto o cerrado, lo reabre.
 */
export function estadoTrasMensaje(entrada: {
  estado: EstadoTicket
  esSoporte: boolean
  esQuienAbrio: boolean
}): EstadoTicket {
  if (entrada.esSoporte && entrada.estado === 'abierto') return 'en_atencion'
  if (!entrada.esSoporte && entrada.esQuienAbrio && (entrada.estado === 'resuelto' || entrada.estado === 'cerrado')) {
    return 'abierto'
  }
  return entrada.estado
}

/** Escribe el equipo de Yvo si el rol del autor es soporte o admin. Los demás participantes del envío tienen su propio rol. */
export function esDeSoporte(mensaje: { autor: { rol: string } }) {
  return mensaje.autor.rol === 'soporte' || mensaje.autor.rol === 'admin'
}

const ROTULO_ROL: Record<RolAutor, string> = {
  persona: 'Cliente',
  negocio: 'Negocio',
  sucursal: 'Sucursal',
  repartidor: 'Repartidor',
  soporte: 'Soporte',
  admin: 'Admin',
}

/** El rol como se lee en pantalla. Un rol que el API sume después no rompe nada: queda sin rótulo. */
export function rotuloDeRol(rol: string): string | null {
  return (ROTULO_ROL as Record<string, string>)[rol] ?? null
}

/**
 * Cómo se muestra quien escribió. Con el id de quien mira se sabe cuál mensaje es suyo; sin él,
 * la persona se reconoce como quien abrió el ticket. Al resto se le pone su rol.
 */
export function rotuloDeAutor(entrada: {
  autor: { id: string; nombre: string; rol: string }
  abiertoPorId: string
  yoId: string | null
  soporteMira: boolean
}) {
  const mio = entrada.yoId ? entrada.autor.id === entrada.yoId : !entrada.soporteMira && entrada.autor.id === entrada.abiertoPorId
  const rol = rotuloDeRol(entrada.autor.rol)
  const nombre = mio ? 'Tú' : rol ? entrada.autor.nombre + ' · ' + rol : entrada.autor.nombre
  return { nombre, mio, equipo: esDeSoporte({ autor: entrada.autor }) }
}

const RANGO: Record<EstadoTicket, number> = { abierto: 0, en_atencion: 1, resuelto: 2, cerrado: 3 }

/**
 * Primero lo que espera a soporte: sin atender, luego en atención, resueltos y cerrados.
 * Dentro de cada grupo, la prioridad alta va arriba. Lo pendiente sale por antigüedad;
 * lo cerrado, lo más reciente primero.
 */
export function ordenarBandeja(tickets: Ticket[]) {
  return tickets.slice().sort((a, b) => {
    if (RANGO[a.estado] !== RANGO[b.estado]) return RANGO[a.estado] - RANGO[b.estado]
    if (a.prioridad !== b.prioridad) return a.prioridad === 'alta' ? -1 : 1
    const tiempo = Date.parse(a.actualizado_en) - Date.parse(b.actualizado_en)
    return estaAbierto(a.estado) ? tiempo : -tiempo
  })
}

export const MENSAJE_YA_ESTABA_ABIERTA =
  'Ya había una ayuda abierta de este envío. Te la mostramos: escribe ahí lo que quieras añadir.'

/** Pedir ayuda devuelve el ticket que ya estaba abierto si el envío lo tenía; ahí no quedó el mensaje que se mandó. */
export function yaEstabaAbierta(ticket: Pick<Ticket, 'mensajes'>, enviado: string) {
  return !ticket.mensajes.some((mensaje) => mensaje.cuerpo === enviado)
}

export const MENSAJE_YA_HAY_ABIERTO =
  'Ya tienes otra ayuda abierta de este envío. Te la mostramos: envía tu mensaje ahí y no hace falta reabrir la anterior.'

/** Otro ticket abierto o en atención del mismo envío. Si existe, uno resuelto o cerrado no se reabre. */
export function otroAbiertoDelEnvio(tickets: Ticket[], ticket: Pick<Ticket, 'id' | 'envio_id'>): Ticket | null {
  return tickets.find((item) => item.envio_id === ticket.envio_id && item.id !== ticket.id && estaAbierto(item.estado)) ?? null
}

export function sinAtender(tickets: Pick<Ticket, 'estado'>[]) {
  return tickets.filter((item) => item.estado === 'abierto').length
}

/** El ticket que la persona debe ver en su envío: el abierto, o si no hay, el más reciente. */
export function ticketDelEnvio(tickets: Ticket[], envioId: string): Ticket | null {
  const propios = tickets.filter((item) => item.envio_id === envioId)
  const abierto = propios.find((item) => estaAbierto(item.estado))
  if (abierto) return abierto
  const recientes = propios.slice().sort((a, b) => Date.parse(b.actualizado_en) - Date.parse(a.actualizado_en))
  return recientes[0] ?? null
}

export function ultimoMensaje(ticket: Pick<Ticket, 'mensajes'>) {
  return ticket.mensajes[ticket.mensajes.length - 1] ?? null
}

export function vistaPrevia(texto: string, largo = 90) {
  const limpio = texto.split(/\s+/).join(' ').trim()
  if (limpio.length <= largo) return limpio
  return limpio.slice(0, largo - 1).trimEnd() + '…'
}

const ZONA = 'America/Panama'

function diaPanama(fecha: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(fecha)
}

/** «hoy, 2:30 p. m.», «ayer, 9:05 a. m.» o «12 dic, 4:10 p. m.», siempre en hora de Panamá. */
export function cuando(iso: string, ahora: Date = new Date()) {
  const fecha = new Date(iso)
  const hora = new Intl.DateTimeFormat('es-PA', { timeZone: ZONA, hour: 'numeric', minute: '2-digit' }).format(fecha)
  const dia = diaPanama(fecha)
  if (dia === diaPanama(ahora)) return 'hoy, ' + hora
  if (dia === diaPanama(new Date(ahora.getTime() - 24 * 60 * 60 * 1000))) return 'ayer, ' + hora
  const corta = new Intl.DateTimeFormat('es-PA', { timeZone: ZONA, day: 'numeric', month: 'short' }).format(fecha)
  return corta + ', ' + hora
}
