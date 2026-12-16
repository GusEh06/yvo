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

export type LeerRastreo = (token: string) => Promise<{ ruta: Punto[] }>;

const guardadas = new Map<string, Punto[] | null>();

/** Para las pruebas. */
export function olvidarRutas() {
  guardadas.clear();
}

/**
 * La ruta de un envío: la de la demo si es el de docs/mocks; si no, la polilínea que el
 * servidor da en el rastreo. Una por token. Si falla, null y se reintenta luego.
 */
export async function rutaDelEnvio(
  envio: { id: string; token_rastreo: string | null },
  leer: LeerRastreo,
): Promise<Punto[] | null> {
  const local = puntosDe(envio.id);
  if (local) return local;
  const token = envio.token_rastreo;
  if (!token) return null;
  if (guardadas.has(token)) return guardadas.get(token) ?? null;
  try {
    const respuesta = await leer(token);
    const puntos =
      Array.isArray(respuesta.ruta) && respuesta.ruta.length > 1
        ? respuesta.ruta.map((punto) => ({ lat: punto.lat, lng: punto.lng }))
        : null;
    guardadas.set(token, puntos);
    return puntos;
  } catch {
    return null;
  }
}
