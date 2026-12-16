import { describe, expect, it } from 'vitest'

import { metrosRestantes, partirRutaEn, polilineaDe, rumboEntre } from '@/domain/ruta'

const ruta = [
  { lat: 8.98, lng: -79.52 },
  { lat: 8.97, lng: -79.52 },
  { lat: 8.96, lng: -79.52 },
]

describe('polilineaDe', () => {
  it('acepta la lista de hoy y ruta.polyline del contrato nuevo', () => {
    expect(polilineaDe(ruta)).toEqual(ruta)
    expect(polilineaDe({ polyline: ruta })).toEqual(ruta)
  })

  it('sin polilínea no inventa una recta', () => {
    expect(polilineaDe(null)).toEqual([])
    expect(polilineaDe(undefined)).toEqual([])
    expect(polilineaDe({ polyline: null })).toEqual([])
    expect(polilineaDe([])).toEqual([])
  })
})

describe('partirRutaEn', () => {
  it('sin repartidor todo queda por recorrer', () => {
    expect(partirRutaEn(ruta)).toEqual({ recorrido: [], pendiente: ruta })
  })

  it('corta en el punto proyectado y lo comparte', () => {
    const { recorrido, pendiente } = partirRutaEn(ruta, { lat: 8.975, lng: -79.5201 })
    expect(recorrido).toHaveLength(2)
    expect(recorrido[1].lat).toBeCloseTo(8.975, 6)
    expect(recorrido[1].lng).toBeCloseTo(-79.52, 6)
    expect(pendiente[0]).toEqual(recorrido[1])
    expect(pendiente.slice(1)).toEqual(ruta.slice(1))
  })

  it('al final, lo que falta es un solo punto repetido', () => {
    const { pendiente } = partirRutaEn(ruta, ruta[2])
    expect(metrosRestantes(ruta, ruta[2])).toBeCloseTo(0, 3)
    expect(pendiente.at(-1)).toEqual(ruta[2])
  })
})

describe('rumboEntre', () => {
  it('cuenta desde el norte en sentido horario', () => {
    expect(rumboEntre({ lat: 8.9, lng: -79.5 }, { lat: 9, lng: -79.5 })).toBeCloseTo(0, 3)
    expect(rumboEntre({ lat: 8.9, lng: -79.5 }, { lat: 8.9, lng: -79.4 })).toBeCloseTo(90, 0)
    expect(rumboEntre({ lat: 9, lng: -79.5 }, { lat: 8.9, lng: -79.5 })).toBeCloseTo(180, 3)
  })
})
