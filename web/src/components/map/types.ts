import type { MapPoint } from '@/api/types'

export type MarkerKind = 'origin' | 'destination' | 'courier'

export type MapMarker = {
  id: string
  position: MapPoint
  kind: MarkerKind
  label: string
}

export type CityMapProps = {
  ariaLabel: string
  center?: MapPoint
  zoom?: number
  markers?: MapMarker[]
  route?: MapPoint[]
  interactive?: boolean
  fitRoute?: boolean
  onPick?: (point: MapPoint) => void
  focus?: MapPoint | null
  className?: string
}
