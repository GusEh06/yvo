import { cliente, usarMocks } from '@/datos';

import { useEffect, useRef, useState } from 'react';

import { rumboGrados, type Punto } from './geometria';
import { rutaDemo } from './ruta';

type Opciones = {
  envioId: string;
  activo: boolean;
  rapido?: boolean;
};

export function esperaSimulador(conMocks: boolean, rapido: boolean) {
  if (!conMocks) return 4500;
  return rapido ? 220 : 700;
}

export function saltoSimulador(rapido: boolean) {
  return rapido ? 3 : 1;
}

/** Un paso sobre la polilínea oficial. Cada punto emitido existe en esa ruta. */
export function pasoSimulador(indice: number, salto: number, puntos: Punto[], rapido: boolean, ahora = new Date()) {
  const i = Math.min(Math.max(0, indice), Math.max(0, puntos.length - 1));
  const actual = puntos[i];
  const siguiente = puntos[Math.min(i + 1, puntos.length - 1)];
  const proximo = Math.min(i + salto, puntos.length - 1);
  return {
    lectura: {
      lat: actual.lat,
      lng: actual.lng,
      rumbo: rumboGrados(actual, siguiente),
      velocidad_kmh: rapido ? 24 : 9,
      precision_m: 8,
      registrado_en: ahora.toISOString(),
    },
    proximo,
    terminado: puntos.length === 0 || i >= puntos.length - 1,
  };
}

/** Camina la polilínea de docs/mocks y publica cada punto con enviarPosicion. */
export function useSimulador({ envioId, activo, rapido = true }: Opciones) {
  const paso = useRef(0);
  const [indice, setIndice] = useState(0);
  const [terminado, setTerminado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [visto, setVisto] = useState(activo);
  const total = rutaDemo.puntos.length;

  if (activo !== visto) {
    setVisto(activo);
    if (activo) {
      setIndice(0);
      setTerminado(false);
      setFallo(null);
    }
  }

  useEffect(() => {
    if (!activo) return;
    // Con el API real el recorrido corre en el servidor: aquí solo se le pide que arranque.
    if (!usarMocks()) {
      void cliente
        .iniciarSimulador(envioId)
        .catch((causa) => setFallo(causa instanceof Error ? causa.message : 'No se pudo iniciar el simulador.'));
      return;
    }
    let vivo = true;
    paso.current = 0;
    const salto = saltoSimulador(rapido);
    const espera = esperaSimulador(usarMocks(), rapido);

    const timer = setInterval(() => {
      if (!vivo) return;
      const puntos = rutaDemo.puntos;
      const avance = pasoSimulador(paso.current, salto, puntos, rapido);
      void cliente
        .enviarPosicion({ envioId, ...avance.lectura })
        .catch(() => undefined);
      paso.current = avance.proximo;
      setIndice(avance.proximo);
      if (avance.terminado) {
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

  return { indice, total, terminado, fallo };
}
