import type { RolUsuario } from '@/contrato/tipos'

export const ROLES: readonly RolUsuario[] = ['persona', 'negocio', 'sucursal', 'repartidor', 'soporte', 'admin']

export function esRol(valor: unknown): valor is RolUsuario {
  return typeof valor === 'string' && (ROLES as readonly string[]).includes(valor)
}

export const NOMBRE_ROL: Record<RolUsuario, string> = {
  persona: 'Persona',
  negocio: 'Negocio',
  sucursal: 'Sucursal',
  repartidor: 'Repartidor',
  soporte: 'Soporte',
  admin: 'Admin',
}

/** Quién entra a qué parte de la web. Lo que no está aquí (inicio, seguimiento público, entrar) es de todos. */
export type Area = 'enviar' | 'negocio' | 'soporte' | 'envios' | 'admin'

const AREAS: Record<Area, readonly RolUsuario[]> = {
  enviar: ['persona', 'negocio', 'sucursal', 'admin'],
  negocio: ['negocio', 'sucursal'],
  soporte: ['soporte', 'admin'],
  envios: ['persona', 'negocio', 'sucursal', 'soporte', 'admin'],
  admin: ['admin'],
}

export function rolesDeArea(area: Area): readonly RolUsuario[] {
  return AREAS[area]
}

export function areaDeRuta(ruta: string): Area | null {
  const primero = ruta.split(/[?#]/)[0].split('/')[1] ?? ''
  return Object.prototype.hasOwnProperty.call(AREAS, primero) ? (primero as Area) : null
}

export function puedeEntrar(rol: RolUsuario, ruta: string) {
  const area = areaDeRuta(ruta)
  return area === null ? true : AREAS[area].includes(rol)
}

/** Dónde cae cada rol al entrar. El repartidor trabaja en la app: su página solo se lo explica. */
export function inicioDe(rol: RolUsuario) {
  switch (rol) {
    case 'persona':
      return '/enviar'
    case 'negocio':
    case 'sucursal':
      return '/negocio'
    case 'soporte':
    case 'admin':
      return '/soporte'
    case 'repartidor':
      return '/repartidor'
  }
}

/** Solo rutas de esta misma web: nada de https://otro.sitio ni //otro.sitio. */
export function rutaSegura(ruta: string | null | undefined): string | null {
  if (!ruta) return null
  if (!ruta.startsWith('/') || ruta.startsWith('//') || ruta.includes('\\')) return null
  return ruta
}

const DE_ENTRADA = /^\/(entrar|registro)(\/|\?|#|$)/

export function esRutaDeEntrada(ruta: string) {
  return DE_ENTRADA.test(ruta)
}

/** Después de entrar: a donde iba si su rol puede, y si no, a su área. */
export function destinoTrasEntrar(rol: RolUsuario, volver: string | null | undefined) {
  const segura = rutaSegura(volver)
  if (segura && !esRutaDeEntrada(segura) && puedeEntrar(rol, segura)) return segura
  return inicioDe(rol)
}

export type Enlace = { to: string; label: string }

/** Los enlaces de arriba: solo lo que ese rol puede usar. */
export function enlacesDe(rol: RolUsuario | null): Enlace[] {
  switch (rol) {
    case 'persona':
      return [{ to: '/enviar', label: 'Enviar' }]
    case 'negocio':
    case 'sucursal':
      return [
        { to: '/enviar', label: 'Enviar' },
        { to: '/negocio', label: 'Tu local' },
      ]
    case 'soporte':
      return [{ to: '/soporte', label: 'Mesa' }]
    case 'admin':
      return [
        { to: '/soporte', label: 'Mesa' },
        { to: '/admin', label: 'Equipo' },
        { to: '/enviar', label: 'Enviar' },
      ]
    default:
      return []
  }
}

/** "negocio y sucursal", "persona, negocio, sucursal y admin". */
export function listaDeRoles(roles: readonly RolUsuario[]) {
  const nombres = roles.map((rol) => NOMBRE_ROL[rol].toLowerCase())
  if (nombres.length <= 1) return nombres.join('')
  return nombres.slice(0, -1).join(', ') + ' y ' + nombres[nombres.length - 1]
}

