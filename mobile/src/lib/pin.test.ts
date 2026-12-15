import { entregaDeshabilitada, fraseIntentos, pinBloqueado, singularizarIntentos } from './pin';

describe('intentos del PIN', () => {
  it('dice «Te queda 1 intento» en singular y «Te quedan N intentos» en plural', () => {
    expect(fraseIntentos(1)).toBe('Te queda 1 intento.');
    expect(fraseIntentos(4)).toBe('Te quedan 4 intentos.');
    expect(fraseIntentos(2)).toBe('Te quedan 2 intentos.');
    expect(fraseIntentos(0)).toBe('Te quedan 0 intentos.');
  });

  it('arregla el singular que venga en el mensaje del servidor', () => {
    expect(singularizarIntentos('Ese PIN no es. Te quedan 1 intentos.')).toBe('Ese PIN no es. Te queda 1 intento.');
    expect(singularizarIntentos('Ese PIN no es. Te quedan 4 intentos.')).toBe('Ese PIN no es. Te quedan 4 intentos.');
    expect(singularizarIntentos('Ese PIN no es. Te quedan 10 intentos.')).toBe('Ese PIN no es. Te quedan 10 intentos.');
  });
});

describe('botón de confirmar la entrega', () => {
  it('lee pin_bloqueado del envío y lo mantiene apagado', () => {
    expect(pinBloqueado({ pin_bloqueado: true })).toBe(true);
    expect(pinBloqueado({ pin_bloqueado: false })).toBe(false);
    expect(pinBloqueado(null)).toBe(false);
    expect(pinBloqueado({ pin_bloqueado: false }, true)).toBe(true);
    const bloqueado = pinBloqueado({ pin_bloqueado: true });
    expect(entregaDeshabilitada({ pin: '4821', foto: 'file:///foto.jpg', bloqueado })).toBe(true);
  });

  it('con todo listo y sin bloqueo se puede confirmar', () => {
    expect(entregaDeshabilitada({ pin: '4821', foto: 'file:///foto.jpg', bloqueado: false })).toBe(false);
    expect(entregaDeshabilitada({ pin: '482', foto: 'file:///foto.jpg', bloqueado: false })).toBe(true);
    expect(entregaDeshabilitada({ pin: '4821', foto: null, bloqueado: false })).toBe(true);
  });
});
