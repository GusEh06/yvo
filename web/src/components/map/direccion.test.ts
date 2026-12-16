import { describe, expect, it } from 'vitest'

import { ADELANTE_MIN_M, anguloAvatar, bearing, OFFSET_PUNTA_SVG, puntoAdelante, rotacionCorta, rumboEnRuta } from '@/components/map/direccion'

const centro = { lat: 8.97, lng: -79.53 }
const paso = 0.01

describe('bearing', () => {
  it('N, E, S y O', () => {
    expect(bearing(centro, { lat: centro.lat + paso, lng: centro.lng })).toBeCloseTo(0, 3)
    expect(bearing(centro, { lat: centro.lat, lng: centro.lng + paso })).toBeCloseTo(90, 1)
    expect(bearing(centro, { lat: centro.lat - paso, lng: centro.lng })).toBeCloseTo(180, 3)
    expect(bearing(centro, { lat: centro.lat, lng: centro.lng - paso })).toBeCloseTo(270, 1)
  })
})

describe('anguloAvatar', () => {
  it('resta el offset de la punta, que en reposo mira al noreste', () => {
    expect(OFFSET_PUNTA_SVG).toBe(45)
    expect(anguloAvatar(45)).toBe(0)
    expect(anguloAvatar(0)).toBe(315)
    expect(anguloAvatar(90)).toBe(45)
    expect(anguloAvatar(180)).toBe(135)
    expect(anguloAvatar(270)).toBe(225)
  })
})

describe('rotacionCorta', () => {
  it('sin giro anterior toma el objetivo', () => {
    expect(rotacionCorta(null, 135)).toBe(135)
  })

  it('cruza de 350° a 10° girando 20°, no 340°', () => {
    expect(rotacionCorta(350, 10)).toBe(370)
    expect(rotacionCorta(10, 350)).toBe(-10)
    expect(rotacionCorta(370, 350)).toBe(350)
  })

  it('media vuelta queda en ±180', () => {
    expect(Math.abs(rotacionCorta(0, 180))).toBe(180)
  })
})

describe('rumbo según la ruta', () => {
  // Una ruta que baja (sur) y luego dobla al este.
  const baja = [
    { lat: 8.99, lng: -79.53 },
    { lat: 8.98, lng: -79.53 },
    { lat: 8.97, lng: -79.53 },
    { lat: 8.97, lng: -79.52 },
  ]

  it('bajando, la punta apunta al sur y no a lo ya recorrido', () => {
    const rumbo = rumboEnRuta(baja, { lat: 8.985, lng: -79.5301 })
    // La posición está ~10 m al oeste de la línea: el rumbo sale de ahí al punto de adelante, casi sur.
    expect(Math.abs((rumbo ?? 0) - 180)).toBeLessThan(3)
    expect(Math.abs(anguloAvatar(rumbo ?? 0) - 135)).toBeLessThan(3)
  })

  it('tras la esquina apunta al este', () => {
    expect(Math.abs((rumboEnRuta(baja, { lat: 8.9701, lng: -79.525 }) ?? 0) - 90)).toBeLessThan(3)
  })

  it('con puntos pegados mira por lo menos 15 m adelante', () => {
    // Polilínea densa: un punto cada ~1 m hacia el norte y, a 5 m, un vértice desviado al oeste.
    const densa = Array.from({ length: 60 }, (_, indice) => ({ lat: 8.97 + indice * 0.000009, lng: -79.53 }))
    densa[5] = { lat: densa[5].lat, lng: -79.53001 }
    const posicion = densa[1]
    const adelante = puntoAdelante(densa, posicion)
    expect(adelante).not.toBeNull()
    const metros = (adelante!.lat - posicion.lat) * 111_000
    // Se mide por la polilínea; en línea recta queda cerca de ADELANTE_MIN_M y nunca en el vértice pegado.
    expect(metros).toBeGreaterThanOrEqual(ADELANTE_MIN_M - 2)
    expect(adelante).not.toBe(densa[2])
    expect(Math.abs(rumboEnRuta(densa, posicion) ?? 99)).toBeLessThan(1)
  })

  it('al final de la ruta o sin ruta no hay rumbo', () => {
    expect(rumboEnRuta(baja, baja[3])).toBeNull()
    expect(rumboEnRuta(undefined, centro)).toBeNull()
    expect(rumboEnRuta([centro], centro)).toBeNull()
  })
})
