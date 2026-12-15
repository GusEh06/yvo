import { afterEach, describe, expect, it, vi } from 'vitest'

import { confirmarEnvio, crearEnvio, lineaDelEnvio, pedirCotizacion, resetContratoForTests } from '@/contrato/envios'
import type { Direccion } from '@/contrato/tipos'

function installStorage() {
  const memory = new Map<string, string>()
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

function puerta(barrio: string, lat: number, lng: number): Direccion {
  return { barrio, direccion: barrio, referencia: null, lat, lng }
}

afterEach(() => {
  resetContratoForTests()
  vi.unstubAllGlobals()
})

describe('línea de tiempo del mock', () => {
  it('un envío recién confirmado cuenta cuándo se creó y cuándo se confirmó, en orden', () => {
    installStorage()
    const cotizacion = pedirCotizacion({
      origen: puerta('Obarrio', 8.9824, -79.5196),
      destino: puerta('Casco Antiguo', 8.9521, -79.5347),
      tamano: 'sobre',
      valor_declarado: '0.00',
      quiere_seguro: false,
    })
    const creado = crearEnvio({
      cotizacion_id: cotizacion.id,
      destinatario_nombre: 'Ana Pérez',
      destinatario_telefono: '61234567',
      contenido: 'Sobre',
      notas: null,
    })
    expect(lineaDelEnvio(creado.id).map((evento) => evento.tipo)).toEqual(['creado'])
    confirmarEnvio(creado.id)
    const eventos = lineaDelEnvio(creado.id)
    expect(eventos.map((evento) => evento.tipo)).toEqual(['creado', 'confirmado'])
    expect(eventos[0].ocurrido_en <= eventos[1].ocurrido_en).toBe(true)
  })

  it('un envío que no existe responde NO_ENCONTRADO', () => {
    installStorage()
    expect(() => lineaDelEnvio('env_no_existe')).toThrow(/NO_ENCONTRADO.*Ese envío no está/)
  })

  it('lo guardado con la versión anterior (con José en YVO-4K7M) se descarta', () => {
    installStorage()
    localStorage.setItem('yvo.contrato.v1', JSON.stringify({ cotizaciones: [], envios: [], pines: {}, rutas: {} }))
    const eventos = lineaDelEnvio('env_demo_4k7m')
    expect(localStorage.getItem('yvo.contrato.v1')).toBeNull()
    expect(eventos.map((evento) => evento.mensaje)).toEqual([
      'Quedó confirmado.',
      'Le ofrecimos el envío a Ricardo.',
      'Ricardo va hacia el punto de recogida.',
      'Ricardo ya recogió el paquete.',
      'Ricardo va en camino a Casco Antiguo.',
    ])
  })

  it('el envío en camino de la demo trae su estado al final', () => {
    installStorage()
    const eventos = lineaDelEnvio('env_demo_4k7m')
    expect(eventos.length).toBeGreaterThan(0)
    expect(eventos.every((evento) => evento.mensaje.length > 0)).toBe(true)
  })
})
