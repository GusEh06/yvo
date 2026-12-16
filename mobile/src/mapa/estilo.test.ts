import { centroDe, encuadre, paddingPara, PATRON_PUNTEADO, RUTA_COLOR, RUTA_GROSOR } from './estilo';

const ruta = [
  { lat: 8.9824, lng: -79.5196 },
  { lat: 8.9521, lng: -79.5347 },
];

describe('estilo del mapa', () => {
  it('la ruta va en magenta #E8317F de 5 a 6 px y lo que falta, punteado', () => {
    expect(RUTA_COLOR.toUpperCase()).toBe('#E8317F');
    expect(RUTA_GROSOR).toBeGreaterThanOrEqual(5);
    expect(RUTA_GROSOR).toBeLessThanOrEqual(6);
    expect(PATRON_PUNTEADO).toHaveLength(2);
    expect(PATRON_PUNTEADO[1]).toBeGreaterThan(PATRON_PUNTEADO[0]);
  });

  it('centra la ruta', () => {
    const centro = centroDe(ruta);
    expect(centro.lat).toBeCloseTo(8.96725, 5);
    expect(centro.lng).toBeCloseTo(-79.52715, 5);
  });
});

describe('paddingPara', () => {
  it('es proporcional al lado corto del mapa', () => {
    expect(paddingPara(300, 200)).toBe(24);
    expect(paddingPara(200, 300)).toBe(24);
  });

  it('nunca baja de 12 px ni pasa de 64 px', () => {
    expect(paddingPara(80, 60)).toBe(12);
    expect(paddingPara(1600, 1200)).toBe(64);
    expect(paddingPara(0, 0)).toBe(12);
  });

  it('un mapa chico encuadra con menos zoom que uno grande, para no cortar la ruta', () => {
    const chico = encuadre(ruta, 320, 180).zoom;
    const grande = encuadre(ruta, 900, 900).zoom;
    expect(chico).toBeLessThan(grande);
  });
});
