import type { EstadoEnvio, Ubicacion } from '../datos/tipos';

import type { Punto } from './geometria';

/** Las caras del avatar D en el mapa: en camino, llegando y entregado (branding/avatar). */
export type EstadoAvatar = 'enRoute' | 'near' | 'delivered';

/**
 * Qué cara pone el repartidor. Entregado va en jade. «Llegando» cuando la fase es cerca
 * o faltan 2 minutos o menos, como en la web (#110).
 */
export function estadoAvatar(estado: EstadoEnvio | string, fase?: string | null, etaSegundos?: number | null): EstadoAvatar {
  if (estado === 'entregado') return 'delivered';
  if (fase === 'cerca') return 'near';
  if (typeof etaSegundos === 'number' && Number.isFinite(etaSegundos) && etaSegundos >= 0 && etaSegundos <= 120) return 'near';
  return 'enRoute';
}

/** Rumbo de una ubicación: `heading` del contrato nuevo (#109) o `rumbo`. */
export function rumboDe(ubicacion: Pick<Ubicacion, 'rumbo'> & { heading?: number | null } | null | undefined) {
  if (!ubicacion) return undefined;
  const valor = ubicacion.heading ?? ubicacion.rumbo;
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : undefined;
}

export function etaDe(ubicacion: { eta_segundos?: number | null } | null | undefined) {
  const valor = ubicacion?.eta_segundos;
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
}

/**
 * La frase del ETA. Sin `eta_segundos`, o ya entregado, no hay frase (se esconde).
 * Para quien espera: «Ricardo llega en unos 7 min». Para el repartidor: «Llegas en unos 7 min».
 */
export function fraseEta(opciones: { eta: number | null | undefined; estado: EstadoEnvio | string; nombre?: string; para?: 'cliente' | 'repartidor' }) {
  const { eta, estado, nombre, para = 'cliente' } = opciones;
  if (estado === 'entregado' || estado === 'cancelado') return null;
  if (typeof eta !== 'number' || !Number.isFinite(eta) || eta < 0) return null;
  if (eta <= 120) return para === 'repartidor' ? 'Ya casi llegas, menos de 2 min.' : 'Menos de 2 min. Ten a la mano a quien reciba.';
  const minutos = Math.max(2, Math.round(eta / 60));
  return para === 'repartidor' ? `Llegas en unos ${minutos} min.` : `${nombre ?? 'Tu repartidor'} llega en unos ${minutos} min.`;
}

/**
 * El giro de la gota para un rumbo. La punta del avatar mira al noreste (45°), así que se resta eso.
 * Toma el camino corto desde el giro anterior para no dar la vuelta entera al pasar por el norte.
 */
export function siguienteGiro(anterior: number | null, rumbo: number) {
  const objetivo = rumbo - 45;
  if (anterior === null) return objetivo;
  const delta = ((((objetivo - anterior) % 360) + 540) % 360) - 180;
  return anterior + delta;
}

/** Punto entre a y b, con t de 0 a 1. */
export function interpolar(a: Punto, b: Punto, t: number): Punto {
  const k = Math.min(1, Math.max(0, t));
  return { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k };
}

/** Curva suave de entrada y salida para el movimiento. */
export function suave(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}
