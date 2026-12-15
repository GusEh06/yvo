import { anilloPorRecta, cotizarMonto, redondearCuarto } from './tarifa';

describe('anillos y redondeo de la tarifa', () => {
  it('cobra 3.50, 4.50, 6.00 u 8.00 según la recta, y corta a los 15 km', () => {
    expect(anilloPorRecta(0)).toBe(3.5);
    expect(anilloPorRecta(3)).toBe(3.5);
    expect(anilloPorRecta(3.001)).toBe(4.5);
    expect(anilloPorRecta(6)).toBe(4.5);
    expect(anilloPorRecta(6.001)).toBe(6);
    expect(anilloPorRecta(10)).toBe(6);
    expect(anilloPorRecta(10.001)).toBe(8);
    expect(anilloPorRecta(15)).toBe(8);
    expect(anilloPorRecta(15.001)).toBeNull();
  });

  it('redondea el total al cuarto de balboa más cercano', () => {
    expect(redondearCuarto(8.124)).toBe(8);
    expect(redondearCuarto(8.125)).toBe(8.25);
    expect(redondearCuarto(7.99)).toBe(8);
    expect(redondearCuarto(0.125)).toBe(0.25);
    expect(redondearCuarto(3.5)).toBe(3.5);
    expect(redondearCuarto(8.2793)).toBe(8.25);
  });

  it('repite el ejemplo Obarrio → Casco y la cotización corta', () => {
    const larga = cotizarMonto({
      origen: { lat: 8.9824, lng: -79.5196 },
      destino: { lat: 8.9521, lng: -79.5347 },
      tamano: 'mediano',
      valorDeclarado: 80,
      quiereSeguro: true,
    });
    expect(larga.fuera).toBe(false);
    expect(larga.kmRecta).toBe('3.892');
    expect(larga.kmRuta).toBe('6.076');
    expect(larga.montoAnillo).toBe('4.50');
    expect(larga.montoTotal).toBe('8.25');

    const corta = cotizarMonto({
      origen: { lat: 8.9925, lng: -79.5078 },
      destino: { lat: 8.9824, lng: -79.5196 },
      tamano: 'sobre',
      valorDeclarado: 0,
      quiereSeguro: false,
    });
    expect(corta.montoAnillo).toBe('3.50');
    expect(corta.montoTotal).toBe('3.50');
  });

  it('deja fuera de cobertura un punto a más de 15 km', () => {
    const lejos = cotizarMonto({
      origen: { lat: 8.9824, lng: -79.5196 },
      destino: { lat: 9.0645, lng: -79.3833 },
      tamano: 'sobre',
      valorDeclarado: 0,
      quiereSeguro: false,
    });
    expect(lejos.fuera).toBe(true);
  });
});
