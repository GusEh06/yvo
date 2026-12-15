import { ApiError } from '@/api/errors'
import type { MapPoint, Place, Stop } from '@/api/types'
import type { Direccion } from '@/contrato/tipos'
import { haversineMeters, withinCity } from '@/domain/geo'

export const places: Place[] = [
  {
    id: 'casco',
    label: 'Casco Antiguo',
    address: 'Plaza de la Catedral, San Felipe',
    area: 'San Felipe',
    lat: 8.9521,
    lng: -79.5348,
    aliases: ['casco viejo', 'san felipe'],
  },
  {
    id: 'santa-ana',
    label: 'Santa Ana',
    address: 'Avenida Central, Santa Ana',
    area: 'Santa Ana',
    lat: 8.9578,
    lng: -79.5432,
  },
  {
    id: 'cangrejo',
    label: 'El Cangrejo',
    address: 'Vía Argentina, El Cangrejo',
    area: 'El Cangrejo',
    lat: 8.9886,
    lng: -79.5286,
    aliases: ['via argentina'],
  },
  {
    id: 'obarrio',
    label: 'Obarrio',
    address: 'Calle 50 con Vía Brasil, Obarrio',
    area: 'Obarrio',
    lat: 8.9838,
    lng: -79.5196,
    aliases: ['calle 50'],
  },
  {
    id: 'san-francisco',
    label: 'San Francisco',
    address: 'Calle 50 con Vía España, San Francisco',
    area: 'San Francisco',
    lat: 8.9924,
    lng: -79.5118,
    aliases: ['via españa', 'vía españa'],
  },
  {
    id: 'punta-pacifica',
    label: 'Punta Pacífica',
    address: 'Boulevard Punta Pacífica',
    area: 'Punta Pacífica',
    lat: 8.9754,
    lng: -79.5172,
  },
  {
    id: 'multiplaza',
    label: 'Multiplaza',
    address: 'Vía Israel, Multiplaza',
    area: 'San Francisco',
    lat: 8.9862,
    lng: -79.5074,
  },
  {
    id: 'albrook',
    label: 'Albrook',
    address: 'Terminal de Albrook',
    area: 'Ancón',
    lat: 8.9736,
    lng: -79.5524,
  },
  {
    id: 'parque-omar',
    label: 'Parque Omar',
    address: 'Vía España, Parque Omar',
    area: 'San Francisco',
    lat: 8.9846,
    lng: -79.5358,
  },
  {
    id: 'costa-del-este',
    label: 'Costa del Este',
    address: 'Town Center, Costa del Este',
    area: 'Costa del Este',
    lat: 9.0144,
    lng: -79.4658,
    aliases: ['town center'],
  },
  {
    id: 'bethania',
    label: 'Bethania',
    address: 'Vía España, Bethania',
    area: 'Bethania',
    lat: 9.0168,
    lng: -79.5284,
  },
  {
    id: 'rio-abajo',
    label: 'Río Abajo',
    address: 'Vía Ricardo J. Alfaro, Río Abajo',
    area: 'Río Abajo',
    lat: 9.0212,
    lng: -79.4982,
    aliases: ['tumba muerto'],
  },
  {
    id: 'clayton',
    label: 'Clayton',
    address: 'Ciudad del Saber, Clayton',
    area: 'Ancón',
    lat: 9.0004,
    lng: -79.5832,
    aliases: ['ciudad del saber'],
  },
  {
    id: 'panama-viejo',
    label: 'Panamá Viejo',
    address: 'Plaza Mayor, Panamá Viejo',
    area: 'Panamá Viejo',
    lat: 9.0062,
    lng: -79.4854,
  },
]

export function placeById(id: string) {
  const place = places.find((item) => item.id === id)
  if (!place) throw new Error(`No existe el lugar ${id}.`)
  return place
}

export function stopFromPlace(place: Place): Stop {
  return {
    placeId: place.id,
    label: place.label,
    address: place.address,
    lat: place.lat,
    lng: place.lng,
  }
}

function fold(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

export function searchPlaceList(query: string) {
  const needle = fold(query.trim())
  if (!needle) return []
  return places.filter((place) => {
    const haystack = [place.label, place.address, place.area, ...(place.aliases ?? [])]
      .map(fold)
      .join(' ')
    return haystack.includes(needle)
  })
}

export function nearestPlace(point: MapPoint, maxMeters = 500) {
  let best: Place | null = null
  let bestDistance = maxMeters
  for (const place of places) {
    const distance = haversineMeters(point, place)
    if (distance <= bestDistance) {
      best = place
      bestDistance = distance
    }
  }
  return best
}

/** El lugar conocido a menos de 500 m, o el punto tal cual si no hay ninguno. Fuera de la ciudad no se acepta. */
export function stopEnPunto(point: MapPoint): Stop {
  if (!withinCity(point)) throw new ApiError('Ese punto queda fuera de la ciudad.')
  const cerca = nearestPlace(point)
  if (cerca) return stopFromPlace(cerca)
  return {
    label: 'Punto en el mapa',
    address: point.lat.toFixed(4) + ', ' + point.lng.toFixed(4),
    lat: point.lat,
    lng: point.lng,
  }
}

/** Una dirección geocodificada por el API, con la forma de un lugar de la lista. */
export function lugarDeDireccion(direccion: Direccion): Place {
  return {
    id: 'geo-' + direccion.lat.toFixed(5) + '_' + direccion.lng.toFixed(5),
    label: direccion.barrio || direccion.direccion,
    address: direccion.direccion,
    area: direccion.barrio,
    lat: direccion.lat,
    lng: direccion.lng,
  }
}
