import type { ClienteYvo, PuntoFoto } from './contrato';
import { almacenEnMemoria, type AlmacenSesion } from './almacen';
import { fraseIntentos, singularizarIntentos } from '../lib/pin';
import { camino, exigirFoto, exigirTransicion } from './maquina';
import {
  ErrorYvo,
  type CodigoError,
  type Cotizacion,
  type Envio,
  type RastreoPublico,
  type ResultadoConfirmacion,
  type ResultadoUbicacion,
  type Sesion,
  type Ubicacion,
} from './tipos';
import { crearSocketYvo, urlDeSocket, type EventoVivo, type SocketLike } from './ws';

type CuerpoError = {
  error?: {
    codigo?: string;
    mensaje?: string;
    detalles?: { intentos_restantes?: number; campos?: { campo?: string; mensaje?: string }[] };
  };
};

const CODIGOS: Record<string, CodigoError> = {
  NO_AUTENTICADO: 'sesion',
  TOKEN_INVALIDO: 'sesion',
  TOKEN_VENCIDO: 'sesion',
  NO_ENCONTRADO: 'no_encontrado',
  TRANSICION_INVALIDA: 'estado_invalido',
  PIN_INVALIDO: 'pin_incorrecto',
  PIN_BLOQUEADO: 'pin_incorrecto',
  VALIDACION: 'datos',
  FUERA_DE_COBERTURA: 'datos',
  PROHIBIDO: 'prohibido',
  CUENTA_PENDIENTE: 'prohibido',
  DEMASIADAS_SOLICITUDES: 'limite',
  COTIZACION_VENCIDA: 'cotizacion',
  COTIZACION_DESACTUALIZADA: 'cotizacion',
  PAGO_REQUERIDO: 'pago',
  SIN_REPARTIDOR: 'estado_invalido',
  CONFLICTO: 'estado_invalido',
  IDEMPOTENCIA_EN_CONFLICTO: 'estado_invalido',
  PROVEEDOR_NO_DISPONIBLE: 'servidor',
};

/** Frases para cuando el servidor no manda el sobre de error (un proxy, una caída). */
function fraseDeEstado(status: number): string {
  if (status === 429) return 'Demasiados intentos seguidos. Espera un momento y vuelve a probar.';
  if (status >= 500) return 'Yvo no pudo responder ahora. Inténtalo en un momento.';
  if (status === 404) return 'No encontramos eso.';
  if (status === 403) return 'No tienes permiso para hacer eso.';
  if (status === 401) return 'Entra de nuevo para seguir.';
  return 'El servidor no pudo completar eso.';
}

export function interpretarFallo(status: number, cuerpo: unknown): ErrorYvo {
  const error = (cuerpo as CuerpoError | null)?.error;
  // En VALIDACION el mensaje del primer campo dice qué corregir.
  const primerCampo = error?.codigo === 'VALIDACION' ? error.detalles?.campos?.[0]?.mensaje : undefined;
  const mensaje = singularizarIntentos(primerCampo ?? error?.mensaje ?? fraseDeEstado(status));
  let codigo: CodigoError = 'datos';
  if (error?.codigo && CODIGOS[error.codigo]) codigo = CODIGOS[error.codigo];
  else if (status === 404) codigo = 'no_encontrado';
  else if (status === 429) codigo = 'limite';
  else if (status === 401) codigo = 'sesion';
  else if (status === 403) codigo = 'prohibido';
  else if (status === 409) codigo = 'estado_invalido';
  else if (status >= 500) codigo = 'servidor';
  const fallo = new ErrorYvo(codigo, mensaje);
  fallo.estado = status;
  fallo.codigoApi = error?.codigo;
  fallo.detalles = error?.detalles;
  if (error?.codigo === 'PIN_BLOQUEADO') fallo.bloqueado = true;
  const restantes = error?.detalles?.intentos_restantes;
  if (typeof restantes === 'number') {
    fallo.intentosRestantes = restantes;
    if (!mensaje.toLowerCase().includes('intento')) {
      fallo.message = `${mensaje} ${fraseIntentos(restantes)}`;
    }
  }
  return fallo;
}

