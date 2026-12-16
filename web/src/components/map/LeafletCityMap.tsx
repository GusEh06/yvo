import { useCallback, useEffect, useMemo, useRef } from 'react'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

import type { MapPoint } from '@/api/types'
import { elegirPunto } from '@/components/map/interaccion'
import { markerHtml, TAMANO_MARCADOR } from '@/components/map/markerHtml'
import { crearRepartidor, TAMANO_REPARTIDOR } from '@/components/map/repartidor'
import type { CityMapProps, MapMarker } from '@/components/map/types'
import { prefiereMenosMovimiento, useMovimiento } from '@/components/map/useMovimiento'
import { PANAMA_CENTER } from '@/domain/geo'
import { partirRutaEn } from '@/domain/ruta'
import { useTheme } from '@/components/theme/ThemeProvider'
import { cn } from '@/lib/utils'

const enMapa = (tramo: MapPoint[]) => tramo.map((point) => [point.lat, point.lng] as [number, number])

function markerIcon(kind: 'origin' | 'destination') {
  const lado = TAMANO_MARCADOR[kind]
  return L.divIcon({
    className: 'yvo-marker',
    html: markerHtml(kind),
    iconSize: [lado, lado],
    iconAnchor: [lado / 2, lado / 2],
  })
}

function MapBridge({
  focus,
  onPick,
  route,
  fitRoute,
  interactive,
}: {
  focus?: MapPoint | null
  onPick?: (point: MapPoint) => void
  route?: MapPoint[]
  fitRoute?: boolean
  interactive: boolean
}) {
  const map = useMap()
  const routeKey = route?.map((point) => `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`).join(';')
  const routeRef = useRef(route)

  useEffect(() => {
    routeRef.current = route
  }, [route])

  useEffect(() => {
    const id = window.setTimeout(() => map.invalidateSize(), 80)
    return () => window.clearTimeout(id)
  }, [map])

  // Nota de AsisQA en #104: interactive se aplica también después de crear el mapa.
  useEffect(() => {
    const manejadores = [map.dragging, map.doubleClickZoom, map.touchZoom, map.keyboard]
    for (const manejador of manejadores) {
      if (!manejador) continue
      if (interactive) manejador.enable()
      else manejador.disable()
    }
    if (!interactive) return
    const zoom = L.control.zoom({ position: 'topleft' }).addTo(map)
    return () => {
      zoom.remove()
    }
  }, [interactive, map])

  useEffect(() => {
    const ruta = routeRef.current
    if (!fitRoute || !ruta || ruta.length < 2) return
    const bounds = L.latLngBounds(enMapa(ruta))
    map.fitBounds(bounds, { padding: [40, 40], animate: !prefiereMenosMovimiento() })
  }, [fitRoute, map, routeKey])

  useEffect(() => {
    if (!focus) return
    map.flyTo([focus.lat, focus.lng], Math.max(map.getZoom(), 14), { duration: prefiereMenosMovimiento() ? 0 : 0.6 })
  }, [focus, map])

  useMapEvents({
    click(event) {
      elegirPunto(interactive, onPick, { lat: event.latlng.lat, lng: event.latlng.lng })
    },
  })

  return null
}

