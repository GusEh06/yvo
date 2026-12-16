import type { MapPoint } from '@/api/types'
import { haversineMeters } from '@/domain/geo'
import { rumboEntre } from '@/domain/ruta'

/**
 * Ángulo de la punta de la gota en reposo, en grados desde el norte y en sentido horario.
 * En YvoAvatar el cuerpo es un círculo con centro en (100, 100) y la punta está en (173.5, 26.5):
 * 73.5 a la derecha y 73.5 hacia arriba, así que mira al noreste (45°). Para apuntar a un rumbo se gira rumbo − 45.
 */
export const OFFSET_PUNTA_SVG = 45

/**
 * El bearing se mide hacia un punto de la ruta que esté al menos a esta distancia por delante.
 * Con la polilínea de Routes en HIGH_QUALITY los puntos quedan a pocos metros; con el siguiente vértice la punta temblaría.
 */
export const ADELANTE_MIN_M = 15

const normalizar = (grados: number) => ((grados % 360) + 360) % 360

/** Rumbo de a hacia b: 0 es norte, 90 este, 180 sur y 270 oeste. */
export function bearing(a: MapPoint, b: MapPoint) {
  return rumboEntre(a, b)
}

/**
 * El punto de la ruta que está al menos `minMetros` por delante de `posicion`.
 * Busca el tramo más cercano, se para en la proyección y avanza por la polilínea. Si la ruta se acaba antes, devuelve el final.
 */
export function puntoAdelante(ruta: MapPoint[], posicion: MapPoint, minMetros = ADELANTE_MIN_M): MapPoint | null {
  if (ruta.length < 2) return null
  let mejor = { indice: 0, t: 0, distancia: Infinity }
  for (let indice = 0; indice < ruta.length - 1; indice += 1) {
    const a = ruta[indice]
    const b = ruta[indice + 1]
    const dx = b.lng - a.lng
    const dy = b.lat - a.lat
    const largo = dx * dx + dy * dy
    const t = largo === 0 ? 0 : Math.min(1, Math.max(0, ((posicion.lng - a.lng) * dx + (posicion.lat - a.lat) * dy) / largo))
    const px = a.lng + dx * t - posicion.lng
    const py = a.lat + dy * t - posicion.lat
    const distancia = px * px + py * py
    if (distancia < mejor.distancia) mejor = { indice, t, distancia }
  }
  const a = ruta[mejor.indice]
  const b = ruta[mejor.indice + 1]
  let previo = { lat: a.lat + (b.lat - a.lat) * mejor.t, lng: a.lng + (b.lng - a.lng) * mejor.t }
  let recorrido = 0
  for (let indice = mejor.indice + 1; indice < ruta.length; indice += 1) {
    recorrido += haversineMeters(previo, ruta[indice])
    previo = ruta[indice]
    if (recorrido >= minMetros) return ruta[indice]
  }
  const final = ruta[ruta.length - 1]
  return haversineMeters(posicion, final) > 1 ? final : null
}

/** Hacia dónde va el repartidor según la ruta, o null si no hay ruta o ya llegó al final. */
export function rumboEnRuta(ruta: MapPoint[] | undefined, posicion: MapPoint, minMetros = ADELANTE_MIN_M) {
  if (!ruta) return null
  const adelante = puntoAdelante(ruta, posicion, minMetros)
  return adelante ? bearing(posicion, adelante) : null
}

/** El giro que hay que darle a la gota para que la punta mire a `rumbo` (0 a 360). */
export function anguloAvatar(rumbo: number) {
  return normalizar(rumbo - OFFSET_PUNTA_SVG)
}

/**
 * Del giro anterior al nuevo por el camino corto: la diferencia se lleva a [-180, 180].
 * El resultado puede salir de 0 a 360 a propósito, para que la transición CSS no dé la vuelta entera.
 */
export function rotacionCorta(anterior: number | null, objetivo: number) {
  if (anterior === null) return objetivo
  const delta = normalizar(objetivo - anterior + 180) - 180
  return anterior + delta
}
