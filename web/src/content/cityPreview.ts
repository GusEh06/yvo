import { RUTA_OBARRIO_CASCO } from '@/contrato/rutaDemo'
import { pointAlong } from '@/domain/geo'
import { rumboEntre } from '@/domain/ruta'

// La misma polilínea de Routes que usa la demo: la muestra sigue calles de verdad, no una curva inventada.
const route = RUTA_OBARRIO_CASCO
const origin = route[0]
const destination = route[route.length - 1]
const courier = pointAlong(route, 0.42)

export const cityPreview = {
  caption: 'Un recorrido de muestra, de Obarrio al Casco Antiguo.',
  route,
  markers: [
    {
      id: 'origin',
      position: origin,
      kind: 'origin' as const,
      label: 'Sale de Obarrio',
    },
    {
      id: 'destination',
      position: destination,
      kind: 'destination' as const,
      label: 'Llega al Casco Antiguo',
    },
    {
      id: 'courier',
      position: courier,
      kind: 'courier' as const,
      label: 'Repartidor de muestra',
      heading: rumboEntre(courier, pointAlong(route, 0.45)),
      state: 'enRoute' as const,
    },
  ],
}
