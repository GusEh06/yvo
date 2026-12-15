import type { ClienteYvo, PuntoFoto } from './contrato';
import { fraseIntentos, singularizarIntentos } from '../lib/pin';
import { camino, exigirFoto, exigirTransicion, exigirUbicacion } from './maquina';
import {
  ErrorYvo,
  type CodigoError,
  type Cotizacion,
  type Envio,
  type RastreoPublico,
  type ResultadoUbicacion,
  type Sesion,
  type Ubicacion,
} from './tipos';

type CuerpoError = {
  error?: { codigo?: string; mensaje?: string; detalles?: { intentos_restantes?: number } };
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
};

export function interpretarFallo(status: number, cuerpo: unknown): ErrorYvo {
  const error = (cuerpo as CuerpoError | null)?.error;
  const mensaje = singularizarIntentos(error?.mensaje ?? 'El servidor no pudo completar eso.');
  let codigo: CodigoError = 'datos';
  if (error?.codigo && CODIGOS[error.codigo]) codigo = CODIGOS[error.codigo];
  else if (status === 404) codigo = 'no_encontrado';
  else if (status === 401 || status === 403) codigo = 'sesion';
  else if (status === 409) codigo = 'estado_invalido';
  else if (status >= 500) codigo = 'servidor';
  const fallo = new ErrorYvo(codigo, mensaje);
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

/**
 * Cliente contra EXPO_PUBLIC_API_URL. Todas las rutas usan /api/v1.
 * Antes de cada POST del repartidor se valida la misma máquina que el mock.
 */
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

export function crearHttp(baseUrl: string): ClienteYvo {
  let token: string | null = null;
  let esquema = 'Bearer';
  let tokenActualizacion: string | null = null;
  let sesion: ReturnType<ClienteYvo['sesionActual']> = null;
  const rastros = new Map<string, Ubicacion[]>();
  const oyentes = new Set<() => void>();
  let reloj: ReturnType<typeof setInterval> | null = null;

  function publicar() {
    oyentes.forEach((oyente) => oyente());
  }

  async function pedir(ruta: string, init?: RequestInit): Promise<unknown> {
    let respuesta: Response;
    try {
      respuesta = await fetch(`${baseUrl}${ruta}`, {
        ...init,
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: `${esquema} ${token}` } : {}),
          ...(init?.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
          ...init?.headers,
        },
      });
    } catch {
      throw new ErrorYvo('red', 'No hay conexión con el servidor de Yvo.');
    }
    if (respuesta.status === 204) return null;
    let cuerpo: unknown = null;
    try {
      cuerpo = await respuesta.json();
    } catch {
      cuerpo = null;
    }
    if (!respuesta.ok) throw interpretarFallo(respuesta.status, cuerpo);
    return cuerpo;
  }

  async function leerEnvio(id: string) {
    return desempaquetar<Envio>(await pedir(camino(`/envios/${encodeURIComponent(id)}`)));
  }

  return {
    async entrar(entrada) {
      if (typeof entrada === 'string' || !entrada.correo.trim() || !entrada.contrasena) {
        throw new ErrorYvo('datos', 'Escribe tu correo y tu contraseña.');
      }
      const cuerpo = await pedir(camino('/auth/login'), {
        method: 'POST',
        body: JSON.stringify({ correo: entrada.correo.trim(), contrasena: entrada.contrasena }),
      });
      const datos = desempaquetar<{
        token_acceso: string;
        token_actualizacion: string;
        tipo_token?: string;
        usuario: SesionUsuario;
      }>(cuerpo);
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
      publicar();
      return { ...actual, usuario: { ...usuario } };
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
      token = null;
      esquema = 'Bearer';
      tokenActualizacion = null;
      sesion = null;
      if (reloj) clearInterval(reloj);
      reloj = null;
      publicar();
    },

    sesionActual() {
      return sesion ? { ...sesion, usuario: { ...sesion.usuario } } : null;
    },

    suscribir(oyente) {
      oyentes.add(oyente);
      if (!reloj) reloj = setInterval(() => publicar(), 4000);
      return () => {
        oyentes.delete(oyente);
        if (oyentes.size === 0 && reloj) {
          clearInterval(reloj);
          reloj = null;
        }
      };
    },

    async listarEnvios() {
      const cuerpo = await pedir(camino('/envios'));
      const datos = desempaquetar<Envio[]>(cuerpo);
      return Array.isArray(datos) ? datos : [];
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
      const cuerpo = await pedir(camino(`/rastreo/${encodeURIComponent(tokenRastreo)}`));
      return desempaquetar<RastreoPublico>(cuerpo);
    },

    async cotizar(pedido) {
      const cuerpo = await pedir(camino('/cotizaciones'), { method: 'POST', body: JSON.stringify(pedido) });
      return desempaquetar<Cotizacion>(cuerpo);
    },

    async crearEnvio(datos) {
      const cuerpo = await pedir(camino('/envios'), { method: 'POST', body: JSON.stringify(datos) });
      return desempaquetar<Envio>(cuerpo);
    },

    async aceptarTarea(id) {
      const actual = await leerEnvio(id);
      exigirTransicion(actual.estado, 'aceptado');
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
      const actual = await leerEnvio(entrada.envioId);
      exigirUbicacion(actual.estado);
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