function desempaquetar<T>(cuerpo: unknown): T {
  if (cuerpo && typeof cuerpo === 'object' && 'datos' in cuerpo) {
    return (cuerpo as { datos: T }).datos;
  }
  throw new ErrorYvo('datos', 'La respuesta no trae datos.');
}

type CuerpoLista = { datos?: unknown; meta?: { pagina?: number; paginas?: number } };

/** UUID v4 para `Idempotency-Key`. React Native no siempre trae `crypto.randomUUID`. */
export function nuevaClave(): string {
  const nativo = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (nativo?.randomUUID) return nativo.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (letra) => {
    const azar = Math.floor(Math.random() * 16);
    return (letra === 'x' ? azar : (azar & 0x3) | 0x8).toString(16);
  });
}

export const REINTENTOS_MAX = 3;
const ESTADOS_REINTENTABLES = new Set([429, 502, 503, 504]);

/** 400 ms, 800 ms, 1,6 s… con tope de 4 s. Un `Retry-After` del servidor manda, hasta 10 s. */
export function esperaDeReintento(intento: number, retryAfter?: string | null) {
  const segundos = retryAfter ? Number(retryAfter) : NaN;
  if (Number.isFinite(segundos) && segundos >= 0) return Math.min(10_000, segundos * 1000);
  return Math.min(4000, 400 * 2 ** intento);
}

function parteFoto(uri: string) {
  const limpio = uri.split('?')[0] ?? uri;
  const crudo = limpio.split('/').pop() || 'foto.jpg';
  const extension = crudo.includes('.') ? crudo.split('.').pop()?.toLowerCase() : 'jpg';
  const type = extension === 'png' ? 'image/png' : 'image/jpeg';
  const name = crudo.includes('.') ? crudo : `foto.${type === 'image/png' ? 'png' : 'jpg'}`;
  return { uri, name, type };
}

function formularioFoto(fotoUri: string, punto: PuntoFoto, extra?: Record<string, string>) {
  const form = new FormData();
  form.append('foto', parteFoto(fotoUri) as unknown as Blob);
  form.append('lat', String(punto.lat));
  form.append('lng', String(punto.lng));
  if (extra) {
    for (const [clave, valor] of Object.entries(extra)) form.append(clave, valor);
  }
  return form;
}

/** Sin respuesta en este tiempo, la petición se corta y cuenta como falta de red. Las fotos tienen más margen. */
export const TIEMPO_MAX_MS = 20_000;
export const TIEMPO_MAX_FOTO_MS = 60_000;

export type OpcionesHttp = {
  almacen?: AlmacenSesion;
  /** Para las pruebas: tiempo máximo de una petición. */
  tiempoMaxMs?: number;
  /** Para las pruebas: no esperar de verdad entre reintentos. */
  esperar?: (ms: number) => Promise<void>;
  crearSocket?: (url: string) => SocketLike;
};

type Pedido = RequestInit & {
  /** Reintenta ante falta de red, 429 y 502-504. Solo GET y POST con Idempotency-Key. */
  reintentable?: boolean;
  /** Pone `Idempotency-Key` y vuelve a usarla en cada reintento. */
  idempotente?: boolean;
  sinSesion?: boolean;
};

type SesionGuardada = {
  token: string;
  esquema: string;
  actualizacion: string | null;
  sesion: Sesion;
};

/**
 * Cliente contra EXPO_PUBLIC_API_URL. Todas las rutas usan /api/v1.
 * Antes de cada POST del repartidor se valida la misma máquina que el mock.
 */
