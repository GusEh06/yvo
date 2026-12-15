import { describe, expect, it } from 'vitest'

import { sucursalParaCotizar } from '@/session/sucursal'

const A = 'c3000001-0000-4000-8000-000000000001'
const B = 'c3000002-0000-4000-8000-000000000002'

describe('sucursalParaCotizar', () => {
  it('sucursal con una sola: esa, aunque no pida nada', () => {
    expect(sucursalParaCotizar({ rol: 'sucursal', sucursal_ids: [A] })).toBe(A)
  })

  it('sucursal con varias: respeta la que pide si es suya', () => {
    expect(sucursalParaCotizar({ rol: 'sucursal', sucursal_ids: [A, B] }, B)).toBe(B)
  })

  it('sucursal con varias y sin pedir ninguna: la primera', () => {
    expect(sucursalParaCotizar({ rol: 'sucursal', sucursal_ids: [A, B] })).toBe(A)
    expect(sucursalParaCotizar({ rol: 'sucursal', sucursal_ids: [A, B] }, '')).toBe(A)
  })

  it('sucursal que pide una ajena: la primera de las suyas', () => {
    expect(sucursalParaCotizar({ rol: 'sucursal', sucursal_ids: [A] }, B)).toBe(A)
  })

  it('sucursal sin ninguna asignada: no manda nada', () => {
    expect(sucursalParaCotizar({ rol: 'sucursal', sucursal_ids: [] }, B)).toBeUndefined()
  })

  it('negocio: la que elija o ninguna', () => {
    expect(sucursalParaCotizar({ rol: 'negocio', sucursal_ids: [] }, B)).toBe(B)
    expect(sucursalParaCotizar({ rol: 'negocio', sucursal_ids: [] })).toBeUndefined()
  })

  it('los demás roles y sin sesión: ninguna, aunque la pidan', () => {
    for (const rol of ['persona', 'repartidor', 'soporte', 'admin'] as const) {
      expect(sucursalParaCotizar({ rol, sucursal_ids: [A] }, A)).toBeUndefined()
    }
    expect(sucursalParaCotizar(null, A)).toBeUndefined()
  })
})
