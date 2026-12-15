import type { Sesion, Usuario } from '@/contrato/tipos'
import { borrar, escribir, leer } from '@/session/almacen'
import { esRol, esRutaDeEntrada, rutaSegura } from '@/session/roles'

const CLAVE = 'yvo.token'
const REFRESCO = 'yvo.refresh'
const AVISO = 'yvo.aviso'
const USUARIO = 'yvo.usuario'
export const MENSAJE_SESION = 'Tu sesión venció. Vuelve a entrar.'
export const RUTA_ENTRADA = '/entrar'

export function tokenAcceso() {
  return leer(CLAVE)
}

export function tokenActualizacion() {
  return leer(REFRESCO)
}

export function guardarToken(token: string) {
  escribir(CLAVE, token)
}

export function olvidarToken() {
  borrar(CLAVE)
}

/** Quién entró y con qué rol. Vive con el token, en la misma sesión del navegador (sessionStorage, nunca localStorage). */
export function guardarUsuario(usuario: Usuario) {
  escribir(USUARIO, JSON.stringify(usuario))
}

export function usuarioActual(): Usuario | null {
  const crudo = leer(USUARIO)
  if (!crudo) return null
  try {
    const valor = JSON.parse(crudo) as Partial<Usuario>
    if (typeof valor.id !== 'string' || typeof valor.nombre !== 'string' || !esRol(valor.rol)) return null
    return {
      id: valor.id,
      nombre: valor.nombre,
      apellido: valor.apellido ?? '',
      correo: valor.correo ?? '',
      telefono: valor.telefono ?? '',
      rol: valor.rol,
      estado: valor.estado ?? 'activo',
      negocio_id: valor.negocio_id ?? null,
      sucursal_ids: Array.isArray(valor.sucursal_ids) ? valor.sucursal_ids : [],
      creado_en: valor.creado_en ?? '',
    }
  } catch {
    return null
  }
}

export function rolActual() {
  return usuarioActual()?.rol ?? null
}

/** Guarda lo que devuelven login, registro y refresh: los dos tokens y el usuario. */
export function guardarSesion(sesion: Sesion) {
  guardarToken(sesion.token_acceso)
  if (sesion.token_actualizacion) escribir(REFRESCO, sesion.token_actualizacion)
  guardarUsuario(sesion.usuario)
}

export function cerrarSesion() {
  olvidarToken()
  borrar(REFRESCO)
  borrar(USUARIO)
}

/** Lo que dejó el último cierre por vencimiento, sin gastarlo. */
export function verAvisoSesion() {
  return leer(AVISO)
}

export function tomarAvisoSesion() {
  const aviso = leer(AVISO)
  if (aviso) borrar(AVISO)
  return aviso
}

/** La entrada, con el lugar al que volver cuando se pueda. */
export function rutaDeEntrada(volver?: string | null) {
  const segura = rutaSegura(volver)
  if (!segura || segura === '/' || esRutaDeEntrada(segura)) return RUTA_ENTRADA
  return RUTA_ENTRADA + '?volver=' + encodeURIComponent(segura)
}

/** El API ya no acepta la sesión y no hubo cómo renovarla: se borra todo, queda el aviso y se abre la entrada. */
export function sesionVencida() {
  cerrarSesion()
  escribir(AVISO, MENSAJE_SESION)
  if (typeof window === 'undefined') return
  const { pathname, search } = window.location
  window.location.assign(rutaDeEntrada((pathname ?? '/') + (search ?? '')))
}
