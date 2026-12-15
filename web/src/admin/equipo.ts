import { ApiError, textoDeError } from '@/api/errors'
import type { CrearUsuarioInterno, EstadoCuenta, FiltroUsuarios, RolInterno } from '@/contrato/admin'
import type { Usuario } from '@/contrato/tipos'
import { digitsOnly, isPanamaMobile } from '@/lib/format'
import { fechaCorta } from '@/negocio/panel'
import { MIN_CONTRASENA, correoValido } from '@/session/registro'
import { NOMBRE_ROL } from '@/session/roles'

export function nombreCompleto(usuario: Pick<Usuario, 'nombre' | 'apellido'>) {
  return (usuario.nombre + ' ' + usuario.apellido).trim()
}

export function porAprobar(usuario: Pick<Usuario, 'rol' | 'estado'>) {
  return usuario.rol === 'repartidor' && usuario.estado === 'pendiente'
}

export function esDelEquipo(usuario: Pick<Usuario, 'rol'>) {
  return usuario.rol === 'soporte' || usuario.rol === 'admin'
}

/** Lo más nuevo primero. No toca la lista que recibe. */
export function masNuevosPrimero<T extends Pick<Usuario, 'creado_en'>>(usuarios: readonly T[]) {
  return [...usuarios].sort((a, b) => Date.parse(b.creado_en) - Date.parse(a.creado_en))
}

export type Partes = {
  /** Repartidores pendientes, el que lleva más esperando primero. */
  porAprobar: Usuario[]
  /** Soporte y admin, por nombre. */
  equipo: Usuario[]
}

export function separarCuentas(usuarios: readonly Usuario[]): Partes {
  return {
    porAprobar: usuarios.filter(porAprobar).sort((a, b) => Date.parse(a.creado_en) - Date.parse(b.creado_en)),
    equipo: usuarios.filter(esDelEquipo).sort((a, b) => nombreCompleto(a).localeCompare(nombreCompleto(b), 'es')),
  }
}

export function filtrarCuentas(usuarios: readonly Usuario[], filtro: FiltroUsuarios) {
  return masNuevosPrimero(usuarios).filter(
    (usuario) => (!filtro.rol || usuario.rol === filtro.rol) && (!filtro.estado || usuario.estado === filtro.estado),
  )
}

/** El título de la página: lo que el admin tiene que hacer, o que no hay nada. */
export function fraseDeLaPagina(esperando: number) {
  if (esperando === 0) return 'No hay repartidores por aprobar.'
  return esperando === 1 ? '1 repartidor espera tu visto bueno.' : `${esperando} repartidores esperan tu visto bueno.`
}

export function textoCuentas(cantidad: number) {
  if (cantidad === 0) return 'No hay cuentas con ese filtro.'
  return cantidad === 1 ? '1 cuenta.' : `${cantidad} cuentas.`
}

/** Una frase por cuenta, sin etiquetas de colores. */
export function fraseDeCuenta(usuario: Pick<Usuario, 'rol' | 'estado' | 'creado_en'>) {
  const desde = fechaCorta(usuario.creado_en)
  const estado = usuario.estado as EstadoCuenta | string
  if (estado === 'pendiente') return `Se registró el ${desde} y espera tu visto bueno.`
  if (estado === 'suspendido') return `Suspendida. Se registró el ${desde}.`
  return usuario.rol === 'repartidor' ? `Recibe ofertas. Se registró el ${desde}.` : `Se registró el ${desde}.`
}

export const AVISO_ACTIVADO = (nombre: string) => `${nombre} ya puede recibir ofertas.`
export const AVISO_SUSPENDIDO = (nombre: string) => `${nombre} quedó suspendido y no recibe ofertas.`
export const AVISO_CREADO = (nombre: string, rol: RolInterno) => `${nombre} ya puede entrar como ${NOMBRE_ROL[rol].toLowerCase()}.`

export type CampoAlta = 'rol' | 'nombre' | 'apellido' | 'correo' | 'telefono' | 'contrasena'
export type ErroresAlta = Partial<Record<CampoAlta, string>>

export type ValoresAlta = {
  rol: RolInterno
  nombre: string
  apellido: string
  correo: string
  telefono: string
  contrasena: string
}

