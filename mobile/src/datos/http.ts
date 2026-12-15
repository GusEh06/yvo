import type { ClienteYvo } from './contrato';
import { caminoEnvio, exigirFoto, exigirPin, exigirPosicion, exigirTransicion, PREFIJO_API } from './maquina';
import { ErrorYvo, type Envio, type NuevoEnvio, type Posicion, type Rol, type Seguimiento, type Sesion } from './tipos';

/**
 * Cliente contra EXPO_PUBLIC_API_URL. Los caminos son los de `contrato.ts`
 * (`/api/v1`, el mismo prefijo que GET /api/v1/health). Si specs/api.md
 * cambia nombres, este archivo es el único que hay que ajustar.
 */
export function crearHttp(baseUrl: string): ClienteYvo {
  let sesion: Sesion | null = null;
  const rastros = new Map<string, Posicion[]>();
  const oyentes = new Set<() => void>();
  let reloj: ReturnType<typeof setInterval> | null = null;

  function publicar() {
    oyentes.forEach((oyente) => oyente());
  }

  function recordar(envioId: string, puntos: Posicion[]) {
    if (puntos.length === 0) return;
    rastros.set(envioId, puntos.slice(-600));
  }

  async function pedir<T>(ruta: string, init?: RequestInit): Promise<T> {
    let respuesta: Response;
    try {
      respuesta = await fetch(`${baseUrl}${ruta}`, {
        ...init,
        headers: {
          Accept: 'application/json',
          ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
          ...init?.headers,
        },
      });
    } catch {
      throw new ErrorYvo('red', 'No hay conexión con el servidor de Yvo.');
    }

    if (respuesta.status === 204) return undefined as T;

    let cuerpo: unknown = null;
    try {
      cuerpo = await respuesta.json();
    } catch {
      cuerpo = null;
    }

    if (!respuesta.ok) throw interpretarFallo(respuesta.status, cuerpo);

    return cuerpo as T;
  }

  return {
    async entrar(rol: Rol) {
      sesion = await pedir<Sesion>(`${PREFIJO_API}/sesion`, {
        method: 'POST',
        body: JSON.stringify({ rol }),
      });
      publicar();
      return { ...sesion };
    },

    async salir() {
      sesion = null;
      publicar();
    },

    sesionActual() {
      return sesion ? { ...sesion } : null;
    },

    suscribir(oyente) {
      oyentes.add(oyente);
      if (!reloj) {
        reloj = setInterval(() => publicar(), 4000);
      }
      return () => {
        oyentes.delete(oyente);
        if (oyentes.size === 0 && reloj) {
          clearInterval(reloj);
          reloj = null;
        }
      };
    },

    async listarEnvios() {
      const cuerpo = await pedir<unknown>(`${PREFIJO_API}/envios`);
      return comoLista(cuerpo);
    },

    async obtenerEnvio(id) {
      return pedir<Envio>(caminoEnvio(id));
    },

    async seguimiento(id) {
      const datos = await pedir<Seguimiento>(caminoEnvio(id, '/seguimiento'));
      recordar(id, datos.rastro ?? []);
      return datos;
    },

    async crearEnvio(datos: NuevoEnvio) {
      return pedir<Envio>(`${PREFIJO_API}/envios`, {
        method: 'POST',
        body: JSON.stringify(datos),
      });
    },

    async aceptarTarea(id) {
      const actual = await pedir<Envio>(caminoEnvio(id));
      exigirTransicion(actual.estado, 'aceptado');
      return pedir<Envio>(caminoEnvio(id, '/aceptar'), { method: 'POST' });
    },

    async confirmarRecogida(id, fotoUri) {
      exigirFoto(fotoUri, 'Falta la foto de la recogida.');
      const actual = await pedir<Envio>(caminoEnvio(id));
      exigirTransicion(actual.estado, 'recogido');
      return pedir<Envio>(caminoEnvio(id, '/recogida'), {
        method: 'POST',
        body: JSON.stringify({ foto: fotoUri }),
      });
    },

    async iniciarRuta(id) {
      const actual = await pedir<Envio>(caminoEnvio(id));
      if (actual.estado === 'en_camino') return actual;
      exigirTransicion(actual.estado, 'en_camino');
      return pedir<Envio>(caminoEnvio(id, '/en-camino'), { method: 'POST' });
    },

    async confirmarEntrega(id, pin, fotoUri) {
      exigirFoto(fotoUri, 'Falta la foto de la entrega.');
      const actual = await pedir<Envio>(caminoEnvio(id));
      exigirTransicion(actual.estado, 'entregado');
      if (actual.pin) exigirPin(pin, actual.pin);
      else if (!pin.trim()) {
        throw new ErrorYvo('pin_incorrecto', 'Ese código no coincide. Pídeselo de nuevo.');
      }
      return pedir<Envio>(caminoEnvio(id, '/entrega'), {
        method: 'POST',
        body: JSON.stringify({ pin, foto: fotoUri }),
      });
    },

    async enviarPosicion(entrada) {
      const actual = await pedir<Envio>(caminoEnvio(entrada.envioId));
      exigirPosicion(actual.estado);
      const posicion = await pedir<Posicion>(caminoEnvio(entrada.envioId, '/posiciones'), {
        method: 'POST',
        body: JSON.stringify(entrada),
      });
      const previo = rastros.get(entrada.envioId) ?? [];
      recordar(entrada.envioId, [...previo, posicion]);
      publicar();
      return posicion;
    },

    rastro(envioId) {
      return [...(rastros.get(envioId) ?? [])];
    },
  };
}

export function interpretarFallo(status: number, cuerpo: unknown): ErrorYvo {
  const mensaje = mensajeDe(cuerpo) ?? 'El servidor no pudo completar eso.';
  const codigo = codigoDe(cuerpo);
  if (codigo === 'pin_incorrecto') return new ErrorYvo('pin_incorrecto', mensaje);
  if (codigo === 'estado_invalido') return new ErrorYvo('estado_invalido', mensaje);
  if (status === 404) return new ErrorYvo('no_encontrado', mensaje);
  if (status === 401 || status === 403) return new ErrorYvo('sesion', mensaje);
  if (status === 409 || status === 422) return new ErrorYvo('estado_invalido', mensaje);
  if (status >= 500) return new ErrorYvo('servidor', mensaje);
  return new ErrorYvo('datos', mensaje);
}

function mensajeDe(cuerpo: unknown): string | null {
  if (!cuerpo || typeof cuerpo !== 'object') return null;
  const registro = cuerpo as { message?: unknown; mensaje?: unknown };
  if (typeof registro.mensaje === 'string') return registro.mensaje;
  if (typeof registro.message === 'string') return registro.message;
  return null;
}

function codigoDe(cuerpo: unknown): string | null {
  if (!cuerpo || typeof cuerpo !== 'object') return null;
  const codigo = (cuerpo as { codigo?: unknown }).codigo;
  return typeof codigo === 'string' ? codigo : null;
}

function comoLista(cuerpo: unknown): Envio[] {
  if (Array.isArray(cuerpo)) return cuerpo as Envio[];
  if (cuerpo && typeof cuerpo === 'object' && Array.isArray((cuerpo as { data?: unknown }).data)) {
    return (cuerpo as { data: Envio[] }).data;
  }
  throw new ErrorYvo('datos', 'La respuesta de envíos no tiene el formato esperado.');
}
