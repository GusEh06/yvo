import ruta from '../../../docs/mocks/ruta-simulador-panama.json';

import { debePublicar, INTERVALO_MAX_MS, INTERVALO_MIN_MS, lecturaDeLatido, lecturaGps, OPCIONES_GPS } from './gps';
import { esperaSimulador, pasoSimulador, saltoSimulador } from './usarSimulador';

const puntos = ruta.datos.puntos.map((punto) => ({ lat: punto.lat, lng: punto.lng }));

describe('simulador de la ruta de Panamá', () => {
  it('publica los puntos del archivo, en orden, hasta Casco Antiguo', () => {
    let indice = 0;
    const emitidos: { lat: number; lng: number }[] = [];
    let terminado = false;
    while (!terminado) {
      const paso = pasoSimulador(indice, saltoSimulador(false), puntos, false, new Date('2026-12-15T14:24:00-05:00'));
      emitidos.push({ lat: paso.lectura.lat, lng: paso.lectura.lng });
      expect(paso.lectura.precision_m).toBe(8);
      expect(paso.lectura.velocidad_kmh).toBe(9);
      expect(paso.lectura.registrado_en).toContain('2026-12-15');
      expect(puntos.some((punto) => punto.lat === paso.lectura.lat && punto.lng === paso.lectura.lng)).toBe(true);
      indice = paso.proximo;
      terminado = paso.terminado;
    }
    expect(emitidos[0]).toEqual(puntos[0]);
    expect(emitidos[emitidos.length - 1]).toEqual(puntos[puntos.length - 1]);
    expect(emitidos).toHaveLength(puntos.length);
  });

  it('contra el API espera 4 s; con mocks puede ir más rápido', () => {
    expect(esperaSimulador(false, true)).toBe(4500);
    expect(esperaSimulador(true, true)).toBe(220);
    expect(esperaSimulador(true, false)).toBe(700);
  });
});

describe('lectura de GPS', () => {
  it('pasa m/s a km/h, ignora el -1 y completa precisión y hora', () => {
    const lectura = lecturaGps({
      coords: { latitude: 8.97, longitude: -79.53, speed: 10, heading: 180, accuracy: 12 },
      timestamp: Date.parse('2026-12-15T14:24:00-05:00'),
    });
    expect(lectura.velocidad_kmh).toBe(36);
    expect(lectura.precision_m).toBe(12);
    expect(lectura.rumbo).toBe(180);
    expect(lectura.registrado_en).toContain('2026-12-15');

    const desconocida = lecturaGps({
      coords: { latitude: 8.97, longitude: -79.53, speed: -1, heading: -1, accuracy: null },
      timestamp: Date.parse('2026-12-15T14:24:00-05:00'),
    });
    expect(desconocida.velocidad_kmh).toBe(0);
    expect(desconocida.rumbo).toBe(0);
    expect(desconocida.precision_m).toBe(0);
  });

  it('no publica antes de 4 s y el reloj del mapa pide un punto aunque estés quieto', () => {
    expect(debePublicar(0, 1000)).toBe(true);
    expect(debePublicar(1000, 4999)).toBe(false);
    expect(debePublicar(1000, 5000)).toBe(true);
    expect(OPCIONES_GPS.timeInterval).toBe(INTERVALO_MIN_MS);
    expect(OPCIONES_GPS.distanceInterval).toBe(0);
    expect(INTERVALO_MAX_MS).toBe(15000);
  });

  it('el latido pone la hora de ahora, no la de la lectura vieja', () => {
    const ahora = new Date('2026-12-15T15:00:00-05:00');
    const lectura = lecturaDeLatido(
      {
        lat: 8.97,
        lng: -79.53,
        rumbo: 10,
        velocidad_kmh: 0,
        precision_m: 8,
        registrado_en: '2026-12-15T14:00:00-05:00',
      },
      ahora,
    );
    expect(lectura.registrado_en).toBe(ahora.toISOString());
    expect(lectura.lat).toBe(8.97);
  });
});
