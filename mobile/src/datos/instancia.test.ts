import { crearCliente, urlDelApi, usarMocks } from './instancia';

function respuesta(status: number, cuerpo: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => cuerpo };
}

describe('cambio entre mocks y API real', () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.EXPO_PUBLIC_API_URL;
  const originalMocks = process.env.EXPO_PUBLIC_USE_MOCKS;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = originalUrl;
    if (originalMocks === undefined) delete process.env.EXPO_PUBLIC_USE_MOCKS;
    else process.env.EXPO_PUBLIC_USE_MOCKS = originalMocks;
  });

  it('con mocks no toca la red y lee docs/mocks', async () => {
    const fetchEspia = jest.fn();
    globalThis.fetch = fetchEspia as unknown as typeof fetch;
    const api = crearCliente(true);
    await api.entrar('persona');
    const envios = await api.listarEnvios();
    expect(envios.map((envio) => envio.codigo)).toContain('YVO-2B9Q');
    expect(fetchEspia).not.toHaveBeenCalled();
  });

  it('sin mocks llama a EXPO_PUBLIC_API_URL con el prefijo /api/v1', async () => {
    process.env.EXPO_PUBLIC_API_URL = 'http://192.168.1.20:3000/';
    expect(urlDelApi()).toBe('http://192.168.1.20:3000');
    const llamadas: string[] = [];
    globalThis.fetch = jest.fn(async (entrada: RequestInfo | URL) => {
      llamadas.push(String(entrada));
      return respuesta(200, { datos: [], meta: { pagina: 1, por_pagina: 100, total: 0, paginas: 0 } });
    }) as unknown as typeof fetch;
    const api = crearCliente(false);
    await api.listarEnvios();
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].startsWith('http://192.168.1.20:3000/api/v1/envios')).toBe(true);
    expect(api.sesionActual()).toBeNull();
  });

  it('usa la dirección local si falta EXPO_PUBLIC_API_URL', () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    expect(urlDelApi()).toBe('http://localhost:3000');
  });

  it('EXPO_PUBLIC_USE_MOCKS decide qué cliente se crea', () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = 'false';
    expect(usarMocks()).toBe(false);
    process.env.EXPO_PUBLIC_USE_MOCKS = 'true';
    expect(usarMocks()).toBe(true);
  });
});
