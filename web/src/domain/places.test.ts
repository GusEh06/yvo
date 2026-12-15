import { describe, expect, it } from 'vitest'

import { lugarDeDireccion, stopEnPunto } from '@/domain/places'

describe('stopEnPunto', () => {
  it('toma el lugar conocido a menos de 500 m', () => {
    const stop = stopEnPunto({ lat: 8.9838, lng: -79.5198 })
    expect(stop.label).toBe('Obarrio')
    expect(stop.placeId).toBe('obarrio')
  })

  it('si no hay ninguno cerca, deja el punto con sus coordenadas', () => {
    expect(stopEnPunto({ lat: 9.1, lng: -79.5 })).toEqual({ label: 'Punto en el mapa', address: '9.1000, -79.5000', lat: 9.1, lng: -79.5 })
  })

  it('fuera de la ciudad no vale', () => {
    expect(() => stopEnPunto({ lat: 8.5, lng: -79.5 })).toThrow('Ese punto queda fuera de la ciudad.')
  })
})

describe('lugarDeDireccion', () => {
  it('convierte la dirección del API en un lugar de la lista, con el barrio como nombre', () => {
    const lugar = lugarDeDireccion({ direccion: 'Calle 50, Obarrio', referencia: null, barrio: 'Obarrio', lat: 8.9824, lng: -79.5196 })
    expect(lugar).toMatchObject({ id: 'geo-8.98240_-79.51960', label: 'Obarrio', address: 'Calle 50, Obarrio', area: 'Obarrio' })
  })

  it('sin barrio, usa la dirección', () => {
    expect(lugarDeDireccion({ direccion: 'Plaza Mayor', referencia: null, barrio: '', lat: 9, lng: -79.5 }).label).toBe('Plaza Mayor')
  })
})
