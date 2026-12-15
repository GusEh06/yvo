import { catalogoLugares } from './fixtures';
import { crearMock } from './mock';
import { ErrorYvo, type EstadoEnvio } from './tipos';

const FOTO = 'file:///paquete.jpg';

async function codigoDe(accion: () => Promise<unknown>) {
  try {
    await accion();
  } catch (error) {
    expect(error).toBeInstanceOf(ErrorYvo);
    return (error as ErrorYvo).codigo;
  }
  throw new Error('la acción debía fallar');
}

describe('mock de envíos', () => {
  it('recorre aceptado, recogido, en camino y entregado', async () => {
    const api = crearMock();
    await api.entrar('repartidor');

    const aceptado = await api.aceptarTarea('env_ana');
    expect(aceptado.estado).toBe<EstadoEnvio>('aceptado');

    await expect(api.confirmarRecogida('env_ana', '')).rejects.toMatchObject({ codigo: 'datos' });
    const recogido = await api.confirmarRecogida('env_ana', FOTO);
    expect(recogido.estado).toBe('recogido');
    expect(recogido.fotoRecogida).toBe(FOTO);

    const enCamino = await api.iniciarRuta('env_ana');
    expect(enCamino.estado).toBe('en_camino');
    const otraVez = await api.iniciarRuta('env_ana');
    expect(otraVez.estado).toBe('en_camino');

    const posicion = await api.enviarPosicion({
      envioId: 'env_ana',
      lat: 8.99,
      lng: -79.51,
      rumbo: 90,
      velocidad: 8,
    });
    expect(posicion.envioId).toBe('env_ana');
    expect((await api.obtenerEnvio('env_ana')).estado).toBe('en_camino');

    await expect(api.confirmarEntrega('env_ana', '4821', '')).rejects.toMatchObject({ codigo: 'datos' });
    await expect(api.confirmarEntrega('env_ana', '', FOTO)).rejects.toMatchObject({ codigo: 'pin_incorrecto' });
    await expect(api.confirmarEntrega('env_ana', '0000', FOTO)).rejects.toMatchObject({ codigo: 'pin_incorrecto' });
    expect((await api.obtenerEnvio('env_ana')).estado).toBe('en_camino');

    const entregado = await api.confirmarEntrega('env_ana', '4821', FOTO);
    expect(entregado.estado).toBe('entregado');
    expect(entregado.fotoEntrega).toBe(FOTO);
  });

  it('rechaza cada salto y cada retroceso', async () => {
    const api = crearMock();
    await api.entrar('repartidor');

    expect(await codigoDe(() => api.iniciarRuta('env_ana'))).toBe('estado_invalido');
    expect(await codigoDe(() => api.confirmarRecogida('env_ana', FOTO))).toBe('estado_invalido');
    expect(await codigoDe(() => api.confirmarEntrega('env_ana', '4821', FOTO))).toBe('estado_invalido');
    expect(await codigoDe(() => api.enviarPosicion({ envioId: 'env_ana', lat: 1, lng: 1, rumbo: 0, velocidad: 0 }))).toBe(
      'estado_invalido',
    );
    expect((await api.obtenerEnvio('env_ana')).estado).toBe('asignado');

    expect(await codigoDe(() => api.iniciarRuta('env_carlos'))).toBe('estado_invalido');
    expect(
      await codigoDe(() => api.enviarPosicion({ envioId: 'env_carlos', lat: 1, lng: 1, rumbo: 0, velocidad: 0 })),
    ).toBe('estado_invalido');
    expect(await codigoDe(() => api.confirmarEntrega('env_carlos', '9033', FOTO))).toBe('estado_invalido');
    expect((await api.obtenerEnvio('env_carlos')).estado).toBe('aceptado');
    expect((await api.obtenerEnvio('env_carlos')).fotoRecogida).toBeUndefined();

    await api.confirmarRecogida('env_carlos', FOTO);
    expect(await codigoDe(() => api.aceptarTarea('env_carlos'))).toBe('estado_invalido');
    expect(await codigoDe(() => api.confirmarRecogida('env_carlos', FOTO))).toBe('estado_invalido');
    expect(
      await codigoDe(() => api.enviarPosicion({ envioId: 'env_carlos', lat: 1, lng: 1, rumbo: 0, velocidad: 0 })),
    ).toBe('estado_invalido');

    await api.iniciarRuta('env_carlos');
    expect(await codigoDe(() => api.confirmarRecogida('env_carlos', FOTO))).toBe('estado_invalido');
    await api.confirmarEntrega('env_carlos', '9033', FOTO);
    expect(await codigoDe(() => api.iniciarRuta('env_carlos'))).toBe('estado_invalido');
    expect(await codigoDe(() => api.aceptarTarea('env_carlos'))).toBe('estado_invalido');
    expect(
      await codigoDe(() => api.enviarPosicion({ envioId: 'env_carlos', lat: 1, lng: 1, rumbo: 0, velocidad: 0 })),
    ).toBe('estado_invalido');
    expect((await api.obtenerEnvio('env_carlos')).estado).toBe('entregado');
  });

  it('valida un envío nuevo y lo muestra solo a quien corresponde', async () => {
    const api = crearMock();
    await api.entrar('persona');
    const [recogida, entrega] = catalogoLugares;
    await expect(
      api.crearEnvio({
        descripcion: 'no',
        destinatarioNombre: 'Ana',
        destinatarioTelefono: '50760001111',
        recogida,
        entrega,
        ventana: 'Hoy',
      }),
    ).rejects.toMatchObject({ codigo: 'datos' });
    await expect(
      api.crearEnvio({
        descripcion: 'Caja de café',
        destinatarioNombre: 'Ana',
        destinatarioTelefono: '50760001111',
        recogida,
        entrega: recogida,
        ventana: 'Hoy',
      }),
    ).rejects.toMatchObject({ codigo: 'datos' });

    const creado = await api.crearEnvio({
      descripcion: 'Caja de café',
      destinatarioNombre: 'Ana Morales',
      destinatarioTelefono: '60001111',
      recogida,
      entrega,
      ventana: 'Hoy, en la tarde',
    });
    expect(creado.estado).toBe('asignado');
    expect(creado.tarifa).toBe('B/. 3.50');
    expect(creado.destinatario.telefono).toBe('50760001111');

    const deAndrea = (await api.listarEnvios()).map((envio) => envio.id);
    expect(deAndrea).toContain('env_ana');
    expect(deAndrea).toContain(creado.id);
    expect(deAndrea).not.toContain('env_carlos');

    await api.entrar('negocio');
    const deChela = (await api.listarEnvios()).map((envio) => envio.id);
    expect(deChela).toEqual(['env_carlos']);

    await api.entrar('repartidor');
    expect(await codigoDe(() => api.crearEnvio({
      descripcion: 'Caja de café',
      destinatarioNombre: 'Ana',
      destinatarioTelefono: '50760001111',
      recogida,
      entrega,
      ventana: 'Hoy',
    }))).toBe('datos');
  });
});
