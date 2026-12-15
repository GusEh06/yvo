import { validarAlta } from './envio';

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
