import type { Direccion, EstadoEnvio } from '@/datos';

export function fraseEstado(estado: EstadoEnvio): string {
  switch (estado) {
    case 'borrador':
      return 'Todavía es un borrador';
    case 'cotizado':
      return 'La tarifa ya quedó fija';
    case 'confirmado':
      return 'Estamos buscando un repartidor';
    case 'asignado':
      return 'Por aceptar';
    case 'aceptado':
      return 'Lista para recoger';
    case 'recogido':
      return 'Recogido, falta salir';
    case 'en_camino':
      return 'En camino';
    case 'incidencia':
      return 'Hay un problema con este envío';
    case 'entregado':
      return 'Entregado';
    case 'cancelado':
      return 'Cancelado';
  }
}

export function esPendiente(estado: EstadoEnvio) {
  return estado !== 'entregado' && estado !== 'cancelado';
}

export function fraseLugar(lugar: Direccion) {
  return lugar.direccion.includes(lugar.barrio) ? lugar.direccion : `${lugar.barrio} · ${lugar.direccion}`;
}
