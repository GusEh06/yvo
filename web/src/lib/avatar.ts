import type { YvoAvatarState } from '@/brand/avatar/YvoAvatar'
import type { EstadoEnvio } from '@/contrato/tipos'

/**
 * Qué cara pone el avatar en cada estado del envío (DESIGN.md §5).
 * Confirmado y asignado todavía buscan quién lo lleve. Aceptado, recogido y en camino van de camino.
 */
export function avatarDeEstado(estado: EstadoEnvio): YvoAvatarState {
  switch (estado) {
    case 'confirmado':
    case 'asignado':
      return 'searching'
    case 'aceptado':
    case 'recogido':
    case 'en_camino':
      return 'enRoute'
    case 'entregado':
      return 'delivered'
    case 'borrador':
    case 'cotizado':
    case 'cancelado':
      return 'idle'
  }
}

/**
 * La cara del repartidor en el mapa: la de su estado, pero «llegando» cuando falta poco
 * (`fase_mapa` `cerca` de DESIGN.md §5, o menos de 2 min de ETA como en branding/ui/tracking.html).
 */
export function avatarEnMapa(fase: EstadoEnvio | 'cerca', etaSegundos?: number | null): YvoAvatarState {
  if (fase === 'entregado') return 'delivered'
  if (fase === 'cerca') return 'near'
  const base = avatarDeEstado(fase)
  if (base === 'enRoute' && typeof etaSegundos === 'number' && etaSegundos <= 120) return 'near'
  return base
}
