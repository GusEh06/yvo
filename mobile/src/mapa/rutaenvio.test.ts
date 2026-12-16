import { olvidarRutas, puntosDe, rutaDelEnvio, RUTA_DEMO_ID } from './ruta';

const ruta = [
  { lat: 8.9824, lng: -79.5196 },
  { lat: 8.97, lng: -79.525 },
  { lat: 8.9521, lng: -79.5347 },
];

describe('rutaDelEnvio', () => {
  beforeEach(() => olvidarRutas());

  it('el envío de la demo usa la ruta guardada, sin llamar al servidor', async () => {
    const leer = jest.fn();
    const resultado = await rutaDelEnvio({ id: RUTA_DEMO_ID, token_rastreo: 'trk_demo' }, leer);
    expect(resultado).toEqual(puntosDe(RUTA_DEMO_ID));
    expect(leer).not.toHaveBeenCalled();
  });

  it('con el API real toma la polilínea de /rastreo/{token}', async () => {
    const leer = jest.fn().mockResolvedValue({ ruta: [...ruta, { lat: 8.9521, lng: -79.5347, extra: 1 }] });
    const resultado = await rutaDelEnvio({ id: 'e1', token_rastreo: 'trk_abc' }, leer);
    expect(leer).toHaveBeenCalledWith('trk_abc');
    expect(resultado).toHaveLength(4);
    expect(resultado?.[0]).toEqual({ lat: 8.9824, lng: -79.5196 });
  });

  it('pide la ruta una sola vez por token', async () => {
    const leer = jest.fn().mockResolvedValue({ ruta });
    await rutaDelEnvio({ id: 'e1', token_rastreo: 'trk_abc' }, leer);
    await rutaDelEnvio({ id: 'e1', token_rastreo: 'trk_abc' }, leer);
    expect(leer).toHaveBeenCalledTimes(1);
  });

  it('sin token o con la ruta vacía no hay línea, pero tampoco error', async () => {
    const leer = jest.fn().mockResolvedValue({ ruta: [] });
    expect(await rutaDelEnvio({ id: 'e2', token_rastreo: null }, leer)).toBeNull();
    expect(leer).not.toHaveBeenCalled();
    expect(await rutaDelEnvio({ id: 'e2', token_rastreo: 'trk_vacio' }, leer)).toBeNull();
  });

  it('si el servidor falla devuelve null y lo vuelve a intentar después', async () => {
    const leer = jest.fn().mockRejectedValueOnce(new Error('sin red')).mockResolvedValueOnce({ ruta });
    expect(await rutaDelEnvio({ id: 'e3', token_rastreo: 'trk_x' }, leer)).toBeNull();
    expect(await rutaDelEnvio({ id: 'e3', token_rastreo: 'trk_x' }, leer)).toHaveLength(3);
    expect(leer).toHaveBeenCalledTimes(2);
  });
});
