import { cliente } from '@/datos';
import type { Envio } from '@/datos';

import { useEffect, useState } from 'react';

import type { Punto } from './geometria';
import { puntosDe, rutaDelEnvio } from './ruta';

/**
 * La línea de la ruta de un envío. En la demo sale de docs/mocks; con el API real
 * viene de GET /rastreo/{token}.ruta, que el backend arma con Routes (MAPS_PROVIDER=google).
 */
export function useRuta(envio: Pick<Envio, 'id' | 'token_rastreo'> | null | undefined): Punto[] | null {
  const id = envio?.id;
  const token = envio?.token_rastreo ?? null;
  const local = id ? puntosDe(id) : null;
  const [remota, setRemota] = useState<{ token: string; ruta: Punto[] | null } | null>(null);

  useEffect(() => {
    if (!id || local || !token) return;
    let vivo = true;
    void (async () => {
      const ruta = await rutaDelEnvio({ id, token_rastreo: token }, (valor) => cliente.rastreo(valor));
      if (vivo) setRemota({ token, ruta });
    })();
    return () => {
      vivo = false;
    };
  }, [id, token, local]);

  if (local) return local;
  return remota && remota.token === token ? remota.ruta : null;
}
