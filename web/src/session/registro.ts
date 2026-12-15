import { ApiError, textoDeError } from '@/api/errors'
import type { Stop } from '@/api/types'
import type { Registro } from '@/contrato/tipos'
import { digitsOnly, isPanamaMobile } from '@/lib/format'

export type TipoCuenta = 'persona' | 'negocio'

export type ValoresRegistro = {
  tipo: TipoCuenta
  nombre: string
  apellido: string
  correo: string
  telefono: string
  contrasena: string
  nombre_comercial: string
  ruc: string
  modo_facturacion: 'mensual' | 'por_envio'
  correo_facturacion: string
  sucursal_nombre: string
  ubicacion: Stop | null
  referencia: string
}

export type CampoRegistro = Exclude<keyof ValoresRegistro, 'tipo' | 'modo_facturacion' | 'referencia'>

export type ErroresRegistro = Partial<Record<CampoRegistro, string>>

export const VALORES_VACIOS: ValoresRegistro = {
  tipo: 'persona',
  nombre: '',
  apellido: '',
  correo: '',
  telefono: '',
  contrasena: '',
  nombre_comercial: '',
  ruc: '',
  modo_facturacion: 'mensual',
  correo_facturacion: '',
  sucursal_nombre: 'Principal',
  ubicacion: null,
  referencia: '',
}

export const MIN_CONTRASENA = 8

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function correoValido(correo: string) {
  return CORREO.test(correo.trim())
}

const ORDEN: CampoRegistro[] = [
  'nombre',
  'apellido',
  'correo',
  'telefono',
  'contrasena',
  'nombre_comercial',
  'ruc',
  'correo_facturacion',
  'sucursal_nombre',
  'ubicacion',
]

export type ResultadoRegistro =
  | { ok: true; pedido: Registro }
  | { ok: false; errores: ErroresRegistro; primero: CampoRegistro }

/** Revisa el formulario y arma el cuerpo de POST /auth/registro. Los mensajes se muestran tal cual. */
export function validarRegistro(valores: ValoresRegistro): ResultadoRegistro {
  const errores: ErroresRegistro = {}
  const nombre = valores.nombre.trim()
  const apellido = valores.apellido.trim()
  const correo = valores.correo.trim()
  if (nombre.length < 2) errores.nombre = 'Escribe tu nombre.'
  if (apellido.length < 2) errores.apellido = 'Escribe tu apellido.'
  if (!correoValido(correo)) errores.correo = 'Ese correo no se ve bien. Revísalo.'
  if (!isPanamaMobile(valores.telefono)) errores.telefono = 'Escribe tu celular de 8 dígitos, empieza con 6.'
  if (valores.contrasena.length < MIN_CONTRASENA) errores.contrasena = 'Usa al menos ' + MIN_CONTRASENA + ' caracteres.'

  const esNegocio = valores.tipo === 'negocio'
  const facturacion = valores.correo_facturacion.trim() || correo
  if (esNegocio) {
    if (valores.nombre_comercial.trim().length < 2) errores.nombre_comercial = 'Escribe el nombre de tu negocio.'
    if (valores.ruc.trim().length < 3) errores.ruc = 'Escribe el RUC de tu negocio.'
    if (!correoValido(facturacion)) errores.correo_facturacion = 'Ese correo de facturación no se ve bien.'
    if (valores.sucursal_nombre.trim().length < 2) errores.sucursal_nombre = 'Ponle un nombre a tu primera sucursal.'
    if (!valores.ubicacion) errores.ubicacion = 'Elige dónde queda tu sucursal.'
  }

  const primero = ORDEN.find((campo) => errores[campo])
  if (primero) return { ok: false, errores, primero }

  const base = {
    nombre,
    apellido,
    correo,
    telefono: '+507' + digitsOnly(valores.telefono),
    contrasena: valores.contrasena,
  }
  if (!esNegocio || !valores.ubicacion) return { ok: true, pedido: { tipo: 'persona', ...base } }
  return {
    ok: true,
    pedido: {
      tipo: 'negocio',
      ...base,
      negocio: {
        nombre_comercial: valores.nombre_comercial.trim(),
        ruc: valores.ruc.trim(),
        modo_facturacion: valores.modo_facturacion,
        correo_facturacion: facturacion,
      },
      sucursal: {
        nombre: valores.sucursal_nombre.trim(),
        direccion: valores.ubicacion.address,
        referencia: valores.referencia.trim() || null,
        barrio: valores.ubicacion.label,
        lat: valores.ubicacion.lat,
        lng: valores.ubicacion.lng,
      },
    },
  }
}


