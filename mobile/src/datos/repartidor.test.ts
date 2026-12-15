import ruta from '../../../docs/mocks/ruta-simulador-panama.json';

import { crearMock } from './mock';
import { ErrorYvo } from './tipos';

const FOTO = 'file:///paquete.jpg';
const EN_CAMINO = 'f6000001-0000-4000-8000-000000000001';
const puntos = ruta.datos.puntos.map((punto) => ({ lat: punto.lat, lng: punto.lng }));

async function codigo(accion: () => Promise<unknown>) {
  try {
    await accion();
    return null;
  } catch (error) {
    expect(error).toBeInstanceOf(ErrorYvo);
    return (error as ErrorYvo).codigo;
  }
}

describe('flujo del repartidor', () => {
  it('exige foto y PIN, y no deja saltar la recogida', async () => {
    const plantilla = (await (async () => {
      const base = crearMock();
      await base.entrar('repartidor');
      return base.obtenerEnvio(EN_CAMINO);
    })());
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
    expect(await codigo(() => api.confirmarRecogida(oferta.id, ' '))).toBe('datos');
    expect((await api.aceptarTarea(oferta.id)).estado).toBe('aceptado');
    expect(await codigo(() => api.iniciarRuta(oferta.id))).toBe('estado_invalido');
    expect((await api.confirmarRecogida(oferta.id, FOTO)).estado).toBe('recogido');
    expect((await api.iniciarRuta(oferta.id)).estado).toBe('en_camino');
    expect(await codigo(() => api.confirmarEntrega(oferta.id, '0000', FOTO))).toBe('pin_incorrecto');
    expect(await codigo(() => api.confirmarEntrega(oferta.id, '4821', ''))).toBe('datos');
    expect((await api.confirmarEntrega(oferta.id, '4821', FOTO)).estado).toBe('entregado');
  });

  it('guarda posiciones de la ruta oficial mientras va en camino', async () => {
    const api = crearMock();
    await api.entrar('repartidor');
    const inicio = puntos[0];
    const medio = puntos[20];
    const fin = puntos[puntos.length - 1];
    const primera = await api.enviarPosicion({
      envioId: EN_CAMINO,
      lat: inicio.lat,
      lng: inicio.lng,
      rumbo: 200,
      velocidad_kmh: 28,
      precision_m: 8,
      registrado_en: '2026-12-15T14:30:00-05:00',
    });
    expect(primera.guardada).toBe(true);
    expect(primera.ubicacion).toMatchObject({ lat: inicio.lat, lng: inicio.lng, velocidad_kmh: 28, precision_m: 8 });
    const segunda = await api.enviarPosicion({
      envioId: EN_CAMINO,
      lat: medio.lat,
      lng: medio.lng,
      rumbo: 190,
      velocidad_kmh: 24,
      precision_m: 8,
      registrado_en: '2026-12-15T14:35:00-05:00',
    });
    expect(segunda.guardada).toBe(true);
    const pronto = await api.enviarPosicion({
      envioId: EN_CAMINO,
      lat: fin.lat,
      lng: fin.lng,
      rumbo: 180,
      velocidad_kmh: 10,
      precision_m: 8,
      registrado_en: '2026-12-15T14:35:02-05:00',
    });
    expect(pronto.guardada).toBe(false);
    expect(pronto.motivo).toBe('demasiado_pronto');
    const guardada = await api.enviarPosicion({
      envioId: EN_CAMINO,
      lat: fin.lat,
      lng: fin.lng,
      rumbo: 180,
      velocidad_kmh: 10,
      precision_m: 6,
      registrado_en: '2026-12-15T14:40:00-05:00',
    });
    expect(guardada.ubicacion).toMatchObject({ lat: fin.lat, lng: fin.lng });
    expect((await api.obtenerEnvio(EN_CAMINO)).estado).toBe('en_camino');
  });
});
