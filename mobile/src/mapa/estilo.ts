import { colores } from '../tema/tokens';

import { zoomPara, type Punto } from './geometria';

/** DESIGN §7: la ruta va en magenta #E8317F, de 5 a 6 px. */
export const RUTA_COLOR = colores.magenta;
export const RUTA_GROSOR = 5;
/** Tramo ya recorrido: el mismo magenta, más tenue (DESIGN §7). */
export const RECORRIDO_COLOR = '#F5A3C7';

/** Centro del rectángulo que encierra los puntos. */
export function centroDe(puntos: Punto[]): Punto {
  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  for (const punto of puntos) {
    minLat = Math.min(minLat, punto.lat);
    maxLat = Math.max(maxLat, punto.lat);
    minLng = Math.min(minLng, punto.lng);
    maxLng = Math.max(maxLng, punto.lng);
  }
  return { lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 };
}

/** Centro y zoom para que se vea toda la ruta. */
export function encuadre(puntos: Punto[], ancho = 360, alto = 320) {
  return { centro: centroDe(puntos), zoom: zoomPara(puntos, ancho, alto) };
}