export const AVISO_CAMPOS = 'Revisa los campos marcados.'
const RESPALDO = 'No pudimos crear tu cuenta. Inténtalo otra vez.'

/** Cómo llama el API a cada campo de POST /auth/registro (specs/api.md) y qué campo del formulario es. */
const CAMPO_DE_API: Record<string, CampoRegistro> = {
  nombre: 'nombre',
  apellido: 'apellido',
  correo: 'correo',
  telefono: 'telefono',
  contrasena: 'contrasena',
  negocio: 'nombre_comercial',
  'negocio.nombre_comercial': 'nombre_comercial',
  'negocio.ruc': 'ruc',
  'negocio.correo_facturacion': 'correo_facturacion',
  sucursal: 'ubicacion',
  'sucursal.nombre': 'sucursal_nombre',
  'sucursal.direccion': 'ubicacion',
  'sucursal.barrio': 'ubicacion',
  'sucursal.lat': 'ubicacion',
  'sucursal.lng': 'ubicacion',
  'sucursal.ubicacion': 'ubicacion',
}

const SOLO_NEGOCIO: CampoRegistro[] = ['nombre_comercial', 'ruc', 'correo_facturacion', 'sucursal_nombre', 'ubicacion']

/** El campo del formulario que corresponde a un `campo` del API, o null si ese campo no está en la pantalla. */
export function campoDeApi(campo: string, tipo: TipoCuenta): CampoRegistro | null {
  const limpio = campo
    .toLowerCase()
    .replace(/[[\]/]+/g, '.')
    .replace(/^(body|registro)\./, '')
    .replace(/^\.+|\.+$/g, '')
  const encontrado = CAMPO_DE_API[limpio] ?? null
  if (encontrado && tipo === 'persona' && SOLO_NEGOCIO.includes(encontrado)) return null
  return encontrado
}

export type ErroresDeApi = {
  errores: ErroresRegistro
  /** El primer campo con error, en el orden del formulario. null si ninguno quedó marcado. */
  primero: CampoRegistro | null
  /** Lo que va en el aviso general: lo que no cabe en un campo, o «Revisa los campos marcados.». null si no hay. */
  general: string | null
}

function camposDe(reason: ApiError) {
  const lista = reason.detalles?.campos
  if (!Array.isArray(lista)) return []
  return lista.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) return []
    const { campo, mensaje } = item as { campo?: unknown; mensaje?: unknown }
    return typeof campo === 'string' && typeof mensaje === 'string' && mensaje.trim() ? [{ campo, mensaje }] : []
  })
}

/** Un 409 del registro dice, en la frase, qué se repite: el correo o el celular. */
function campoDelConflicto(mensaje: string): CampoRegistro | null {
  if (/correo/i.test(mensaje)) return 'correo'
  if (/tel[eé]fono|celular/i.test(mensaje)) return 'telefono'
  return null
}

/**
 * Pasa el error del API a los campos del formulario: `422 VALIDACION` con `detalles.campos` y `409 CONFLICTO`
 * (correo o celular ya registrados). Lo que no tiene campo en la pantalla va al aviso general. Los mensajes
 * vienen del servidor, en español de Panamá, y se muestran tal cual.
 */
export function erroresDeApi(reason: unknown, tipo: TipoCuenta): ErroresDeApi {
  if (!(reason instanceof ApiError)) return { errores: {}, primero: null, general: textoDeError(reason, RESPALDO) }

  const errores: ErroresRegistro = {}
  const sobrantes: string[] = []
  const campos = camposDe(reason)
  if (campos.length > 0) {
    for (const { campo, mensaje } of campos) {
      const mio = campoDeApi(campo, tipo)
      if (mio && !errores[mio]) errores[mio] = mensaje
      else if (!mio && !sobrantes.includes(mensaje)) sobrantes.push(mensaje)
    }
  } else if (reason.codigo === 'CONFLICTO') {
    const mensaje = textoDeError(reason, RESPALDO)
    const mio = campoDelConflicto(mensaje)
    if (mio) errores[mio] = mensaje
    else sobrantes.push(mensaje)
  } else {
    return { errores: {}, primero: null, general: textoDeError(reason, RESPALDO) }
  }

  const primero = ORDEN.find((campo) => errores[campo]) ?? null
  const partes = [...(primero ? [AVISO_CAMPOS] : []), ...sobrantes]
  return { errores, primero, general: partes.length > 0 ? partes.join(' ') : RESPALDO }
}
