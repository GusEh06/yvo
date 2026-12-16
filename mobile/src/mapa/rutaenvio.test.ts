import { olvidarRutas, partirRutaEn, polilineaDe, puntosDe, rutaDelEnvio, RUTA_DEMO_ID } from './ruta';

const ruta = [
  { lat: 8.9824, lng: -79.5196 },
  { lat: 8.97, lng: -79.525 },
  { lat: 8.9521, lng: -79.5347 },
];

describe('polilineaDe', () => {
  it('en el rastreo la ruta es una lista; en el Envio, ruta.polyline (#109)', () => {
    expect(polilineaDe(ruta)).toHaveLength(3);
    expect(polilineaDe({ polyline: ruta })).toHaveLength(3);
    expect(polilineaDe({ polyline: null })).toEqual([]);
    expect(polilineaDe(null)).toEqual([]);
  });

  it('descarta puntos sin coordenadas', () => {
    expect(polilineaDe([{ lat: 8.9, lng: -79.5 }, { lat: Number.NaN, lng: 1 }])).toEqual([{ lat: 8.9, lng: -79.5 }]);
  });
});

describe('partirRutaEn', () => {
  it('sin repartidor todo es lo que falta', () => {
    expect(partirRutaEn(ruta, null)).toEqual({ recorrido: [], pendiente: ruta });
  });

  it('parte en el punto proyectado y lo comparte entre las dos partes', () => {
    const { recorrido, pendiente } = partirRutaEn(ruta, { lat: 8.976, lng: -79.5223 });
    expect(recorrido[0]).toEqual(ruta[0]);
    expect(pendiente.at(-1)).toEqual(ruta[2]);
    expect(recorrido.at(-1)).toEqual(pendiente[0]);
    expect(recorrido).toHaveLength(2);
    expect(pendiente).toHaveLength(3);
  });

  it('al final de la ruta casi no queda pendiente', () => {
    const { recorrido, pendiente } = partirRutaEn(ruta, ruta[2]);
    expect(recorrido.at(-1)).toEqual(ruta[2]);
    expect(pendiente[0]).toEqual(ruta[2]);
  });
});

describe('rutaDelEnvio', () => {
  beforeEach(() => olvidarRutas());

  it('usa ruta.polyline del Envio si viene, sin llamar al servidor', async () => {
    const leer = jest.fn();
    expect(await rutaDelEnvio({ id: 'e9', token_rastreo: 'trk_9', ruta: { polyline: ruta } }, leer)).toHaveLength(3);
    expect(leer).not.toHaveBeenCalled();
  });

  it('el envío de la demo usa la ruta guardada', async () => {
    const leer = jest.fn();
    expect(await rutaDelEnvio({ id: RUTA_DEMO_ID, token_rastreo: 'trk_demo' }, leer)).toEqual(puntosDe(RUTA_DEMO_ID));
    expect(leer).not.toHaveBeenCalled();
  });

  it('con el API real toma la lista de /rastreo/{token} y la pide una vez por token', async () => {
    const leer = jest.fn().mockResolvedValue({ ruta });
    expect(await rutaDelEnvio({ id: 'e1', token_rastreo: 'trk_abc' }, leer)).toHaveLength(3);
    await rutaDelEnvio({ id: 'e1', token_rastreo: 'trk_abc' }, leer);
    expect(leer).toHaveBeenCalledTimes(1);
    expect(leer).toHaveBeenCalledWith('trk_abc');
  });

  it('no guarda una ruta vacía: la vuelve a pedir y toma la que llegue después', async () => {
    const leer = jest.fn().mockResolvedValueOnce({ ruta: [] }).mockResolvedValueOnce({ ruta });
    expect(await rutaDelEnvio({ id: 'e2', token_rastreo: 'trk_vacio' }, leer)).toBeNull();
    expect(await rutaDelEnvio({ id: 'e2', token_rastreo: 'trk_vacio' }, leer)).toHaveLength(3);
    expect(leer).toHaveBeenCalledTimes(2);
  });

  it('sin token no hay línea ni llamada', async () => {
    const leer = jest.fn();
    expect(await rutaDelEnvio({ id: 'e3', token_rastreo: null }, leer)).toBeNull();
    expect(leer).not.toHaveBeenCalled();
  });

  it('si el servidor falla devuelve null y lo intenta otra vez después', async () => {
    const leer = jest.fn().mockRejectedValueOnce(new Error('sin red')).mockResolvedValueOnce({ ruta });
    expect(await rutaDelEnvio({ id: 'e4', token_rastreo: 'trk_x' }, leer)).toBeNull();
    expect(await rutaDelEnvio({ id: 'e4', token_rastreo: 'trk_x' }, leer)).toHaveLength(3);
  });
});
