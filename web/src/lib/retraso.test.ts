import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { conRetraso, RETRASO_BUSQUEDA_MS } from '@/lib/retraso'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('conRetraso', () => {
  it('espera unos 300 ms antes de llamar', () => {
    expect(RETRASO_BUSQUEDA_MS).toBe(300)
    const accion = vi.fn()
    conRetraso(accion)('YVO')
    vi.advanceTimersByTime(299)
    expect(accion).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(accion).toHaveBeenCalledTimes(1)
    expect(accion).toHaveBeenCalledWith('YVO')
  })

  it('una ráfaga de teclas pide una sola vez, con lo último escrito', () => {
    const accion = vi.fn()
    const buscar = conRetraso(accion, 300)
    for (const texto of ['Y', 'YV', 'YVO', 'YVO-', 'YVO-4']) {
      buscar(texto)
      vi.advanceTimersByTime(100)
    }
    expect(accion).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(accion).toHaveBeenCalledTimes(1)
    expect(accion).toHaveBeenCalledWith('YVO-4')
  })

  it('cada tecla reinicia la espera', () => {
    const accion = vi.fn()
    const buscar = conRetraso(accion, 300)
    buscar('a')
    vi.advanceTimersByTime(250)
    buscar('ab')
    vi.advanceTimersByTime(250)
    expect(accion).not.toHaveBeenCalled()
    vi.advanceTimersByTime(50)
    expect(accion).toHaveBeenCalledExactlyOnceWith('ab')
  })

  it('si haces una pausa y sigues, son dos búsquedas', () => {
    const accion = vi.fn()
    const buscar = conRetraso(accion, 300)
    buscar('YVO-4K')
    vi.advanceTimersByTime(300)
    buscar('YVO-4K7M')
    vi.advanceTimersByTime(300)
    expect(accion.mock.calls).toEqual([['YVO-4K'], ['YVO-4K7M']])
  })

  it('cancelar descarta la llamada pendiente, como al salir de la página', () => {
    const accion = vi.fn()
    const buscar = conRetraso(accion, 300)
    buscar('YVO')
    buscar.cancelar()
    vi.advanceTimersByTime(1000)
    expect(accion).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    buscar.cancelar()
  })

  it('después de llamar no deja nada pendiente', () => {
    const buscar = conRetraso(vi.fn(), 300)
    buscar('x')
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(300)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('la página del panel', () => {
  it('el campo del código espera, y el estado y las fechas piden al momento', async () => {
    const { readFileSync } = await import('node:fs')
    const { fileURLToPath } = await import('node:url')
    const pagina = readFileSync(fileURLToPath(new URL('../pages/NegocioPage.tsx', import.meta.url)), 'utf8')
    // El texto del campo se ve al instante (filtro.consulta); la búsqueda usa consultaAplicada, que llega con retraso.
    expect(pagina).toContain('conRetraso(setConsultaAplicada)')
    expect(pagina).toContain('aplicar(filtro.consulta)')
    expect(pagina).toContain('return aplicar.cancelar')
    expect(pagina).toMatch(/q: consultaAplicada/)
    expect(pagina).toMatch(/\[api, filtro\.estado, filtro\.desde, filtro\.hasta, consultaAplicada, intento\]/)
    expect(pagina).not.toMatch(/q: filtro\.consulta/)
  })
})
