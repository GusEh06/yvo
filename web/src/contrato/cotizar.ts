import type { Tamano } from '@/contrato/tipos'
import { rutaConocida } from '@/contrato/rutaDemo'
import { buildRoute, haversineMeters } from '@/domain/geo'

export const MULTIPLICADOR: Record<Tamano, number> = {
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

export class SeguroInvalido extends Error {
  constructor() {
    super('Si aseguras, el valor tiene que ser mayor que 0 y como máximo B/. 1,000.00.')
    this.name = 'SeguroInvalido'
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

/** Half-up: el empate sube. */
export function halfUp(valor: number, decimales: number) {
  const factor = 10 ** decimales
  return Math.round(valor * factor) / factor
}

/** El total cobrado es un múltiplo de 0.25. 8.125 (32.5 cuartos) queda en 8.25. */
export function totalAlCuarto(crudo: number) {
  const pasos = Math.round(crudo / 0.25)
  return halfUp(pasos * 0.25, 2)
}

/** Anillos de distancia en línea recta: hasta 3 km 3.50, hasta 6 km 4.50, hasta 10 km 6.00 y hasta 15 km 8.00. */
export const ANILLOS: { hastaKm: number; monto: number }[] = [
  { hastaKm: 3, monto: 3.5 },
  { hastaKm: 6, monto: 4.5 },
  { hastaKm: 10, monto: 6 },
  { hastaKm: 15, monto: 8 },
]

/** 0–3 inclusive 3.50; >3–6 4.50; >6–10 6.00; >10–15 8.00. */
export function anilloPorKm(kmRecta: number) {
  const km = halfUp(kmRecta, 3)
  if (km > 15) throw new FueraDeCobertura(km)
  return (ANILLOS.find((anillo) => km <= anillo.hastaKm) ?? ANILLOS[ANILLOS.length - 1]).monto
}

/**
 * Orden de specs/business-rules.md: q3 de la recta, anillo, piso de 0.400 km
 * solo para el umbral, recargo, tamaño, seguro con mínimo 0.50 y máximo 15.00,
 * y total half-up al cuarto de balboa.
 */
export function calcularMontos(input: {
  kmRecta: number
  kmRuta: number
  tamano: Tamano
  valorDeclarado: number
  quiereSeguro: boolean
}): MontosCotizacion {
  const kmRecta = halfUp(input.kmRecta, 3)
  const kmRuta = halfUp(input.kmRuta, 3)
  const anillo = anilloPorKm(kmRecta)
  const baseUmbral = kmRecta >= 0.4 ? kmRecta : 0.4
  const kmUmbral = halfUp(1.4 * baseUmbral, 3)
  const kmExceso = halfUp(Math.max(0, kmRuta - kmUmbral), 3)
  const recargo = halfUp(0.35 * kmExceso, 4)
  const multiplicador = MULTIPLICADOR[input.tamano]
  const montoTamano = halfUp((anillo + recargo) * multiplicador, 4)
  let seguro = 0
  if (input.quiereSeguro) {
    if (!(input.valorDeclarado > 0) || input.valorDeclarado > 1000) throw new SeguroInvalido()
    const prima = halfUp(input.valorDeclarado * 0.015, 2)
    seguro = Math.min(15, Math.max(0.5, prima))
  }
  const crudo = halfUp(montoTamano + seguro, 4)
  const total = totalAlCuarto(crudo)
  return {
    kmRecta,
    kmRuta,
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
  // El precio de los mocks no cambia; lo que se dibuja es la polilínea conocida si la hay.
  return { kmRecta: halfUp(recta, 3), kmRuta: halfUp(metros / 1000, 3), ruta: rutaConocida(origen, destino) ?? ruta }
}
