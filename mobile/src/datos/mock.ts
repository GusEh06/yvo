import type { ClienteYvo } from './contrato';
import { enviosDeMocks, ID_JOSE, ID_RICARDO, loginAna, pinesDeMocks } from './fixtures';
import {
  exigirFoto,
  exigirPin,
  exigirTransicion,
  exigirUbicacion,
  presentar,
} from './maquina';
import { fraseIntentos, INTENTOS_PIN } from '../lib/pin';
import { cotizarMonto } from './tarifa';
import {
  ErrorYvo,
  type Cotizacion,
  type EntradaUbicacion,
  type Envio,
  type NuevoEnvio,
  type PedidoCotizacion,
  type RastreoPublico,
  type ResultadoUbicacion,
  type Rol,
  type Sesion,
  type Ubicacion,
  type Usuario,
} from './tipos';

/** Las placas de la demo: la de Ricardo es la misma de la web y del backend. */
export const PLACA_RICARDO = 'M246801';
export const PLACA_JOSE = 'M123456';

export const JOSE: Usuario = {
  id: ID_JOSE,
  nombre: 'José',
  apellido: 'Mendoza',
  correo: 'jose.mendoza@yvo.pa',
  telefono: '+50760004444',
  rol: 'repartidor',
  estado: 'activo',
  negocio_id: null,
  sucursal_ids: [],
  creado_en: '2026-12-01T09:00:00-05:00',
};

