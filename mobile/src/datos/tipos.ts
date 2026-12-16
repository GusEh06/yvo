export type Rol = 'persona' | 'negocio' | 'sucursal' | 'repartidor' | 'soporte' | 'admin';

/** Estados de specs/business-rules.md. */
export type EstadoEnvio =
  | 'borrador'
  | 'cotizado'
  | 'confirmado'
  | 'asignado'
  | 'aceptado'
  | 'recogido'
  | 'en_camino'
  | 'entregado'
  | 'cancelado'
  | 'incidencia';

export type FaseMapa =
  | 'reposo'
  | 'buscando'
  | 'va_al_origen'
  | 'recogido'
  | 'en_camino'
  | 'cerca'
  | 'retraso'
  | 'entregado';

export type Direccion = {
  direccion: string;
  referencia: string | null;
  barrio: string;
  lat: number;
  lng: number;
  h3: string | null;
  contacto_nombre: string | null;
  contacto_telefono: string | null;
};

export type Ubicacion = {
  lat: number;
  lng: number;
  rumbo: number;
  velocidad_kmh: number;
  precision_m: number;
  /** #109: igual que rumbo, de 0 a 360. */
  heading?: number | null;
  distancia_restante_m?: number | null;
  eta_segundos?: number | null;
  registrado_en: string;
};

export type Envio = {
  id: string;
  codigo: string;
  token_rastreo: string | null;
  cotizacion_id: string | null;
  tarifa_version: number | null;
  estado: EstadoEnvio;
  fase_mapa: FaseMapa;
  estado_texto: string;
  usuario_id: string;
  negocio_id: string | null;
  sucursal_id: string | null;
  repartidor: { id: string; nombre: string; vehiculo: string } | null;
  origen: Direccion;
  destino: Direccion;
  destinatario_nombre: string;
  destinatario_telefono: string;
  contenido: string;
  notas: string | null;
  tamano: string;
  valor_declarado: string | null;
  quiere_seguro: boolean;
  monto_total: string | null;
  moneda: string;
  pin_bloqueado: boolean;
  pin_intentos: number;
  foto_recogida_url: string | null;
  foto_entrega_url: string | null;
  enlace: string | null;
  ubicacion_actual: Ubicacion | null;
  /** #109: solo en el detalle, las ofertas y el envío activo. */
  ruta?: RutaEnvio | null;
  confirmado_en: string | null;
  creado_en: string;
  actualizado_en: string;
};

export type Usuario = {
  id: string;
  nombre: string;
  apellido: string;
  correo: string;
  telefono: string;
  rol: Rol;
  estado: string;
  negocio_id: string | null;
  sucursal_ids: string[];
  creado_en: string;
};

export type Sesion = {
  rol: Rol;
  usuarioId: string;
  nombre: string;
  detalle: string;
  usuario: Usuario;
};

export type Seguimiento = {
  envio: Envio;
  posicion: Ubicacion | null;
  rastro: Ubicacion[];
};

export type RastreoPublico = {
  codigo: string;
  estado: EstadoEnvio;
  fase_mapa: FaseMapa;
  estado_texto: string;
  origen: { barrio: string; lat: number; lng: number };
  destino: { barrio: string; lat: number; lng: number };
  repartidor: { nombre: string; vehiculo: string } | null;
  ubicacion_actual: Ubicacion | null;
  ruta: { lat: number; lng: number }[];
  distancia_restante_m?: number | null;
  eta_segundos?: number | null;
  linea_de_tiempo: unknown[];
  actualizado_en: string;
};

export type TamanoPaquete = 'sobre' | 'pequeno' | 'mediano' | 'grande';

export type PedidoCotizacion = {
  origen: Direccion;
  destino: Direccion;
  tamano: TamanoPaquete;
  valor_declarado: string;
  quiere_seguro: boolean;
};

export type Cotizacion = {
  id: string;
  monto_total: string;
  monto_anillo: string;
  tamano: TamanoPaquete;
  quiere_seguro: boolean;
  origen: Direccion;
  destino: Direccion;
  dentro_de_cobertura: boolean;
};

export type NuevoEnvio = {
  contenido: string;
  destinatario_nombre: string;
  destinatario_telefono: string;
  notas?: string | null;
  cotizacion_id?: string | null;
};

export type EntradaUbicacion = {
  envioId: string;
  lat: number;
  lng: number;
  rumbo: number;
  velocidad_kmh: number;
  precision_m?: number;
  registrado_en?: string;
};

export type ResultadoUbicacion = {
  guardada: boolean;
  motivo?: 'demasiado_pronto';
  ubicacion: Ubicacion | null;
};

/** Lo que devuelve confirmar un envío: el PIN viaja una sola vez. */
export type ResultadoConfirmacion = {
  envio: Envio;
  pin: string | null;
};

export type EstadoCarga = 'cargando' | 'listo' | 'error';

export type CodigoError =
  | 'no_encontrado'
  | 'pin_incorrecto'
  | 'estado_invalido'
  | 'datos'
  | 'red'
  | 'sesion'
  | 'servidor'
  | 'prohibido'
  | 'limite'
  | 'cotizacion'
  | 'pago';

export class ErrorYvo extends Error {
  codigo: CodigoError;
  bloqueado = false;
  intentosRestantes?: number;
  /** `codigo` del sobre de error del API (por ejemplo `PIN_INVALIDO`), o `SIN_CONEXION`. */
  codigoApi?: string;
  /** Estado HTTP, si el servidor llegó a responder. */
  estado?: number;
  detalles?: unknown;

  constructor(codigo: CodigoError, mensaje: string) {
    super(mensaje);
    this.name = 'ErrorYvo';
    this.codigo = codigo;
  }
}

/** #109: la ruta de calle del envío, de origen a destino. */
export type RutaEnvio = {
  polyline: { lat: number; lng: number }[];
  duracion_s: number | null;
  distancia_m: number | null;
};
