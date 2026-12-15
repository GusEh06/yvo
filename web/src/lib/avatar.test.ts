import { describe, expect, it } from 'vitest'

import type { EstadoEnvio } from '@/contrato/tipos'
import { avatarDeEstado } from '@/lib/avatar'

describe('avatarDeEstado', () => {
  it('busca mientras no hay quien lo lleve, va de camino con repartidor y celebra al entregar', () => {
    expect(avatarDeEstado('confirmado')).toBe('searching')
    expect(avatarDeEstado('asignado')).toBe('searching')
    expect(avatarDeEstado('aceptado')).toBe('enRoute')
    expect(avatarDeEstado('recogido')).toBe('enRoute')
    expect(avatarDeEstado('en_camino')).toBe('enRoute')
    expect(avatarDeEstado('entregado')).toBe('delivered')
  })

  it('en reposo cuando todavía no hay envío en marcha o ya no lo hay', () => {
    const reposo: EstadoEnvio[] = ['borrador', 'cotizado', 'cancelado']
    for (const estado of reposo) expect(avatarDeEstado(estado)).toBe('idle')
  })
})