export const RICARDO: Usuario = {
  id: ID_RICARDO,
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

/** El repartidor de la demo es Ricardo, que lleva YVO-4K7M. José, el simulado, queda libre. */
function sesionesDemo(repartidor: 'ricardo' | 'jose'): Partial<Record<Rol, Sesion>> {
  return {
    persona: sesionDe(MARIA, 'Envíos personales'),
    negocio: sesionDe(ANA, 'Ferretería El Puente'),
    repartidor:
      repartidor === 'jose' ? sesionDe(JOSE, `Moto · ${PLACA_JOSE}`) : sesionDe(RICARDO, `Moto · ${PLACA_RICARDO}`),
  };
}

export function crearMock(opciones?: {
  envios?: Envio[];
  pines?: Record<string, string>;
  /** Con quién entra el rol repartidor. Por defecto Ricardo Vega. */
  repartidor?: 'ricardo' | 'jose';
}): ClienteYvo {
  const sesiones = sesionesDemo(opciones?.repartidor ?? 'ricardo');
  let envios = clonar(opciones?.envios ?? enviosDeMocks);
  const pines = { ...pinesDeMocks, ...opciones?.pines };
  let sesion: Sesion | null = null;
  const rastros = new Map<string, Ubicacion[]>();
  const oyentes = new Set<() => void>();
  let secuencia = 0;
  const cotizaciones = new Map<string, Cotizacion>();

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

    async cotizar(pedido: PedidoCotizacion) {
      if (!sesion || sesion.rol === 'repartidor') {
        throw new ErrorYvo('datos', 'Entra como persona o negocio para cotizar.');
      }
      const valor = Number(pedido.valor_declarado);
      if (pedido.quiere_seguro && !(valor > 0)) {
        throw new ErrorYvo('datos', 'Si pides la protección, el valor declarado tiene que ser mayor que 0.');
      }
      const desglose = cotizarMonto({
        origen: pedido.origen,
        destino: pedido.destino,
        tamano: pedido.tamano,
        valorDeclarado: Number.isFinite(valor) ? valor : 0,
        quiereSeguro: pedido.quiere_seguro,
      });
      if (desglose.fuera) {
        throw new ErrorYvo('datos', 'Esa ruta se pasa de 15 km en línea recta. Por ahora no la cubrimos.');
      }
      const cotizacion: Cotizacion = {
        id: `e5000099-0000-4000-8000-${String(++secuencia).padStart(12, '0')}`,
        monto_total: desglose.montoTotal,
        monto_anillo: desglose.montoAnillo,
        tamano: pedido.tamano,
        quiere_seguro: pedido.quiere_seguro,
        origen: clonar(pedido.origen),
        destino: clonar(pedido.destino),
        dentro_de_cobertura: true,
      };
      cotizaciones.set(cotizacion.id, cotizacion);
      return clonar(cotizacion);
    },

    async crearEnvio(datos: NuevoEnvio) {
      if (!sesion || sesion.rol === 'repartidor') {
        throw new ErrorYvo('datos', 'Entra como persona o negocio para crear un envío.');
      }
      if (!datos.contenido.trim() || !datos.destinatario_nombre.trim() || !datos.destinatario_telefono.trim()) {
        throw new ErrorYvo('datos', 'Revisa el nombre, el celular y qué envías.');
      }
      const cotizacion = datos.cotizacion_id ? cotizaciones.get(datos.cotizacion_id) : undefined;
      if (datos.cotizacion_id && !cotizacion) {
        throw new ErrorYvo('datos', 'Esa cotización no está disponible.');
      }
      const direccion = datos.notas?.trim() ?? '';
      const base = clonar(enviosDeMocks[0]);
      const envio: Envio = {
        ...base,
        id: `f6000099-0000-4000-8000-${String(++secuencia).padStart(12, '0')}`,
        codigo: `YVO-N${String(secuencia).padStart(3, '0')}`,
        token_rastreo: null,
        estado: cotizacion ? 'cotizado' : 'borrador',
        usuario_id: sesion.usuarioId,
        negocio_id: sesion.usuario.negocio_id,
        repartidor: null,
        origen: cotizacion?.origen ?? base.origen,
        destino:
          cotizacion?.destino ??
          (direccion ? { ...base.destino, direccion, barrio: 'Ciudad de Panamá', referencia: null } : base.destino),
        monto_total: cotizacion?.monto_total ?? null,
        tamano: cotizacion?.tamano ?? base.tamano,
        quiere_seguro: cotizacion?.quiere_seguro ?? false,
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
      const yo = sesion?.rol === 'repartidor' ? sesion.usuario : RICARDO;
      actual.repartidor = { id: yo.id, nombre: yo.nombre, vehiculo: 'moto' };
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
      const bloqueo = () => {
        const fallo = new ErrorYvo('pin_incorrecto', 'El PIN quedó bloqueado. Pide a soporte que lo regenere.');
        fallo.bloqueado = true;
        return fallo;
      };
      if (actual.pin_bloqueado) throw bloqueo();
      const esperado = pines[id];
      if (!esperado || pin.trim() !== esperado) {
        actual.pin_intentos += 1;
        if (actual.pin_intentos >= INTENTOS_PIN) actual.pin_bloqueado = true;
        envios = envios.map((item) => (item.id === id ? actual : item));
        publicar();
        if (actual.pin_bloqueado) throw bloqueo();
        const restantes = INTENTOS_PIN - actual.pin_intentos;
        const fallo = new ErrorYvo('pin_incorrecto', `Ese PIN no es. ${fraseIntentos(restantes)}`);
        fallo.intentosRestantes = restantes;
        throw fallo;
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

    async registrar() {
      throw new ErrorYvo('datos', 'En la demo no se crean cuentas. Apaga EXPO_PUBLIC_USE_MOCKS para usar el API.');
    },

    async restaurar() {
      return null;
    },

    async confirmarEnvio(id) {
      if (!sesion || sesion.rol === 'repartidor') {
        throw new ErrorYvo('datos', 'Entra como persona o negocio para confirmar un envío.');
      }
      const actual = clonar(exigir(id));
      exigirTransicion(actual.estado, 'confirmado');
      actual.estado = 'confirmado';
      actual.confirmado_en = new Date().toISOString();
      actual.token_rastreo = actual.token_rastreo ?? `trk_${actual.id.replace(/-/g, '').slice(-22)}`;
      return { envio: guardar(actual), pin: pines[id] ?? '4821' };
    },

    async iniciarSimulador() {
      throw new ErrorYvo('estado_invalido', 'Con datos de ejemplo el recorrido corre en el teléfono, no en el servidor.');
    },

    abrirCanal() {
      return () => undefined;
    },

    escucharRastreo() {
      return () => undefined;
    },

    rastro(envioId) {
      return clonar(rastros.get(envioId) ?? []);
    },
  };
}
