import { crearHttp, interpretarFallo } from './http';
import { pinBloqueado } from '../lib/pin';
import { camino } from './maquina';
import { ErrorYvo, type Envio } from './tipos';

function envio(estado: Envio['estado']): Envio {
  return {
    id: 'f6000001-0000-4000-8000-000000000001',
    codigo: 'YVO-4K7M',
    token_rastreo: 'trk_demo',
    cotizacion_id: null,
    tarifa_version: 1,
    estado,
    fase_mapa: 'en_camino',
    estado_texto: 'Ricardo va en camino a Casco Antiguo.',
    usuario_id: 'a1000002-0000-4000-8000-000000000002',
    negocio_id: null,
    sucursal_id: null,
    repartidor: { id: 'a1000008-0000-4000-8000-000000000008', nombre: 'Ricardo', vehiculo: 'moto' },
    origen: {
      direccion: 'Calle 50',
      referencia: null,
      barrio: 'Obarrio',
      lat: 8.98,
      lng: -79.52,
      h3: null,
      contacto_nombre: null,
      contacto_telefono: null,
    },
    destino: {
      direccion: 'Casco',
      referencia: null,
      barrio: 'Casco Antiguo',
      lat: 8.95,
      lng: -79.53,
      h3: null,
      contacto_nombre: null,
      contacto_telefono: null,
    },
    destinatario_nombre: 'Luis Gómez',
    destinatario_telefono: '+50760003333',
    contenido: 'Caja',
    notas: null,
    tamano: 'mediano',
    valor_declarado: null,
    quiere_seguro: false,
    monto_total: '8.25',
    moneda: 'PAB',
    pin_bloqueado: false,
    pin_intentos: 0,
    foto_recogida_url: null,
    foto_entrega_url: null,
    enlace: null,
    ubicacion_actual: null,
    confirmado_en: null,
    creado_en: '2026-12-15T14:02:00-05:00',
    actualizado_en: '2026-12-15T14:02:00-05:00',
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

  it('no llama a en-camino si el envío solo está aceptado', async () => {
    const llamadas: string[] = [];
    globalThis.fetch = jest.fn(async (entrada: RequestInfo | URL) => {
      llamadas.push(String(entrada));
      return respuesta(200, { datos: envio('aceptado') });
    }) as unknown as typeof fetch;

    const api = crearHttp('http://localhost:3000');
    await expect(api.iniciarRuta(envio('aceptado').id)).rejects.toBeInstanceOf(ErrorYvo);
    await expect(api.confirmarRecogida(envio('aceptado').id, '')).rejects.toMatchObject({ codigo: 'datos' });
    expect(llamadas.some((url) => url.includes('/en-camino'))).toBe(false);
    expect(llamadas.every((url) => new URL(url).pathname.startsWith('/api/v1/'))).toBe(true);
    expect(llamadas.some((url) => new URL(url).pathname.startsWith('/v1/'))).toBe(false);
  });

  it('acepta la oferta y publica ubicación en /api/v1', async () => {
    const llamadas: string[] = [];
    let estado: Envio['estado'] = 'asignado';
    globalThis.fetch = jest.fn(async (entrada: RequestInfo | URL) => {
      const url = String(entrada);
      llamadas.push(url);
      if (url.endsWith('/aceptar')) {
        estado = 'aceptado';
        return respuesta(200, { datos: envio(estado) });
      }
      if (url.endsWith('/ubicacion')) {
        return respuesta(200, {
          datos: {
            guardada: true,
            ubicacion: {
              lat: 8.98,
              lng: -79.52,
              rumbo: 10,
              velocidad_kmh: 20,
              precision_m: 8,
              registrado_en: '2026-12-16T10:00:00-05:00',
            },
          },
        });
      }
      return respuesta(200, { datos: envio(estado) });
    }) as unknown as typeof fetch;

    const api = crearHttp('http://localhost:3000');
    expect((await api.aceptarTarea(envio('asignado').id)).estado).toBe('aceptado');
    await api.enviarPosicion({
      envioId: envio('asignado').id,
      lat: 8.98,
      lng: -79.52,
      rumbo: 10,
      velocidad_kmh: 20,
    });
    const caminos = llamadas.map((url) => new URL(url).pathname);
    expect(caminos).toContain(camino(`/repartidor/ofertas/${envio('asignado').id}/aceptar`));
    expect(caminos).toContain(camino(`/envios/${envio('asignado').id}/ubicacion`));
    expect(caminos.every((item) => item.startsWith('/api/v1/'))).toBe(true);
  });

  it('cotiza en /api/v1 con origen, destino, tamaño y seguro', async () => {
    const llamadas: { url: string; init?: RequestInit }[] = [];
    globalThis.fetch = jest.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      llamadas.push({ url: String(entrada), init });
      return respuesta(201, {
        datos: {
          id: 'e5000002-0000-4000-8000-000000000002',
          monto_total: '3.50',
          monto_anillo: '3.50',
          tamano: 'sobre',
          quiere_seguro: false,
          dentro_de_cobertura: true,
          origen: envio('cotizado').origen,
          destino: envio('cotizado').destino,
        },
      });
    }) as unknown as typeof fetch;

    const api = crearHttp('http://localhost:3000');
    const pedido = {
      origen: envio('cotizado').origen,
      destino: envio('cotizado').destino,
      tamano: 'sobre' as const,
      valor_declarado: '0.00',
      quiere_seguro: false,
    };
    const cotizacion = await api.cotizar(pedido);
    expect(cotizacion.monto_total).toBe('3.50');
    expect(new URL(llamadas[0].url).pathname).toBe('/api/v1/cotizaciones');
    expect(llamadas[0].init?.method).toBe('POST');
    expect(JSON.parse(String(llamadas[0].init?.body))).toEqual(pedido);
  });

  it('crea el envío en /api/v1 con destinatario, celular y dirección en notas', async () => {
    const llamadas: { url: string; init?: RequestInit }[] = [];
    globalThis.fetch = jest.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      llamadas.push({ url: String(entrada), init });
      return respuesta(201, { datos: envio('borrador') });
    }) as unknown as typeof fetch;

    const api = crearHttp('http://localhost:3000');
    const creado = await api.crearEnvio({
      destinatario_nombre: 'Luis Gómez',
      destinatario_telefono: '+50760003333',
      contenido: 'Paquete',
      notas: 'Calle 50, Obarrio',
    });
    expect(creado.estado).toBe('borrador');
    const alta = llamadas[0];
    expect(new URL(alta.url).pathname).toBe('/api/v1/envios');
    expect(alta.init?.method).toBe('POST');
    expect(JSON.parse(String(alta.init?.body))).toEqual({
      destinatario_nombre: 'Luis Gómez',
      destinatario_telefono: '+50760003333',
      contenido: 'Paquete',
      notas: 'Calle 50, Obarrio',
    });
  });

  it('entra con correo y contraseña y usa el token de acceso', async () => {
    const llamadas: { url: string; init?: RequestInit }[] = [];
    globalThis.fetch = jest.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      llamadas.push({ url: String(entrada), init });
      const url = String(entrada);
      if (url.endsWith('/auth/login')) {
        return respuesta(200, {
          datos: {
            token_acceso: 'jwt-demo',
            token_actualizacion: 'opaco-demo',
            expira_en: 3600,
            tipo_token: 'Bearer',
            usuario: {
              id: 'a1000002-0000-4000-8000-000000000002',
              nombre: 'Ana',
              apellido: 'Pérez',
              correo: 'ana@ferreteriaelpuente.pa',
              telefono: '+50760002222',
              rol: 'negocio',
              estado: 'activo',
              negocio_id: 'b2000001-0000-4000-8000-000000000001',
              sucursal_ids: [],
              creado_en: '2026-12-01T09:00:00-05:00',
            },
          },
        });
      }
      if (url.endsWith('/auth/logout')) return respuesta(200, { datos: { cerrada: true } });
      return respuesta(200, { datos: [] });
    }) as unknown as typeof fetch;

    const api = crearHttp('http://localhost:3000');
    await expect(api.entrar('negocio')).rejects.toMatchObject({ codigo: 'datos' });
    const sesion = await api.entrar({ correo: 'ana@ferreteriaelpuente.pa', contrasena: 'clave-demo-123' });
    expect(sesion.rol).toBe('negocio');
    expect(sesion.usuario.correo).toBe('ana@ferreteriaelpuente.pa');
    expect('token_acceso' in sesion).toBe(false);

    const login = llamadas.find((llamada) => llamada.url.endsWith('/auth/login'));
    expect(JSON.parse(String(login?.init?.body))).toEqual({
      correo: 'ana@ferreteriaelpuente.pa',
      contrasena: 'clave-demo-123',
    });

    await api.listarEnvios();
    const lista = llamadas.find((llamada) => new URL(llamada.url).pathname === '/api/v1/envios');
    expect((lista?.init?.headers as Record<string, string>).Authorization).toBe('Bearer jwt-demo');

    await api.salir();
    const salida = llamadas.find((llamada) => llamada.url.endsWith('/auth/logout'));
    expect(JSON.parse(String(salida?.init?.body))).toEqual({ token_actualizacion: 'opaco-demo' });
    expect(api.sesionActual()).toBeNull();
  });

  it('manda la recogida y la entrega como multipart con la foto', async () => {
    const llamadas: { url: string; init?: RequestInit }[] = [];
    const partes: unknown[][] = [];
    const original = FormData.prototype.append;
    const espia = jest.spyOn(FormData.prototype, 'append').mockImplementation(function (this: FormData, ...args) {
      partes.push(args);
      return original.apply(this, args as never);
    });
    let estado: Envio['estado'] = 'aceptado';
    globalThis.fetch = jest.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      llamadas.push({ url: String(entrada), init });
      const url = String(entrada);
      if (url.endsWith('/recogida')) {
        estado = 'recogido';
        return respuesta(200, { datos: { ...envio('recogido'), foto_recogida_url: 'https://archivos.demo.yvo/recogida.jpg' } });
      }
      if (url.endsWith('/en-camino')) {
        estado = 'en_camino';
        return respuesta(200, { datos: envio('en_camino') });
      }
      if (url.endsWith('/entrega')) return respuesta(200, { datos: envio('entregado') });
      return respuesta(200, { datos: envio(estado) });
    }) as unknown as typeof fetch;

    const api = crearHttp('http://localhost:3000');
    const id = envio('aceptado').id;
    await api.confirmarRecogida(id, 'file:///paquete.jpg', { lat: 8.9824, lng: -79.5196 });
    await api.iniciarRuta(id);
    await api.confirmarEntrega(id, '4821', 'file:///entrega.png', { lat: 8.9521, lng: -79.5347 });
    espia.mockRestore();

    const recogida = llamadas.find((llamada) => llamada.url.endsWith('/recogida'));
    const entrega = llamadas.find((llamada) => llamada.url.endsWith('/entrega'));
    expect(recogida?.init?.body).toBeInstanceOf(FormData);
    expect(entrega?.init?.body).toBeInstanceOf(FormData);
    expect(claves(recogida?.init?.headers)).not.toContain('content-type');
    expect(claves(entrega?.init?.headers)).not.toContain('content-type');
    expect(partes).toEqual(
      expect.arrayContaining([
        ['foto', { uri: 'file:///paquete.jpg', name: 'paquete.jpg', type: 'image/jpeg' }],
        ['lat', '8.9824'],
        ['lng', '-79.5196'],
        ['foto', { uri: 'file:///entrega.png', name: 'entrega.png', type: 'image/png' }],
        ['lat', '8.9521'],
        ['lng', '-79.5347'],
        ['pin', '4821'],
      ]),
    );
  });
});

