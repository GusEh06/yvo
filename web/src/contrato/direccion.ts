import type { Direccion } from '@/contrato/tipos'

/** El lugar que eligió quien pide el envío, en la forma de Direccion del contrato. */
export function direccionDesde(lugar: { label: string; address: string; lat: number; lng: number }): Direccion {
  return {
    barrio: lugar.label,
    direccion: lugar.address,
    referencia: null,
    lat: lugar.lat,
    lng: lugar.lng,
  }
}
