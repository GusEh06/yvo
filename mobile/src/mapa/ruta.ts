import datos from '../../../docs/mocks/ruta-simulador-panama.json';
import type { Punto } from './geometria';

/** Envío YVO-4K7M, el que docs/mocks deja en camino. */
export const RUTA_DEMO_ID = 'f6000001-0000-4000-8000-000000000001';

const crudo = datos.datos;

export const rutaDemo = {
  id: 'obarrio-casco',
  envioId: RUTA_DEMO_ID,
  nombre: crudo.nombre,
  metros: Number(crudo.km_ruta) * 1000,
  puntos: crudo.puntos.map((punto) => ({ lat: punto.lat, lng: punto.lng })) satisfies Punto[],
};

export function puntosDe(envioId: string): Punto[] | null {
  return envioId === rutaDemo.envioId ? rutaDemo.puntos : null;
}

/** La ruta tal como llega (specs/api.md, #109): en el rastreo es un arreglo; en el Envio, `ruta.polyline`. */
export type RutaContrato = Punto[] | { polyline?: Punto[] | null } | null | undefined;

/** Los puntos válidos de la ruta. Sin polilínea no hay línea: nunca se inventa una recta. */
export function polilineaDe(ruta: RutaContrato): Punto[] {
  if (!ruta) return [];
  const puntos = Array.isArray(ruta) ? ruta : (ruta.polyline ?? []);
  return puntos
    .filter((punto) => Number.isFinite(punto?.lat) && Number.isFinite(punto?.lng))
    .map((punto) => ({ lat: punto.lat, lng: punto.lng }));
}

/**
 * Parte la ruta donde va el repartidor: lo recorrido (magenta sólido) y lo que falta (punteado).
 * Busca el tramo más cercano y mete el punto proyectado en los dos lados para que la línea no se corte.
 * Sin repartidor, todo es lo que falta.
 */
export function partirRutaEn(ruta: Punto[], punto?: Punto | null) {
  if (!punto || ruta.length < 2) return { recorrido: [] as Punto[], pendiente: ruta };
  let mejor = { indice: 0, t: 0, distancia: Infinity };
  for (let indice = 0; indice < ruta.length - 1; indice += 1) {
    const a = ruta[indice];
    const b = ruta[indice + 1];
    const dx = b.lng - a.lng;
    const dy = b.lat - a.lat;
    const largo = dx * dx + dy * dy;
    const t = largo === 0 ? 0 : Math.min(1, Math.max(0, ((punto.lng - a.lng) * dx + (punto.lat - a.lat) * dy) / largo));
    const px = a.lng + dx * t - punto.lng;
    const py = a.lat + dy * t - punto.lat;
    const distancia = px * px + py * py;
    if (distancia < mejor.distancia) mejor = { indice, t, distancia };
  }
  const a = ruta[mejor.indice];
  const b = ruta[mejor.indice + 1];
  const corte = { lat: a.lat + (b.lat - a.lat) * mejor.t, lng: a.lng + (b.lng - a.lng) * mejor.t };
  return {
    recorrido: [...ruta.slice(0, mejor.indice + 1), corte],
    pendiente: [corte, ...ruta.slice(mejor.indice + 1)],
  };
}

export type LeerRastreo = (token: string) => Promise<{ ruta: RutaContrato }>;

const guardadas = new Map<string, Punto[]>();

/** Para las pruebas. */
export function olvidarRutas() {
  guardadas.clear();
}

/**
 * La ruta de un envío: la `ruta.polyline` del propio Envio si viene (#109); si no, la de la demo;
 * si no, la del rastreo público. Solo se guarda una ruta con línea: una vacía se vuelve a pedir.
 */
export async function rutaDelEnvio(
  envio: { id: string; token_rastreo: string | null; ruta?: RutaContrato },
  leer: LeerRastreo,
): Promise<Punto[] | null> {
  const propia = polilineaDe(envio.ruta);
  if (propia.length > 1) return propia;
  const local = puntosDe(envio.id);
  if (local) return local;
  const token = envio.token_rastreo;
  if (!token) return null;
  const guardada = guardadas.get(token);
  if (guardada) return guardada;
  try {
    const puntos = polilineaDe((await leer(token)).ruta);
    if (puntos.length < 2) return null;
    guardadas.set(token, puntos);
    return puntos;
  } catch {
    return null;
  }
}
