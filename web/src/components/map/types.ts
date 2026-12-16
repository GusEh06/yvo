import type { MapPoint } from '@/api/types'
import type { YvoAvatarState } from '@/brand/avatar/YvoAvatar'

export type MarkerKind = 'origin' | 'destination' | 'courier'

export type MapMarker = {
  id: string
  position: MapPoint
  kind: MarkerKind
  label: string
  /** Solo el repartidor: rumbo en grados (0 a 360) para girar la gota. */
  heading?: number | null
  /** Solo el repartidor: la cara del avatar (DESIGN.md §5). */
  state?: YvoAvatarState
}

export type CityMapProps = {
  ariaLabel: string
  center?: MapPoint
  zoom?: number
  markers?: MapMarker[]
  /** La polilínea de Routes. Sin ella no se dibuja nada: nunca una recta. */
  route?: MapPoint[]
  interactive?: boolean
  fitRoute?: boolean
  /** La cámara sigue al repartidor con suavidad. */
  follow?: boolean
  onPick?: (point: MapPoint) => void
  focus?: MapPoint | null
  className?: string
}
