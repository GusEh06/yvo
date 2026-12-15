import datos from './ruta-panama.json';
import type { Punto } from './geometria';

export const RUTA_DEMO_ID = 'env_ana';

export const rutaDemo = datos as {
  id: string;
  envioId: string;
  nombre: string;
  origen: string;
  destino: string;
  calles: string[];
  metros: number;
  fuente: string;
  puntos: Punto[];
};

export function puntosDe(envioId: string): Punto[] | null {
  return envioId === rutaDemo.envioId ? rutaDemo.puntos : null;
}
