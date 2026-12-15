import { ApiError } from '@/api/errors'
import type { Sesion } from '@/contrato/tipos'
import { borrar, leer, escribir } from '@/session/almacen'
import { salirMesa } from '@/session/mesa'

const CLAVE = 'yvo.token'
const AVISO = 'yvo.aviso'
const USUARIO = 'yvo.usuario'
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
  borrar(USUARIO)
}

/** Quién entró, para saber cuáles mensajes y tickets son suyos. Vive con el token, en la misma sesión del navegador. */
export function guardarUsuario(usuario: { id: string; nombre: string }) {
  escribir(USUARIO, JSON.stringify({ id: usuario.id, nombre: usuario.nombre }))
}

export function usuarioActual(): { id: string; nombre: string } | null {
  const crudo = leer(USUARIO)
  if (!crudo) return null
  try {
    const valor = JSON.parse(crudo) as { id?: unknown; nombre?: unknown }
    if (typeof valor.id === 'string' && typeof valor.nombre === 'string') return { id: valor.id, nombre: valor.nombre }
  } catch {
    /* se ignora un valor dañado */
  }
  return null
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
  const admin = correo === 'admin@yvo.pa'
  return {
    token_acceso: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.demo',
    token_actualizacion: 'demo-refresh',
    expira_en: 3600,
    tipo_token: 'Bearer',
    usuario: {
      id: admin ? 'a1000006-0000-4000-8000-000000000006' : 'a1000005-0000-4000-8000-000000000005',
      nombre: admin ? 'Admin' : 'Carla',
      apellido: admin ? 'Yvo' : 'Ruiz',
      correo,
      telefono: admin ? '+50760006666' : '+50760005555',
      rol: admin ? 'admin' : 'soporte',
      estado: 'activo',
      negocio_id: null,
      sucursal_ids: [],
      creado_en: '2026-12-01T14:00:00.000Z',
    },
  }
}
