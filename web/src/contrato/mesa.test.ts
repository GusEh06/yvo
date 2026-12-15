import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiPaths } from '@/api/http/paths'
import { asignarRepartidor, listarParaMesa, listarRepartidores, resetContratoForTests } from '@/contrato/envios'
import type { Envio } from '@/contrato/tipos'
import { sesionDemo } from '@/session/sesion'

const CLAVE = 'yvo.contrato.v2'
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

function envioEn(id: string, creado: string): Envio {
  return {
    id,
    codigo: id,
    token_rastreo: null,
    cotizacion_id: null,
    estado: 'confirmado',
    estado_texto: 'Quedó confirmado.',
    repartidor: null,
    origen: { barrio: 'A', direccion: 'A', referencia: null, lat: 8.98, lng: -79.52 },
    destino: { barrio: 'B', direccion: 'B', referencia: null, lat: 8.99, lng: -79.53 },
    destinatario_nombre: 'Ana',
    destinatario_telefono: '+50760001111',
    contenido: 'Sobre',
    notas: null,
    tamano: 'sobre',
    valor_declarado: '0.00',
    quiere_seguro: false,
    monto_total: '3.50',
    moneda: 'PAB',
    enlace: null,
    confirmado_en: creado,
    creado_en: creado,
    actualizado_en: creado,
  }
}

afterEach(() => {
  resetContratoForTests()
  vi.unstubAllGlobals()
})

describe('listarParaMesa', () => {
  it('filtra el día de Panamá con desde y hasta inclusive', () => {
    installStorage()
    listarParaMesa()
    const guardado = JSON.parse(memory.get(CLAVE) ?? '{}') as { envios: Envio[]; cotizaciones: unknown[]; pines: Record<string, string>; rutas: Record<string, unknown> }
    guardado.envios.push(envioEn('antes', '2026-12-15T04:30:00.000Z'), envioEn('dentro', '2026-12-15T05:30:00.000Z'))
    memory.set(CLAVE, JSON.stringify(guardado))
    resetContratoForTests()

    const solo14 = listarParaMesa({ desde: '2026-12-14', hasta: '2026-12-14' }).map((envio) => envio.id)
    const solo15 = listarParaMesa({ desde: '2026-12-15', hasta: '2026-12-15' }).map((envio) => envio.id)
    const ambos = listarParaMesa({ desde: '2026-12-14', hasta: '2026-12-15' }).map((envio) => envio.id)
    expect(solo14).toContain('antes')
    expect(solo14).not.toContain('dentro')
    expect(solo15).toContain('dentro')
    expect(solo15).not.toContain('antes')
    expect(ambos).toEqual(expect.arrayContaining(['antes', 'dentro']))
  })
})

describe('asignarRepartidor', () => {
  it('solo ofrece desde confirmado y deja al repartidor disponible', () => {
    installStorage()
    const lista = listarParaMesa()
    const espera = lista.find((envio) => envio.codigo === 'YVO-2219')
    const enCamino = lista.find((envio) => envio.codigo === 'YVO-4K7M')
    if (!espera || !enCamino) throw new Error('faltan los envíos de la demo')
    const gente = listarRepartidores(espera.origen.lat, espera.origen.lng)
    const pedro = gente.find((persona) => persona.nombre === 'Pedro')
    if (!pedro) throw new Error('falta Pedro')
    expect(gente.find((persona) => persona.nombre === 'Ricardo')).toBeUndefined()
    expect(gente.find((persona) => persona.nombre === 'José')?.usuario_id).toBe('a1000004-0000-4000-8000-000000000004')
    expect(pedro.estado_operativo).toBe('disponible')
    expect(() => asignarRepartidor(enCamino.id, pedro.usuario_id)).toThrow(/TRANSICION_INVALIDA/)
    expect(() => asignarRepartidor(espera.id, 'a1000008-0000-4000-8000-000000000008')).toThrow(/no está disponible/)
    const ofrecido = asignarRepartidor(espera.id, pedro.usuario_id)
    expect(ofrecido.estado).toBe('asignado')
    expect(ofrecido.estado_texto).toBe('Le ofrecimos el envío a Pedro.')
    const despues = listarRepartidores(espera.origen.lat, espera.origen.lng)
    expect(despues.find((persona) => persona.usuario_id === pedro.usuario_id)?.estado_operativo).toBe('disponible')
  })
})

describe('repartidores y sesión', () => {
  it('pide lat y lng en la ruta de disponibles', () => {
    expect(apiPaths.repartidores(8.9824, -79.5196)).toBe(
      '/api/v1/admin/repartidores/disponibles?lat=8.9824&lng=-79.5196',
    )
  })

  it('entra con Carla o con el admin y rechaza otra clave', () => {
    expect(sesionDemo('carla@yvo.pa', 'clave-demo-123').token_acceso).toContain('demo')
    expect(sesionDemo('admin@yvo.pa', 'clave-demo-123').tipo_token).toBe('Bearer')
    expect(() => sesionDemo('carla@yvo.pa', 'otra')).toThrow(/no cuadran/)
  })
})
