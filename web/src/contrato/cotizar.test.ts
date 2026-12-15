import { describe, expect, it } from 'vitest'

import { calcularMontos, FueraDeCobertura } from '@/contrato/cotizar'

describe('calcularMontos', () => {
  it('reproduce el ejemplo mediano con seguro de specs/api.md', () => {
    const montos = calcularMontos({
      kmRecta: 3.892,
      kmRuta: 6.076,
      tamano: 'mediano',
      valorDeclarado: 80,
      quiereSeguro: true,
    })
    expect(montos.anillo).toBe(4.5)
    expect(montos.kmUmbral).toBe(5.449)
    expect(montos.kmExceso).toBe(0.627)
    expect(montos.recargo).toBe(0.2195)
    expect(montos.montoTamano).toBe(7.0793)
    expect(montos.seguro).toBe(1.2)
    expect(montos.crudo).toBe(8.2793)
    expect(montos.total).toBe(8.25)
  })

  it('deja el recargo en cero cuando la ruta no pasa de 1.4 veces la recta', () => {
    const montos = calcularMontos({
      kmRecta: 1.509,
      kmRuta: 1.82,
      tamano: 'sobre',
      valorDeclarado: 0,
      quiereSeguro: false,
    })
    expect(montos.kmExceso).toBe(0)
    expect(montos.total).toBe(3.5)
  })

  it('rechaza una recta de más de 15 km', () => {
    expect(() =>
      calcularMontos({
        kmRecta: 17.445,
        kmRuta: 18,
        tamano: 'sobre',
        valorDeclarado: 0,
        quiereSeguro: false,
      }),
    ).toThrow(FueraDeCobertura)
  })
})
