import { describe, expect, it, vi } from 'vitest'

import { elegirPunto, opcionesInteraccion, siguienteGiro } from '@/components/map/interaccion'

describe('elegirPunto', () => {
  it('no llama a onPick si el mapa no es interactivo', () => {
    const onPick = vi.fn()
    expect(elegirPunto(false, onPick, { lat: 9, lng: -79.5 })).toBe(false)
    expect(onPick).not.toHaveBeenCalled()
  })

  it('llama a onPick con el punto si es interactivo', () => {
    const onPick = vi.fn()
    expect(elegirPunto(true, onPick, { lat: 9, lng: -79.5 })).toBe(true)
    expect(onPick).toHaveBeenCalledWith({ lat: 9, lng: -79.5 })
  })

  it('sin oyente o sin punto no hace nada', () => {
    expect(elegirPunto(true, undefined, { lat: 9, lng: -79.5 })).toBe(false)
    const onPick = vi.fn()
    expect(elegirPunto(true, onPick, null)).toBe(false)
    expect(onPick).not.toHaveBeenCalled()
  })
})

describe('opcionesInteraccion', () => {
  it('apaga gestos, zoom y teclado cuando el mapa es fijo', () => {
    expect(opcionesInteraccion(false)).toEqual({ gestureHandling: 'none', zoomControl: false, keyboardShortcuts: false })
    expect(opcionesInteraccion(true)).toEqual({ gestureHandling: 'cooperative', zoomControl: true, keyboardShortcuts: true })
  })
})

describe('siguienteGiro', () => {
  it('compensa la punta al noreste', () => {
    expect(siguienteGiro(null, 45)).toBe(0)
    expect(siguienteGiro(null, 180)).toBe(135)
  })

  it('cruza el norte por el camino corto', () => {
    // De 350° a 10° son 20° hacia la derecha, no 340° hacia atrás.
    expect(siguienteGiro(siguienteGiro(null, 350), 10)).toBe(325)
    expect(siguienteGiro(325, 350)).toBe(305)
  })
})
