import ruta from '../../../docs/mocks/ruta-simulador-panama.json';

import { distanciaMetros, formatoDistancia, indiceCercano, metrosDesde, zoomPara } from './geometria';

const puntos = ruta.datos.puntos.map((punto) => ({ lat: punto.lat, lng: punto.lng }));

describe('geometría del mapa', () => {
  it('mide cero entre un punto y sí mismo, y acerca el índice correcto', () => {
    expect(distanciaMetros(puntos[0], puntos[0])).toBe(0);
    expect(distanciaMetros(puntos[0], puntos[puntos.length - 1])).toBeGreaterThan(1000);
    expect(indiceCercano(puntos, puntos[4])).toBe(4);
  });

  it('suma lo que falta desde un índice y deja el umbral de 80 m', () => {
    expect(metrosDesde(puntos, puntos.length - 1)).toBe(0);
    expect(metrosDesde(puntos, 0)).toBeGreaterThan(metrosDesde(puntos, 10));
    expect(formatoDistancia(79)).toBe('Ya está por llegar');
    expect(formatoDistancia(80)).toBe('Faltan 80 m');
    expect(formatoDistancia(1500)).toBe('Faltan 1,5 km');
  });

  it('acerca el zoom cuando los puntos caben en la pantalla', () => {
    const junto = zoomPara([puntos[0], puntos[1]], 400, 700);
    const lejos = zoomPara([puntos[0], puntos[puntos.length - 1]], 400, 700);
    expect(junto).toBeGreaterThan(lejos);
    expect(zoomPara([], 400, 700)).toBe(13);
  });
});
