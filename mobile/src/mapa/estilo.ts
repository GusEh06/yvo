import { colores } from '../tema/tokens';

import { zoomPara, type Punto } from './geometria';

/** DESIGN §7 y PR #110: lo recorrido va en magenta sólido; lo que falta, punteado. */
export const RUTA_COLOR = colores.magenta;
export const RUTA_GROSOR = 5;
/** Punteado de lo que falta: trazos cortos con punta redonda se ven como puntos. */
export const PATRON_PUNTEADO = [1, 10];
/** Origen: el punto naranja. Destino: la casita (branding/ui/tracking.html). */
export const COLOR_ORIGEN = '#FF9A3D';
export const COLOR_CASA = colores.berenjena;
export const COLOR_TIERRA = '#FBE6EE';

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

/**
 * Margen alrededor de la ruta, proporcional al mapa: el 12 % del lado corto, entre 12 y 64 px.
 * Así un mapa chico (vista previa) no corta la ruta y uno grande no la deja diminuta.
 */
export function paddingPara(ancho: number, alto: number) {
  const lado = Math.min(ancho, alto);
  if (!Number.isFinite(lado) || lado <= 0) return 12;
  return Math.round(Math.min(64, Math.max(12, lado * 0.12)));
}

/** Centro y zoom para que toda la ruta quepa en un mapa de ese tamaño, con su margen. */
export function encuadre(puntos: Punto[], ancho: number, alto: number) {
  const margen = paddingPara(ancho, alto);
  // zoomPara ya deja 64 px de aire en total; aquí se cambia por el margen proporcional.
  return { centro: centroDe(puntos), zoom: zoomPara(puntos, ancho - 2 * margen + 64, alto - 2 * margen + 64) };
}
