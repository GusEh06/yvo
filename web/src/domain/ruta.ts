import type { MapPoint } from '@/api/types'
import type { RutaContrato } from '@/contrato/tipos'
import { haversineMeters } from '@/domain/geo'

/**
 * Lee la ruta del contrato (specs/api.md): en el rastreo llega como arreglo de puntos y en Envio como `ruta.polyline`.
 * Sin polilínea no hay línea: nunca se dibuja una recta inventada.
 */
export function polilineaDe(ruta: RutaContrato | undefined): MapPoint[] {
  if (!ruta) return []
  const puntos = Array.isArray(ruta) ? ruta : (ruta.polyline ?? [])
  return puntos.filter((punto) => Number.isFinite(punto?.lat) && Number.isFinite(punto?.lng))
}

/** Rumbo de a hacia b, en grados desde el norte y en sentido horario (0 a 360). */
export function rumboEntre(a: MapPoint, b: MapPoint) {
  const rad = Math.PI / 180
  const lat1 = a.lat * rad
  const lat2 = b.lat * rad
  const dLng = (b.lng - a.lng) * rad
  const y = Math.sin(dLng) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng)
  return ((Math.atan2(y, x) / rad) % 360 + 360) % 360
}

export function metrosDe(ruta: MapPoint[]) {
  let metros = 0
  for (let indice = 1; indice < ruta.length; indice += 1) metros += haversineMeters(ruta[indice - 1], ruta[indice])
  return metros
}

/**
 * Parte la ruta justo donde va el repartidor: lo recorrido y lo que falta.
 * Busca el tramo más cercano y mete el punto proyectado en los dos lados, para que la línea no se corte.
 */
export function partirRutaEn(ruta: MapPoint[], punto?: MapPoint | null) {
  if (!punto || ruta.length < 2) return { recorrido: [] as MapPoint[], pendiente: ruta }
  let mejor = { indice: 0, t: 0, distancia: Infinity }
  for (let indice = 0; indice < ruta.length - 1; indice += 1) {
    const a = ruta[indice]
    const b = ruta[indice + 1]
    const dx = b.lng - a.lng
    const dy = b.lat - a.lat
    const largo = dx * dx + dy * dy
    const t = largo === 0 ? 0 : Math.min(1, Math.max(0, ((punto.lng - a.lng) * dx + (punto.lat - a.lat) * dy) / largo))
    const px = a.lng + dx * t - punto.lng
    const py = a.lat + dy * t - punto.lat
    const distancia = px * px + py * py
    if (distancia < mejor.distancia) mejor = { indice, t, distancia }
  }
  const a = ruta[mejor.indice]
  const b = ruta[mejor.indice + 1]
  const corte = { lat: a.lat + (b.lat - a.lat) * mejor.t, lng: a.lng + (b.lng - a.lng) * mejor.t }
  return {
    recorrido: [...ruta.slice(0, mejor.indice + 1), corte],
    pendiente: [corte, ...ruta.slice(mejor.indice + 1)],
  }
}

/** Metros que faltan desde ese punto hasta el final de la ruta. */
export function metrosRestantes(ruta: MapPoint[], punto: MapPoint) {
  return metrosDe(partirRutaEn(ruta, punto).pendiente)
}
