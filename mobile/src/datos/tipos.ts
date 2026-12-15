export type Rol = 'repartidor' | 'persona' | 'negocio';

/** Vocabulario de backend/app/domain/shipment.go (issue #9). */
export type EstadoEnvio =
  | 'creado'
  | 'asignado'
  | 'aceptado'
  | 'recogido'
  | 'en_camino'
  | 'entregado'
  | 'cancelado';

export type Lugar = {
  id: string;
  barrio: string;
  direccion: string;
  referencia: string;
  lat: number;
  lng: number;
};

export type Contacto = {
  id: string;
  nombre: string;
  telefono: string;
  rol: 'persona' | 'negocio' | 'destinatario';
  local?: string;
};

export type Envio = {
  id: string;
  codigo: string;
  pin: string;
  estado: EstadoEnvio;
  descripcion: string;
  tarifa: string;
  ventana: string;
  remitente: Contacto;
  destinatario: Contacto;
  recogida: Lugar;
  entrega: Lugar;
  repartidorId: string;
  fotoRecogida?: string;
  fotoEntrega?: string;
  creadoEn: string;
};

export type Posicion = {
  envioId: string;
  lat: number;
  lng: number;
  rumbo: number;
  velocidad: number;
  ts: number;
};

export type Repartidor = {
  id: string;
  nombre: string;
  telefono: string;
  vehiculo: string;
  placa: string;
};

export type Sesion = {
  rol: Rol;
  usuarioId: string;
  nombre: string;
  detalle: string;
};

export type Seguimiento = {
  envio: Envio;
  posicion: Posicion | null;
  rastro: Posicion[];
  repartidor: Repartidor | null;
};

export type NuevoEnvio = {
  descripcion: string;
  destinatarioNombre: string;
  destinatarioTelefono: string;
  recogida: Lugar;
  entrega: Lugar;
  ventana: string;
};

export type EstadoCarga = 'cargando' | 'listo' | 'error';

export type CodigoError = 'no_encontrado' | 'pin_incorrecto' | 'estado_invalido' | 'datos' | 'red' | 'sesion' | 'servidor';

export class ErrorYvo extends Error {
  codigo: CodigoError;

  constructor(codigo: CodigoError, mensaje: string) {
    super(mensaje);
    this.name = 'ErrorYvo';
    this.codigo = codigo;
  }
}
