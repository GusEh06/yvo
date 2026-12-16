import type { MapPoint } from '@/api/types'
import { buildRoute, haversineMeters } from '@/domain/geo'

// Polilínea publicada de Obarrio a Casco Antiguo (docs/mocks/ruta-simulador-panama.json), la misma que usa el backend en la demo.
const PUNTOS: [number, number][] = [[8.9824,-79.5196],[8.9835,-79.52075],[8.9846,-79.5219],[8.9857,-79.52305],[8.9868,-79.5242],[8.98728,-79.52552],[8.98776,-79.52684],[8.98824,-79.52816],[8.98872,-79.52948],[8.9892,-79.5308],[8.98806,-79.53174],[8.98692,-79.53268],[8.98578,-79.53362],[8.98464,-79.53456],[8.9835,-79.5355],[8.98205,-79.53595],[8.9806,-79.5364],[8.97915,-79.53685],[8.9777,-79.5373],[8.97625,-79.53775],[8.9748,-79.5382],[8.973367,-79.538633],[8.971933,-79.539067],[8.9705,-79.5395],[8.969067,-79.539933],[8.967633,-79.540367],[8.9662,-79.5408],[8.96472,-79.54056],[8.96324,-79.54032],[8.96176,-79.54008],[8.96028,-79.53984],[8.9588,-79.5396],[8.9575,-79.5389],[8.9562,-79.5382],[8.9549,-79.5375],[8.9536,-79.5368],[8.95285,-79.53575],[8.9521,-79.5347]]

export const RUTA_OBARRIO_CASCO: MapPoint[] = PUNTOS.map(([lat, lng]) => ({ lat, lng }))

const CERCA_M = 200

/** La polilínea conocida para ese par (en cualquier sentido), o null si no la hay. */
export function rutaConocida(origen: MapPoint, destino: MapPoint): MapPoint[] | null {
  const inicio = RUTA_OBARRIO_CASCO[0]
  const fin = RUTA_OBARRIO_CASCO[RUTA_OBARRIO_CASCO.length - 1]
  if (haversineMeters(origen, inicio) <= CERCA_M && haversineMeters(destino, fin) <= CERCA_M) return RUTA_OBARRIO_CASCO.map((p) => ({ ...p }))
  if (haversineMeters(origen, fin) <= CERCA_M && haversineMeters(destino, inicio) <= CERCA_M) return RUTA_OBARRIO_CASCO.map((p) => ({ ...p })).reverse()
  return null
}

/** Para los mocks: la polilínea conocida si existe y, si no, una curva de ejemplo. */
export function rutaDeMock(origen: MapPoint, destino: MapPoint): MapPoint[] {
  return rutaConocida(origen, destino) ?? buildRoute(origen, destino)
}
