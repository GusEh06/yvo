import type { MapPoint } from '@/api/types'

/** Un toque en el mapa solo elige punto si el mapa es interactivo y alguien escucha. */
export function elegirPunto(interactive: boolean, onPick: ((point: MapPoint) => void) | undefined, point: MapPoint | null | undefined) {
  if (!interactive || !onPick || !point) return false
  onPick(point)
  return true
}

/** Lo que cambia en Google cuando el mapa pasa de interactivo a fijo, o al revés. Se aplica con setOptions. */
export function opcionesInteraccion(interactive: boolean) {
  return {
    gestureHandling: interactive ? 'cooperative' : 'none',
    zoomControl: interactive,
    keyboardShortcuts: interactive,
  } as const
}

/**
 * El giro de la gota para un rumbo. La punta del avatar mira al noreste (45°), así que se resta eso.
 * Toma siempre el camino corto desde el giro anterior, para que no dé la vuelta entera al pasar por el norte.
 */
export function siguienteGiro(anterior: number | null, rumbo: number) {
  const objetivo = rumbo - 45
  if (anterior === null) return objetivo
  const delta = ((((objetivo - anterior) % 360) + 540) % 360) - 180
  return anterior + delta
}
