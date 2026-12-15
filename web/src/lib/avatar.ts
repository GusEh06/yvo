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
