import type { ClienteYvo } from './contrato';
import { enviosIniciales, repartidores, usuarios } from './fixtures';
import { ErrorYvo, type Envio, type NuevoEnvio, type Posicion, type Rol, type Sesion } from './tipos';

const PAUSA_LECTURA = 280;
const PAUSA_ESCRITURA = 160;
const TOPE_RASTRO = 600;

function clonar<T>(valor: T): T {
  return JSON.parse(JSON.stringify(valor)) as T;
}

function pausa(ms: number) {
  return new Promise<void>((resolver) => {
    setTimeout(resolver, ms);
  });
}

function pinNuevo() {
  return String(1000 + Math.floor(Math.random() * 9000));
}

export function crearMock(): ClienteYvo {
  let envios = clonar(enviosIniciales);
  let sesion: Sesion | null = null;
  const rastros = new Map<string, Posicion[]>();
  const oyentes = new Set<() => void>();
  let consecutivo = 1060;

  function publicar() {
    oyentes.forEach((oyente) => oyente());
  }

  function exigir(id: string) {
    const envio = envios.find((item) => item.id === id);
    if (!envio) {
      throw new ErrorYvo('no_encontrado', 'No encontramos ese envío.');
    }
    return envio;
  }

  function reemplazar(id: string, cambio: (envio: Envio) => void) {
    const actual = exigir(id);
    const copia = clonar(actual);
    cambio(copia);
    envios = envios.map((item) => (item.id === id ? copia : item));
    publicar();
    return clonar(copia);
  }

  function visibles(): Envio[] {
    if (!sesion) return [];
    if (sesion.rol === 'repartidor') {
      return envios.filter((envio) => envio.repartidorId === sesion?.usuarioId);
    }
    return envios.filter((envio) => envio.remitente.id === sesion?.usuarioId);
  }

  return {
    async entrar(rol: Rol) {
      await pausa(PAUSA_ESCRITURA);
      sesion = { ...usuarios[rol] };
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
      return () => {
        oyentes.delete(oyente);
      };
    },

    async listarEnvios() {
      await pausa(PAUSA_LECTURA);
      return clonar(visibles()).sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
    },

    async obtenerEnvio(id) {
      await pausa(PAUSA_LECTURA);
      return clonar(exigir(id));
    },

    async seguimiento(id) {
      await pausa(PAUSA_LECTURA);
      const envio = clonar(exigir(id));
      const rastro = rastros.get(id) ?? [];
      const repartidor = repartidores.find((item) => item.id === envio.repartidorId) ?? null;
      return {
        envio,
        posicion: rastro.at(-1) ?? null,
        rastro: clonar(rastro),
        repartidor: repartidor ? { ...repartidor } : null,
      };
    },

    async crearEnvio(datos: NuevoEnvio) {
      await pausa(PAUSA_ESCRITURA);
      if (!sesion || sesion.rol === 'repartidor') {
        throw new ErrorYvo('datos', 'Entra como persona o negocio para crear un envío.');
      }
      const descripcion = datos.descripcion.trim();
      const nombre = datos.destinatarioNombre.trim();
      const telefono = datos.destinatarioTelefono.replace(/\D/g, '');
      if (descripcion.length < 3 || nombre.length < 2 || telefono.length < 8) {
        throw new ErrorYvo('datos', 'Revisa la descripción, el nombre y el celular.');
      }
      if (datos.recogida.id === datos.entrega.id) {
        throw new ErrorYvo('datos', 'La recogida y la entrega tienen que ser lugares distintos.');
      }

      const envio: Envio = {
        id: `env_${Date.now().toString(36)}`,
        codigo: `YVO-${consecutivo++}`,
        pin: pinNuevo(),
        estado: 'asignado',
        descripcion,
        tarifa: 'B/. 3.50',
        ventana: datos.ventana.trim() || 'Hoy, en cuanto salga',
        remitente: {
          id: sesion.usuarioId,
          nombre: sesion.rol === 'negocio' ? 'Chela Mendoza' : sesion.nombre,
          telefono: sesion.rol === 'negocio' ? '50761204488' : '50766712044',
          rol: sesion.rol,
          local: sesion.rol === 'negocio' ? sesion.nombre : undefined,
        },
        destinatario: {
          id: `des_${Date.now().toString(36)}`,
          nombre,
          telefono: telefono.startsWith('507') ? telefono : `507${telefono}`,
          rol: 'destinatario',
        },
        recogida: clonar(datos.recogida),
        entrega: clonar(datos.entrega),
        repartidorId: 'rep_luis',
        creadoEn: new Date().toISOString(),
      };
      envios = [envio, ...envios];
      publicar();
      return clonar(envio);
    },

    async aceptarTarea(id) {
      await pausa(PAUSA_ESCRITURA);
      const actual = exigir(id);
      if (actual.estado !== 'asignado' && actual.estado !== 'creado') {
        throw new ErrorYvo('estado_invalido', 'Esta entrega ya no está para aceptar.');
      }
      return reemplazar(id, (envio) => {
        envio.estado = 'aceptado';
      });
    },

    async confirmarRecogida(id, fotoUri) {
      await pausa(PAUSA_ESCRITURA);
      if (!fotoUri) {
        throw new ErrorYvo('datos', 'Falta la foto de la recogida.');
      }
      const actual = exigir(id);
      if (actual.estado !== 'aceptado') {
        throw new ErrorYvo('estado_invalido', 'Primero acepta la entrega.');
      }
      return reemplazar(id, (envio) => {
        envio.estado = 'recogido';
        envio.fotoRecogida = fotoUri;
      });
    },

    async iniciarRuta(id) {
      await pausa(120);
      const actual = exigir(id);
      if (actual.estado === 'en_camino') {
        return clonar(actual);
      }
      if (actual.estado !== 'recogido' && actual.estado !== 'aceptado') {
        throw new ErrorYvo('estado_invalido', 'Esta entrega todavía no puede salir.');
      }
      return reemplazar(id, (envio) => {
        envio.estado = 'en_camino';
      });
    },

    async confirmarEntrega(id, pin, fotoUri) {
      await pausa(PAUSA_ESCRITURA);
      if (!fotoUri) {
        throw new ErrorYvo('datos', 'Falta la foto de la entrega.');
      }
      const actual = exigir(id);
      if (actual.estado !== 'en_camino') {
        throw new ErrorYvo('estado_invalido', 'El envío todavía no va en camino.');
      }
      if (pin.trim() !== actual.pin) {
        throw new ErrorYvo('pin_incorrecto', 'Ese código no coincide. Pídeselo de nuevo.');
      }
      return reemplazar(id, (envio) => {
        envio.estado = 'entregado';
        envio.fotoEntrega = fotoUri;
      });
    },

    async enviarPosicion(entrada) {
      const actual = exigir(entrada.envioId);
      if (actual.estado !== 'en_camino' && actual.estado !== 'recogido' && actual.estado !== 'aceptado') {
        throw new ErrorYvo('estado_invalido', 'Este envío no está compartiendo ubicación.');
      }
      if (actual.estado !== 'en_camino') {
        reemplazar(actual.id, (envio) => {
          envio.estado = 'en_camino';
        });
      }
      const posicion: Posicion = {
        envioId: entrada.envioId,
        lat: entrada.lat,
        lng: entrada.lng,
        rumbo: entrada.rumbo,
        velocidad: entrada.velocidad,
        ts: entrada.ts ?? Date.now(),
      };
      const previo = rastros.get(entrada.envioId) ?? [];
      const siguiente = [...previo, posicion].slice(-TOPE_RASTRO);
      rastros.set(entrada.envioId, siguiente);
      publicar();
      return { ...posicion };
    },

    rastro(envioId) {
      return clonar(rastros.get(envioId) ?? []);
    },
  };
}
