import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/errors'
import {
  advancePlayback,
  assignCourier,
  createShipment,
  readBusinessSummary,
  readCouriers,
  readQuote,
  readShipmentByCode,
  readShipments,
  resetMockForTests,
} from '@/api/mock/store'
import { placeById, stopFromPlace } from '@/domain/places'

const memory = new Map<string, string>()

function installStorage(setItem: (key: string, value: string) => void = (key, value) => {
  memory.set(key, value)
}) {
  memory.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem,
    removeItem: (key: string) => memory.delete(key),
    clear: () => memory.clear(),
    key: (index: number) => [...memory.keys()][index] ?? null,
    get length() {
      return memory.size
    },
  })
}

afterEach(() => {
  resetMockForTests()
  vi.unstubAllGlobals()
})

describe('cotización', () => {
  it('rechaza un viaje fuera de la ciudad', () => {
    installStorage()
    const origin = stopFromPlace(placeById('obarrio'))
    expect(() =>
      readQuote({
        origin,
        destination: { ...origin, lat: 7.2, label: 'Fuera', address: 'Fuera' },
        size: 'sobre',
      }),
    ).toThrow(ApiError)
  })

  it('rechaza un destino a menos de 80 metros', () => {
    installStorage()
    const origin = stopFromPlace(placeById('obarrio'))
    expect(() =>
      readQuote({
        origin,
        destination: {
          ...origin,
          lat: origin.lat + 0.0001,
          label: 'Al lado',
          address: 'Al lado',
        },
        size: 'sobre',
      }),
    ).toThrow(/otro lugar/)
  })
})

describe('envíos', () => {
  it('exige un celular de Panamá', () => {
    installStorage()
    expect(() =>
      createShipment({
        origin: stopFromPlace(placeById('obarrio')),
        destination: stopFromPlace(placeById('casco')),
        size: 'sobre',
        sender: { name: 'Ana Morales', phone: '60001111' },
        recipient: { name: 'Luis', phone: '123' },
      }),
    ).toThrow(/celular/)
  })

  it('sigue en memoria si localStorage no deja escribir', () => {
    installStorage(() => {
      throw new Error('quota')
    })
    expect(() => readShipments()).not.toThrow()
    expect(readShipments().length).toBeGreaterThan(0)
  })
})

describe('asignación', () => {
  it('no asigna a un repartidor que ya va en otro envío', () => {
    installStorage()
    const waiting = readShipments().find((shipment) => shipment.code === 'YVO-2219')
    const diego = readCouriers().find((courier) => courier.id === 'cor_diego')
    expect(waiting).toBeDefined()
    expect(diego?.available).toBe(false)
    expect(() => assignCourier(waiting!.id, diego!.id)).toThrow(/otro envío/)
  })

  it('no vuelve a asignar un envío que ya tiene repartidor', () => {
    installStorage()
    const moving = readShipments().find((shipment) => shipment.code === 'YVO-1048')
    const maria = readCouriers().find((courier) => courier.id === 'cor_maria')
    expect(moving?.status).not.toBe('solicitado')
    expect(() => assignCourier(moving!.id, maria!.id)).toThrow(/ya tiene repartidor/)
  })
})

describe('reloj del recorrido', () => {
  it('registra recogido y en_camino aunque el reloj salte hasta el final', () => {
    installStorage()
    const waiting = readShipments().find((shipment) => shipment.code === 'YVO-2219')
    const maria = readCouriers().find((courier) => courier.id === 'cor_maria')
    const assigned = assignCourier(waiting!.id, maria!.id)
    expect(assigned.status).toBe('asignado')
    expect(assigned.playback).not.toBeNull()

    advancePlayback(assigned.playback!.movingAt + assigned.playback!.durationMs + 1_000)

    const done = readShipmentByCode('YVO-2219')
    const statuses = done.events.map((event) => event.status)
    expect(done.status).toBe('entregado')
    expect(statuses).toEqual(expect.arrayContaining(['recogido', 'en_camino', 'entregado']))
    const recogido = done.events.find((event) => event.status === 'recogido')
    const moving = done.events.find((event) => event.status === 'en_camino')
    expect(recogido && moving && recogido.at < moving.at).toBe(true)
  })
})

describe('resumen del mes', () => {
  it('suma los envíos del negocio de la semilla', () => {
    installStorage()
    const summary = readBusinessSummary()
    expect(summary.customer.id).toBe('cafe-unido')
    expect(summary.shipmentCount).toBeGreaterThan(0)
    expect(summary.spent).toBeGreaterThan(0)
    expect(summary.currency).toBe('PAB')
  })
})
