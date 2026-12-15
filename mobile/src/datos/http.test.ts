import { crearHttp, interpretarFallo } from './http';
import { caminoEnvio, PREFIJO_API } from './maquina';
import { ErrorYvo, type Envio } from './tipos';

function envio(estado: Envio['estado'], extra: Partial<Envio> = {}): Envio {
  return {
    id: 'env_ana',
    codigo: 'YVO-1048',
    pin: '4821',
    estado,
    descripcion: 'Sobre',
    tarifa: 'B/. 3.50',
    ventana: 'Hoy',
    remitente: { id: 'per_andrea', nombre: 'Andrea', telefono: '50760000000', rol: 'persona' },
    destinatario: { id: 'des_ana', nombre: 'Ana', telefono: '50761111111', rol: 'destinatario' },
    recogida: { id: 'obarrio', barrio: 'Obarrio', direccion: 'Vía España', referencia: 'Planta baja', lat: 8.99, lng: -79.52 },
    entrega: { id: 'costa', barrio: 'Costa del Este', direccion: 'Town Center', referencia: 'Local 12', lat: 9.01, lng: -79.46 },
    repartidorId: 'rep_luis',
    creadoEn: '2026-12-16T09:00:00-05:00',
    ...extra,
  };
}

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => cuerpo };
}

describe('cliente HTTP', () => {
  const original = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = original;
  });

  it('no llama al API si el salto no es válido', async () => {
    const llamadas: string[] = [];
    globalThis.fetch = jest.fn(async (entrada: RequestInfo | URL) => {
      const url = String(entrada);
      llamadas.push(url);
      return respuesta(200, envio('aceptado'));
    }) as unknown as typeof fetch;

    const api = crearHttp('http://localhost:3000');
    await expect(api.iniciarRuta('env_ana')).rejects.toBeInstanceOf(ErrorYvo);
    await expect(api.enviarPosicion({ envioId: 'env_ana', lat: 1, lng: 1, rumbo: 0, velocidad: 0 })).rejects.toMatchObject({
      codigo: 'estado_invalido',
    });
    await expect(api.confirmarEntrega('env_ana', '4821', 'foto')).rejects.toMatchObject({ codigo: 'estado_invalido' });
    await expect(api.confirmarRecogida('env_ana', '')).rejects.toMatchObject({ codigo: 'datos' });

    expect(llamadas.every((url) => new URL(url).pathname.startsWith(`${PREFIJO_API}/`))).toBe(true);
    expect(llamadas.some((url) => new URL(url).pathname.startsWith('/v1/'))).toBe(false);
    expect(llamadas.some((url) => url.includes('/en-camino'))).toBe(false);
    expect(llamadas.some((url) => url.includes('/posiciones'))).toBe(false);
  });

  it('publica en /api/v1 solo después de la recogida', async () => {
    const llamadas: { url: string; method: string }[] = [];
    let estado: Envio['estado'] = 'recogido';
    globalThis.fetch = jest.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = String(entrada);
      llamadas.push({ url, method: init?.method ?? 'GET' });
      if (url.endsWith('/en-camino')) {
        estado = 'en_camino';
        return respuesta(200, envio(estado));
      }
      if (url.endsWith('/posiciones')) {
        return respuesta(200, { envioId: 'env_ana', lat: 8.99, lng: -79.5, rumbo: 10, velocidad: 8, ts: 1 });
      }
      return respuesta(200, envio(estado, { fotoRecogida: 'foto' }));
    }) as unknown as typeof fetch;

    const api = crearHttp('http://localhost:3000');
    expect((await api.iniciarRuta('env_ana')).estado).toBe('en_camino');
    await api.enviarPosicion({ envioId: 'env_ana', lat: 8.99, lng: -79.5, rumbo: 10, velocidad: 8 });

    const caminos = llamadas.map((llamada) => new URL(llamada.url).pathname);
    expect(caminos).toContain(caminoEnvio('env_ana'));
    expect(caminos).toContain(caminoEnvio('env_ana', '/en-camino'));
    expect(caminos).toContain(caminoEnvio('env_ana', '/posiciones'));
    expect(caminos.every((camino) => camino.startsWith('/api/v1/'))).toBe(true);
  });

  it('no reenvía la salida si ya va en camino', async () => {
    const llamadas: string[] = [];
    globalThis.fetch = jest.fn(async (entrada: RequestInfo | URL) => {
      llamadas.push(String(entrada));
      return respuesta(200, envio('en_camino'));
    }) as unknown as typeof fetch;

    const api = crearHttp('http://localhost:3000');
    expect((await api.iniciarRuta('env_ana')).estado).toBe('en_camino');
    expect(llamadas).toHaveLength(1);
  });
});

describe('errores HTTP', () => {
  it('distingue sesión, estado, pin, servidor y datos', () => {
    expect(interpretarFallo(404, { mensaje: 'no' }).codigo).toBe('no_encontrado');
    expect(interpretarFallo(401, {}).codigo).toBe('sesion');
    expect(interpretarFallo(403, {}).codigo).toBe('sesion');
    expect(interpretarFallo(422, { mensaje: 'paso' }).codigo).toBe('estado_invalido');
    expect(interpretarFallo(400, { codigo: 'pin_incorrecto', mensaje: 'mal' }).codigo).toBe('pin_incorrecto');
    expect(interpretarFallo(500, { mensaje: 'falló' }).codigo).toBe('servidor');
    expect(interpretarFallo(400, { mensaje: 'revisa' }).codigo).toBe('datos');
    expect(interpretarFallo(400, { mensaje: 'revisa' }).message).toBe('revisa');
  });
});
