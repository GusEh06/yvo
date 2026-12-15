import { afterEach, describe, expect, it, vi } from 'vitest'

import { createHttpApi } from '@/api/http/adapter'

class SocketFalso {
  static instancias: SocketFalso[] = []
  static OPEN = 1
  url: string
  readyState = 0
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  constructor(url: string) {
    this.url = url
    SocketFalso.instancias.push(this)
  }
  send() {}
  close() {
    this.readyState = 3
    this.onclose?.()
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
})
