import { esPendiente, fraseEstado, fraseLugar, validarAlta } from './envio';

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
    expect(
      fraseLugar({
        direccion: 'Calle 50, Obarrio',
        barrio: 'Obarrio',
        referencia: null,
        lat: 0,
        lng: 0,
        h3: null,
        contacto_nombre: null,
        contacto_telefono: null,
      }),
    ).toBe('Calle 50, Obarrio');
    expect(
      fraseLugar({
        direccion: 'Casa 12',
        barrio: 'San Francisco',
        referencia: null,
        lat: 0,
        lng: 0,
        h3: null,
        contacto_nombre: null,
        contacto_telefono: null,
      }),
    ).toBe('San Francisco · Casa 12');
  });
});

describe('alta de un envío', () => {
  it('arma el cuerpo del contrato y rechaza lo que falta', () => {
    expect(validarAlta({ nombre: '  ', celular: '60001111', direccion: 'Calle 50' }).ok).toBe(false);
    expect(validarAlta({ nombre: 'Luis', celular: '123', direccion: 'Calle 50' }).ok).toBe(false);
    expect(validarAlta({ nombre: 'Luis', celular: '60001111', direccion: '  ' }).ok).toBe(false);

    const alta = validarAlta({
      nombre: ' Luis Gómez ',
      celular: '+507 6000-3333',
      direccion: ' Calle 50, Obarrio ',
    });
    expect(alta).toEqual({
      ok: true,
      envio: {
        destinatario_nombre: 'Luis Gómez',
        destinatario_telefono: '+507 6000-3333',
        contenido: 'Paquete',
        notas: 'Calle 50, Obarrio',
      },
    });
  });
});
