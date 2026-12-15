import { esPendiente, fraseEstado, fraseLugar } from './envio';

describe('frases del envío', () => {
  it('nombra cada estado y deja de contar lo cerrado', () => {
    expect(fraseEstado('borrador')).toBe('Todavía es un borrador');
    expect(fraseEstado('cotizado')).toBe('La tarifa ya quedó fija');
    expect(fraseEstado('confirmado')).toBe('Estamos buscando un repartidor');
    expect(fraseEstado('asignado')).toBe('Por aceptar');
    expect(fraseEstado('aceptado')).toBe('Lista para recoger');
    expect(fraseEstado('recogido')).toBe('Recogido, falta salir');
    expect(fraseEstado('en_camino')).toBe('En camino');
    expect(fraseEstado('incidencia')).toBe('Hay un problema con este envío');
    expect(fraseEstado('entregado')).toBe('Entregado');
    expect(fraseEstado('cancelado')).toBe('Cancelado');
    expect(esPendiente('en_camino')).toBe(true);
    expect(esPendiente('entregado')).toBe(false);
    expect(esPendiente('cancelado')).toBe(false);
  });

  it('no repite el barrio si la dirección ya lo trae', () => {
    expect(fraseLugar({ direccion: 'Calle 50, Obarrio', barrio: 'Obarrio', referencia: null, lat: 0, lng: 0, h3: null, contacto_nombre: null, contacto_telefono: null })).toBe(
      'Calle 50, Obarrio',
    );
    expect(fraseLugar({ direccion: 'Casa 12', barrio: 'San Francisco', referencia: null, lat: 0, lng: 0, h3: null, contacto_nombre: null, contacto_telefono: null })).toBe(
      'San Francisco · Casa 12',
    );
  });
});
