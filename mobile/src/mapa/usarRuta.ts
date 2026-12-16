import { cliente } from '@/datos';
import type { Envio } from '@/datos';

import { useEffect, useMemo, useState } from 'react';

import type { Punto } from './geometria';
import { polilineaDe, puntosDe, rutaDelEnvio } from './ruta';

type EnvioConRuta = Pick<Envio, 'id' | 'token_rastreo'> & { ruta?: Envio['ruta'] };

/**
 * La línea de la ruta de un envío: `ruta.polyline` del Envio (#109) si viene; en la demo, docs/mocks;
 * si no, GET /rastreo/{token}.ruta, que el backend arma con Routes (MAPS_PROVIDER=google).
 */
export function useRuta(envio: EnvioConRuta | null | undefined): Punto[] | null {
  const id = envio?.id;
  const token = envio?.token_rastreo ?? null;
  const contrato = envio?.ruta;
  const propia = useMemo(() => {
    const puntos = polilineaDe(contrato);
    return puntos.length > 1 ? puntos : null;
  }, [contrato]);
  const local = propia ?? (id ? puntosDe(id) : null);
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
