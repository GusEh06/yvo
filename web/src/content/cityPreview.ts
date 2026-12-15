import { buildRoute, pointAlong } from '@/domain/geo'
import { placeById } from '@/domain/places'

const origin = placeById('obarrio')
const destination = placeById('costa-del-este')
const route = buildRoute(origin, destination)

export const cityPreview = {
  caption: 'Un recorrido de muestra, de Obarrio a Costa del Este.',
  route,
  markers: [
    {
      id: 'origin',
      position: { lat: origin.lat, lng: origin.lng },
      kind: 'origin' as const,
      label: 'Sale de Obarrio',
    },
    {
      id: 'destination',
      position: { lat: destination.lat, lng: destination.lng },
      kind: 'destination' as const,
      label: 'Llega a Costa del Este',
    },
    {
      id: 'courier',
      position: pointAlong(route, 0.42),
      kind: 'courier' as const,
      label: 'Repartidor de muestra',
    },
  ],
}
