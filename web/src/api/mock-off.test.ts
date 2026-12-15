import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('VITE_USE_MOCKS=false', () => {
  it('no carga el store ni escribe localStorage', async () => {
    vi.resetModules()
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => null),
      setItem,
      removeItem: vi.fn(),
      clear: vi.fn(),
      key: vi.fn(() => null),
      length: 0,
    })

    const { loadApi } = await import('@/api/index')
    await loadApi()

    expect(setItem).not.toHaveBeenCalled()
  })
})