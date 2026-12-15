import type { ClienteYvo } from './contrato';
import { enviosDeMocks, loginAna, pinesDeMocks } from './fixtures';
import {
  exigirFoto,
  exigirPin,
  exigirTransicion,
  exigirUbicacion,
  presentar,
} from './maquina';
import {
  ErrorYvo,
  type EntradaUbicacion,
  type Envio,
  type NuevoEnvio,
  type RastreoPublico,
  type ResultadoUbicacion,
  type Rol,
  type Sesion,
  type Ubicacion,
  type Usuario,
} from './tipos';

const JOSE: Usuario = {
  id: 'a1000004-0000-4000-8000-000000000004',
  nombre: 'José',
  apellido: 'Quintero',
  correo: 'jose@yvo.pa',
  telefono: '+50760004444',
  rol: 'repartidor',
  estado: 'activo',
  negocio_id: null,
  sucursal_ids: [],
  creado_en: '2026-12-01T09:00:00-05:00',
};

const MARIA: Usuario = {
  id: 'a1000001-0000-4000-8000-000000000001',
  nombre: 'María',
  apellido: 'Delgado',
  correo: 'maria@yvo.pa',
  telefono: '+50760001111',
  rol: 'persona',
  estado: 'activo',
  negocio_id: null,
  sucursal_ids: [],
  creado_en: '2026-12-01T09:00:00-05:00',
};

const ANA: Usuario = { ...loginAna, rol: 'negocio' };

function clonar<T>(valor: T): T {
  return JSON.parse(JSON.stringify(valor)) as T;
}

function pausa(ms: number) {
  if (process.env.NODE_ENV === 'test') return Promise.resolve();
  return new Promise<void>((resolver) => {
    setTimeout(resolver, ms);
  });
}

function sesionDe(usuario: Usuario, detalle: string): Sesion {
  return {
    rol: usuario.rol,
    usuarioId: usuario.id,
    nombre: `${usuario.nombre} ${usuario.apellido}`.trim(),
    detalle,
    usuario,
  };
}

const sesiones: Partial<Record<Rol, Sesion>> = {
  persona: sesionDe(MARIA, 'Envíos personales'),
  negocio: sesionDe(ANA, 'Ferretería El Puente'),
  repartidor: sesionDe(JOSE, 'Moto · M123456'),
};

