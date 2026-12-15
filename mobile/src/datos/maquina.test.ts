import { ESTADOS, accionSiguiente, exigirPin, exigirTransicion, exigirUbicacion, transicionValida } from './maquina';
import { ErrorYvo, type EstadoEnvio } from './tipos';

describe('máquina de estados', () => {
  it('rechaza saltarse la foto y el resto de saltos que no están en la tabla', () => {
    expect(transicionValida('aceptado', 'recogido')).toBe(true);
    expect(transicionValida('recogido', 'en_camino')).toBe(true);
    expect(transicionValida('en_camino', 'entregado')).toBe(true);
    expect(transicionValida('asignado', 'aceptado')).toBe(true);
    expect(transicionValida('aceptado', 'en_camino')).toBe(false);
    expect(transicionValida('recogido', 'entregado')).toBe(false);
    expect(transicionValida('en_camino', 'recogido')).toBe(false);
    expect(transicionValida('entregado', 'en_camino')).toBe(false);

    for (const desde of ESTADOS) {
      for (const hacia of ESTADOS) {
        if (transicionValida(desde, hacia)) {
          expect(() => exigirTransicion(desde, hacia)).not.toThrow();
        } else {
          expect(() => exigirTransicion(desde, hacia)).toThrow(ErrorYvo);
        }
      }
    }
  });

  it('solo ofrece el paso que sigue, nunca saltar la recogida', () => {
    expect(accionSiguiente('asignado')).toBe('aceptar');
    expect(accionSiguiente('aceptado')).toBe('recoger');
    expect(accionSiguiente('recogido')).toBe('salir');
    expect(accionSiguiente('en_camino')).toBe('entregar');
    expect(accionSiguiente('cotizado')).toBeNull();
    expect(accionSiguiente('entregado')).toBeNull();
  });

  it('deja mandar ubicación en aceptado, recogido y en_camino, y no antes', () => {
    expect(() => exigirUbicacion('aceptado')).not.toThrow();
    expect(() => exigirUbicacion('recogido')).not.toThrow();
    expect(() => exigirUbicacion('en_camino')).not.toThrow();
    for (const estado of ['borrador', 'cotizado', 'confirmado', 'asignado', 'entregado', 'cancelado'] as EstadoEnvio[]) {
      expect(() => exigirUbicacion(estado)).toThrow(ErrorYvo);
    }
  });

  it('rechaza un PIN vacío o distinto', () => {
    expect(() => exigirPin('', '4821')).toThrow(ErrorYvo);
    expect(() => exigirPin('0000', '4821')).toThrow(ErrorYvo);
    expect(() => exigirPin('4821', '4821')).not.toThrow();
  });
});