export function crearHttp(baseUrl: string, opciones: OpcionesHttp = {}): ClienteYvo {
  const almacen = opciones.almacen ?? almacenEnMemoria();
  const esperar = opciones.esperar ?? ((ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms)));
  let token: string | null = null;
  let esquema = 'Bearer';
  let tokenActualizacion: string | null = null;
  let sesion: ReturnType<ClienteYvo['sesionActual']> = null;
  const rastros = new Map<string, Ubicacion[]>();
  const oyentes = new Set<() => void>();
  let reloj: ReturnType<typeof setInterval> | null = null;
  let renovando: Promise<boolean> | null = null;

  function publicar() {
    oyentes.forEach((oyente) => oyente());
  }

  // — Sesión —

  async function guardarSesion() {
    if (!token || !sesion) return;
    const guardada: SesionGuardada = { token, esquema, actualizacion: tokenActualizacion, sesion };
    try {
      await almacen.guardar(JSON.stringify(guardada));
    } catch {
      // Sin almacén seguro la sesión dura hasta cerrar la app.
    }
  }

  function limpiarSesion() {
    token = null;
    esquema = 'Bearer';
    tokenActualizacion = null;
    sesion = null;
    cerrarSocket();
    if (reloj) clearInterval(reloj);
    reloj = null;
    void almacen.borrar().catch(() => undefined);
  }

  type DatosSesion = {
    token_acceso: string;
    token_actualizacion: string;
    tipo_token?: string;
    usuario: SesionUsuario;
  };

  function aplicarSesion(datos: DatosSesion): Sesion {
    token = datos.token_acceso;
    esquema = datos.tipo_token?.trim() || 'Bearer';
    tokenActualizacion = datos.token_actualizacion;
    const usuario = {
      ...datos.usuario,
      apellido: datos.usuario.apellido ?? '',
      sucursal_ids: datos.usuario.sucursal_ids ?? [],
      negocio_id: datos.usuario.negocio_id ?? null,
    };
    const nombre = `${usuario.nombre} ${usuario.apellido}`.trim();
    const actual: Sesion = {
      rol: usuario.rol,
      usuarioId: usuario.id,
      nombre,
      detalle: usuario.rol === 'negocio' ? nombre : usuario.rol === 'repartidor' ? 'En la calle' : 'Envíos personales',
      usuario,
    };
    sesion = actual;
    return actual;
  }

  /**
   * Un solo refresh a la vez, aunque fallen varias peticiones juntas.
   * Devuelve false solo si el servidor responde 401 (el token de actualización está revocado o vencido).
   * Si no hay red, hay un timeout o el servidor falla, lanza el error y la sesión se queda como está.
   */
  function renovar(): Promise<boolean> {
    if (!tokenActualizacion) return Promise.resolve(false);
    if (renovando) return renovando;
    const actual = tokenActualizacion;
    renovando = (async () => {
      try {
        // Reintenta con la espera de siempre. Si el servidor ya había rotado el token y la respuesta se perdió, el 401 que sigue sí cierra la sesión.
        const cuerpo = await pedir(camino('/auth/refresh'), {
          method: 'POST',
          body: JSON.stringify({ token_actualizacion: actual }),
          sinSesion: true,
          reintentable: true,
        });
        const datos = desempaquetar<DatosSesion>(cuerpo);
        aplicarSesion(datos);
        await guardarSesion();
        reabrirSocket();
        return true;
      } catch (error) {
        if (error instanceof ErrorYvo && error.estado === 401) return false;
        throw error;
      } finally {
        renovando = null;
      }
    })();
    return renovando;
  }

  // — HTTP —

  async function pedir(ruta: string, init: Pedido = {}, yaRenovado = false): Promise<unknown> {
    const { reintentable, idempotente, sinSesion, ...base } = init;
    const esGet = !base.method || base.method.toUpperCase() === 'GET';
    const puedeReintentar = reintentable ?? (esGet || Boolean(idempotente));
    const clave = idempotente ? nuevaClave() : null;

    for (let intento = 0; ; intento += 1) {
      let respuesta: Response;
      const corte = typeof AbortController === 'undefined' ? null : new AbortController();
      const limite = base.body instanceof FormData ? TIEMPO_MAX_FOTO_MS : (opciones.tiempoMaxMs ?? TIEMPO_MAX_MS);
      const reloj = corte ? setTimeout(() => corte.abort(), limite) : null;
      try {
        respuesta = await fetch(`${baseUrl}${ruta}`, {
          ...base,
          ...(corte ? { signal: corte.signal } : {}),
          headers: {
            Accept: 'application/json',
            ...(token && !sinSesion ? { Authorization: `${esquema} ${token}` } : {}),
            ...(base.body && !(base.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
            ...(clave ? { 'Idempotency-Key': clave } : {}),
            ...(base.headers as Record<string, string> | undefined),
          },
        });
      } catch {
        if (reloj) clearTimeout(reloj);
        if (puedeReintentar && intento < REINTENTOS_MAX - 1) {
          await esperar(esperaDeReintento(intento));
          continue;
        }
        const sinRed = new ErrorYvo('red', 'No hay conexión con el servidor de Yvo.');
        sinRed.codigoApi = 'SIN_CONEXION';
        throw sinRed;
      }

      if (reloj) clearTimeout(reloj);
      if (puedeReintentar && ESTADOS_REINTENTABLES.has(respuesta.status) && intento < REINTENTOS_MAX - 1) {
        await esperar(esperaDeReintento(intento, respuesta.headers?.get?.('Retry-After')));
        continue;
      }

      if (respuesta.status === 204) return null;
      let cuerpo: unknown = null;
      try {
        cuerpo = await respuesta.json();
      } catch {
        cuerpo = null;
      }
      if (respuesta.ok) return cuerpo;

      // El acceso venció: se renueva una vez y se repite la petición.
      if (respuesta.status === 401 && token && !sinSesion && !yaRenovado) {
        if (await renovar()) return pedir(ruta, init, true);
        limpiarSesion();
        publicar();
        const vencida = new ErrorYvo('sesion', 'Tu sesión venció. Entra de nuevo.');
        vencida.estado = 401;
        throw vencida;
      }
      throw interpretarFallo(respuesta.status, cuerpo);
    }
  }

  async function leerEnvio(id: string) {
    return desempaquetar<Envio>(await pedir(camino(`/envios/${encodeURIComponent(id)}`)));
  }

  /** Lee todas las páginas de una lista (`pagina`, `por_pagina=100`). */
  async function leerLista<T>(ruta: string): Promise<T[]> {
    const todos: T[] = [];
    const separador = ruta.includes('?') ? '&' : '?';
    for (let pagina = 1; pagina <= 50; pagina += 1) {
      const cuerpo = (await pedir(`${ruta}${separador}pagina=${pagina}&por_pagina=100`)) as CuerpoLista;
      const datos = desempaquetar<unknown>(cuerpo);
      if (Array.isArray(datos)) todos.push(...(datos as T[]));
      const total = cuerpo.meta?.paginas ?? 1;
      if (pagina >= total) break;
    }
    return todos;
  }

  // — WebSocket —

  const canales = new Map<string, number>();
  let socket: ReturnType<typeof crearSocketYvo> | null = null;

  function canalesDeCuenta() {
    if (!sesion) return [];
    const propios = [`usuario.${sesion.usuarioId}`];
    if (sesion.rol === 'repartidor') propios.push(`repartidor.${sesion.usuarioId}`);
    return propios;
  }

  function alEventoSocket(evento: EventoVivo) {
    if (evento.tipo === 'envio.ubicacion' && evento.canal?.startsWith('envio.')) {
      const id = evento.canal.slice('envio.'.length);
      const punto = evento.datos as Ubicacion | undefined;
      if (punto && typeof punto.lat === 'number' && typeof punto.lng === 'number') {
        const previo = rastros.get(id) ?? [];
        if (!previo.some((item) => item.registrado_en === punto.registrado_en)) {
          rastros.set(id, [...previo, punto]);
        }
      }
      publicar();
      return;
    }
    if (
      evento.tipo === 'envio.estado' ||
      evento.tipo === 'envio.timeline' ||
      evento.tipo === 'envio.asignacion' ||
      evento.tipo === 'repartidor.oferta' ||
      evento.tipo === 'repartidor.oferta_retirada'
    ) {
      publicar();
    }
  }

  function asegurarSocket() {
    if (socket || !token || !sesion) return;
    socket = crearSocketYvo({
      url: () => urlDeSocket(baseUrl, { access_token: token ?? '' }),
      canales: () => [...canalesDeCuenta(), ...canales.keys()],
      alEvento: alEventoSocket,
      // Lo que pasó mientras estaba caído se pide por REST.
      alReconectar: publicar,
      crear: opciones.crearSocket,
    });
    socket.abrir();
  }

  function cerrarSocket() {
    socket?.cerrar();
    socket = null;
  }

  function reabrirSocket() {
    if (!socket) return;
    cerrarSocket();
    if (oyentes.size > 0 || canales.size > 0) asegurarSocket();
  }

  function soltarSocketSiSobra() {
    if (oyentes.size === 0 && canales.size === 0) cerrarSocket();
  }

  // — Cliente —

  return {
    async entrar(entrada) {
      if (typeof entrada === 'string' || !entrada.correo.trim() || !entrada.contrasena) {
        throw new ErrorYvo('datos', 'Escribe tu correo y tu contraseña.');
      }
      const cuerpo = await pedir(camino('/auth/login'), {
        method: 'POST',
        body: JSON.stringify({ correo: entrada.correo.trim(), contrasena: entrada.contrasena }),
        sinSesion: true,
      });
      const actual = aplicarSesion(desempaquetar<DatosSesion>(cuerpo));
      await guardarSesion();
      reabrirSocket();
      if (oyentes.size > 0) asegurarSocket();
      publicar();
      return { ...actual, usuario: { ...actual.usuario } };
    },

    async registrar(datos) {
      const cuerpo = await pedir(camino('/auth/registro'), {
        method: 'POST',
        body: JSON.stringify({
          tipo: 'persona',
          nombre: datos.nombre.trim(),
          apellido: datos.apellido.trim(),
          correo: datos.correo.trim(),
          telefono: datos.telefono.trim(),
          contrasena: datos.contrasena,
        }),
        sinSesion: true,
        idempotente: true,
      });
      const actual = aplicarSesion(desempaquetar<DatosSesion>(cuerpo));
      await guardarSesion();
      if (oyentes.size > 0) asegurarSocket();
      publicar();
      return { ...actual, usuario: { ...actual.usuario } };
    },

    async restaurar() {
      if (sesion) return { ...sesion, usuario: { ...sesion.usuario } };
      let crudo: string | null = null;
      try {
        crudo = await almacen.leer();
      } catch {
        crudo = null;
      }
      if (!crudo) return null;
      try {
        const guardada = JSON.parse(crudo) as SesionGuardada;
        token = guardada.token;
        esquema = guardada.esquema || 'Bearer';
        tokenActualizacion = guardada.actualizacion;
        sesion = guardada.sesion;
        // Comprueba el token con el servidor; si venció, pedir() lo renueva.
        const usuario = desempaquetar<SesionUsuario>(await pedir(camino('/auth/yo')));
        sesion = aplicarSesion({
          token_acceso: token ?? guardada.token,
          token_actualizacion: tokenActualizacion ?? '',
          tipo_token: esquema,
          usuario,
        });
        await guardarSesion();
        if (oyentes.size > 0) asegurarSocket();
        publicar();
        return { ...sesion, usuario: { ...sesion.usuario } };
      } catch (error) {
        // Solo un rechazo explícito (401) del servidor borra la sesión guardada.
        if (error instanceof ErrorYvo && error.codigo === 'sesion') {
          limpiarSesion();
          return null;
        }
        // Sin red, con timeout o con el servidor caído la sesión guardada se conserva.
        token = null;
        sesion = null;
        throw error;
      }
    },

    async salir() {
      const actualizacion = tokenActualizacion;
      try {
        if (actualizacion) {
          await pedir(camino('/auth/logout'), {
            method: 'POST',
            body: JSON.stringify({ token_actualizacion: actualizacion }),
          });
        }
      } catch {
        // La sesión local se cierra igual si el servidor no responde.
      }
      limpiarSesion();
      publicar();
    },

    sesionActual() {
      return sesion ? { ...sesion, usuario: { ...sesion.usuario } } : null;
    },

    suscribir(oyente) {
      oyentes.add(oyente);
      // El socket avisa al instante; este reloj cubre los huecos si se cae.
      if (!reloj) reloj = setInterval(() => publicar(), 4000);
      asegurarSocket();
      return () => {
        oyentes.delete(oyente);
        if (oyentes.size === 0 && reloj) {
          clearInterval(reloj);
          reloj = null;
        }
        soltarSocketSiSobra();
      };
    },

    async listarEnvios() {
      let propios: Envio[] = [];
      try {
        propios = await leerLista<Envio>(camino('/envios'));
      } catch (error) {
        // Un repartidor puede no tener acceso a la lista general: ve sus ofertas y su envío activo.
        if (!(sesion?.rol === 'repartidor' && error instanceof ErrorYvo && error.codigo === 'prohibido')) throw error;
      }
      if (sesion?.rol !== 'repartidor') return propios;

      const ofertas = await leerLista<Envio | { envio: Envio }>(camino('/repartidor/ofertas'));
      const activo = desempaquetar<Envio | null>(await pedir(camino('/repartidor/envio-activo')));
      const juntos = [...propios, ...ofertas.map((oferta) => ('envio' in oferta ? oferta.envio : oferta))];
      if (activo) juntos.push(activo);
      const vistos = new Set<string>();
      return juntos.filter((envio) => {
        if (vistos.has(envio.id)) return false;
        vistos.add(envio.id);
        return true;
      });
    },

    async obtenerEnvio(id) {
      return leerEnvio(id);
    },

    async seguimiento(id) {
      const envio = await leerEnvio(id);
      const rastro = rastros.get(id) ?? [];
      return { envio, posicion: rastro.at(-1) ?? envio.ubicacion_actual, rastro: [...rastro] };
    },

    async rastreo(tokenRastreo) {
      const cuerpo = await pedir(camino(`/rastreo/${encodeURIComponent(tokenRastreo)}`), { sinSesion: true });
      return desempaquetar<RastreoPublico>(cuerpo);
    },

    async cotizar(pedido) {
      const cuerpo = await pedir(camino('/cotizaciones'), {
        method: 'POST',
        body: JSON.stringify(pedido),
        idempotente: true,
      });
      return desempaquetar<Cotizacion>(cuerpo);
    },

    async crearEnvio(datos) {
      const cuerpo = await pedir(camino('/envios'), {
        method: 'POST',
        body: JSON.stringify(datos),
        idempotente: true,
      });
      return desempaquetar<Envio>(cuerpo);
    },

    async confirmarEnvio(id) {
      const cuerpo = await pedir(camino(`/envios/${encodeURIComponent(id)}/confirmar`), {
        method: 'POST',
        body: JSON.stringify({}),
        idempotente: true,
      });
      const datos = desempaquetar<Envio | { envio: Envio; pin?: string }>(cuerpo);
      if ('envio' in datos) return { envio: datos.envio, pin: datos.pin ?? null } satisfies ResultadoConfirmacion;
      return { envio: datos, pin: null };
    },

    async iniciarSimulador(envioId) {
      await pedir(camino('/demo/simulador/iniciar'), {
        method: 'POST',
        body: JSON.stringify({ envio_id: envioId, auto_aceptar: true, intervalo_ms: 2000, hasta: 'en_camino' }),
      });
    },

    abrirCanal(envioId) {
      const canal = `envio.${envioId}`;
      canales.set(canal, (canales.get(canal) ?? 0) + 1);
      if (socket) socket.suscribir(canal);
      else asegurarSocket();
      return () => {
        const quedan = (canales.get(canal) ?? 1) - 1;
        if (quedan > 0) {
          canales.set(canal, quedan);
          return;
        }
        canales.delete(canal);
        socket?.desuscribir(canal);
        soltarSocketSiSobra();
      };
    },

    escucharRastreo(tokenRastreo, alEvento) {
      const canal = `rastreo.${tokenRastreo}`;
      const publico = crearSocketYvo({
        url: () => urlDeSocket(baseUrl, { token_rastreo: tokenRastreo }),
        canales: () => [canal],
        alEvento,
        alReconectar: () => alEvento({ tipo: 'conexion.recuperada' }),
        crear: opciones.crearSocket,
      });
      publico.abrir();
      return () => publico.cerrar();
    },

    async aceptarTarea(id) {
      // El servidor valida la oferta: un repartidor con una oferta abierta puede no ver el envío por GET.
      const cuerpo = await pedir(camino(`/repartidor/ofertas/${encodeURIComponent(id)}/aceptar`), {
        method: 'POST',
        body: JSON.stringify({}),
      });
      return desempaquetar<Envio>(cuerpo);
    },

    async confirmarRecogida(id, fotoUri, punto) {
      exigirFoto(fotoUri, 'Falta la foto de la recogida.');
      if (!punto) throw new ErrorYvo('datos', 'Falta la ubicación de la foto.');
      const actual = await leerEnvio(id);
      exigirTransicion(actual.estado, 'recogido');
      const cuerpo = await pedir(camino(`/envios/${encodeURIComponent(id)}/recogida`), {
        method: 'POST',
        body: formularioFoto(fotoUri, punto),
      });
      return desempaquetar<Envio>(cuerpo);
    },

    async iniciarRuta(id) {
      const actual = await leerEnvio(id);
      if (actual.estado === 'en_camino') return actual;
      exigirTransicion(actual.estado, 'en_camino');
      const cuerpo = await pedir(camino(`/envios/${encodeURIComponent(id)}/en-camino`), { method: 'POST' });
      return desempaquetar<Envio>(cuerpo);
    },

    async confirmarEntrega(id, pin, fotoUri, punto) {
      exigirFoto(fotoUri, 'Falta la foto de la entrega.');
      if (!pin.trim()) throw new ErrorYvo('pin_incorrecto', 'Ese PIN no es. Pídeselo de nuevo a quien recibe.');
      if (!punto) throw new ErrorYvo('datos', 'Falta la ubicación de la foto.');
      const actual = await leerEnvio(id);
      exigirTransicion(actual.estado, 'entregado');
      const cuerpo = await pedir(camino(`/envios/${encodeURIComponent(id)}/entrega`), {
        method: 'POST',
        body: formularioFoto(fotoUri, punto, { pin: pin.trim() }),
      });
      return desempaquetar<Envio>(cuerpo);
    },

    async enviarPosicion(entrada) {
      // El servidor responde 409 TRANSICION_INVALIDA si el envío no admite ubicación: no hace falta un GET por punto.
      const cuerpo = await pedir(camino(`/envios/${encodeURIComponent(entrada.envioId)}/ubicacion`), {
        method: 'POST',
        body: JSON.stringify({
          lat: entrada.lat,
          lng: entrada.lng,
          rumbo: entrada.rumbo,
          velocidad_kmh: entrada.velocidad_kmh,
          precision_m: entrada.precision_m ?? 8,
          registrado_en: entrada.registrado_en,
        }),
      });
      const datos = desempaquetar<ResultadoUbicacion>(cuerpo);
      if (datos.ubicacion) {
        const previo = rastros.get(entrada.envioId) ?? [];
        rastros.set(entrada.envioId, [...previo, datos.ubicacion]);
      }
      publicar();
      return datos;
    },

    rastro(envioId) {
      return [...(rastros.get(envioId) ?? [])];
    },
  };
}

type SesionUsuario = {
  id: string;
  nombre: string;
  apellido?: string;
  correo: string;
  telefono: string;
  rol: import('./tipos').Rol;
  estado: string;
  negocio_id: string | null;
  sucursal_ids: string[];
  creado_en: string;
};
