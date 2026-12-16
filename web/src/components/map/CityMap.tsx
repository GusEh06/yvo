import { Component, type ReactNode, useState } from 'react'

import { GoogleCityMap } from '@/components/map/GoogleCityMap'
import { hasGoogleMaps } from '@/components/map/googleLoader'
import { LeafletCityMap } from '@/components/map/LeafletCityMap'
import type { CityMapProps } from '@/components/map/types'
import { useTheme } from '@/components/theme/ThemeProvider'

type BoundaryProps = {
  children: ReactNode
  onError?: () => void
}

type BoundaryState = { failed: boolean }

class MapErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failed: false }

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onError?.()
  }

  render() {
    if (this.state.failed) {
      return <p className="text-lg">No pudimos dibujar el mapa.</p>
    }
    return this.props.children
  }
}

export function CityMap(props: CityMapProps) {
  const [mode, setMode] = useState<'google' | 'leaflet'>(hasGoogleMaps() ? 'google' : 'leaflet')
  const { theme } = useTheme()

  if (mode === 'google') {
    return (
      <MapErrorBoundary key="google" onError={() => setMode('leaflet')}>
        <GoogleCityMap key={theme} {...props} onUnavailable={() => setMode('leaflet')} />
      </MapErrorBoundary>
    )
  }

  return (
    <MapErrorBoundary key="leaflet">
      <LeafletCityMap {...props} />
    </MapErrorBoundary>
  )
}

export type { CityMapProps, MapMarker } from '@/components/map/types'

