import type { ClienteYvo } from './contrato';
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

    if (!respuesta.ok) {
      const mensaje = mensajeDe(cuerpo) ?? 'El servidor no pudo completar eso.';
      if (respuesta.status === 404) throw new ErrorYvo('no_encontrado', mensaje);
      if (respuesta.status === 401) throw new ErrorYvo('datos', mensaje);
      const codigo = codigoDe(cuerpo);
      if (codigo === 'pin_incorrecto' || respuesta.status === 422) {
        throw new ErrorYvo(codigo === 'pin_incorrecto' ? 'pin_incorrecto' : 'estado_invalido', mensaje);
      }
      throw new ErrorYvo('red', mensaje);
    }

    return cuerpo as T;
  }

  return {
    async entrar(rol: Rol) {
      sesion = await pedir<Sesion>('/api/v1/sesion', {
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
      const cuerpo = await pedir<unknown>('/api/v1/envios');
      return comoLista(cuerpo);
    },

    async obtenerEnvio(id) {
      return pedir<Envio>(`/api/v1/envios/${encodeURIComponent(id)}`);
    },

    async seguimiento(id) {
      const datos = await pedir<Seguimiento>(`/api/v1/envios/${encodeURIComponent(id)}/seguimiento`);
      recordar(id, datos.rastro ?? []);
      return datos;
    },

    async crearEnvio(datos: NuevoEnvio) {
      return pedir<Envio>('/api/v1/envios', {
        method: 'POST',
        body: JSON.stringify(datos),
      });
    },

    async aceptarTarea(id) {
      return pedir<Envio>(`/api/v1/envios/${encodeURIComponent(id)}/aceptar`, { method: 'POST' });
    },

    async confirmarRecogida(id, fotoUri) {
      return pedir<Envio>(`/api/v1/envios/${encodeURIComponent(id)}/recogida`, {
        method: 'POST',
        body: JSON.stringify({ foto: fotoUri }),
      });
    },

    async iniciarRuta(id) {
      return pedir<Envio>(`/api/v1/envios/${encodeURIComponent(id)}/en-camino`, { method: 'POST' });
    },

    async confirmarEntrega(id, pin, fotoUri) {
      return pedir<Envio>(`/api/v1/envios/${encodeURIComponent(id)}/entrega`, {
        method: 'POST',
        body: JSON.stringify({ pin, foto: fotoUri }),
      });
    },

    async enviarPosicion(entrada) {
      const posicion = await pedir<Posicion>(`/api/v1/envios/${encodeURIComponent(entrada.envioId)}/posiciones`, {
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
