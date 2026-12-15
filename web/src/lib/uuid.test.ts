import { afterEach, describe, expect, it, vi } from 'vitest'

import { uuidV4 } from '@/lib/uuid'

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('uuidV4', () => {
  it('usa crypto.randomUUID cuando existe', () => {
    vi.stubGlobal('crypto', { randomUUID: () => '11111111-2222-4333-8444-555555555555' })
    expect(uuidV4()).toBe('11111111-2222-4333-8444-555555555555')
  })

  it('sin randomUUID (contexto no seguro) arma un v4 con getRandomValues', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array) => {
        bytes.fill(255)
        return bytes
      },
    })
    expect(uuidV4()).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff')
  })

  it('si randomUUID lanza, también cae al respaldo', () => {
    vi.stubGlobal('crypto', {
      randomUUID: () => {
        throw new TypeError('contexto no seguro')
      },
      getRandomValues: (bytes: Uint8Array) => bytes.fill(0),
    })
    expect(uuidV4()).toBe('00000000-0000-4000-8000-000000000000')
  })

  it('sin crypto usa Math.random y mantiene el formato v4', () => {
    vi.stubGlobal('crypto', undefined)
    const azar = vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const uno = uuidV4()
    expect(uno).toMatch(V4)
    expect(azar).toHaveBeenCalled()
    azar.mockRestore()
    expect(uuidV4()).toMatch(V4)
  })

  it('dos llamadas dan llaves distintas', () => {
    vi.stubGlobal('crypto', undefined)
    expect(uuidV4()).not.toBe(uuidV4())
  })
})
