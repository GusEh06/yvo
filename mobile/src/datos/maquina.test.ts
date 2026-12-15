import { ErrorYvo, type EstadoEnvio } from './tipos';
import { ESTADOS, accionSiguiente, exigirPin, exigirPosicion, exigirTransicion, transicionValida } from './maquina';

const SIGUIENTE: Partial<Record<EstadoEnvio, EstadoEnvio>> = {
  asignado: 'aceptado',
  aceptado: 'recogido',
  recogido: 'en_camino',
  en_camino: 'entregado',
};

describe('máquina de estados', () => {
  it('acepta solo el paso siguiente', () => {
    for (const desde of ESTADOS) {
      for (const hacia of ESTADOS) {
        const valida = SIGUIENTE[desde] === hacia;
        expect(transicionValida(desde, hacia)).toBe(valida);
        if (valida) {
          expect(() => exigirTransicion(desde, hacia)).not.toThrow();
        } else {
          expect(() => exigirTransicion(desde, hacia)).toThrow(ErrorYvo);
          try {
            exigirTransicion(desde, hacia);
          } catch (error) {
            expect(error).toMatchObject({ codigo: 'estado_invalido' });
          }
        }
      }
    }
  });

  it('no ofrece una acción que se salte la recogida o la entrega', () => {
    expect(accionSiguiente('asignado')).toBe('aceptar');
    expect(accionSiguiente('aceptado')).toBe('recoger');
    expect(accionSiguiente('recogido')).toBe('salir');
    expect(accionSiguiente('en_camino')).toBe('entregar');
    expect(accionSiguiente('creado')).toBeNull();
    expect(accionSiguiente('entregado')).toBeNull();
    expect(accionSiguiente('cancelado')).toBeNull();
  });

  it('rechaza una posición si no va en camino', () => {
    for (const estado of ESTADOS) {
      if (estado === 'en_camino') {
        expect(() => exigirPosicion(estado)).not.toThrow();
      } else {
        expect(() => exigirPosicion(estado)).toThrow(ErrorYvo);
      }
    }
  });

  it('rechaza un PIN vacío o distinto', () => {
    expect(() => exigirPin('', '4821')).toThrow(ErrorYvo);
    expect(() => exigirPin('0000', '4821')).toThrow(ErrorYvo);
    try {
      exigirPin('0000', '4821');
    } catch (error) {
      expect(error).toMatchObject({ codigo: 'pin_incorrecto' });
    }
    expect(() => exigirPin('4821', '4821')).not.toThrow();
  });
});
