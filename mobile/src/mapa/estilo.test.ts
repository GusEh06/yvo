import { centroDe, encuadre, RECORRIDO_COLOR, RUTA_COLOR, RUTA_GROSOR } from './estilo';

describe('estilo del mapa', () => {
  it('la ruta va en magenta #E8317F de 5 a 6 px (DESIGN §7)', () => {
    expect(RUTA_COLOR.toUpperCase()).toBe('#E8317F');
    expect(RUTA_GROSOR).toBeGreaterThanOrEqual(5);
    expect(RUTA_GROSOR).toBeLessThanOrEqual(6);
  });

  it('el tramo recorrido es otro color, más tenue que la ruta', () => {
    expect(RECORRIDO_COLOR.toUpperCase()).not.toBe(RUTA_COLOR.toUpperCase());
    const canal = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    // Más tenue = más cerca del blanco: el verde y el azul suben.
    expect(canal(RECORRIDO_COLOR, 1)).toBeGreaterThan(canal(RUTA_COLOR, 1));
    expect(canal(RECORRIDO_COLOR, 2)).toBeGreaterThan(canal(RUTA_COLOR, 2));
  });

  it('centra la ruta y elige un zoom que la contiene', () => {
    const ruta = [
      { lat: 8.9824, lng: -79.5196 },
      { lat: 8.9521, lng: -79.5347 },
    ];
    const centro = centroDe(ruta);
    expect(centro.lat).toBeCloseTo(8.96725, 5);
    expect(centro.lng).toBeCloseTo(-79.52715, 5);
    const { zoom } = encuadre(ruta);
    expect(zoom).toBeGreaterThanOrEqual(11);
    expect(zoom).toBeLessThanOrEqual(16);
  });
});
