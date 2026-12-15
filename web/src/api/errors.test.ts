import { describe, expect, it } from 'vitest'

import { ApiError, textoDeError } from '@/api/errors'

describe('textoDeError', () => {
  it('quita el código del servidor y deja la frase', () => {
    expect(textoDeError(new ApiError('CONFLICTO: Ya hay una ayuda abierta.'), 'respaldo')).toBe('Ya hay una ayuda abierta.')
    expect(textoDeError(new ApiError('TRANSICION_INVALIDA: este ticket está cerrado.'), 'respaldo')).toBe('este ticket está cerrado.')
  })

  it('no toca frases normales, ni siquiera con dos puntos', () => {
    expect(textoDeError(new Error('Ese ticket no está.'), 'respaldo')).toBe('Ese ticket no está.')
    expect(textoDeError(new Error('Hola: así sí.'), 'respaldo')).toBe('Hola: así sí.')
  })

  it('usa el respaldo si no hay mensaje', () => {
    expect(textoDeError('algo', 'respaldo')).toBe('respaldo')
    expect(textoDeError(new Error(''), 'respaldo')).toBe('respaldo')
  })
})
