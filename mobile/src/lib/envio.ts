import type { EstadoEnvio, Lugar } from '@/datos';

export function fraseEstado(estado: EstadoEnvio) {
  switch (estado) {
    case 'creado':
      return 'Recién creado';
    case 'asignado':
      return 'Por aceptar';
    case 'aceptado':
      return 'Lista para recoger';
    case 'recogido':
      return 'Recogido, falta salir';
    case 'en_camino':
      return 'En camino';
    case 'entregado':
      return 'Entregado';
    case 'cancelado':
      return 'Cancelado';
  }
}

export function esPendiente(estado: EstadoEnvio) {
  return estado !== 'entregado' && estado !== 'cancelado';
}

export function fraseLugar(lugar: Lugar) {
  return `${lugar.barrio} · ${lugar.direccion}`;
}
