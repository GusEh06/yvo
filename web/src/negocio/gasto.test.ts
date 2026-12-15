import { afterEach, describe, expect, it, vi } from 'vitest'

import { calcularMontos, kilometrosDeRuta } from '@/contrato/cotizar'
import { listarParaMesa, montoDeTarifa, resetContratoForTests } from '@/contrato/envios'
import type { Envio } from '@/contrato/tipos'
import {
  armarResumen,
  cuentaDelMes,
  filtrarEnvios,
  mesAnterior,
  primerDiaDelMesSiguiente,
  sucursalDelPanel,
  textoComparacion,
  ultimoDiaDelMes,
} from '@/negocio/gasto'

const CLAVE = 'yvo.contrato.v1'
const memory = new Map<string, string>()

function installStorage() {
  memory.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value)
    },
    removeItem: (key: string) => memory.delete(key),
    clear: () => memory.clear(),
    key: (index: number) => [...memory.keys()][index] ?? null,
    get length() {
      return memory.size
    },
  })
}

type Parcial = Pick<Envio, 'codigo' | 'estado' | 'monto_total' | 'confirmado_en'> & { creado_en?: string }

function envio(parcial: Parcial): Envio {
  const creado = parcial.creado_en ?? parcial.confirmado_en ?? '2026-12-01T12:00:00.000Z'
  return {
    id: parcial.codigo,
    codigo: parcial.codigo,
    token_rastreo: null,
    cotizacion_id: null,
    estado: parcial.estado,
    estado_texto: parcial.estado,
    repartidor: null,
    origen: { barrio: 'Obarrio', direccion: 'Calle 50', referencia: null, lat: 8.9824, lng: -79.5196 },
    destino: { barrio: 'San Francisco', direccion: 'Vía España', referencia: null, lat: 8.9925, lng: -79.5078 },
    destinatario_nombre: 'Luis',
    destinatario_telefono: '+50760003333',
    contenido: 'Caja',
    notas: null,
    tamano: 'sobre',
    valor_declarado: '0.00',
    quiere_seguro: false,
    monto_total: parcial.monto_total,
    moneda: 'PAB',
    enlace: null,
    confirmado_en: parcial.confirmado_en,
    creado_en: creado,
    actualizado_en: creado,
  }
}

const diciembre = [
  envio({ codigo: 'YVO-4K7M', estado: 'en_camino', monto_total: '8.25', confirmado_en: '2026-12-15T19:00:00.000Z' }),
  envio({ codigo: 'YVO-8D4C', estado: 'entregado', monto_total: '3.50', confirmado_en: '2026-12-02T15:00:00.000Z' }),
  envio({ codigo: 'YVO-2219', estado: 'confirmado', monto_total: '4.50', confirmado_en: '2026-12-15T19:05:00.000Z' }),
  envio({ codigo: 'YVO-3N1A', estado: 'entregado', monto_total: '3.50', confirmado_en: '2026-11-20T15:00:00.000Z' }),
  envio({ codigo: 'YVO-CANC', estado: 'cancelado', monto_total: '9.00', confirmado_en: '2026-12-05T15:00:00.000Z' }),
  envio({ codigo: 'YVO-COT1', estado: 'cotizado', monto_total: '6.00', confirmado_en: null, creado_en: '2026-12-10T15:00:00.000Z' }),
]

