import { enviosDeMocks, ID_JOSE, ID_RICARDO, rastreoDeMocks } from './fixtures';
import { crearMock } from './mock';
import { pinBloqueado } from '../lib/pin';
import { ErrorYvo } from './tipos';

const FOTO = 'file:///paquete.jpg';
const EN_CAMINO = 'f6000001-0000-4000-8000-000000000001';

async function codigo(accion: () => Promise<unknown>) {
  try {
    await accion();
  } catch (error) {
    expect(error).toBeInstanceOf(ErrorYvo);
    return (error as ErrorYvo).codigo;
  }
  throw new Error('la acción debía fallar');
}

describe('mock alineado a docs/mocks', () => {
  it('carga los envíos de ejemplo y los reparte por rol', async () => {
    const api = crearMock();
    await api.entrar('repartidor');
    const deRicardo = await api.listarEnvios();
    expect(deRicardo.map((envio) => envio.codigo)).toEqual(['YVO-4K7M']);
    expect(deRicardo.every((envio) => !('pin' in envio))).toBe(true);

    await api.entrar('persona');
    expect((await api.listarEnvios()).map((envio) => envio.codigo)).toEqual(['YVO-2B9Q']);

    await api.entrar('negocio');
    expect((await api.listarEnvios()).map((envio) => envio.codigo).sort()).toEqual(['YVO-4K7M', 'YVO-8H2C']);
  });

  it('Ricardo Vega lleva YVO-4K7M y José Mendoza queda libre', async () => {
    const api = crearMock();
    const ricardo = await api.entrar('repartidor');
    expect(ricardo.usuarioId).toBe(ID_RICARDO);
    expect(ricardo.nombre).toBe('Ricardo Vega');
    expect(ricardo.usuario.correo).toBe('ricardo.vega@yvo.pa');
    const enCamino = await api.obtenerEnvio(EN_CAMINO);
    expect(enCamino.codigo).toBe('YVO-4K7M');
    expect(enCamino.repartidor).toMatchObject({ id: ID_RICARDO, nombre: 'Ricardo' });
    expect(enCamino.estado_texto).toBe('Ricardo va en camino a Casco Antiguo.');

    const conJose = crearMock({ repartidor: 'jose' });
    const jose = await conJose.entrar('repartidor');
    expect(jose.usuarioId).toBe(ID_JOSE);
    expect(jose.nombre).toBe('José Mendoza');
    expect(jose.usuario.correo).toBe('jose.mendoza@yvo.pa');
    const deJose = await conJose.listarEnvios();
    expect(deJose.map((envio) => envio.codigo)).toEqual(['YVO-8H2C']);
    expect(deJose.some((envio) => envio.estado !== 'entregado')).toBe(false);
  });

  it('la sesión muestra la placa de cada repartidor', async () => {
    expect((await crearMock().entrar('repartidor')).detalle).toBe('Moto · M246801');
    expect((await crearMock({ repartidor: 'jose' }).entrar('repartidor')).detalle).toBe('Moto · M123456');
  });

  it('confirmar un envío cotizado lo deja confirmado y entrega el PIN', async () => {
    const api = crearMock();
    await api.entrar('persona');
    const creado = await api.crearEnvio({
      contenido: 'Paquete',
      destinatario_nombre: 'Luis Gómez',
      destinatario_telefono: '+50760003333',
      notas: 'Calle 50',
    });
    // Un borrador no se confirma: primero lleva cotización.
    expect(await codigo(() => api.confirmarEnvio(creado.id))).toBe('estado_invalido');
    const cotizado = enviosDeMocks.find((envio) => envio.codigo === 'YVO-2B9Q')!;
    expect(cotizado.estado).toBe('cotizado');
    const resultado = await api.confirmarEnvio(cotizado.id);
    expect(resultado.envio.estado).toBe('confirmado');
    expect(resultado.pin).toMatch(/^\d{4}$/);
  });

  it('el rastreo público de YVO-4K7M nombra a Ricardo', async () => {
    const api = crearMock();
    const token = enviosDeMocks.find((envio) => envio.codigo === 'YVO-4K7M')!.token_rastreo!;
    const publico = await api.rastreo(token);
    expect(rastreoDeMocks.repartidor?.nombre).toBe('Ricardo');
    expect(publico.repartidor?.nombre).toBe('Ricardo');
    expect(publico.estado_texto).toBe('Ricardo va en camino a Casco Antiguo.');
  });

  it('el repartidor que acepta una oferta queda con su propio nombre', async () => {
    const plantilla = enviosDeMocks.find((envio) => envio.id === EN_CAMINO)!;
    const oferta = {
      ...plantilla,
      id: 'f6000099-0000-4000-8000-000000000099',
      codigo: 'YVO-OFER',
      estado: 'asignado' as const,
      repartidor: null,
      token_rastreo: null,
    };
    const api = crearMock({ envios: [oferta], repartidor: 'jose' });
    await api.entrar('repartidor');
    const aceptado = await api.aceptarTarea(oferta.id);
    expect(aceptado.repartidor).toMatchObject({ id: ID_JOSE, nombre: 'José' });
  });

  it('cuenta los intentos del PIN en singular o plural y bloquea al quinto', async () => {
    const api = crearMock();
    await api.entrar('repartidor');
    const fallos: ErrorYvo[] = [];
    for (let i = 0; i < 5; i += 1) {
      try {
        await api.confirmarEntrega(EN_CAMINO, '0000', FOTO);
      } catch (error) {
        fallos.push(error as ErrorYvo);
      }
    }
    expect(fallos.map((fallo) => fallo.message)).toEqual([
      'Ese PIN no es. Te quedan 4 intentos.',
      'Ese PIN no es. Te quedan 3 intentos.',
      'Ese PIN no es. Te quedan 2 intentos.',
      'Ese PIN no es. Te queda 1 intento.',
      'El PIN quedó bloqueado. Pide a soporte que lo regenere.',
    ]);
    expect(fallos[3].intentosRestantes).toBe(1);
    expect(fallos[4].bloqueado).toBe(true);
    // Al reabrir el envío, el GET ya trae pin_bloqueado y el botón queda apagado.
    const reabierto = await api.obtenerEnvio(EN_CAMINO);
    expect(reabierto.pin_bloqueado).toBe(true);
    expect(pinBloqueado(reabierto)).toBe(true);
    expect(await codigo(() => api.confirmarEntrega(EN_CAMINO, '4821', FOTO))).toBe('pin_incorrecto');
  });

  it('persona y negocio crean a tarifa fija y la persona ve lo que recibe', async () => {
    const api = crearMock();
    await api.entrar('repartidor');
    expect(
      await codigo(() =>
        api.crearEnvio({
          contenido: 'Paquete',
          destinatario_nombre: 'Ana',
          destinatario_telefono: '+50760001111',
          notas: 'Calle 50',
        }),
      ),
    ).toBe('datos');

    await api.entrar('negocio');
    const cotizacion = await api.cotizar({
      origen: {
        direccion: 'Vía España, San Francisco, Ciudad de Panamá',
        referencia: 'Casa 12',
        barrio: 'San Francisco',
        lat: 8.9925,
        lng: -79.5078,
        h3: null,
        contacto_nombre: null,
        contacto_telefono: null,
      },
      destino: {
        direccion: 'Calle 50, Obarrio, Ciudad de Panamá',
        referencia: null,
        barrio: 'Obarrio',
        lat: 8.9824,
        lng: -79.5196,
        h3: null,
        contacto_nombre: null,
        contacto_telefono: null,
      },
      tamano: 'sobre',
      valor_declarado: '0.00',
      quiere_seguro: false,
    });
    expect(cotizacion.monto_total).toBe('3.50');
    const creado = await api.crearEnvio({
      contenido: 'Paquete',
      destinatario_nombre: 'María Delgado',
      destinatario_telefono: '+50760001111',
      notas: 'Casa 12, San Francisco',
      cotizacion_id: cotizacion.id,
    });
    expect(creado.estado).toBe('cotizado');
    expect(creado.monto_total).toBe('3.50');
    expect(creado.destino.barrio).toBe('Obarrio');
    expect(creado.cotizacion_id).toBe(cotizacion.id);
    expect((await api.listarEnvios()).some((envio) => envio.id === creado.id)).toBe(true);

    await api.entrar('persona');
    const deMaria = (await api.listarEnvios()).map((envio) => envio.codigo);
    expect(deMaria).toContain('YVO-2B9Q');
    expect(deMaria).toContain(creado.codigo);

    const seguimiento = await api.seguimiento(creado.id);
    expect(seguimiento.envio.destinatario_nombre).toBe('María Delgado');
    expect(seguimiento.envio.monto_total).toBe('3.50');
  });

  it('la persona también ve el envío donde es quien recibe', async () => {
    const recibido = {
      ...enviosDeMocks[0],
      id: 'f6000098-0000-4000-8000-000000000098',
      codigo: 'YVO-RECI',
      usuario_id: 'a1000002-0000-4000-8000-000000000002',
      negocio_id: null,
      destinatario_telefono: '+50760001111',
    };
    const api = crearMock({ envios: [recibido] });
    await api.entrar('persona');
    expect((await api.listarEnvios()).map((envio) => envio.codigo)).toEqual(['YVO-RECI']);
  });

  it('no deja saltar de en_camino ni entregar sin foto o con PIN malo', async () => {
    const api = crearMock();
    await api.entrar('repartidor');
    const antes = await api.obtenerEnvio(EN_CAMINO);
    expect(antes.estado).toBe('en_camino');
    expect(antes.estado_texto).toContain('Casco Antiguo');

    expect(await codigo(() => api.aceptarTarea(EN_CAMINO))).toBe('estado_invalido');
    expect(await codigo(() => api.confirmarRecogida(EN_CAMINO, FOTO))).toBe('estado_invalido');
    expect(await codigo(() => api.confirmarEntrega(EN_CAMINO, '4821', ''))).toBe('datos');
    expect(await codigo(() => api.confirmarEntrega(EN_CAMINO, '0000', FOTO))).toBe('pin_incorrecto');
    expect((await api.obtenerEnvio(EN_CAMINO)).estado).toBe('en_camino');

    const entregado = await api.confirmarEntrega(EN_CAMINO, '4821', FOTO);
    expect(entregado.estado).toBe('entregado');
    expect(entregado.foto_entrega_url).toBe(FOTO);
    expect(await codigo(() => api.iniciarRuta(EN_CAMINO))).toBe('estado_invalido');
  });

  it('exige foto para recoger y no pasa a en_camino desde aceptado', async () => {
    const base = crearMock();
    await base.entrar('persona');
    const creado = await base.crearEnvio({
      contenido: 'Caja con tornillos',
      destinatario_nombre: 'Luis Gómez',
      destinatario_telefono: '+50760003333',
    });
    expect(creado.estado).toBe('borrador');

    const plantilla = await base.obtenerEnvio(EN_CAMINO);
    const oferta = {
      ...plantilla,
      id: 'f6000099-0000-4000-8000-000000000099',
      codigo: 'YVO-OFER',
      estado: 'asignado' as const,
      foto_recogida_url: null,
      foto_entrega_url: null,
      ubicacion_actual: null,
      repartidor: null,
      token_rastreo: null,
    };
    const api = crearMock({ envios: [oferta], pines: { [oferta.id]: '4821' } });
    await api.entrar('repartidor');

    expect(await codigo(() => api.iniciarRuta(oferta.id))).toBe('estado_invalido');
    expect(await codigo(() => api.confirmarRecogida(oferta.id, FOTO))).toBe('estado_invalido');
    expect((await api.aceptarTarea(oferta.id)).estado).toBe('aceptado');
    expect(await codigo(() => api.confirmarRecogida(oferta.id, ' '))).toBe('datos');
    expect(await codigo(() => api.iniciarRuta(oferta.id))).toBe('estado_invalido');

    const punto = await api.enviarPosicion({
      envioId: oferta.id,
      lat: 8.98,
      lng: -79.52,
      rumbo: 10,
      velocidad_kmh: 20,
      registrado_en: '2026-12-16T10:00:00-05:00',
    });
    expect(punto.guardada).toBe(true);
    expect((await api.obtenerEnvio(oferta.id)).estado).toBe('aceptado');

    expect((await api.confirmarRecogida(oferta.id, FOTO)).estado).toBe('recogido');
    expect((await api.iniciarRuta(oferta.id)).estado).toBe('en_camino');
    expect((await api.iniciarRuta(oferta.id)).estado).toBe('en_camino');
    const segunda = await api.enviarPosicion({
      envioId: oferta.id,
      lat: 8.97,
      lng: -79.53,
      rumbo: 20,
      velocidad_kmh: 18,
      registrado_en: '2026-12-16T10:00:00-05:00',
    });
    expect(segunda.guardada).toBe(false);
    expect(segunda.motivo).toBe('demasiado_pronto');
    expect((await api.obtenerEnvio(oferta.id)).estado).toBe('en_camino');
  });
});
