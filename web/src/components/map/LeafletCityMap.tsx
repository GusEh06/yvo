import { useEffect, useMemo } from 'react'
import { MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

import type { MapPoint } from '@/api/types'
import { brandColor } from '@/brand/colors'
import { markerHtml } from '@/components/map/markerHtml'
import { partirRuta } from '@/components/map/partirRuta'
import type { CityMapProps, MapMarker } from '@/components/map/types'
import { PANAMA_CENTER } from '@/domain/geo'
import { useTheme } from '@/components/theme/ThemeProvider'
import { cn } from '@/lib/utils'

function markerIcon(kind: MapMarker['kind']) {
  const courier = kind === 'courier'
  return L.divIcon({
    className: 'yvo-marker',
    html: markerHtml(kind),
    iconSize: courier ? [32, 42] : [18, 18],
    iconAnchor: courier ? [16, 40] : [9, 9],
  })
}

function MapBridge({
  focus,
  onPick,
  route,
  fitRoute,
}: {
  focus?: MapPoint | null
  onPick?: (point: MapPoint) => void
  route?: MapPoint[]
  fitRoute?: boolean
}) {
  const map = useMap()
  const routeKey = route?.map((point) => `${point.lat.toFixed(4)},${point.lng.toFixed(4)}`).join(';')

  useEffect(() => {
    const id = window.setTimeout(() => map.invalidateSize(), 80)
    return () => window.clearTimeout(id)
  }, [map])

  useEffect(() => {
    if (!fitRoute || !route || route.length < 2) return
    const bounds = L.latLngBounds(route.map((point) => [point.lat, point.lng]))
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    map.fitBounds(bounds, { padding: [36, 36], animate: !reduce })
  }, [fitRoute, map, route, routeKey])

  useEffect(() => {
    if (!focus) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    map.flyTo([focus.lat, focus.lng], Math.max(map.getZoom(), 14), { duration: reduce ? 0 : 0.6 })
  }, [focus, map])

  useMapEvents({
    click(event) {
      onPick?.({ lat: event.latlng.lat, lng: event.latlng.lng })
    },
  })

  return null
}

function PointMarker({ marker }: { marker: MapMarker }) {
  const icon = useMemo(() => markerIcon(marker.kind), [marker.kind])
  return (
    <Marker
      position={[marker.position.lat, marker.position.lng]}
      icon={icon}
      title={marker.label}
      keyboard
    />
  )
}

export function LeafletCityMap({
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
}: CityMapProps) {
  const { theme } = useTheme()
  // CARTO ya pide una llave para sus teselas; OpenStreetMap sigue abierto con atribución.
  const tiles = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
  const positions = (route ?? []).map((point) => [point.lat, point.lng] as [number, number])
  const casing = brandColor('route-casing')
  const line = brandColor('route')
  const courier = markers.find((marker) => marker.kind === 'courier')
  const { recorrido, pendiente } = partirRuta(route ?? [], courier?.position)
  const enMapa = (tramo: typeof recorrido) => tramo.map((point) => [point.lat, point.lng] as [number, number])

  return (
    <div className={cn('h-full min-h-72 overflow-hidden rounded-2xl border border-border', onPick && 'cursor-crosshair', className)}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={zoom}
        scrollWheelZoom={false}
        dragging={interactive}
        zoomControl={interactive}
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
          className={theme === 'dark' ? 'yvo-tiles-dark' : undefined}
          maxZoom={19}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        {positions.length > 1 ? (
          <>
            <Polyline positions={positions} pathOptions={{ color: casing, weight: 9, opacity: 0.9 }} />
            {recorrido.length > 1 ? <Polyline positions={enMapa(recorrido)} pathOptions={{ color: line, weight: 5, opacity: 0.35 }} /> : null}
            <Polyline positions={enMapa(pendiente)} pathOptions={{ color: line, weight: 5, opacity: 1 }} />
          </>
        ) : null}
        {markers.map((marker) => (
          <PointMarker key={marker.id} marker={marker} />
        ))}
        <MapBridge focus={focus} onPick={onPick} route={route} fitRoute={fitRoute} />
      </MapContainer>
    </div>
  )
}