afterEach(() => {
  resetContratoForTests()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('cuenta del negocio', () => {
  it('suma diciembre con el confirmado, sin el cancelado ni el cotizado, y compara con noviembre', () => {
    expect(cuentaDelMes(diciembre, '2026-12')).toEqual({ monto: '16.25', envios: 3 })
    expect(cuentaDelMes(diciembre, '2026-11')).toEqual({ monto: '3.50', envios: 1 })
    expect(mesAnterior('2026-12')).toBe('2026-11')
    expect(mesAnterior('2026-01')).toBe('2025-12')
    expect(textoComparacion('16.25', '3.50', 'noviembre')).toBe('Van B/. 12.75 más que en noviembre.')
    expect(textoComparacion('4.75', '8.50', 'octubre')).toBe('Van B/. 3.75 menos que en octubre.')
    expect(textoComparacion('8.50', '8.50', 'octubre')).toBe('Igual que en octubre.')
  })

  it('un envío confirmado cuenta aunque todavía no tenga repartidor', () => {
    const solo = [envio({ codigo: 'YVO-2219', estado: 'confirmado', monto_total: '4.50', confirmado_en: '2026-12-15T19:05:00.000Z' })]
    expect(cuentaDelMes(solo, '2026-12')).toEqual({ monto: '4.50', envios: 1 })
  })

  it('un cancelado no cuenta, aunque haya sido confirmado en el mes', () => {
    const cancelado = [envio({ codigo: 'YVO-CANC', estado: 'cancelado', monto_total: '9.00', confirmado_en: '2026-12-05T15:00:00.000Z' })]
    expect(cuentaDelMes(cancelado, '2026-12')).toEqual({ monto: '0.00', envios: 0 })
  })

  it('agrupa por confirmado_en y no por creado_en', () => {
    // Creado el 30 de noviembre y confirmado el 1 de diciembre: es de diciembre.
    const cruzado = [
      envio({
        codigo: 'YVO-CRUZ',
        estado: 'entregado',
        monto_total: '6.00',
        creado_en: '2026-11-30T22:00:00.000Z',
        confirmado_en: '2026-12-01T14:00:00.000Z',
      }),
    ]
    expect(cuentaDelMes(cruzado, '2026-12')).toEqual({ monto: '6.00', envios: 1 })
    expect(cuentaDelMes(cruzado, '2026-11')).toEqual({ monto: '0.00', envios: 0 })
  })

  it('el límite del mes se mide en hora de Panamá', () => {
    const bordes = [
      // 3 a. m. UTC del 1 de diciembre son las 10 p. m. del 30 de noviembre en Panamá.
      envio({ codigo: 'YVO-B001', estado: 'entregado', monto_total: '3.50', confirmado_en: '2026-12-01T03:00:00.000Z' }),
      // Último minuto de diciembre y primer minuto de enero, hora de Panamá.
      envio({ codigo: 'YVO-B002', estado: 'entregado', monto_total: '4.50', confirmado_en: '2026-12-31T23:59:00-05:00' }),
      envio({ codigo: 'YVO-B003', estado: 'entregado', monto_total: '6.00', confirmado_en: '2027-01-01T00:00:00-05:00' }),
      // Febrero de 2027 tiene 28 días.
      envio({ codigo: 'YVO-B004', estado: 'entregado', monto_total: '8.00', confirmado_en: '2027-02-28T20:00:00-05:00' }),
      envio({ codigo: 'YVO-B005', estado: 'entregado', monto_total: '3.50', confirmado_en: '2027-03-01T00:00:00-05:00' }),
    ]
    expect(cuentaDelMes(bordes, '2026-11')).toEqual({ monto: '3.50', envios: 1 })
    expect(cuentaDelMes(bordes, '2026-12')).toEqual({ monto: '4.50', envios: 1 })
    expect(cuentaDelMes(bordes, '2027-01')).toEqual({ monto: '6.00', envios: 1 })
    expect(cuentaDelMes(bordes, '2027-02')).toEqual({ monto: '8.00', envios: 1 })
    expect(cuentaDelMes(bordes, '2027-03')).toEqual({ monto: '3.50', envios: 1 })
  })

  it('el resumen es de una sola sucursal', () => {
    const resumen = armarResumen('2026-12', diciembre)
    expect(resumen.monto_total).toBe('16.25')
    expect(resumen.envios_contados).toBe(3)
    expect(resumen.por_sucursal).toHaveLength(1)
    expect(sucursalDelPanel(resumen)?.nombre).toBe('Obarrio')
  })
})

describe('fechas del mes', () => {
  it('el último día es real en meses de 28, 29, 30 y 31 días', () => {
    expect(ultimoDiaDelMes('2026-02')).toBe('2026-02-28')
    expect(ultimoDiaDelMes('2028-02')).toBe('2028-02-29')
    expect(ultimoDiaDelMes('2026-04')).toBe('2026-04-30')
    expect(ultimoDiaDelMes('2026-11')).toBe('2026-11-30')
    expect(ultimoDiaDelMes('2026-12')).toBe('2026-12-31')
  })

  it('el primer día del mes siguiente pasa de diciembre a enero', () => {
    expect(primerDiaDelMesSiguiente('2026-12')).toBe('2027-01-01')
    expect(primerDiaDelMesSiguiente('2026-02')).toBe('2026-03-01')
    expect(primerDiaDelMesSiguiente('2026-11')).toBe('2026-12-01')
  })

  it('hasta con el último día real deja entrar el último día y no el primero del mes siguiente', () => {
    const lista = [
      envio({ codigo: 'YVO-N030', estado: 'entregado', monto_total: '3.50', confirmado_en: '2026-11-30T15:00:00.000Z' }),
      envio({ codigo: 'YVO-D001', estado: 'entregado', monto_total: '3.50', confirmado_en: '2026-12-01T15:00:00.000Z' }),
    ]
    const hasta = ultimoDiaDelMes('2026-11')
    const codigos = filtrarEnvios(lista, { desde: '2026-11-01', hasta }).map((item) => item.codigo)
    expect(codigos).toEqual(['YVO-N030'])
  })
})

describe('filtro de envíos', () => {
  it('filtra por estado, día de Panamá y código', () => {
    const codigos = filtrarEnvios(diciembre, { estado: 'entregado', desde: '2026-12-01', hasta: '2026-12-31' }).map(
      (item) => item.codigo,
    )
    expect(codigos).toEqual(['YVO-8D4C'])
    expect(filtrarEnvios(diciembre, { q: '4k7' }).map((item) => item.codigo)).toEqual(['YVO-4K7M'])
    const borde = filtrarEnvios(diciembre, { desde: '2026-12-15', hasta: '2026-12-15' }).map((item) => item.codigo)
    expect(borde).toContain('YVO-4K7M')
    expect(borde).not.toContain('YVO-8D4C')
  })
})

describe('montos del mock', () => {
  const obarrio = { lat: 8.9824, lng: -79.5196 }
  const sanFrancisco = { lat: 8.9925, lng: -79.5078 }

  it('Obarrio a San Francisco en sobre cuesta B/. 3.50: anillo de 0 a 3 km, sin desvío', () => {
    const distancia = kilometrosDeRuta(obarrio, sanFrancisco)
    expect(distancia.kmRecta).toBeGreaterThan(1.5)
    expect(distancia.kmRecta).toBeLessThan(2)
    const montos = calcularMontos({
      kmRecta: distancia.kmRecta,
      kmRuta: distancia.kmRuta,
      tamano: 'sobre',
      valorDeclarado: 0,
      quiereSeguro: false,
    })
    expect(montos.anillo).toBe(3.5)
    expect(montos.kmExceso).toBe(0)
    expect(montos.total).toBe(3.5)
    expect(montoDeTarifa(obarrio, sanFrancisco, 'sobre', 0, false)).toBe('3.50')
  })

  it('los envíos pasados del mock salen de la tarifa y tienen confirmado_en', () => {
    installStorage()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-15T15:00:00.000Z'))
    const lista = listarParaMesa()
    const pasado = lista.find((item) => item.codigo === 'YVO-8D4C')
    const anterior = lista.find((item) => item.codigo === 'YVO-3N1A')
    expect(pasado?.monto_total).toBe('3.50')
    expect(anterior?.monto_total).toBe('3.50')
    expect(pasado?.confirmado_en).toBe('2026-12-02T15:00:00.000Z')
    expect(anterior?.confirmado_en).toBe('2026-11-20T15:00:00.000Z')
    // Diciembre: 4K7M (8.25) + 2219 confirmado (4.50) + 8D4C (3.50). Noviembre: 3N1A (3.50).
    expect(cuentaDelMes(lista, '2026-12')).toEqual({ monto: '16.25', envios: 3 })
    expect(cuentaDelMes(lista, '2026-11')).toEqual({ monto: '3.50', envios: 1 })
  })

  it('corrige lo que una versión anterior dejó guardado', () => {
    installStorage()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-15T15:00:00.000Z'))
    const viejo = { ...envio({ codigo: 'YVO-8D4C', estado: 'entregado', monto_total: '4.75', confirmado_en: null }) } as Partial<Envio>
    delete viejo.confirmado_en
    memory.set(CLAVE, JSON.stringify({ cotizaciones: [], envios: [viejo], pines: {}, rutas: {} }))
    const guardado = listarParaMesa().find((item) => item.codigo === 'YVO-8D4C')
    expect(guardado?.monto_total).toBe('3.50')
    expect(guardado?.confirmado_en).toBe('2026-12-02T15:00:00.000Z')
  })
})
