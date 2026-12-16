import { estadoAvatar, etaDe, fraseEta, interpolar, rumboDe, siguienteGiro } from './avatar';

describe('estadoAvatar', () => {
  it('en camino por defecto', () => {
    expect(estadoAvatar('en_camino')).toBe('enRoute');
    expect(estadoAvatar('recogido', 'en_camino', 900)).toBe('enRoute');
  });

  it('llegando con fase cerca o con 2 min o menos', () => {
    expect(estadoAvatar('en_camino', 'cerca')).toBe('near');
    expect(estadoAvatar('en_camino', null, 120)).toBe('near');
    expect(estadoAvatar('en_camino', null, 121)).toBe('enRoute');
  });

  it('entregado gana siempre', () => {
    expect(estadoAvatar('entregado', 'cerca', 30)).toBe('delivered');
  });
});

describe('fraseEta', () => {
  it('sin eta_segundos no hay frase', () => {
    expect(fraseEta({ eta: null, estado: 'en_camino' })).toBeNull();
    expect(fraseEta({ eta: undefined, estado: 'en_camino' })).toBeNull();
    expect(fraseEta({ eta: Number.NaN, estado: 'en_camino' })).toBeNull();
    expect(fraseEta({ eta: -5, estado: 'en_camino' })).toBeNull();
  });

  it('entregado no muestra ETA', () => {
    expect(fraseEta({ eta: 300, estado: 'entregado' })).toBeNull();
  });

  it('redondea a minutos, con 2 como mínimo', () => {
    expect(fraseEta({ eta: 395, estado: 'en_camino', nombre: 'Ricardo' })).toBe('Ricardo llega en unos 7 min.');
    expect(fraseEta({ eta: 130, estado: 'en_camino' })).toBe('Tu repartidor llega en unos 2 min.');
    expect(fraseEta({ eta: 395, estado: 'en_camino', para: 'repartidor' })).toBe('Llegas en unos 7 min.');
  });

  it('con 2 min o menos cambia la frase', () => {
    expect(fraseEta({ eta: 90, estado: 'en_camino' })).toBe('Menos de 2 min. Ten a la mano a quien reciba.');
    expect(fraseEta({ eta: 90, estado: 'en_camino', para: 'repartidor' })).toBe('Ya casi llegas, menos de 2 min.');
  });

  it('lee eta_segundos de la ubicación', () => {
    expect(etaDe({ eta_segundos: 395 })).toBe(395);
    expect(etaDe({ eta_segundos: null })).toBeNull();
    expect(etaDe(null)).toBeNull();
  });
});

describe('rumbo y giro', () => {
  it('heading gana sobre rumbo', () => {
    expect(rumboDe({ rumbo: 10, heading: 200 })).toBe(200);
    expect(rumboDe({ rumbo: 10 })).toBe(10);
    expect(rumboDe(null)).toBeUndefined();
  });

  it('compensa la punta al noreste y gira por el camino corto', () => {
    expect(siguienteGiro(null, 45)).toBe(0);
    expect(siguienteGiro(310, 10)).toBe(325);
  });

  it('interpola entre dos puntos', () => {
    expect(interpolar({ lat: 0, lng: 0 }, { lat: 10, lng: 20 }, 0.5)).toEqual({ lat: 5, lng: 10 });
    expect(interpolar({ lat: 0, lng: 0 }, { lat: 10, lng: 20 }, 2)).toEqual({ lat: 10, lng: 20 });
  });
});
