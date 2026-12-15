import { ErrorYvo, type EstadoEnvio } from './tipos';

/**
 * Única secuencia de la entrega:
 * asignado → aceptado → recogido (con foto) → en_camino → entregado (PIN y foto).
 * Cualquier salto o retroceso se rechaza. `en_camino` repetido en iniciarRuta es un no-op.
 */
const SIGUIENTE: Partial<Record<EstadoEnvio, EstadoEnvio>> = {
  asignado: 'aceptado',
  aceptado: 'recogido',
  recogido: 'en_camino',
  en_camino: 'entregado',
};

export const ESTADOS: EstadoEnvio[] = [
  'creado',
  'asignado',
  'aceptado',
  'recogido',
  'en_camino',
  'entregado',
  'cancelado',
];

export function transicionValida(desde: EstadoEnvio, hacia: EstadoEnvio) {
  return SIGUIENTE[desde] === hacia;
}

export function exigirTransicion(desde: EstadoEnvio, hacia: EstadoEnvio) {
  if (!transicionValida(desde, hacia)) {
    throw new ErrorYvo('estado_invalido', 'Esa entrega no puede pasar a ese paso.');
  }
}

export function exigirFoto(foto: string | undefined | null, mensaje: string) {
  if (!foto?.trim()) {
    throw new ErrorYvo('datos', mensaje);
  }
}

export function exigirPin(pin: string, esperado: string) {
  if (!pin.trim() || pin.trim() !== esperado) {
    throw new ErrorYvo('pin_incorrecto', 'Ese código no coincide. Pídeselo de nuevo.');
  }
}

/** Una posición no cambia el estado. Solo se acepta cuando ya va en camino. */
export function exigirPosicion(estado: EstadoEnvio) {
  if (estado !== 'en_camino') {
    throw new ErrorYvo('estado_invalido', 'Este envío no está compartiendo ubicación.');
  }
}

/** Lo único que la interfaz puede ofrecer en cada estado. */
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

export const PREFIJO_API = '/api/v1';

export function caminoEnvio(id: string, sufijo = '') {
  return `${PREFIJO_API}/envios/${encodeURIComponent(id)}${sufijo}`;
}
