import { useCallback, useEffect, useRef, useState } from 'react'

import type { MapPoint } from '@/api/types'
import { crearCapaRuta, type CapaRuta } from '@/components/map/capaRutaGoogle'
import { loadGoogleMaps } from '@/components/map/googleLoader'
import { elegirPunto, opcionesInteraccion } from '@/components/map/interaccion'
import { markerHtml } from '@/components/map/markerHtml'
import { crearRepartidor, type Repartidor } from '@/components/map/repartidor'
import type { CityMapProps } from '@/components/map/types'
import { prefiereMenosMovimiento, useMovimiento } from '@/components/map/useMovimiento'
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

// Mientras el estilo de marca no esté asociado al Map ID en Google Cloud, un tinte lo aproxima (docs/maps/README.md).
const estiloListo = import.meta.env.VITE_GOOGLE_MAPS_ESTILO_LISTO === 'true'
// Si la persona mueve el mapa, la cámara deja de seguir un rato.
const PAUSA_SEGUIR_MS = 8000

export function GoogleCityMap({
  ariaLabel,
  center = PANAMA_CENTER,
  zoom = 12,
  markers = [],
  route,
  interactive = true,
  fitRoute = true,
  follow = false,
  onPick,
  focus,
  className,
  onUnavailable,
}: CityMapProps & { onUnavailable: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const mapRef = useRef<google.maps.Map | null>(null)
  const onPickRef = useRef(onPick)
  const interactiveRef = useRef(interactive)
  const onUnavailableRef = useRef(onUnavailable)
  const gaveUp = useRef(false)
  const capaRef = useRef<CapaRuta | null>(null)
  const rutaRef = useRef<MapPoint[]>(route ?? [])
  const cursorRef = useRef<MapPoint | null>(null)
  const repartidorRef = useRef<{ figura: Repartidor; pin: google.maps.marker.AdvancedMarkerElement } | null>(null)
  const pausaRef = useRef(0)
  const seguidoRef = useRef(false)
  const [ready, setReady] = useState(false)
  const [mapa, setMapa] = useState<google.maps.Map | null>(null)
  const { theme } = useTheme()
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? ''
  const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID ?? ''
  const routeKey = route?.map((point) => point.lat.toFixed(5) + ',' + point.lng.toFixed(5)).join(';') ?? ''
  const courier = markers.find((marker) => marker.kind === 'courier')
  const fijos = markers.filter((marker) => marker.kind !== 'courier')
  const fijosKey = fijos.map((marker) => marker.kind + marker.position.lat.toFixed(5) + marker.position.lng.toFixed(5) + marker.label).join(';')
  const hayRepartidor = Boolean(courier)

  useEffect(() => {
    onPickRef.current = onPick
    interactiveRef.current = interactive
    onUnavailableRef.current = onUnavailable
    rutaRef.current = route ?? []
  }, [interactive, onPick, onUnavailable, route])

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
        ...opcionesInteraccion(interactiveRef.current),
        // Sin los controles de Google que no son de Yvo: tipo de mapa, Street View y pantalla completa.
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        rotateControl: false,
        cameraControl: false,
      })
      map.addListener('click', (event: google.maps.MapMouseEvent) => {
        const point = event.latLng ? { lat: event.latLng.lat(), lng: event.latLng.lng() } : null
        elegirPunto(interactiveRef.current, onPickRef.current, point)
      })
      map.addListener('dragstart', () => {
        pausaRef.current = Date.now() + PAUSA_SEGUIR_MS
      })
      mapRef.current = map
      setMapa(map)
    } catch {
      rendirse()
    }
  }, [center, mapId, ready, rendirse, theme, zoom])

  // Nota de AsisQA en #104: interactive se aplica también después de crear el mapa.
  useEffect(() => {
    mapa?.setOptions(opcionesInteraccion(interactive))
  }, [interactive, mapa])

  useEffect(() => {
    if (!mapa || !focus) return
    mapa.panTo(focus)
    mapa.setZoom(Math.max(mapa.getZoom() ?? zoom, 14))
  }, [focus, mapa, zoom])

  const siguiendo = follow && hayRepartidor
  useEffect(() => {
    if (!mapa || !fitRoute || siguiendo) return
    const ruta = rutaRef.current
    if (ruta.length < 2) return
    const bounds = new google.maps.LatLngBounds()
    ruta.forEach((point) => bounds.extend(point))
    mapa.fitBounds(bounds, 48)
  }, [fitRoute, mapa, routeKey, siguiendo])

  // La ruta va en una capa propia: lo recorrido sólido en magenta y lo que falta punteado, como en el mockup.
  useEffect(() => {
    if (!mapa) return
    let capa: CapaRuta | null = null
    try {
      capa = crearCapaRuta(mapa)
      capaRef.current = capa
      capa.poner(rutaRef.current, cursorRef.current)
    } catch {
      rendirse()
    }
    return () => {
      capaRef.current = null
      if (capa) limpiar([capa.quitar])
    }
  }, [mapa, rendirse])

  useEffect(() => {
    capaRef.current?.poner(rutaRef.current, cursorRef.current)
  }, [routeKey])

  useEffect(() => {
    if (!mapa || fijos.length === 0) return
    const clear: Array<() => void> = []
    try {
      for (const marker of fijos) {
        const Advanced = google.maps.marker?.AdvancedMarkerElement
        if (!Advanced) continue
        const content = document.createElement('div')
        content.className = 'yvo-pin'
        content.innerHTML = markerHtml(marker.kind === 'origin' ? 'origin' : 'destination')
        const pin = new Advanced({ map: mapa, position: marker.position, title: marker.label, content, zIndex: 1 })
        clear.push(() => {
          pin.map = null
        })
      }
    } catch {
      limpiar(clear)
      rendirse()
      return
    }
    return () => limpiar(clear)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fijosKey, mapa, rendirse])

  useEffect(() => {
    if (!mapa || !hayRepartidor) return
    const Advanced = google.maps.marker?.AdvancedMarkerElement
    if (!Advanced) return
    const figura = crearRepartidor()
    // Google ancla el contenido por abajo; el avatar va centrado en la posición.
    figura.el.classList.add('yvo-courier-google')
    try {
      const pin = new Advanced({ map: mapa, position: cursorRef.current, content: figura.el, zIndex: 10 })
      repartidorRef.current = { figura, pin }
    } catch {
      figura.quitar()
      rendirse()
      return
    }
    return () => {
      const actual = repartidorRef.current
      repartidorRef.current = null
      if (actual) {
        limpiar([
          () => {
            actual.pin.map = null
          },
        ])
        actual.figura.quitar()
      }
    }
  }, [hayRepartidor, mapa, rendirse])

  const estado = courier?.state ?? 'enRoute'
  const etiqueta = courier?.label ?? ''
  useEffect(() => {
    repartidorRef.current?.figura.pintar(estado, theme === 'dark' ? 'dark' : 'light', etiqueta)
  }, [estado, etiqueta, hayRepartidor, mapa, theme])

  const aplicar = useCallback((punto: MapPoint | null, giro: number) => {
    cursorRef.current = punto
    const actual = repartidorRef.current
    if (actual && punto) {
      actual.pin.position = punto
      actual.figura.girar(giro)
    }
    capaRef.current?.poner(rutaRef.current, punto)
  }, [])
  // La punta mira hacia la ruta por delante; el heading del marco es el respaldo (#119).
  const movimiento = useMovimiento(courier?.position, courier?.heading, aplicar, undefined, route)

  // Al montar el repartidor, se pone donde ya va.
  useEffect(() => {
    if (movimiento.current) aplicar(movimiento.current, 0)
  }, [aplicar, hayRepartidor, mapa, movimiento])

  const destinoLat = courier?.position.lat
  const destinoLng = courier?.position.lng
  useEffect(() => {
    if (!mapa || !follow || destinoLat === undefined || destinoLng === undefined) return
    if (Date.now() < pausaRef.current) return
    const meta = { lat: destinoLat, lng: destinoLng }
    if (!seguidoRef.current || prefiereMenosMovimiento()) {
      seguidoRef.current = true
      mapa.setCenter(meta)
      mapa.setZoom(Math.max(mapa.getZoom() ?? zoom, 15))
      return
    }
    mapa.panTo(meta)
  }, [destinoLat, destinoLng, follow, mapa, zoom])

  return (
    <div className={cn('h-full min-h-72 overflow-hidden rounded-2xl border border-border', !estiloListo && 'yvo-gmap-tinte', className)}>
      <div ref={host} role="application" aria-label={ariaLabel} className="h-full w-full" />
    </div>
  )
}
