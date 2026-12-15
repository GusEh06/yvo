import { describe, expect, it } from 'vitest'

import { ANILLOS, calcularMontos, MULTIPLICADOR } from '@/contrato/cotizar'

describe('tarifa publicada en la portada', () => {
  it('los anillos que se muestran son los que se cobran', () => {
    for (const anillo of ANILLOS) {
      const cobro = calcularMontos({ kmRecta: anillo.hastaKm, kmRuta: anillo.hastaKm, tamano: 'sobre', valorDeclarado: 0, quiereSeguro: false })
      expect(cobro.anillo).toBe(anillo.monto)
    }
  })

  it('el primer anillo es el precio de partida y el tamaño solo multiplica', () => {
    expect(ANILLOS[0]).toEqual({ hastaKm: 3, monto: 3.5 })
    expect(ANILLOS.map((anillo) => anillo.hastaKm)).toEqual([3, 6, 10, 15])
    expect(MULTIPLICADOR.sobre).toBe(1)
    expect(MULTIPLICADOR.grande).toBeGreaterThan(MULTIPLICADOR.mediano)
  })
})
