import { ApiError } from '@/api/errors'
import type { Sesion } from '@/contrato/tipos'

const CLAVE = 'yvo.token'

export function tokenAcceso() {
  if (typeof sessionStorage === 'undefined') return null
  return sessionStorage.getItem(CLAVE)
}

export function guardarToken(token: string) {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.setItem(CLAVE, token)
}

export function olvidarToken() {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.removeItem(CLAVE)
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
