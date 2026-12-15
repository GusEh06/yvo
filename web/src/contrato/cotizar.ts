import type { Tamano } from '@/contrato/tipos'
import { buildRoute, haversineMeters } from '@/domain/geo'

const MULTIPLICADOR: Record<Tamano, number> = {
  sobre: 1,
  pequeno: 1.2,
  mediano: 1.5,
  grande: 2,
}

export class FueraDeCobertura extends Error {
  readonly kmRecta: string

  constructor(kmRecta: number) {
    super('Esa ruta se pasa de 15 km en línea recta. Por ahora no la cubrimos.')
    this.name = 'FueraDeCobertura'
    this.kmRecta = kmRecta.toFixed(3)
  }
}

export type MontosCotizacion = {
  kmRecta: number
  kmRuta: number
  kmUmbral: number
  kmExceso: number
  anillo: number
  recargo: number
  multiplicador: number
  montoTamano: number
  seguro: number
  crudo: number
  total: number
}

/** Anillo de la demo: hasta 2.5 km vale 3.50, hasta 10 km vale 4.50. */
export function anilloPorKm(kmRecta: number) {
  if (kmRecta <= 2.5) return 3.5
  if (kmRecta <= 10) return 4.5
  return 6
}

function redondear(valor: number, decimales: number) {
  const factor = 10 ** decimales
  return Math.round((valor + Number.EPSILON) * factor) / factor
}

/**
 * Desglose de la tarifa. El total se trunca al múltiplo de B/. 0.05 inferior,
 * como el ejemplo de B/. 8.25 en specs/api.md.
 */
export function calcularMontos(input: {
  kmRecta: number
  kmRuta: number
  tamano: Tamano
  valorDeclarado: number
  quiereSeguro: boolean
}): MontosCotizacion {
  if (input.kmRecta > 15) throw new FueraDeCobertura(input.kmRecta)
  const anillo = anilloPorKm(input.kmRecta)
  const kmUmbral = redondear(input.kmRecta * 1.4, 3)
  const kmExceso = redondear(Math.max(0, input.kmRuta - kmUmbral), 3)
  const recargo = redondear(kmExceso * 0.35, 4)
  const multiplicador = MULTIPLICADOR[input.tamano]
  const montoTamano = redondear((anillo + recargo) * multiplicador, 4)
  const seguro = input.quiereSeguro ? redondear(input.valorDeclarado * 0.015, 2) : 0
  const crudo = redondear(montoTamano + seguro, 4)
  const total = Math.floor(crudo * 20 + 1e-8) / 20
  return {
    kmRecta: input.kmRecta,
    kmRuta: input.kmRuta,
    kmUmbral,
    kmExceso,
    anillo,
    recargo,
    multiplicador,
    montoTamano,
    seguro,
    crudo,
    total,
  }
}

export function kilometrosDeRuta(origen: { lat: number; lng: number }, destino: { lat: number; lng: number }) {
  const recta = haversineMeters(origen, destino) / 1000
  const ruta = buildRoute(origen, destino)
  let metros = 0
  for (let index = 1; index < ruta.length; index += 1) {
    metros += haversineMeters(ruta[index - 1], ruta[index])
  }
  return { kmRecta: recta, kmRuta: metros / 1000, ruta }
}
