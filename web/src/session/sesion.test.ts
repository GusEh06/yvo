import { afterEach, describe, expect, it, vi } from 'vitest'

import { createHttpApi } from '@/api/http/adapter'
import { entrarMesa, rolMesa } from '@/session/mesa'
import { guardarToken, MENSAJE_SESION, RUTA_ENTRADA, tokenAcceso } from '@/session/sesion'

function memoria() {
  const datos = new Map<string, string>()
  return {
    datos,
    caja: {
      getItem: (key: string) => datos.get(key) ?? null,
      setItem: (key: string, value: string) => {
        datos.set(key, value)
      },
      removeItem: (key: string) => {
        datos.delete(key)
      },
      clear: () => datos.clear(),
      key: (index: number) => [...datos.keys()][index] ?? null,
      get length() {
        return datos.size
      },
    },
  }
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('sesión de la mesa', () => {
  it('lee el rol y el token del mismo almacenamiento', () => {
    const sesion = memoria()
    const local = memoria()
    vi.stubGlobal('sessionStorage', sesion.caja)
    vi.stubGlobal('localStorage', local.caja)
    entrarMesa('soporte')
    guardarToken('ey.demo')
    expect(rolMesa()).toBe('soporte')
    expect(tokenAcceso()).toBe('ey.demo')
    expect(sesion.datos.get('yvo.mesa')).toBe('soporte')
    expect(sesion.datos.get('yvo.token')).toBe('ey.demo')
    expect(local.datos.size).toBe(0)
  })

  it('ante un 401 borra la sesión y vuelve a la entrada', async () => {
    const sesion = memoria()
    vi.stubGlobal('sessionStorage', sesion.caja)
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    entrarMesa('admin')
    guardarToken('vencido')
    const assign = vi.fn()
    vi.stubGlobal('window', { location: { pathname: '/persona', assign } })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: { mensaje: 'No autorizado.' } }), { status: 401 })),
    )

    await expect(createHttpApi().listarMesa()).rejects.toThrow(/No autorizado/)
    expect(rolMesa()).toBeNull()
    expect(tokenAcceso()).toBeNull()
    expect(sesion.datos.has('yvo.mesa')).toBe(false)
    expect(sesion.datos.has('yvo.token')).toBe(false)
    expect(sesion.datos.get('yvo.aviso')).toBe(MENSAJE_SESION)
    expect(assign).toHaveBeenCalledWith(RUTA_ENTRADA)
  })
})
