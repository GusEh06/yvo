import type { MapPoint } from '@/api/types'

function cuadrado(a: MapPoint, b: MapPoint) {
  const dLat = a.lat - b.lat
  const dLng = a.lng - b.lng
  return dLat * dLat + dLng * dLng
}

/**
 * Parte la ruta en el punto más cercano al repartidor: lo que ya recorrió y lo que le falta.
 * Sin repartidor, todo queda por recorrer. Los dos tramos comparten el punto de corte para que la línea no se rompa.
 */
export function partirRuta(ruta: MapPoint[], repartidor?: MapPoint | null) {
  if (!repartidor || ruta.length < 2) return { recorrido: [] as MapPoint[], pendiente: ruta }
  let corte = 0
  let mejor = Infinity
  ruta.forEach((punto, indice) => {
    const distancia = cuadrado(punto, repartidor)
    if (distancia < mejor) {
      mejor = distancia
      corte = indice
    }
  })
  if (corte === 0) return { recorrido: [] as MapPoint[], pendiente: ruta }
  return { recorrido: ruta.slice(0, corte + 1), pendiente: ruta.slice(corte) }
}
