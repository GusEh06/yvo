import { cliente, type EntradaUbicacion, type EstadoEnvio } from '@/datos';

import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

/** El cliente no publica más seguido que cada 4 s ni se queda callado más de 15 s. */
export const INTERVALO_MIN_MS = 4000;
export const INTERVALO_MAX_MS = 15000;

export const OPCIONES_GPS = {
  accuracy: Location.Accuracy.Balanced,
  timeInterval: INTERVALO_MIN_MS,
  distanceInterval: 0,
} as const;

const ESTADOS_CON_GPS: EstadoEnvio[] = ['aceptado', 'recogido', 'en_camino'];

type LecturaGps = {
  coords: {
    latitude: number;
    longitude: number;
    speed: number | null;
    heading: number | null;
    accuracy: number | null;
  };
  timestamp: number;
};

export function lecturaGps(ubicacion: LecturaGps): Omit<EntradaUbicacion, 'envioId'> {
  const velocidad = ubicacion.coords.speed;
  const rumbo = ubicacion.coords.heading;
  const precision = ubicacion.coords.accuracy;
  return {
    lat: ubicacion.coords.latitude,
    lng: ubicacion.coords.longitude,
    rumbo: rumbo == null || rumbo < 0 ? 0 : rumbo,
    velocidad_kmh: Math.max(0, velocidad ?? 0) * 3.6,
    precision_m: precision == null || precision < 0 ? 0 : precision,
    registrado_en: new Date(ubicacion.timestamp).toISOString(),
  };
}

export function debePublicar(ultimo: number, ahora: number, minimo = INTERVALO_MIN_MS) {
  return ultimo === 0 || ahora - ultimo >= minimo;
}

/** El latido no reutiliza la hora de la lectura anterior. */
export function lecturaDeLatido(ultima: Omit<EntradaUbicacion, 'envioId'>, ahora = new Date()) {
  return { ...ultima, registrado_en: ahora.toISOString() };
}

export function useUbicacionRepartidor(
  envioId: string | undefined,
  estado: EstadoEnvio | undefined,
  pausar = false,
) {
  const [gps, setGps] = useState<'pendiente' | 'activo' | 'denegado'>('pendiente');
  const sigue = Boolean(envioId) && !pausar && estado != null && ESTADOS_CON_GPS.includes(estado);

  useEffect(() => {
    if (!sigue || !envioId) return;
    let vivo = true;
    let sub: Location.LocationSubscription | undefined;
    let ultimo = 0;
    let ultima: Omit<EntradaUbicacion, 'envioId'> | null = null;

    const publicar = (lectura: Omit<EntradaUbicacion, 'envioId'>, ahora = Date.now()) => {
      if (!debePublicar(ultimo, ahora)) return;
      ultimo = ahora;
      ultima = lectura;
      void cliente.enviarPosicion({ envioId, ...lectura }).catch(() => undefined);
    };

    void (async () => {
      const permiso = await Location.requestForegroundPermissionsAsync();
      if (!vivo) return;
      if (!permiso.granted) {
        setGps('denegado');
        return;
      }
      setGps('activo');
      const watch = await Location.watchPositionAsync(OPCIONES_GPS, (ubicacion) => {
        publicar(lecturaGps(ubicacion));
      });
      if (!vivo) {
        watch.remove();
        return;
      }
      sub = watch;
    })();

    const latido = setInterval(() => {
      if (ultima) publicar(lecturaDeLatido(ultima));
    }, INTERVALO_MAX_MS);

    return () => {
      vivo = false;
      clearInterval(latido);
      sub?.remove();
    };
  }, [sigue, envioId]);

  return gps;
}