function claves(headers: HeadersInit | undefined) {
  if (!headers || headers instanceof Headers) return [];
  if (Array.isArray(headers)) return headers.map(([clave]) => clave.toLowerCase());
  return Object.keys(headers).map((clave) => clave.toLowerCase());
}

describe('pin_bloqueado en el GET del envío', () => {
  const original = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = original;
  });

  it('obtenerEnvio trae pin_bloqueado tal cual lo manda el servidor', async () => {
    globalThis.fetch = jest.fn(async () =>
      respuesta(200, { datos: { ...envio('en_camino'), pin_bloqueado: true, pin_intentos: 5 } }),
    ) as unknown as typeof fetch;
    const api = crearHttp('http://localhost:3000');
    const abierto = await api.obtenerEnvio(envio('en_camino').id);
    expect(abierto.pin_bloqueado).toBe(true);
    expect(pinBloqueado(abierto)).toBe(true);
  });
});

describe('errores HTTP', () => {
  it('lee el sobre error del contrato', () => {
    expect(interpretarFallo(404, { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No está.' } }).codigo).toBe('no_encontrado');
    expect(interpretarFallo(401, { error: { codigo: 'NO_AUTENTICADO', mensaje: 'Entra de nuevo.' } }).codigo).toBe('sesion');
    expect(interpretarFallo(409, { error: { codigo: 'TRANSICION_INVALIDA', mensaje: 'No.' } }).codigo).toBe('estado_invalido');
    expect(interpretarFallo(422, { error: { codigo: 'PIN_INVALIDO', mensaje: 'Ese PIN no es.' } }).codigo).toBe(
      'pin_incorrecto',
    );
    expect(interpretarFallo(500, { error: { mensaje: 'Se cayó.' } }).codigo).toBe('servidor');
    expect(interpretarFallo(422, { error: { codigo: 'PIN_INVALIDO', mensaje: 'Ese PIN no es.' } }).message).toBe(
      'Ese PIN no es.',
    );
    const conIntentos = interpretarFallo(422, {
      error: { codigo: 'PIN_INVALIDO', mensaje: 'Ese PIN no es.', detalles: { intentos_restantes: 4 } },
    });
    expect(conIntentos.intentosRestantes).toBe(4);
    expect(conIntentos.message).toBe('Ese PIN no es. Te quedan 4 intentos.');
    expect(conIntentos.bloqueado).toBe(false);
    const unico = interpretarFallo(422, {
      error: { codigo: 'PIN_INVALIDO', mensaje: 'Ese PIN no es.', detalles: { intentos_restantes: 1 } },
    });
    expect(unico.message).toBe('Ese PIN no es. Te queda 1 intento.');
    expect(unico.intentosRestantes).toBe(1);
    const delServidor = interpretarFallo(422, {
      error: { codigo: 'PIN_INVALIDO', mensaje: 'Ese PIN no es. Te quedan 1 intentos.', detalles: { intentos_restantes: 1 } },
    });
    expect(delServidor.message).toBe('Ese PIN no es. Te queda 1 intento.');
    const bloqueado = interpretarFallo(423, { error: { codigo: 'PIN_BLOQUEADO', mensaje: 'El PIN quedó bloqueado.' } });
    expect(bloqueado.bloqueado).toBe(true);
    expect(bloqueado.codigo).toBe('pin_incorrecto');
  });
});
