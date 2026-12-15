import { ErrorYvo, type EstadoEnvio, type FaseMapa } from './tipos';

/**
 * Pares de specs/business-rules.md. Cualquier otro salto es TRANSICION_INVALIDA.
 * El repartidor solo usa aceptado → recogido (con foto) → en_camino → entregado (PIN y foto).
 */
const PARES: readonly (readonly [EstadoEnvio, EstadoEnvio])[] = [
  ['borrador', 'cotizado'],
  ['borrador', 'cancelado'],
  ['cotizado', 'cotizado'],
  ['cotizado', 'confirmado'],
  ['cotizado', 'cancelado'],
  ['confirmado', 'asignado'],
  ['confirmado', 'cancelado'],
  ['asignado', 'aceptado'],
  ['asignado', 'confirmado'],
  ['asignado', 'cancelado'],
  ['aceptado', 'recogido'],
  ['aceptado', 'confirmado'],
  ['aceptado', 'cancelado'],
  ['recogido', 'en_camino'],
  ['recogido', 'incidencia'],
  ['en_camino', 'entregado'],
  ['en_camino', 'incidencia'],
  ['incidencia', 'en_camino'],
  ['incidencia', 'cancelado'],
];

export const ESTADOS: EstadoEnvio[] = [
  'borrador',
  'cotizado',
  'confirmado',
  'asignado',
  'aceptado',
  'recogido',
  'en_camino',
  'entregado',
  'cancelado',
  'incidencia',
];

export const PREFIJO_API = '/api/v1';

export function camino(sufijo: string) {
  const ruta = sufijo.startsWith('/') ? sufijo : `/${sufijo}`;
  return `${PREFIJO_API}${ruta}`;
}

export function transicionValida(desde: EstadoEnvio, hacia: EstadoEnvio) {
  return PARES.some(([origen, destino]) => origen === desde && destino === hacia);
}

export function exigirTransicion(desde: EstadoEnvio, hacia: EstadoEnvio) {
  if (!transicionValida(desde, hacia)) {
    throw new ErrorYvo('estado_invalido', 'Esa entrega no puede pasar a ese paso.');
  }
}

export function exigirFoto(foto: string | undefined | null, mensaje: string) {
  if (!foto?.trim()) throw new ErrorYvo('datos', mensaje);
}

export function exigirPin(pin: string, esperado: string) {
  if (!pin.trim() || pin.trim() !== esperado) {
    throw new ErrorYvo('pin_incorrecto', 'Ese PIN no es. Pídeselo de nuevo a quien recibe.');
  }
}

/** La ubicación no se acepta antes de aceptar ni después de entregar. No salta la foto. */
export function puedeEnviarUbicacion(estado: EstadoEnvio) {
  return estado === 'aceptado' || estado === 'recogido' || estado === 'en_camino';
}

export function exigirUbicacion(estado: EstadoEnvio) {
  if (!puedeEnviarUbicacion(estado)) {
    throw new ErrorYvo('estado_invalido', 'Este envío no está compartiendo ubicación.');
  }
}

export type AccionEnvio = 'aceptar' | 'recoger' | 'salir' | 'entregar';

export function accionSiguiente(estado: EstadoEnvio): AccionEnvio | null {
  switch (estado) {
    case 'asignado':
      return 'aceptar';
    case 'aceptado':
      return 'recoger';
    case 'recogido':
      return 'salir';
    case 'en_camino':
      return 'entregar';
    default:
      return null;
  }
}

export function presentar(estado: EstadoEnvio, nombre: string | null, barrio: string): { fase_mapa: FaseMapa; estado_texto: string } {
  const quien = nombre?.split(' ')[0] || 'El repartidor';
  switch (estado) {
    case 'borrador':
      return { fase_mapa: 'reposo', estado_texto: 'Este envío todavía es un borrador.' };
    case 'cotizado':
      return { fase_mapa: 'reposo', estado_texto: 'La tarifa ya quedó fija.' };
    case 'confirmado':
    case 'asignado':
      return { fase_mapa: 'buscando', estado_texto: 'Estamos buscando un repartidor.' };
    case 'aceptado':
      return { fase_mapa: 'va_al_origen', estado_texto: `${quien} va hacia el punto de recogida.` };
    case 'recogido':
      return { fase_mapa: 'recogido', estado_texto: `${quien} ya recogió el paquete.` };
    case 'en_camino':
      return { fase_mapa: 'en_camino', estado_texto: `${quien} va en camino a ${barrio}.` };
    case 'incidencia':
      return { fase_mapa: 'retraso', estado_texto: 'Hay un problema con este envío.' };
    case 'entregado':
      return { fase_mapa: 'entregado', estado_texto: 'Entregado.' };
    case 'cancelado':
      return { fase_mapa: 'reposo', estado_texto: 'Este envío se canceló.' };
  }
}
