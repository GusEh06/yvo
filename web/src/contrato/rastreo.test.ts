import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/errors'
import { apiPaths } from '@/api/http/paths'
import { confirmarEnvio, crearEnvio, obtenerRastreo, pedirCotizacion, resetContratoForTests, suscribirRastreo } from '@/contrato/envios'
import type { Direccion, Envio } from '@/contrato/tipos'
import { polilineaDe } from '@/domain/ruta'

const CLAVE = 'yvo.contrato.v2'
const DEMO = 'trk_K7mQ2pL9xW4nR8sT1aB3cD'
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

function puerta(barrio: string, lat: number, lng: number): Direccion {
  return { barrio, direccion: barrio, referencia: null, lat, lng }
}

function envioQuieto(): Envio {
  const momento = '2026-12-15T15:00:00.000Z'
  return {
    id: 'env_quieto',
    codigo: 'YVO-2219',
    token_rastreo: 'trk_quietoquietoquietoqui',
    cotizacion_id: null,
    estado: 'confirmado',
    estado_texto: 'Quedó confirmado. Falta un repartidor.',
    repartidor: null,
    origen: puerta('San Francisco', 8.993, -79.51),
    destino: puerta('Obarrio', 8.982, -79.52),
    destinatario_nombre: 'Ana',
    destinatario_telefono: '+50761112222',
    contenido: 'Sobre',
    notas: null,
    tamano: 'sobre',
    valor_declarado: '0.00',
    quiere_seguro: false,
    monto_total: '3.50',
    moneda: 'PAB',
    enlace: null,
    confirmado_en: momento,
    creado_en: momento,
    actualizado_en: momento,
  }
}

afterEach(() => {
  resetContratoForTests()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('obtenerRastreo', () => {
  it('devuelve el recorte público, sin monto, PIN ni teléfonos', () => {
    installStorage()
    const rastreo = obtenerRastreo(DEMO)
    expect(rastreo.codigo).toBe('YVO-4K7M')
    expect(rastreo.estado).toBe('en_camino')
    expect(rastreo.repartidor).toEqual({ nombre: 'Ricardo', vehiculo: 'moto' })
    expect(rastreo.ubicacion_actual).not.toBeNull()
    expect(rastreo.linea_de_tiempo.map((evento) => evento.tipo)).toEqual([
      'confirmado',
      'asignado',
      'aceptado',
      'recogido',
      'en_camino',
    ])
    const plano = JSON.stringify(rastreo)
    expect(plano).not.toContain('monto')
    expect(plano).not.toContain('+507')
    expect(plano).not.toContain('pin')
    expect(rastreo).not.toHaveProperty('destinatario_telefono')
    expect(rastreo).not.toHaveProperty('monto_total')
  })

  it('vuelve a sembrar el demo si una visita anterior lo dejó entregado', () => {
    installStorage()
    obtenerRastreo(DEMO)
    const guardado = JSON.parse(memory.get(CLAVE) ?? '{}') as { envios: Envio[] }
    const demo = guardado.envios.find((item) => item.token_rastreo === DEMO)
    if (!demo) throw new Error('falta el demo')
    demo.estado = 'entregado'
    demo.estado_texto = 'Ya llegó a Casco Antiguo.'
    demo.repartidor = null
    memory.set(CLAVE, JSON.stringify(guardado))
    resetContratoForTests()

    const otra = obtenerRastreo(DEMO)
    expect(otra.estado).toBe('en_camino')
    expect(otra.estado_texto).toContain('Ricardo')
    expect(otra.repartidor?.nombre).toBe('Ricardo')
    expect(otra.ubicacion_actual).not.toBeNull()
    expect(otra.linea_de_tiempo.length).toBeGreaterThan(0)

    const persistido = JSON.parse(memory.get(CLAVE) ?? '{}') as { envios: Envio[] }
    expect(persistido.envios.find((item) => item.token_rastreo === DEMO)?.estado).toBe('en_camino')
  })

  it('falla si el token no existe', () => {
    installStorage()
    expect(() => obtenerRastreo('trk_no_esta')).toThrow(ApiError)
  })
})

describe('suscribirRastreo', () => {
  it('manda los frames iniciales y el cierre limpia el intervalo', () => {
    installStorage()
    vi.useFakeTimers()
    const frames: string[] = []
    const stop = suscribirRastreo(DEMO, (marco) => frames.push(marco.tipo))
    expect(frames).toEqual(['conexion.lista', 'suscripcion.ok', 'envio.estado'])
    vi.advanceTimersByTime(1200)
    expect(frames.at(-1)).toBe('envio.ubicacion')
    const corte = frames.length
    stop()
    vi.advanceTimersByTime(10_000)
    expect(frames).toHaveLength(corte)
    const persistido = JSON.parse(memory.get(CLAVE) ?? '{}') as { envios: Envio[] }
    expect(persistido.envios.find((item) => item.token_rastreo === DEMO)?.estado).toBe('en_camino')
  })

  it('rechaza un token desconocido y no deja un intervalo', () => {
    installStorage()
    vi.useFakeTimers()
    const frames: string[] = []
    const stop = suscribirRastreo('trk_desconocido', (marco) => frames.push(marco.tipo))
    expect(frames).toEqual(['suscripcion.rechazada'])
    stop()
    vi.advanceTimersByTime(10_000)
    expect(frames).toEqual(['suscripcion.rechazada'])
  })

  it('no mueve un envío confirmado que no tiene repartidor', () => {
    installStorage()
    const quieto = envioQuieto()
    memory.set(CLAVE, JSON.stringify({ cotizaciones: [], envios: [quieto], pines: { [quieto.id]: '4821' } }))
    vi.useFakeTimers()
    const frames: string[] = []
    const stop = suscribirRastreo(quieto.token_rastreo ?? '', (marco) => frames.push(marco.tipo))
    vi.advanceTimersByTime(10_000)
    stop()
    expect(frames).toEqual(['conexion.lista', 'suscripcion.ok', 'envio.estado'])
    const persistido = JSON.parse(memory.get(CLAVE) ?? '{}') as { envios: Envio[]; pines: Record<string, string> }
    expect(persistido.envios.find((item) => item.id === quieto.id)?.estado).toBe('confirmado')
    expect(persistido.pines[quieto.id]).toBe('4821')
  })
})

describe('ruta cotizada', () => {
  it('sigue siendo la de la cotización después de recargar', () => {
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
    const confirmado = confirmarEnvio(creado.id)
    const token = confirmado.envio.token_rastreo
    if (!token) throw new Error('falta el token')
    resetContratoForTests()
    const rastreo = obtenerRastreo(token)
    expect(polilineaDe(rastreo.ruta)).toEqual(cotizacion.ruta)
    const guardado = JSON.parse(memory.get(CLAVE) ?? '{}') as { envios: Array<Record<string, unknown>> }
    expect(guardado.envios.every((envio) => !('ruta' in envio))).toBe(true)
  })
})

describe('rutas públicas de rastreo', () => {
  it('codifica el token en el path y en el query del socket', () => {
    expect(apiPaths.rastreo('trk_a/b')).toBe('/api/v1/rastreo/trk_a%2Fb')
    expect(apiPaths.ws('trk_a b')).toBe('/api/v1/ws?token_rastreo=trk_a%20b')
  })
})
