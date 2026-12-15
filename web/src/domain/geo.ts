import type { MapPoint } from '@/api/types'

export const PANAMA_CENTER: MapPoint = { lat: 8.993, lng: -79.519 }

export const CITY_BOUNDS = {
  south: 8.92,
  north: 9.12,
  west: -79.62,
  east: -79.45,
}

export function withinCity(point: MapPoint) {
  return (
    point.lat >= CITY_BOUNDS.south &&
    point.lat <= CITY_BOUNDS.north &&
    point.lng >= CITY_BOUNDS.west &&
    point.lng <= CITY_BOUNDS.east
  )
}

export function haversineMeters(a: MapPoint, b: MapPoint) {
  const earth = 6_371_000
  const lat1 = (a.lat * Math.PI) / 180
  const lat2 = (b.lat * Math.PI) / 180
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * earth * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function buildRoute(from: MapPoint, to: MapPoint, steps = 28): MapPoint[] {
  const points: MapPoint[] = []
  const dx = to.lng - from.lng
  const dy = to.lat - from.lat
  const length = Math.hypot(dx, dy) || 1
  const bend = Math.min(0.012, length * 0.35)

  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps
    const curve = Math.sin(Math.PI * t) * bend
    points.push({
      lat: from.lat + dy * t + (-dx / length) * curve,
      lng: from.lng + dx * t + (dy / length) * curve,
    })
  }

  return points
}

export function pointAlong(route: MapPoint[], progress: number): MapPoint {
  if (route.length === 0) return PANAMA_CENTER
  const clamped = Math.min(1, Math.max(0, progress))
  const scaled = clamped * (route.length - 1)
  const index = Math.floor(scaled)
  const rest = scaled - index
  const start = route[index]
  const end = route[Math.min(index + 1, route.length - 1)]
  return {
    lat: start.lat + (end.lat - start.lat) * rest,
    lng: start.lng + (end.lng - start.lng) * rest,
  }
}
