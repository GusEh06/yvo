import { almacenEnMemoria } from './almacen';
import { crearHttp, esperaDeReintento, interpretarFallo, nuevaClave } from './http';
import { ErrorYvo, type Envio } from './tipos';
import type { SocketLike } from './ws';

type Llamada = { url: string; ruta: string; metodo: string; init?: RequestInit; cabeceras: Record<string, string> };

function resp(status: number, cuerpo: unknown, cabeceras: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => cuerpo,
    headers: { get: (nombre: string) => cabeceras[nombre] ?? null },
  };
}

function envio(id: string, estado: Envio['estado'] = 'asignado'): Envio {
  return { id, codigo: `YVO-${id.slice(0, 4)}`, estado, ubicacion_actual: null } as unknown as Envio;
}

const USUARIO = {
  id: 'a1000008-0000-4000-8000-000000000008',
  nombre: 'Ricardo',
  apellido: 'Vega',
  correo: 'ricardo.vega@yvo.pa',
  telefono: '+50760008888',
  rol: 'repartidor',
  estado: 'activo',
  negocio_id: null,
  sucursal_ids: [],
  creado_en: '2026-12-01T09:00:00-05:00',
};

function sesionApi(extra: Record<string, unknown> = {}) {
  return {
    datos: {
      token_acceso: 'acceso-1',
      token_actualizacion: 'opaco-1',
      expira_en: 3600,
      tipo_token: 'Bearer',
      usuario: USUARIO,
      ...extra,
    },
  };
}

function montar(manejar: (llamada: Llamada) => unknown | Promise<unknown>) {
  const llamadas: Llamada[] = [];
  globalThis.fetch = jest.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(entrada));
    const llamada: Llamada = {
      url: String(entrada),
      ruta: url.pathname,
      metodo: init?.method ?? 'GET',
      init,
      cabeceras: (init?.headers ?? {}) as Record<string, string>,
    };
    llamadas.push(llamada);
    return manejar(llamada);
  }) as unknown as typeof fetch;
  return llamadas;
}

class SocketFalso implements SocketLike {
  enviados: string[] = [];
  onopen: SocketLike['onopen'] = null;
  onmessage: SocketLike['onmessage'] = null;
  onclose: SocketLike['onclose'] = null;
  onerror: SocketLike['onerror'] = null;
  constructor(public url: string) {}
  send(dato: string) {
    this.enviados.push(dato);
  }
  close() {
    this.onclose = null;
  }
  mensaje(cuerpo: unknown) {
    this.onmessage?.({ data: JSON.stringify(cuerpo) });
  }
}

const esperar = jest.fn(async () => undefined);

