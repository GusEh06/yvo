import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { interpolar, siguienteGiro, suave } from './avatar';
import { distanciaMetros, type Punto } from './geometria';

// Un salto más largo que esto no se anima: es otra ruta o un reinicio.
const SALTO_M = 800;

/** Respeta «Reducir movimiento» del teléfono. */
export function useMenosMovimiento() {
  const [menos, setMenos] = useState(false);
  useEffect(() => {
    let vivo = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((valor) => {
        if (vivo) setMenos(valor);
      })
      .catch(() => undefined);
    const suscripcion = AccessibilityInfo.addEventListener('reduceMotionChanged', (valor) => setMenos(valor));
    return () => {
      vivo = false;
      suscripcion?.remove();
    };
  }, []);
  return menos;
}

/** Lleva el punto de la posición anterior a la nueva cuadro a cuadro. Con menos movimiento, salta. */
export function useMovimiento(destino: Punto | null | undefined, menos: boolean, duracion = 1000): Punto | null {
  const [actual, setActual] = useState<Punto | null>(destino ?? null);
  const ultimo = useRef<Punto | null>(destino ?? null);
  const lat = destino?.lat;
  const lng = destino?.lng;

  useEffect(() => {
    let cuadro = 0;
    if (lat === undefined || lng === undefined) {
      cuadro = requestAnimationFrame(() => {
        ultimo.current = null;
        setActual(null);
      });
      return () => cancelAnimationFrame(cuadro);
    }
    const meta = { lat, lng };
    const desde = ultimo.current;
    if (!desde || menos || distanciaMetros(desde, meta) > SALTO_M) {
      cuadro = requestAnimationFrame(() => {
        ultimo.current = meta;
        setActual(meta);
      });
      return () => cancelAnimationFrame(cuadro);
    }
    const inicio = Date.now();
    const paso = () => {
      const t = Math.min(1, (Date.now() - inicio) / duracion);
      const punto = interpolar(desde, meta, suave(t));
      ultimo.current = punto;
      setActual(punto);
      if (t < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [lat, lng, menos, duracion]);

  return actual;
}

/** Giro acumulado hacia el rumbo, siempre por el camino corto. */
export function useGiro(rumbo: number | null | undefined) {
  const previo = useRef<number | null>(null);
  const [giro, setGiro] = useState(0);
  useEffect(() => {
    if (typeof rumbo !== 'number' || !Number.isFinite(rumbo)) return;
    const cuadro = requestAnimationFrame(() => {
      previo.current = siguienteGiro(previo.current, rumbo);
      setGiro(previo.current);
    });
    return () => cancelAnimationFrame(cuadro);
  }, [rumbo]);
  return giro;
}
