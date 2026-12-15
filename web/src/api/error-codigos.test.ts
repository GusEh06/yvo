import { describe, expect, it } from 'vitest'

import { ApiError, esErrorDe } from '@/api/errors'

describe('ApiError', () => {
  it('toma el código de lo que antepone el mock', () => {
    const error = new ApiError('CONFLICTO: Ya tienes otra ayuda abierta.')
    expect(error.codigo).toBe('CONFLICTO')
    expect(error.estado).toBeNull()
    expect(new ApiError('Ese ticket no está.').codigo).toBeNull()
  })

  it('el código que manda el servidor gana y trae estado y detalles', () => {
    const error = new ApiError('Ese envío no se puede cancelar.', { codigo: 'TRANSICION_INVALIDA', estado: 409, detalles: { desde: 'recogido' } })
    expect(error).toMatchObject({ codigo: 'TRANSICION_INVALIDA', estado: 409, detalles: { desde: 'recogido' } })
  })

  it('esErrorDe reconoce los códigos pedidos y nada más', () => {
    const error = new ApiError('COTIZACION_VENCIDA: Pasaron 30 minutos.')
    expect(esErrorDe(error, 'COTIZACION_VENCIDA', 'COTIZACION_DESACTUALIZADA')).toBe(true)
    expect(esErrorDe(error, 'CONFLICTO')).toBe(false)
    expect(esErrorDe(new Error('COTIZACION_VENCIDA: x'), 'COTIZACION_VENCIDA')).toBe(false)
    expect(esErrorDe('algo', 'CONFLICTO')).toBe(false)
  })
})
