import type { MapPoint } from '@/api/types'
import { anguloAvatar, rotacionCorta } from '@/components/map/direccion'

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
 * El giro de la gota para un rumbo: resta el offset de la punta (OFFSET_PUNTA_SVG) y gira por el camino corto
 * desde el giro anterior, para que no dé la vuelta entera al pasar por el norte.
 */
export function siguienteGiro(anterior: number | null, rumbo: number) {
  return rotacionCorta(anterior, anguloAvatar(rumbo))
}
