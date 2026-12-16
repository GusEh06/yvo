import { describe, expect, it } from 'vitest'

import { partirRuta } from '@/components/map/partirRuta'

const ruta = [
  { lat: 8.98, lng: -79.52 },
  { lat: 8.97, lng: -79.53 },
  { lat: 8.96, lng: -79.54 },
  { lat: 8.95, lng: -79.55 },
]

describe('partirRuta', () => {
  it('sin repartidor, toda la ruta queda por recorrer', () => {
    expect(partirRuta(ruta)).toEqual({ recorrido: [], pendiente: ruta })
    expect(partirRuta(ruta, null).recorrido).toEqual([])
  })

  it('corta en el punto más cercano y comparte ese punto', () => {
    const { recorrido, pendiente } = partirRuta(ruta, { lat: 8.961, lng: -79.541 })
    expect(recorrido).toEqual(ruta.slice(0, 3))
    expect(pendiente).toEqual(ruta.slice(2))
  })

  it('si está en la salida no hay tramo recorrido', () => {
    expect(partirRuta(ruta, ruta[0]).recorrido).toEqual([])
  })

  it('una ruta de un solo punto no se parte', () => {
    expect(partirRuta([ruta[0]], ruta[0]).pendiente).toEqual([ruta[0]])
  })
})
