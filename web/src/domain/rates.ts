import type { PackageSize, Rate } from '@/api/types'

/** Misma cifra que la app móvil. El tamaño no cambia el precio. */
export const TARIFA_FIJA = 3.5

export const RATES: Rate[] = [
  {
    size: 'sobre',
    name: 'Sobre',
    detail: 'Documentos y cosas planas.',
    amount: TARIFA_FIJA,
    currency: 'PAB',
  },
  {
    size: 'pequeno',
    name: 'Pequeño',
    detail: 'Cabe en una mochila.',
    amount: TARIFA_FIJA,
    currency: 'PAB',
  },
  {
    size: 'mediano',
    name: 'Mediano',
    detail: 'Como una caja de zapatos.',
    amount: TARIFA_FIJA,
    currency: 'PAB',
  },
  {
    size: 'grande',
    name: 'Grande',
    detail: 'Lo que entra en el baúl de la moto.',
    amount: TARIFA_FIJA,
    currency: 'PAB',
  },
]

export function rateFor(size: PackageSize) {
  const rate = RATES.find((item) => item.size === size)
  if (!rate) throw new Error('Tamaño desconocido.')
  return rate
}
