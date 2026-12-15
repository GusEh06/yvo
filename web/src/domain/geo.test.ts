import { describe, expect, it } from 'vitest'

import { buildRoute, pointAlong, withinCity } from '@/domain/geo'

describe('withinCity', () => {
  it('cubre un punto de la ciudad y deja fuera el interior', () => {
    expect(withinCity({ lat: 8.99, lng: -79.52 })).toBe(true)
    expect(withinCity({ lat: 7.2, lng: -79.5 })).toBe(false)
  })
})

describe('pointAlong', () => {
  it('empieza en el origen, termina en el destino y avanza entre los dos', () => {
    const route = buildRoute({ lat: 8.98, lng: -79.52 }, { lat: 9.01, lng: -79.47 })
    const start = pointAlong(route, 0)
    const end = pointAlong(route, 1)
    const middle = pointAlong(route, 0.5)

    expect(start).toEqual(route[0])
    expect(end).toEqual(route[route.length - 1])
    expect(middle.lat).toBeGreaterThan(Math.min(start.lat, end.lat))
    expect(middle.lat).toBeLessThan(Math.max(start.lat, end.lat))
  })
})