/** La ruta (recorrido sólido, lo que falta punteado) y el avatar del repartidor, movidos cuadro a cuadro. */
function RutaYRepartidor({ route, courier, follow }: { route: MapPoint[]; courier?: MapMarker; follow: boolean }) {
  const map = useMap()
  const { theme } = useTheme()
  const rutaRef = useRef(route)
  const cursorRef = useRef<MapPoint | null>(null)
  const lineas = useRef<{ resto: L.Polyline; hecho: L.Polyline } | null>(null)
  const repartidor = useRef<{ figura: ReturnType<typeof crearRepartidor>; pin: L.Marker } | null>(null)
  const pausa = useRef(0)
  const seguido = useRef(false)
  const hayRepartidor = Boolean(courier)
  const routeKey = route.map((point) => point.lat.toFixed(5) + ',' + point.lng.toFixed(5)).join(';')

  const pintarRuta = useCallback(() => {
    const actuales = lineas.current
    if (!actuales) return
    const { recorrido, pendiente } = partirRutaEn(rutaRef.current, cursorRef.current)
    actuales.resto.setLatLngs(rutaRef.current.length > 1 ? enMapa(pendiente) : [])
    actuales.hecho.setLatLngs(recorrido.length > 1 ? enMapa(recorrido) : [])
  }, [])

  useEffect(() => {
    const resto = L.polyline([], { className: 'yvo-ruta-resto', interactive: false }).addTo(map)
    const hecho = L.polyline([], { className: 'yvo-ruta-hecha', interactive: false }).addTo(map)
    lineas.current = { resto, hecho }
    pintarRuta()
    const arrastre = () => {
      pausa.current = Date.now() + 8000
    }
    map.on('dragstart', arrastre)
    return () => {
      map.off('dragstart', arrastre)
      resto.remove()
      hecho.remove()
      lineas.current = null
    }
  }, [map, pintarRuta])

  useEffect(() => {
    rutaRef.current = route
    pintarRuta()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, pintarRuta])

  useEffect(() => {
    if (!hayRepartidor) return
    const figura = crearRepartidor()
    const icono = L.divIcon({
      className: 'yvo-marker',
      html: figura.el,
      iconSize: [TAMANO_REPARTIDOR, TAMANO_REPARTIDOR],
      iconAnchor: [TAMANO_REPARTIDOR / 2, TAMANO_REPARTIDOR / 2],
    })
    const inicio = cursorRef.current ?? map.getCenter()
    const pin = L.marker(inicio, { icon: icono, keyboard: false, interactive: false, zIndexOffset: 1000 })
    if (cursorRef.current) pin.addTo(map)
    repartidor.current = { figura, pin }
    return () => {
      pin.remove()
      figura.quitar()
      repartidor.current = null
    }
  }, [hayRepartidor, map])

  const estado = courier?.state ?? 'enRoute'
  const etiqueta = courier?.label ?? ''
  useEffect(() => {
    repartidor.current?.figura.pintar(estado, theme === 'dark' ? 'dark' : 'light', etiqueta)
  }, [estado, etiqueta, hayRepartidor, theme])

  const aplicar = useCallback(
    (punto: MapPoint | null, giro: number) => {
      cursorRef.current = punto
      const actual = repartidor.current
      if (actual && punto) {
        actual.pin.setLatLng(punto)
        if (!map.hasLayer(actual.pin)) actual.pin.addTo(map)
        actual.figura.girar(giro)
      }
      pintarRuta()
    },
    [map, pintarRuta],
  )
  // La punta mira hacia la ruta por delante; el heading del marco es el respaldo (#119).
  const movimiento = useMovimiento(courier?.position, courier?.heading, aplicar, undefined, route)

  useEffect(() => {
    if (movimiento.current) aplicar(movimiento.current, 0)
  }, [aplicar, hayRepartidor, movimiento])

  const lat = courier?.position.lat
  const lng = courier?.position.lng
  useEffect(() => {
    if (!follow || lat === undefined || lng === undefined || Date.now() < pausa.current) return
    const reduce = prefiereMenosMovimiento()
    if (!seguido.current) {
      seguido.current = true
      map.setView([lat, lng], Math.max(map.getZoom(), 15), { animate: !reduce })
      return
    }
    map.panTo([lat, lng], { animate: !reduce, duration: 1, easeLinearity: 1 })
  }, [follow, lat, lng, map])

  return null
}

function PointMarker({ marker }: { marker: MapMarker }) {
  const kind = marker.kind === 'origin' ? 'origin' : 'destination'
  const icon = useMemo(() => markerIcon(kind), [kind])
  return <Marker position={[marker.position.lat, marker.position.lng]} icon={icon} title={marker.label} keyboard={false} />
}

export function LeafletCityMap({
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
}: CityMapProps) {
  const { theme } = useTheme()
  // CARTO ya pide una llave para sus teselas; OpenStreetMap sigue abierto con atribución.
  const tiles = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
  const courier = markers.find((marker) => marker.kind === 'courier')

  return (
    <div className={cn('h-full min-h-72 overflow-hidden rounded-2xl border border-border', onPick && interactive && 'cursor-crosshair', className)}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={zoom}
        scrollWheelZoom={false}
        dragging={interactive}
        zoomControl={false}
        doubleClickZoom={interactive}
        touchZoom={interactive}
        boxZoom={false}
        keyboard={interactive}
        attributionControl
        aria-label={ariaLabel}
        className="h-full w-full"
      >
        <TileLayer
          key={theme}
          url={tiles}
          className={theme === 'dark' ? 'yvo-tiles-dark' : 'yvo-tiles-light'}
          maxZoom={19}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <RutaYRepartidor route={route ?? []} courier={courier} follow={follow} />
        {markers
          .filter((marker) => marker.kind !== 'courier')
          .map((marker) => (
            <PointMarker key={marker.id} marker={marker} />
          ))}
        <MapBridge focus={focus} onPick={onPick} route={route} fitRoute={fitRoute && !(follow && courier)} interactive={interactive} />
      </MapContainer>
    </div>
  )
}
