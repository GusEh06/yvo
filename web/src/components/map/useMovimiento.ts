import { useEffect, useRef } from 'react'

import type { MapPoint } from '@/api/types'
import { siguienteGiro } from '@/components/map/interaccion'
import { haversineMeters } from '@/domain/geo'

// Un salto más largo que esto no se anima: es otra ruta o un reinicio.
const SALTO_M = 800

export function prefiereMenosMovimiento() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Lleva al repartidor de la posición anterior a la nueva cuadro a cuadro, sin saltos.
 * `aplicar` se llama en cada cuadro con el punto y el giro; con menos movimiento, solo una vez.
 */
export function useMovimiento(destino: MapPoint | null | undefined, rumbo: number | null | undefined, aplicar: (punto: MapPoint | null, giro: number) => void, duracion = 1100) {
  const actual = useRef<MapPoint | null>(null)
  const giro = useRef<number | null>(null)
  const aplicarRef = useRef(aplicar)
  const lat = destino?.lat
  const lng = destino?.lng

  useEffect(() => {
    aplicarRef.current = aplicar
  }, [aplicar])

  useEffect(() => {
    if (typeof rumbo === 'number' && Number.isFinite(rumbo)) giro.current = siguienteGiro(giro.current, rumbo)
    const angulo = giro.current ?? 0
    if (lat === undefined || lng === undefined) {
      actual.current = null
      aplicarRef.current(null, angulo)
      return
    }
    const meta = { lat, lng }
    const desde = actual.current
    if (!desde || prefiereMenosMovimiento() || haversineMeters(desde, meta) > SALTO_M) {
      actual.current = meta
      aplicarRef.current(meta, angulo)
      return
    }
    let cuadro = 0
    const inicio = performance.now()
    const paso = (ahora: number) => {
      const t = Math.min(1, (ahora - inicio) / duracion)
      const punto = { lat: desde.lat + (meta.lat - desde.lat) * t, lng: desde.lng + (meta.lng - desde.lng) * t }
      actual.current = punto
      aplicarRef.current(punto, angulo)
      if (t < 1) cuadro = requestAnimationFrame(paso)
    }
    cuadro = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(cuadro)
  }, [duracion, lat, lng, rumbo])

  return actual
}