describe('cliente HTTP contra el API real', () => {
  const original = globalThis.fetch;
  beforeEach(() => esperar.mockClear());
  afterEach(() => {
    globalThis.fetch = original;
  });

  async function entrado(manejar: (llamada: Llamada) => unknown, opciones: Parameters<typeof crearHttp>[1] = {}) {
    const llamadas = montar((llamada) => {
      if (llamada.ruta.endsWith('/auth/login')) return resp(200, sesionApi());
      return manejar(llamada);
    });
    const api = crearHttp('http://localhost:3000', { esperar, ...opciones });
    await api.entrar({ correo: 'ricardo.vega@yvo.pa', contrasena: 'clave-demo-123' });
    return { api, llamadas };
  }

  describe('errores', () => {
    it('en VALIDACION muestra el mensaje del primer campo y conserva código, estado y detalles', () => {
      const fallo = interpretarFallo(422, {
        error: {
          codigo: 'VALIDACION',
          mensaje: 'Revisa los campos marcados.',
          detalles: { campos: [{ campo: 'correo', mensaje: 'Ese correo ya tiene cuenta.' }] },
        },
      });
      expect(fallo.message).toBe('Ese correo ya tiene cuenta.');
      expect(fallo.codigo).toBe('datos');
      expect(fallo.codigoApi).toBe('VALIDACION');
      expect(fallo.estado).toBe(422);
      expect(fallo.detalles).toBeDefined();
    });

    it('traduce los códigos del catálogo de errores', () => {
      const de = (estado: number, codigo: string) => interpretarFallo(estado, { error: { codigo, mensaje: 'x' } }).codigo;
      expect(de(403, 'CUENTA_PENDIENTE')).toBe('prohibido');
      expect(de(403, 'PROHIBIDO')).toBe('prohibido');
      expect(de(429, 'DEMASIADAS_SOLICITUDES')).toBe('limite');
      expect(de(409, 'COTIZACION_VENCIDA')).toBe('cotizacion');
      expect(de(409, 'COTIZACION_DESACTUALIZADA')).toBe('cotizacion');
      expect(de(402, 'PAGO_REQUERIDO')).toBe('pago');
      expect(de(409, 'SIN_REPARTIDOR')).toBe('estado_invalido');
      expect(de(503, 'PROVEEDOR_NO_DISPONIBLE')).toBe('servidor');
    });

    it('pone frases propias cuando el servidor no manda el sobre de error', () => {
      expect(interpretarFallo(429, null).message).toMatch(/Espera un momento/);
      expect(interpretarFallo(502, '<html>').message).toMatch(/Inténtalo en un momento/);
      expect(interpretarFallo(404, null).message).toBe('No encontramos eso.');
      expect(interpretarFallo(403, null).message).toBe('No tienes permiso para hacer eso.');
      expect(interpretarFallo(429, null).codigo).toBe('limite');
      expect(interpretarFallo(403, null).codigo).toBe('prohibido');
    });

    it('sin red lanza SIN_CONEXION con un mensaje propio', async () => {
      globalThis.fetch = jest.fn(async () => {
        throw new TypeError('Network request failed');
      }) as unknown as typeof fetch;
      const api = crearHttp('http://localhost:3000', { esperar });
      await expect(api.rastreo('trk_x')).rejects.toMatchObject({
        codigo: 'red',
        codigoApi: 'SIN_CONEXION',
        message: 'No hay conexión con el servidor de Yvo.',
      });
    });
  });

  describe('reintentos', () => {
    it('reintenta un GET con 503 y espera cada vez más', async () => {
      let intentos = 0;
      const llamadas = montar(() => {
        intentos += 1;
        return intentos < 3 ? resp(503, { error: { codigo: 'PROVEEDOR_NO_DISPONIBLE', mensaje: 'Caído.' } }) : resp(200, { datos: envio('e1') });
      });
      const api = crearHttp('http://localhost:3000', { esperar });
      await expect(api.obtenerEnvio('e1')).resolves.toMatchObject({ id: 'e1' });
      expect(llamadas).toHaveLength(3);
      expect(esperar.mock.calls.map((llamada) => (llamada as unknown[])[0])).toEqual([400, 800]);
    });

    it('se rinde al tercer intento y entrega el error del servidor', async () => {
      const llamadas = montar(() => resp(503, { error: { mensaje: 'Sigue caído.' } }));
      const api = crearHttp('http://localhost:3000', { esperar });
      await expect(api.obtenerEnvio('e1')).rejects.toMatchObject({ codigo: 'servidor', message: 'Sigue caído.' });
      expect(llamadas).toHaveLength(3);
    });

    it('respeta Retry-After en un 429', async () => {
      let intentos = 0;
      montar(() => {
        intentos += 1;
        return intentos === 1 ? resp(429, null, { 'Retry-After': '2' }) : resp(200, { datos: envio('e1') });
      });
      const api = crearHttp('http://localhost:3000', { esperar });
      await api.obtenerEnvio('e1');
      expect(esperar).toHaveBeenCalledWith(2000);
      expect(esperaDeReintento(0)).toBe(400);
      expect(esperaDeReintento(9)).toBe(4000);
      expect(esperaDeReintento(0, '60')).toBe(10_000);
    });

    it('no reintenta un POST de la máquina de estados, que no es idempotente', async () => {
      const llamadas = montar(() => {
        throw new TypeError('Network request failed');
      });
      const api = crearHttp('http://localhost:3000', { esperar });
      await expect(api.aceptarTarea('e1')).rejects.toMatchObject({ codigo: 'red' });
      expect(llamadas).toHaveLength(1);
    });

    it('un POST con Idempotency-Key se reintenta con la misma clave', async () => {
      let intentos = 0;
      const llamadas = montar(() => {
        intentos += 1;
        if (intentos === 1) throw new TypeError('Network request failed');
        return resp(201, { datos: envio('e1', 'cotizado') });
      });
      const api = crearHttp('http://localhost:3000', { esperar });
      await api.crearEnvio({
        contenido: 'Paquete',
        destinatario_nombre: 'Luis',
        destinatario_telefono: '+50760003333',
      });
      expect(llamadas).toHaveLength(2);
      const claves = llamadas.map((llamada) => llamada.cabeceras['Idempotency-Key']);
      expect(claves[0]).toBeTruthy();
      expect(claves[1]).toBe(claves[0]);
    });

    it('cada creación lleva su propia Idempotency-Key', () => {
      const una = nuevaClave();
      expect(una).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(nuevaClave()).not.toBe(una);
    });
  });

  describe('sesión', () => {
    it('renueva el acceso vencido con /auth/refresh y repite la petición', async () => {
      const { api, llamadas } = await entrado((llamada) => {
        if (llamada.ruta.endsWith('/auth/refresh')) {
          return resp(200, sesionApi({ token_acceso: 'acceso-2', token_actualizacion: 'opaco-2' }));
        }
        if (llamada.cabeceras.Authorization === 'Bearer acceso-1') {
          return resp(401, { error: { codigo: 'TOKEN_VENCIDO', mensaje: 'Tu acceso venció.' } });
        }
        return resp(200, { datos: envio('e1') });
      });
      const resultado = await api.obtenerEnvio('e1');
      expect(resultado.id).toBe('e1');
      const refresh = llamadas.find((llamada) => llamada.ruta.endsWith('/auth/refresh'));
      expect(JSON.parse(String(refresh?.init?.body))).toEqual({ token_actualizacion: 'opaco-1' });
      expect(llamadas.at(-1)?.cabeceras.Authorization).toBe('Bearer acceso-2');
    });

    it('si el refresh responde 401, cierra la sesión y borra los tokens', async () => {
      const almacen = almacenEnMemoria();
      const { api, llamadas } = await entrado(
        (llamada) => {
          if (llamada.ruta.endsWith('/auth/refresh')) {
            return resp(401, { error: { codigo: 'TOKEN_INVALIDO', mensaje: 'Revocado.' } });
          }
          return resp(401, { error: { codigo: 'TOKEN_VENCIDO', mensaje: 'Venció.' } });
        },
        { almacen },
      );
      expect(await almacen.leer()).not.toBeNull();
      const avisos = jest.fn();
      const dejar = api.suscribir(avisos);
      await expect(api.listarEnvios()).rejects.toMatchObject({ codigo: 'sesion', message: 'Tu sesión venció. Entra de nuevo.' });
      expect(api.sesionActual()).toBeNull();
      expect(await almacen.leer()).toBeNull();
      expect(avisos).toHaveBeenCalled();
      // Un 401 del refresh es definitivo: no se reintenta.
      expect(llamadas.filter((llamada) => llamada.ruta.endsWith('/auth/refresh'))).toHaveLength(1);
      dejar();
    });

    it('si el refresh falla por falta de red, conserva la sesión y los tokens y muestra el error', async () => {
      const almacen = almacenEnMemoria();
      let sinRed = false;
      const { api, llamadas } = await entrado(
        (llamada) => {
          if (sinRed && llamada.ruta.endsWith('/auth/refresh')) throw new TypeError('Network request failed');
          return resp(401, { error: { codigo: 'TOKEN_VENCIDO', mensaje: 'Venció.' } });
        },
        { almacen },
      );
      const guardado = await almacen.leer();
      sinRed = true;
      esperar.mockClear();

      await expect(api.listarEnvios()).rejects.toMatchObject({ codigo: 'red', codigoApi: 'SIN_CONEXION' });

      // Reintenta el refresh con la espera de siempre y se rinde al tercer intento.
      expect(llamadas.filter((llamada) => llamada.ruta.endsWith('/auth/refresh'))).toHaveLength(3);
      expect(esperar.mock.calls.map((llamada) => (llamada as unknown[])[0])).toEqual([400, 800]);
      // Sin cerrar sesión: sigue la sesión, siguen los tokens y no se llamó a logout.
      expect(api.sesionActual()?.usuarioId).toBe(USUARIO.id);
      expect(await almacen.leer()).toBe(guardado);
      expect(llamadas.some((llamada) => llamada.ruta.endsWith('/auth/logout'))).toBe(false);

      // Al volver la red, el mismo cliente renueva y sigue.
      sinRed = false;
      let renovado = false;
      montar((llamada) => {
        if (llamada.ruta.endsWith('/auth/refresh')) {
          renovado = true;
          return resp(200, sesionApi({ token_acceso: 'acceso-2', token_actualizacion: 'opaco-2' }));
        }
        if (llamada.ruta.endsWith('/repartidor/envio-activo')) return resp(200, { datos: null });
        return llamada.cabeceras.Authorization === 'Bearer acceso-2'
          ? resp(200, { datos: [] })
          : resp(401, { error: { codigo: 'TOKEN_VENCIDO', mensaje: 'Venció.' } });
      });
      await expect(api.listarEnvios()).resolves.toEqual([]);
      expect(renovado).toBe(true);
    });

    it('si el refresh no responde a tiempo (timeout), conserva la sesión y los tokens', async () => {
      jest.useFakeTimers();
      try {
        const almacen = almacenEnMemoria();
        let colgar = false;
        const llamadas = montar((llamada) => {
          if (llamada.ruta.endsWith('/auth/login')) return resp(200, sesionApi());
          if (colgar && llamada.ruta.endsWith('/auth/refresh')) {
            // No responde nunca: solo termina si la petición se aborta.
            return new Promise((_resolver, rechazar) => {
              (llamada.init?.signal as AbortSignal).addEventListener('abort', () => rechazar(new Error('Aborted')));
            });
          }
          return resp(401, { error: { codigo: 'TOKEN_VENCIDO', mensaje: 'Venció.' } });
        });
        const api = crearHttp('http://localhost:3000', { esperar, almacen, tiempoMaxMs: 5000 });
        await api.entrar({ correo: 'ricardo.vega@yvo.pa', contrasena: 'clave-demo-123' });
        const guardado = await almacen.leer();
        colgar = true;

        const intento = api.listarEnvios().then(
          () => null,
          (error: unknown) => error,
        );
        await jest.advanceTimersByTimeAsync(5000 * 3 + 100);
        const error = await intento;

        expect(error).toBeInstanceOf(ErrorYvo);
        expect(error).toMatchObject({ codigo: 'red', codigoApi: 'SIN_CONEXION' });
        expect(llamadas.filter((llamada) => llamada.ruta.endsWith('/auth/refresh'))).toHaveLength(3);
        expect(api.sesionActual()?.usuarioId).toBe(USUARIO.id);
        expect(await almacen.leer()).toBe(guardado);
        expect(llamadas.some((llamada) => llamada.ruta.endsWith('/auth/logout'))).toBe(false);
      } finally {
        jest.useRealTimers();
      }
    });

    it('un 401 en el login no cuenta como sesión vencida', async () => {
      const llamadas = montar(() => resp(401, { error: { codigo: 'NO_AUTENTICADO', mensaje: 'Correo o contraseña no cuadran.' } }));
      const api = crearHttp('http://localhost:3000', { esperar });
      await expect(api.entrar({ correo: 'a@b.pa', contrasena: 'mala' })).rejects.toMatchObject({
        message: 'Correo o contraseña no cuadran.',
      });
      expect(llamadas).toHaveLength(1);
    });

    it('guarda la sesión y otro cliente la restaura con /auth/yo', async () => {
      const almacen = almacenEnMemoria();
      await entrado(() => resp(200, { datos: [] }), { almacen });

      const llamadas = montar((llamada) => {
        if (llamada.ruta.endsWith('/auth/yo')) return resp(200, { datos: USUARIO });
        return resp(200, { datos: [] });
      });
      const nuevo = crearHttp('http://localhost:3000', { esperar, almacen });
      const sesion = await nuevo.restaurar();
      expect(sesion?.nombre).toBe('Ricardo Vega');
      expect(sesion?.rol).toBe('repartidor');
      expect(llamadas[0].cabeceras.Authorization).toBe('Bearer acceso-1');
    });

    it('restaurar sin nada guardado devuelve null, y con un token muerto limpia el almacén', async () => {
      const vacio = crearHttp('http://localhost:3000', { esperar });
      await expect(vacio.restaurar()).resolves.toBeNull();

      const almacen = almacenEnMemoria();
      await entrado(() => resp(200, { datos: [] }), { almacen });
      montar(() => resp(401, { error: { codigo: 'TOKEN_INVALIDO', mensaje: 'No.' } }));
      const nuevo = crearHttp('http://localhost:3000', { esperar, almacen });
      await expect(nuevo.restaurar()).resolves.toBeNull();
      expect(await almacen.leer()).toBeNull();
    });

    it('si el servidor falla o limita al restaurar, tampoco pierde la sesión guardada', async () => {
      const almacen = almacenEnMemoria();
      await entrado(() => resp(200, { datos: [] }), { almacen });
      const guardado = await almacen.leer();
      for (const estado of [429, 500, 503]) {
        montar(() => resp(estado, null));
        const nuevo = crearHttp('http://localhost:3000', { esperar, almacen });
        await expect(nuevo.restaurar()).rejects.toBeInstanceOf(ErrorYvo);
        expect(await almacen.leer()).toBe(guardado);
      }
    });

    it('sin conexión al restaurar no pierde la sesión guardada', async () => {
      const almacen = almacenEnMemoria();
      await entrado(() => resp(200, { datos: [] }), { almacen });
      globalThis.fetch = jest.fn(async () => {
        throw new TypeError('Network request failed');
      }) as unknown as typeof fetch;
      const nuevo = crearHttp('http://localhost:3000', { esperar, almacen });
      await expect(nuevo.restaurar()).rejects.toMatchObject({ codigo: 'red' });
      expect(await almacen.leer()).not.toBeNull();
    });

    it('registra una persona en /auth/registro y abre la sesión', async () => {
      const llamadas = montar(() => resp(201, sesionApi()));
      const api = crearHttp('http://localhost:3000', { esperar });
      const sesion = await api.registrar({
        nombre: ' María ',
        apellido: 'Delgado',
        correo: 'maria@ejemplo.pa',
        telefono: '+50760001111',
        contrasena: 'clave-demo-123',
      });
      expect(sesion.usuarioId).toBe(USUARIO.id);
      expect(llamadas[0].ruta).toBe('/api/v1/auth/registro');
      expect(JSON.parse(String(llamadas[0].init?.body))).toEqual({
        tipo: 'persona',
        nombre: 'María',
        apellido: 'Delgado',
        correo: 'maria@ejemplo.pa',
        telefono: '+50760001111',
        contrasena: 'clave-demo-123',
      });
      expect(llamadas[0].cabeceras.Authorization).toBeUndefined();
    });
  });

  describe('lista y repartidor', () => {
    it('lee todas las páginas de GET /envios', async () => {
      const { api, llamadas } = await entrado((llamada) => {
        const pagina = new URL(llamada.url).searchParams.get('pagina');
        return resp(200, {
          datos: [envio(`e${pagina}`)],
          meta: { pagina: Number(pagina), por_pagina: 100, total: 2, paginas: 2 },
        });
      });
      const lista = await api.listarEnvios();
      expect(lista.map((item) => item.id)).toEqual(['e1', 'e2']);
      const paginas = llamadas.filter((llamada) => llamada.ruta === '/api/v1/envios');
      expect(paginas.map((llamada) => new URL(llamada.url).searchParams.get('por_pagina'))).toEqual(['100', '100']);
    });

    it('el repartidor junta sus envíos, las ofertas y el envío activo sin repetir', async () => {
      const { api } = await entrado((llamada) => {
        if (llamada.ruta === '/api/v1/envios') return resp(200, { datos: [envio('a1', 'entregado')] });
        if (llamada.ruta === '/api/v1/repartidor/ofertas') {
          return resp(200, { datos: [{ envio: envio('b2'), expira_en: '2026-12-15T14:30:00-05:00' }] });
        }
        if (llamada.ruta === '/api/v1/repartidor/envio-activo') return resp(200, { datos: envio('c3', 'en_camino') });
        return resp(404, null);
      });
      const lista = await api.listarEnvios();
      expect(lista.map((item) => item.id).sort()).toEqual(['a1', 'b2', 'c3']);
    });

    it('sin envío activo el repartidor no inventa uno', async () => {
      const { api } = await entrado((llamada) => {
        if (llamada.ruta === '/api/v1/repartidor/envio-activo') return resp(200, { datos: null });
        return resp(200, { datos: [] });
      });
      await expect(api.listarEnvios()).resolves.toEqual([]);
    });

    it('acepta la oferta sin pedir antes el envío', async () => {
      const { api, llamadas } = await entrado(() => resp(200, { datos: envio('e1', 'aceptado') }));
      await api.aceptarTarea('e1');
      const rutas = llamadas.map((llamada) => `${llamada.metodo} ${llamada.ruta}`);
      expect(rutas.at(-1)).toBe('POST /api/v1/repartidor/ofertas/e1/aceptar');
      expect(rutas.some((ruta) => ruta === 'GET /api/v1/envios/e1')).toBe(false);
    });

    it('manda la ubicación sin un GET por cada punto', async () => {
      const { api, llamadas } = await entrado(() => resp(200, { datos: { guardada: true, ubicacion: null } }));
      await api.enviarPosicion({ envioId: 'e1', lat: 8.97, lng: -79.53, rumbo: 10, velocidad_kmh: 20 });
      expect(llamadas.filter((llamada) => llamada.ruta.startsWith('/api/v1/envios/e1')).map((llamada) => llamada.metodo)).toEqual(['POST']);
    });
  });

  describe('persona y negocio', () => {
    it('confirma el envío y devuelve el PIN una sola vez', async () => {
      const { api, llamadas } = await entrado(() =>
        resp(200, { datos: { envio: envio('e1', 'confirmado'), pin: '4821', pin_aviso: 'Díselo solo a quien recibe.' } }),
      );
      const resultado = await api.confirmarEnvio('e1');
      expect(resultado.pin).toBe('4821');
      expect(resultado.envio.estado).toBe('confirmado');
      expect(llamadas.at(-1)?.ruta).toBe('/api/v1/envios/e1/confirmar');
      expect(llamadas.at(-1)?.cabeceras['Idempotency-Key']).toBeTruthy();
    });

    it('si hace falta pagar, deja el mensaje del servidor', async () => {
      const { api } = await entrado(() =>
        resp(402, { error: { codigo: 'PAGO_REQUERIDO', mensaje: 'Para confirmar este envío falta el pago.' } }),
      );
      await expect(api.confirmarEnvio('e1')).rejects.toMatchObject({
        codigo: 'pago',
        message: 'Para confirmar este envío falta el pago.',
      });
    });

    it('el botón del simulador llama a POST /api/v1/demo/simulador/iniciar', async () => {
      const { api, llamadas } = await entrado(() => resp(202, { datos: { estado: 'corriendo' } }));
      await api.iniciarSimulador('f6000001-0000-4000-8000-000000000001');
      const ultima = llamadas.at(-1);
      expect(ultima?.metodo).toBe('POST');
      expect(ultima?.ruta).toBe('/api/v1/demo/simulador/iniciar');
      expect(JSON.parse(String(ultima?.init?.body))).toEqual({
        envio_id: 'f6000001-0000-4000-8000-000000000001',
        auto_aceptar: true,
        intervalo_ms: 2000,
        hasta: 'en_camino',
      });
    });
  });

  describe('seguimiento en vivo', () => {
    function conSocket() {
      const sockets: SocketFalso[] = [];
      return {
        sockets,
        opciones: {
          esperar,
          crearSocket: (url: string) => {
            const socket = new SocketFalso(url);
            sockets.push(socket);
            return socket;
          },
        },
      };
    }

    it('abre /api/v1/ws con el token de acceso y suscribe la cuenta y el envío', async () => {
      const { sockets, opciones } = conSocket();
      const { api } = await entrado(() => resp(200, { datos: envio('e1', 'en_camino') }), opciones);
      const cerrar = api.abrirCanal('e1');
      expect(sockets).toHaveLength(1);
      expect(sockets[0].url).toBe('ws://localhost:3000/api/v1/ws?access_token=acceso-1');
      sockets[0].onopen?.({});
      const canales = sockets[0].enviados.map((dato) => (JSON.parse(dato) as { canal: string }).canal);
      expect(canales).toEqual([`usuario.${USUARIO.id}`, `repartidor.${USUARIO.id}`, 'envio.e1']);
      cerrar();
    });

    it('un envio.ubicacion llega al rastro, avisa a los oyentes y no se repite', async () => {
      const { sockets, opciones } = conSocket();
      const { api } = await entrado(() => resp(200, { datos: envio('e1', 'en_camino') }), opciones);
      const aviso = jest.fn();
      const dejar = api.suscribir(aviso);
      const soltar = api.abrirCanal('e1');
      sockets[0].onopen?.({});
      const punto = { lat: 8.9748, lng: -79.5382, rumbo: 200, velocidad_kmh: 28, precision_m: 8, registrado_en: '2026-12-15T14:24:00-05:00' };
      const evento = { tipo: 'envio.ubicacion', canal: 'envio.e1', datos: punto };
      sockets[0].mensaje(evento);
      sockets[0].mensaje(evento);
      expect(aviso).toHaveBeenCalledTimes(2);
      expect(api.rastro('e1')).toEqual([punto]);
      const seguimiento = await api.seguimiento('e1');
      expect(seguimiento.posicion).toEqual(punto);
      soltar();
      dejar();
    });

    it('un envio.estado avisa para que las pantallas pidan el envío por REST', async () => {
      const { sockets, opciones } = conSocket();
      const { api } = await entrado(() => resp(200, { datos: [] }), opciones);
      const aviso = jest.fn();
      const dejar = api.suscribir(aviso);
      sockets[0].onopen?.({});
      sockets[0].mensaje({ tipo: 'envio.estado', canal: 'envio.e1', datos: {} });
      sockets[0].mensaje({ tipo: 'pong', datos: {} });
      expect(aviso).toHaveBeenCalledTimes(1);
      dejar();
    });

    it('cerrar la sesión cierra el socket', async () => {
      const { sockets, opciones } = conSocket();
      const { api } = await entrado(() => resp(200, { datos: {} }), opciones);
      api.suscribir(() => undefined);
      const cierre = jest.spyOn(sockets[0], 'close');
      await api.salir();
      expect(cierre).toHaveBeenCalled();
    });

    it('el enlace público usa token_rastreo y no manda sesión', () => {
      const { sockets, opciones } = conSocket();
      const api = crearHttp('https://api.yvo.pa', opciones);
      const eventos: string[] = [];
      const dejar = api.escucharRastreo('trk_K7mQ2pL9xW4nR8sT1aB3cD', (evento) => eventos.push(evento.tipo));
      expect(sockets[0].url).toBe('wss://api.yvo.pa/api/v1/ws?token_rastreo=trk_K7mQ2pL9xW4nR8sT1aB3cD');
      sockets[0].onopen?.({});
      expect(JSON.parse(sockets[0].enviados[0])).toEqual({ accion: 'suscribir', canal: 'rastreo.trk_K7mQ2pL9xW4nR8sT1aB3cD' });
      sockets[0].mensaje({ tipo: 'envio.ubicacion', canal: 'rastreo.trk_K7mQ2pL9xW4nR8sT1aB3cD', datos: {} });
      expect(eventos).toEqual(['envio.ubicacion']);
      dejar();
    });
  });

  it('ErrorYvo sigue siendo la clase de los fallos', async () => {
    montar(() => resp(404, null));
    const api = crearHttp('http://localhost:3000', { esperar });
    await expect(api.rastreo('trk_no_existe')).rejects.toBeInstanceOf(ErrorYvo);
  });
});
