import type { MarkerKind } from '@/components/map/types'

// Como en branding/ui/tracking.html: el origen es un punto naranja y el destino, la casita.
const origen = `<svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true">
  <circle cx="11" cy="11" r="8" fill="var(--map-origin)" stroke="var(--map-land)" stroke-width="3"/>
</svg>`

const casa = `<svg viewBox="0 0 30 30" width="30" height="30" aria-hidden="true">
  <path d="M3 15 L15 3 L27 15 V27 H3Z" fill="var(--map-house)" stroke="var(--map-land)" stroke-width="3" stroke-linejoin="round"/>
</svg>`

/** El dibujo de los puntos fijos. El repartidor no va aquí: es el avatar animado (repartidor.tsx). */
export function markerHtml(kind: Exclude<MarkerKind, 'courier'>) {
  return kind === 'origin' ? origen : casa
}

export const TAMANO_MARCADOR: Record<Exclude<MarkerKind, 'courier'>, number> = { origin: 22, destination: 30 }
