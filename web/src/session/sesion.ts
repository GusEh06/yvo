import { ApiError } from '@/api/errors'
import type { Sesion } from '@/contrato/tipos'
import { borrar, leer, escribir } from '@/session/almacen'
import { salirMesa } from '@/session/mesa'

const CLAVE = 'yvo.token'
const AVISO = 'yvo.aviso'
export const MENSAJE_SESION = 'Tu sesión venció. Vuelve a entrar.'
export const RUTA_ENTRADA = '/soporte'

export function tokenAcceso() {
  return leer(CLAVE)
}

export function guardarToken(token: string) {
  escribir(CLAVE, token)
}

export function olvidarToken() {
  borrar(CLAVE)
}

export function cerrarSesion() {
  salirMesa()
  olvidarToken()
}

export function tomarAvisoSesion() {
  const aviso = leer(AVISO)
  if (aviso) borrar(AVISO)
  return aviso
}

/** Borra rol y token, deja el aviso y abre la entrada de la mesa. */
export function sesionVencida() {
  cerrarSesion()
  escribir(AVISO, MENSAJE_SESION)
  if (typeof window === 'undefined') return
  window.location.assign(RUTA_ENTRADA)
}

/** Carla (soporte) y el admin de la demo. La contraseña es la del contrato. */
export function sesionDemo(correo: string, contrasena: string): Sesion {
  const conocida = (correo === 'carla@yvo.pa' || correo === 'admin@yvo.pa') && contrasena === 'clave-demo-123'
  if (!conocida) throw new ApiError('Correo o contraseña no cuadran.')
  return {
    token_acceso: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.demo',
    token_actualizacion: 'demo-refresh',
    expira_en: 3600,
    tipo_token: 'Bearer',
  }
}
