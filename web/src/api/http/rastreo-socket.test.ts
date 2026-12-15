import { afterEach, describe, expect, it, vi } from 'vitest'

import { createHttpApi } from '@/api/http/adapter'

class SocketFalso {
  static instancias: SocketFalso[] = []
  static OPEN = 1
  url: string
  readyState = 0
  onopen: (() => void) | null = null
  onclose: ((event?: { code?: number }) => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  constructor(url: string) {
    this.url = url
    SocketFalso.instancias.push(this)
  }
  send() {}
  close(codigo = 1006) {
    this.readyState = 3
    this.onclose?.({ code: codigo })
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  SocketFalso.instancias = []
})

describe('socket de seguimiento', () => {
  it('avisa que reconecta y vuelve a abrir sin borrar el aviso de corte', () => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    vi.stubGlobal('WebSocket', SocketFalso)
    vi.useFakeTimers()
    const marcos: string[] = []
    const parar = createHttpApi().suscribirRastreo('trk_a/b', (marco) => marcos.push(marco.tipo))
    expect(SocketFalso.instancias).toHaveLength(1)
    expect(SocketFalso.instancias[0]?.url).toContain('token_rastreo=trk_a%2Fb')
    SocketFalso.instancias[0]?.close()
    expect(marcos).toContain('seguimiento.reconectando')
    vi.advanceTimersByTime(1000)
    expect(SocketFalso.instancias).toHaveLength(2)
    parar()
    vi.advanceTimersByTime(20_000)
    expect(SocketFalso.instancias).toHaveLength(2)
  })

  it('no reabre después de un rechazo', () => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    vi.stubGlobal('WebSocket', SocketFalso)
    vi.useFakeTimers()
    createHttpApi().suscribirRastreo('trk_malo', () => {})
    const socket = SocketFalso.instancias[0]
    socket?.onmessage?.({
      data: JSON.stringify({
        tipo: 'suscripcion.rechazada',
        ocurrido_en: '2026-12-15T15:00:00.000Z',
        datos: { mensaje: 'No encontramos ese seguimiento.' },
      }),
    })
    socket?.close(4001)
    vi.advanceTimersByTime(20_000)
    expect(SocketFalso.instancias).toHaveLength(1)
  })
})

describe('socket de seguimiento: marcos ilegibles', () => {
  it('un marco que no es JSON se ignora: no se avisa como suscripción rechazada', () => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    vi.stubGlobal('WebSocket', SocketFalso)
    const tipos: string[] = []
    createHttpApi().suscribirRastreo('trk_x', (marco) => tipos.push(marco.tipo))
    SocketFalso.instancias[0]?.onmessage?.({ data: 'esto no es json' } as never)
    expect(tipos).not.toContain('suscripcion.rechazada')
    SocketFalso.instancias[0]?.onmessage?.({ data: JSON.stringify({ tipo: 'pong', ocurrido_en: '2026-12-15T10:00:00-05:00', datos: {} }) } as never)
    expect(tipos).toContain('pong')
  })
})

describe('socket de seguimiento: cierres del servidor y reconexión', () => {
  it('el 4001 es solo que no oyó el ping: vuelve a abrir y, al volver, pide el estado por REST', async () => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    vi.stubGlobal('WebSocket', SocketFalso)
    const rastreo = { codigo: 'YVO-4K7M', estado: 'en_camino' }
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ datos: rastreo }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    vi.useFakeTimers()
    const marcos: { tipo: string; datos: unknown }[] = []
    createHttpApi().suscribirRastreo('trk_x', (marco) => marcos.push({ tipo: marco.tipo, datos: marco.datos }))
    SocketFalso.instancias[0]?.onopen?.()
    SocketFalso.instancias[0]?.close(4001)
    expect(marcos.map((marco) => marco.tipo)).toContain('seguimiento.reconectando')
    vi.advanceTimersByTime(1000)
    expect(SocketFalso.instancias).toHaveLength(2)
    SocketFalso.instancias[1]?.onopen?.()
    await vi.advanceTimersByTimeAsync(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:3000/api/v1/rastreo/trk_x')
    expect(marcos.at(-1)).toEqual({ tipo: 'envio.estado', datos: rastreo })
  })

  it('la primera conexión no pide el estado por REST: el servidor ya lo manda', () => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    vi.stubGlobal('WebSocket', SocketFalso)
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    createHttpApi().suscribirRastreo('trk_x', () => {})
    SocketFalso.instancias[0]?.onopen?.()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('un cierre 4003 es una decisión del servidor: no reabre', () => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    vi.stubGlobal('WebSocket', SocketFalso)
    vi.useFakeTimers()
    createHttpApi().suscribirRastreo('trk_x', () => {})
    SocketFalso.instancias[0]?.close(4003)
    vi.advanceTimersByTime(30_000)
    expect(SocketFalso.instancias).toHaveLength(1)
  })

  it('sin VITE_API_URL avisa con suscripcion.rechazada', () => {
    vi.stubEnv('VITE_API_URL', '')
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    const marcos: string[] = []
    createHttpApi().suscribirRastreo('trk_x', (marco) => marcos.push(marco.tipo))
    expect(marcos).toEqual(['suscripcion.rechazada'])
  })
})
