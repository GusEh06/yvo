import { describe, expect, it } from 'vitest'

import { calcularMontos, FueraDeCobertura, SeguroInvalido, totalAlCuarto } from '@/contrato/cotizar'

describe('calcularMontos', () => {
  it('reproduce el ejemplo normativo de Obarrio a Casco Antiguo', () => {
    const mediano = calcularMontos({
      kmRecta: 3.892,
      kmRuta: 6.076,
      tamano: 'mediano',
      valorDeclarado: 80,
      quiereSeguro: true,
    })
    expect(mediano.anillo).toBe(4.5)
    expect(mediano.kmUmbral).toBe(5.449)
    expect(mediano.kmExceso).toBe(0.627)
    expect(mediano.recargo).toBe(0.2195)
    expect(mediano.montoTamano).toBe(7.0793)
    expect(mediano.seguro).toBe(1.2)
    expect(mediano.crudo).toBe(8.2793)
    expect(mediano.total).toBe(8.25)

    const sobre = calcularMontos({
      kmRecta: 3.892,
      kmRuta: 6.076,
      tamano: 'sobre',
      valorDeclarado: 0,
      quiereSeguro: false,
    })
    expect(sobre.montoTamano).toBe(4.7195)
    expect(sobre.total).toBe(4.75)
  })

  it('reproduce el viaje corto de San Francisco a Obarrio', () => {
    const montos = calcularMontos({
      kmRecta: 1.509,
      kmRuta: 1.82,
      tamano: 'sobre',
      valorDeclarado: 0,
      quiereSeguro: false,
    })
    expect(montos.anillo).toBe(3.5)
    expect(montos.kmUmbral).toBe(2.113)
    expect(montos.kmExceso).toBe(0)
    expect(montos.total).toBe(3.5)
  })

  it('elige el anillo en los bordes', () => {
    const anillo = (km: number) =>
      calcularMontos({ kmRecta: km, kmRuta: km, tamano: 'sobre', valorDeclarado: 0, quiereSeguro: false }).anillo
    expect(anillo(3)).toBe(3.5)
    expect(anillo(3.001)).toBe(4.5)
    expect(anillo(6)).toBe(4.5)
    expect(anillo(6.001)).toBe(6)
    expect(anillo(10)).toBe(6)
    expect(anillo(10.001)).toBe(8)
    expect(anillo(15)).toBe(8)
    expect(() => anillo(15.001)).toThrow(FueraDeCobertura)
    expect(() => anillo(17.445)).toThrow(FueraDeCobertura)
  })

  it('redondea el total half-up al cuarto de balboa', () => {
    const base = calcularMontos({
      kmRecta: 0,
      kmRuta: 0,
      tamano: 'sobre',
      valorDeclarado: 0,
      quiereSeguro: false,
    })
    expect(base.crudo).toBe(3.5)
    expect(base.total).toBe(3.5)
    const empate = calcularMontos({
      kmRecta: 3.892,
      kmRuta: 6.076,
      tamano: 'mediano',
      valorDeclarado: 80,
      quiereSeguro: true,
    })
    expect(empate.total).toBe(8.25)
    expect(totalAlCuarto(8.125)).toBe(8.25)
    expect(totalAlCuarto(8.4)).toBe(8.5)
    expect(totalAlCuarto(8.1)).toBe(8)
    expect(
      calcularMontos({
        kmRecta: 10.001,
        kmRuta: 10.001,
        tamano: 'sobre',
        valorDeclarado: 0,
        quiereSeguro: false,
      }).total,
    ).toBe(8)
  })

  it('aplica el mínimo y el máximo del seguro', () => {
    const bajo = calcularMontos({
      kmRecta: 1,
      kmRuta: 1,
      tamano: 'sobre',
      valorDeclarado: 20,
      quiereSeguro: true,
    })
    expect(bajo.seguro).toBe(0.5)
    const tope = calcularMontos({
      kmRecta: 1,
      kmRuta: 1,
      tamano: 'sobre',
      valorDeclarado: 1000,
      quiereSeguro: true,
    })
    expect(tope.seguro).toBe(15)
    expect(() =>
      calcularMontos({
        kmRecta: 1,
        kmRuta: 1,
        tamano: 'sobre',
        valorDeclarado: 0,
        quiereSeguro: true,
      }),
    ).toThrow(SeguroInvalido)
  })

  it('usa 0.400 km como piso del umbral cuando la recta es más corta', () => {
    const montos = calcularMontos({
      kmRecta: 0.1,
      kmRuta: 0.1,
      tamano: 'sobre',
      valorDeclarado: 0,
      quiereSeguro: false,
    })
    expect(montos.kmRecta).toBe(0.1)
    expect(montos.anillo).toBe(3.5)
    expect(montos.kmUmbral).toBe(0.56)
    expect(montos.kmExceso).toBe(0)
  })
})