export const ALTA_VACIA: ValoresAlta = { rol: 'soporte', nombre: '', apellido: '', correo: '', telefono: '', contrasena: '' }

const ORDEN_ALTA: CampoAlta[] = ['rol', 'nombre', 'apellido', 'correo', 'telefono', 'contrasena']

export type ResultadoAlta =
  | { ok: true; pedido: CrearUsuarioInterno }
  | { ok: false; errores: ErroresAlta; primero: CampoAlta }

/** Revisa el formulario y arma el cuerpo de POST /admin/usuarios. */
export function validarAlta(valores: ValoresAlta): ResultadoAlta {
  const errores: ErroresAlta = {}
  const nombre = valores.nombre.trim()
  const apellido = valores.apellido.trim()
  const correo = valores.correo.trim()
  if (valores.rol !== 'soporte' && valores.rol !== 'admin') errores.rol = 'Elige si es soporte o admin.'
  if (nombre.length < 2) errores.nombre = 'Escribe el nombre.'
  if (apellido.length < 2) errores.apellido = 'Escribe el apellido.'
  if (!correoValido(correo)) errores.correo = 'Ese correo no se ve bien. Revísalo.'
  if (!isPanamaMobile(valores.telefono)) errores.telefono = 'Escribe un celular de 8 dígitos, empieza con 6.'
  if (valores.contrasena.length < MIN_CONTRASENA) errores.contrasena = 'Usa al menos ' + MIN_CONTRASENA + ' caracteres.'
  const primero = ORDEN_ALTA.find((campo) => errores[campo])
  if (primero) return { ok: false, errores, primero }
  return {
    ok: true,
    pedido: { rol: valores.rol, nombre, apellido, correo, telefono: '+507' + digitsOnly(valores.telefono), contrasena: valores.contrasena },
  }
}

export const AVISO_CAMPOS = 'Revisa los campos marcados.'
const RESPALDO_ALTA = 'No pudimos crear la cuenta. Inténtalo otra vez.'

export type ErroresDeApiAlta = { errores: ErroresAlta; primero: CampoAlta | null; general: string | null }

function camposDe(reason: ApiError) {
  const lista = reason.detalles?.campos
  if (!Array.isArray(lista)) return []
  return lista.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) return []
    const { campo, mensaje } = item as { campo?: unknown; mensaje?: unknown }
    return typeof campo === 'string' && typeof mensaje === 'string' && mensaje.trim() ? [{ campo, mensaje }] : []
  })
}

function campoDeAlta(campo: string): CampoAlta | null {
  const limpio = campo.toLowerCase().replace(/^(body|usuario)\./, '').trim()
  return (ORDEN_ALTA as string[]).includes(limpio) ? (limpio as CampoAlta) : null
}

/** 422 con detalles.campos y 409 de correo o celular repetido, cada uno en su campo; lo demás, al aviso general. */
export function erroresDeApiAlta(reason: unknown): ErroresDeApiAlta {
  if (!(reason instanceof ApiError)) return { errores: {}, primero: null, general: textoDeError(reason, RESPALDO_ALTA) }
  const errores: ErroresAlta = {}
  const sobrantes: string[] = []
  const campos = camposDe(reason)
  if (campos.length > 0) {
    for (const { campo, mensaje } of campos) {
      const mio = campoDeAlta(campo)
      if (mio && !errores[mio]) errores[mio] = mensaje
      else if (!mio && !sobrantes.includes(mensaje)) sobrantes.push(mensaje)
    }
  } else if (reason.codigo === 'CONFLICTO') {
    const mensaje = textoDeError(reason, RESPALDO_ALTA)
    if (/correo/i.test(mensaje)) errores.correo = mensaje
    else if (/tel[eé]fono|celular/i.test(mensaje)) errores.telefono = mensaje
    else sobrantes.push(mensaje)
  } else {
    return { errores: {}, primero: null, general: textoDeError(reason, RESPALDO_ALTA) }
  }
  const primero = ORDEN_ALTA.find((campo) => errores[campo]) ?? null
  const partes = [...(primero ? [AVISO_CAMPOS] : []), ...sobrantes]
  return { errores, primero, general: partes.length > 0 ? partes.join(' ') : RESPALDO_ALTA }
}