export function crearMock(opciones?: { envios?: Envio[]; pines?: Record<string, string> }): ClienteYvo {
  let envios = clonar(opciones?.envios ?? enviosDeMocks);
  const pines = { ...pinesDeMocks, ...opciones?.pines };
  let sesion: Sesion | null = null;
  const rastros = new Map<string, Ubicacion[]>();
  const oyentes = new Set<() => void>();
  let secuencia = 0;

  function publicar() {
    oyentes.forEach((oyente) => oyente());
  }

  function exigir(id: string) {
    const envio = envios.find((item) => item.id === id);
    if (!envio) throw new ErrorYvo('no_encontrado', 'No encontramos ese envío.');
    return envio;
  }

  function guardar(envio: Envio) {
    const vista = presentar(envio.estado, envio.repartidor?.nombre ?? null, envio.destino.barrio);
    envio.fase_mapa = vista.fase_mapa;
    envio.estado_texto = vista.estado_texto;
    envio.actualizado_en = new Date().toISOString();
    envios = envios.map((item) => (item.id === envio.id ? envio : item));
    publicar();
    return clonar(envio);
  }

  function visibles() {
    if (!sesion) return [];
    if (sesion.rol === 'repartidor') {
      return envios.filter((envio) => envio.repartidor?.id === sesion?.usuarioId || envio.estado === 'asignado');
    }
    if (sesion.rol === 'negocio') {
      return envios.filter((envio) => envio.negocio_id === sesion?.usuario.negocio_id);
    }
    return envios.filter(
      (envio) =>
        envio.usuario_id === sesion?.usuarioId || envio.destinatario_telefono === sesion?.usuario.telefono,
    );
  }

  function publico(envio: Envio): RastreoPublico {
    return {
      codigo: envio.codigo,
      estado: envio.estado,
      fase_mapa: envio.fase_mapa,
      estado_texto: envio.estado_texto,
      origen: { barrio: envio.origen.barrio, lat: envio.origen.lat, lng: envio.origen.lng },
      destino: { barrio: envio.destino.barrio, lat: envio.destino.lat, lng: envio.destino.lng },
      repartidor: envio.repartidor ? { nombre: envio.repartidor.nombre, vehiculo: envio.repartidor.vehiculo } : null,
      ubicacion_actual: envio.ubicacion_actual,
      ruta: [],
      linea_de_tiempo: [],
      actualizado_en: envio.actualizado_en,
    };
  }

  return {
    async entrar(entrada) {
      await pausa(120);
      if (typeof entrada !== 'string') {
        throw new ErrorYvo('datos', 'En la demo eliges un rol.');
      }
      const siguiente = sesiones[entrada];
      if (!siguiente) throw new ErrorYvo('datos', 'Ese rol no entra por esta demo.');
      sesion = clonar(siguiente);
      publicar();
      return clonar(sesion);
    },

    async salir() {
      sesion = null;
      publicar();
    },

    sesionActual() {
      return sesion ? clonar(sesion) : null;
    },

    suscribir(oyente) {
      oyentes.add(oyente);
      return () => oyentes.delete(oyente);
    },

    async listarEnvios() {
      await pausa(200);
      return clonar(visibles()).sort((a, b) => a.creado_en.localeCompare(b.creado_en));
    },

    async obtenerEnvio(id) {
      await pausa(120);
      return clonar(exigir(id));
    },

    async seguimiento(id) {
      const envio = clonar(exigir(id));
      const rastro = rastros.get(id) ?? [];
      return { envio, posicion: rastro.at(-1) ?? envio.ubicacion_actual, rastro: clonar(rastro) };
    },

    async rastreo(token) {
      const envio = envios.find((item) => item.token_rastreo === token);
      if (!envio) throw new ErrorYvo('no_encontrado', 'No encontramos ese envío.');
      return publico(envio);
    },

    async crearEnvio(datos: NuevoEnvio) {
      if (!sesion || sesion.rol === 'repartidor') {
        throw new ErrorYvo('datos', 'Entra como persona o negocio para crear un envío.');
      }
      if (!datos.contenido.trim() || !datos.destinatario_nombre.trim() || !datos.destinatario_telefono.trim()) {
        throw new ErrorYvo('datos', 'Revisa el nombre, el celular y qué envías.');
      }
      const direccion = datos.notas?.trim() ?? '';
      const base = clonar(enviosDeMocks[0]);
      const envio: Envio = {
        ...base,
        id: `f6000099-0000-4000-8000-${String(++secuencia).padStart(12, '0')}`,
        codigo: `YVO-N${String(secuencia).padStart(3, '0')}`,
        token_rastreo: null,
        estado: datos.cotizacion_id ? 'cotizado' : 'borrador',
        usuario_id: sesion.usuarioId,
        negocio_id: sesion.usuario.negocio_id,
        repartidor: null,
        destino: direccion
          ? { ...base.destino, direccion, barrio: 'Ciudad de Panamá', referencia: null }
          : base.destino,
        monto_total: '3.50',
        destinatario_nombre: datos.destinatario_nombre.trim(),
        destinatario_telefono: datos.destinatario_telefono.trim(),
        contenido: datos.contenido.trim(),
        notas: datos.notas ?? null,
        cotizacion_id: datos.cotizacion_id ?? null,
        foto_recogida_url: null,
        foto_entrega_url: null,
        ubicacion_actual: null,
        enlace: null,
        pin_bloqueado: false,
        pin_intentos: 0,
        creado_en: new Date().toISOString(),
      };
      pines[envio.id] = '4821';
      envios = [envio, ...envios];
      return guardar(envio);
    },

    async aceptarTarea(id) {
      const actual = clonar(exigir(id));
      exigirTransicion(actual.estado, 'aceptado');
      actual.estado = 'aceptado';
      actual.repartidor = { id: JOSE.id, nombre: JOSE.nombre, vehiculo: 'moto' };
      return guardar(actual);
    },

    async confirmarRecogida(id, fotoUri) {
      exigirFoto(fotoUri, 'Falta la foto de la recogida.');
      const actual = clonar(exigir(id));
      exigirTransicion(actual.estado, 'recogido');
      actual.estado = 'recogido';
      actual.foto_recogida_url = fotoUri;
      return guardar(actual);
    },

    async iniciarRuta(id) {
      const actual = clonar(exigir(id));
      if (actual.estado === 'en_camino') return actual;
      exigirTransicion(actual.estado, 'en_camino');
      actual.estado = 'en_camino';
      return guardar(actual);
    },

    async confirmarEntrega(id, pin, fotoUri) {
      exigirFoto(fotoUri, 'Falta la foto de la entrega.');
      const actual = clonar(exigir(id));
      exigirTransicion(actual.estado, 'entregado');
      if (actual.pin_bloqueado) {
        throw new ErrorYvo('pin_incorrecto', 'El PIN quedó bloqueado. Pide a soporte que lo regenere.');
      }
      const esperado = pines[id];
      if (!esperado || pin.trim() !== esperado) {
        actual.pin_intentos += 1;
        if (actual.pin_intentos >= 5) actual.pin_bloqueado = true;
        envios = envios.map((item) => (item.id === id ? actual : item));
        publicar();
        throw new ErrorYvo('pin_incorrecto', 'Ese PIN no es. Pídeselo de nuevo a quien recibe.');
      }
      exigirPin(pin, esperado);
      actual.estado = 'entregado';
      actual.foto_entrega_url = fotoUri;
      return guardar(actual);
    },

    async enviarPosicion(entrada: EntradaUbicacion): Promise<ResultadoUbicacion> {
      const actual = clonar(exigir(entrada.envioId));
      exigirUbicacion(actual.estado);
      const ahora = entrada.registrado_en ? Date.parse(entrada.registrado_en) : Date.now();
      const previa = actual.ubicacion_actual ? Date.parse(actual.ubicacion_actual.registrado_en) : 0;
      if (previa && ahora - previa < 4000) {
        return { guardada: false, motivo: 'demasiado_pronto', ubicacion: actual.ubicacion_actual };
      }
      const ubicacion: Ubicacion = {
        lat: entrada.lat,
        lng: entrada.lng,
        rumbo: entrada.rumbo,
        velocidad_kmh: entrada.velocidad_kmh,
        precision_m: entrada.precision_m ?? 8,
        registrado_en: entrada.registrado_en ?? new Date(ahora).toISOString(),
      };
      actual.ubicacion_actual = ubicacion;
      if (actual.estado === 'recogido') {
        exigirTransicion(actual.estado, 'en_camino');
        actual.estado = 'en_camino';
      }
      const rastro = rastros.get(entrada.envioId) ?? [];
      rastros.set(entrada.envioId, [...rastro, ubicacion]);
      guardar(actual);
      return { guardada: true, ubicacion };
    },

    rastro(envioId) {
      return clonar(rastros.get(envioId) ?? []);
    },
  };
}
