import { useEffect, useRef, useState } from 'react'

import { brandColor } from '@/brand/colors'
import { loadGoogleMaps } from '@/components/map/googleLoader'
import { markerHtml } from '@/components/map/markerHtml'
import type { CityMapProps } from '@/components/map/types'
import { useTheme } from '@/components/theme/ThemeProvider'
import { PANAMA_CENTER } from '@/domain/geo'
import { cn } from '@/lib/utils'

export function GoogleCityMap({
  ariaLabel,
  center = PANAMA_CENTER,
  zoom = 12,
  markers = [],
  route,
  onPick,
  focus,
  className,
  onUnavailable,
}: CityMapProps & { onUnavailable: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const mapRef = useRef<google.maps.Map | null>(null)
  const onPickRef = useRef(onPick)
  const gaveUp = useRef(false)
  const [ready, setReady] = useState(false)
  const { theme } = useTheme()
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? ''
  const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID ?? ''

  useEffect(() => {
    onPickRef.current = onPick
  }, [onPick])

  useEffect(() => {
    let cancelled = false
    const fallar = () => {
      if (cancelled || gaveUp.current) return
      gaveUp.current = true
      onUnavailable()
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
  }, [key, onUnavailable])

  useEffect(() => {
    if (!ready || !host.current || mapRef.current) return
    if (typeof google === 'undefined' || !google.maps) return
    const map = new google.maps.Map(host.current, {
      center,
      zoom,
      mapId,
      colorScheme: theme === 'dark' ? google.maps.ColorScheme.DARK : google.maps.ColorScheme.LIGHT,
      clickableIcons: false,
      gestureHandling: 'cooperative',
    })
    map.addListener('click', (event: google.maps.MapMouseEvent) => {
      if (!event.latLng || !onPickRef.current) return
      onPickRef.current({ lat: event.latLng.lat(), lng: event.latLng.lng() })
    })
    mapRef.current = map
  }, [center, mapId, ready, theme, zoom])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !focus) return
    map.panTo(focus)
    map.setZoom(Math.max(map.getZoom() ?? zoom, 14))
  }, [focus, zoom])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const clear: Array<() => void> = []
    const casing = brandColor('route-casing')
    const line = brandColor('route')

    if (route && route.length > 1) {
      const casingLine = new google.maps.Polyline({
        map,
        path: route,
        strokeColor: casing,
        strokeWeight: 8,
        strokeOpacity: 0.85,
      })
      const routeLine = new google.maps.Polyline({
        map,
        path: route,
        strokeColor: line,
        strokeWeight: 4,
      })
      clear.push(() => {
        casingLine.setMap(null)
        routeLine.setMap(null)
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

    return () => {
      clear.forEach((remove) => remove())
    }
  }, [markers, ready, route, theme])

  return (
    <div className={cn('h-full min-h-72 overflow-hidden rounded-2xl border border-border', className)}>
      <div ref={host} role="application" aria-label={ariaLabel} className="h-full w-full" />
    </div>
  )
}
