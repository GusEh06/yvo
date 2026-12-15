import { cliente } from '@/datos';

import { useEffect, useRef, useState } from 'react';

import { rumboGrados } from './geometria';
import { rutaDemo } from './ruta';

type Opciones = {
  envioId: string;
  activo: boolean;
  rapido?: boolean;
};

/** Camina la ruta de Obarrio a Costa del Este y publica cada punto con enviarPosicion. */
export function useSimulador({ envioId, activo, rapido = true }: Opciones) {
  const paso = useRef(0);
  const [indice, setIndice] = useState(0);
  const [terminado, setTerminado] = useState(false);
  const total = rutaDemo.puntos.length;

  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    paso.current = 0;
    setIndice(0);
    setTerminado(false);
    const salto = rapido ? 3 : 1;
    const espera = rapido ? 220 : 700;

    const timer = setInterval(() => {
      if (!vivo) return;
      const puntos = rutaDemo.puntos;
      const i = Math.min(paso.current, puntos.length - 1);
      const actual = puntos[i];
      const siguiente = puntos[Math.min(i + 1, puntos.length - 1)];
      void cliente
        .enviarPosicion({
          envioId,
          lat: actual.lat,
          lng: actual.lng,
          rumbo: rumboGrados(actual, siguiente),
          velocidad: rapido ? 24 : 9,
        })
        .catch(() => undefined);
      const proximo = Math.min(i + salto, puntos.length - 1);
      paso.current = proximo;
      setIndice(proximo);
      if (proximo >= puntos.length - 1) {
        setTerminado(true);
        vivo = false;
        clearInterval(timer);
      }
    }, espera);

    return () => {
      vivo = false;
      clearInterval(timer);
    };
  }, [activo, envioId, rapido]);

  return { indice, total, terminado };
}
