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
