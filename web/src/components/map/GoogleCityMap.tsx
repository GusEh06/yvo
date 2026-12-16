import { useCallback, useEffect, useRef, useState } from 'react'

import { brandColor } from '@/brand/colors'
import { loadGoogleMaps } from '@/components/map/googleLoader'
import { markerHtml } from '@/components/map/markerHtml'
import { partirRuta } from '@/components/map/partirRuta'
import type { CityMapProps } from '@/components/map/types'
import { useTheme } from '@/components/theme/ThemeProvider'
import { PANAMA_CENTER } from '@/domain/geo'
import { cn } from '@/lib/utils'

// Con una llave rechazada, quitar un marcador puede lanzar: no puede tumbar la página.
function limpiar(quitar: Array<() => void>) {
  for (const remove of quitar) {
    try {
      remove()
    } catch {
      // El mapa ya no sirve; se cae al abierto.
    }
  }
}

export function GoogleCityMap({
  ariaLabel,
  center = PANAMA_CENTER,
  zoom = 12,
  markers = [],
  route,
  interactive = true,
  fitRoute = true,
  onPick,
  focus,
  className,
  onUnavailable,
}: CityMapProps & { onUnavailable: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const mapRef = useRef<google.maps.Map | null>(null)
  const onPickRef = useRef(onPick)
  const onUnavailableRef = useRef(onUnavailable)
  const gaveUp = useRef(false)
  const [ready, setReady] = useState(false)
  const { theme } = useTheme()
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? ''
  const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID ?? ''
  const routeKey = route?.map((point) => point.lat.toFixed(4) + ',' + point.lng.toFixed(4)).join(';')

  useEffect(() => {
    onPickRef.current = onPick
    onUnavailableRef.current = onUnavailable
  }, [onPick, onUnavailable])

  // Cae al mapa abierto una sola vez, venga el fallo de donde venga.
  const rendirse = useCallback(() => {
    if (gaveUp.current) return
    gaveUp.current = true
    onUnavailableRef.current()
  }, [])

  useEffect(() => {
    let cancelled = false
    const fallar = () => {
      if (!cancelled) rendirse()
    }
    // Google avisa así cuando la llave no sirve para este dominio: se cae al mapa abierto en vez de dejar un cuadro gris.
    const puente = window as unknown as { gm_authFailure?: () => void }
    puente.gm_authFailure = fallar
    loadGoogleMaps(key)
      .then(() => {
        if (!cancelled) setReady(true)
      })
      .catch(fallar)
    return () => {
      cancelled = true
      if (puente.gm_authFailure === fallar) delete puente.gm_authFailure
    }
  }, [key, rendirse])

  useEffect(() => {
    if (!ready || !host.current || mapRef.current) return
    if (typeof google === 'undefined' || !google.maps) return
    try {
      const map = new google.maps.Map(host.current, {
        center,
        zoom,
        mapId,
        colorScheme: theme === 'dark' ? google.maps.ColorScheme.DARK : google.maps.ColorScheme.LIGHT,
        clickableIcons: false,
        gestureHandling: interactive ? 'cooperative' : 'none',
        // Sin los controles de Google que no son de Yvo: tipo de mapa, Street View y pantalla completa.
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        rotateControl: false,
        zoomControl: interactive,
        keyboardShortcuts: interactive,
      })
      map.addListener('click', (event: google.maps.MapMouseEvent) => {
        if (!event.latLng || !onPickRef.current) return
        onPickRef.current({ lat: event.latLng.lat(), lng: event.latLng.lng() })
      })
      mapRef.current = map
    } catch {
      rendirse()
    }
  }, [center, interactive, mapId, ready, rendirse, theme, zoom])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !focus) return
    map.panTo(focus)
    map.setZoom(Math.max(map.getZoom() ?? zoom, 14))
  }, [focus, zoom])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !fitRoute || !route || route.length < 2) return
    const bounds = new google.maps.LatLngBounds()
    route.forEach((point) => bounds.extend(point))
    map.fitBounds(bounds, 40)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitRoute, ready, routeKey])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const clear: Array<() => void> = []
    const casing = brandColor('route-casing')
    const line = brandColor('route')
    const courier = markers.find((marker) => marker.kind === 'courier')

    try {
      if (route && route.length > 1) {
        const { recorrido, pendiente } = partirRuta(route, courier?.position)
        const casingLine = new google.maps.Polyline({
          map,
          path: route,
          strokeColor: casing,
          strokeWeight: 9,
          strokeOpacity: 0.9,
        })
        const traveled = new google.maps.Polyline({
          map,
          path: recorrido,
          strokeColor: line,
          strokeWeight: 5,
          strokeOpacity: 0.35,
        })
        const remaining = new google.maps.Polyline({
          map,
          path: pendiente,
          strokeColor: line,
          strokeWeight: 5,
          strokeOpacity: 1,
        })
        clear.push(() => {
          casingLine.setMap(null)
          traveled.setMap(null)
          remaining.setMap(null)
        })
      }

      for (const marker of markers) {
        const Advanced = google.maps.marker?.AdvancedMarkerElement
        if (Advanced) {
          const content = document.createElement('div')
          content.innerHTML = markerHtml(marker.kind)
          const pin = new Advanced({
            map,
            position: marker.position,
            title: marker.label,
            content,
          })
          clear.push(() => {
            pin.map = null
          })
        } else {
          const pin = new google.maps.Marker({
            map,
            position: marker.position,
            title: marker.label,
          })
          clear.push(() => pin.setMap(null))
        }
      }
    } catch {
      limpiar(clear)
      rendirse()
      return
    }

    return () => limpiar(clear)
  }, [markers, ready, rendirse, route, theme])

  return (
    <div className={cn('h-full min-h-72 overflow-hidden rounded-2xl border border-border', className)}>
      <div ref={host} role="application" aria-label={ariaLabel} className="h-full w-full" />
    </div>
  )
}
