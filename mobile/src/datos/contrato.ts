import type { EventoVivo } from './ws';
import type {
  Cotizacion,
  EntradaUbicacion,
  Envio,
  NuevoEnvio,
  PedidoCotizacion,
  RastreoPublico,
  ResultadoUbicacion,
  ResultadoConfirmacion,
  Rol,
  Seguimiento,
  Sesion,
  Ubicacion,
} from './tipos';

/** El mock entra con el rol de la demo. El cliente HTTP entra con correo y contraseña. */
export type EntradaSesion = Rol | { correo: string; contrasena: string };

export type DatosRegistro = {
  nombre: string;
  apellido: string;
  correo: string;
  telefono: string;
  contrasena: string;
};

export type PuntoFoto = { lat: number; lng: number };

/**
 * Contrato de specs/api.md. Prefijo `/api/v1`, sin alias en `/v1`.
 * EXPO_PUBLIC_USE_MOCKS=true lee docs/mocks. false llama a EXPO_PUBLIC_API_URL.
 */
export interface ClienteYvo {
  entrar(entrada: EntradaSesion): Promise<Sesion>;
  /** Crea una cuenta de persona con `POST /api/v1/auth/registro`. Solo con el API real. */
  registrar(datos: DatosRegistro): Promise<Sesion>;
  /** Con el API real, abre la sesión guardada en el aparato. El mock responde null. */
  restaurar(): Promise<Sesion | null>;
  salir(): Promise<void>;
  sesionActual(): Sesion | null;
  suscribir(oyente: () => void): () => void;

  listarEnvios(): Promise<Envio[]>;
  obtenerEnvio(id: string): Promise<Envio>;
  seguimiento(id: string): Promise<Seguimiento>;
  rastreo(token: string): Promise<RastreoPublico>;
  cotizar(pedido: PedidoCotizacion): Promise<Cotizacion>;
  crearEnvio(datos: NuevoEnvio): Promise<Envio>;
  /** Confirma el envío cotizado. El PIN solo llega aquí, una vez. */
  confirmarEnvio(id: string): Promise<ResultadoConfirmacion>;
  /** Con el API real, le pide al servidor que corra el simulador de ruta. */
  iniciarSimulador(envioId: string): Promise<void>;
  /** Escucha el WebSocket del envío. Cada cambio avisa por `suscribir`. Devuelve cómo dejar de escuchar. */
  abrirCanal(envioId: string): () => void;
  /** Socket público del enlace de rastreo, sin sesión. */
  escucharRastreo(token: string, alEvento: (evento: EventoVivo) => void): () => void;
  aceptarTarea(id: string): Promise<Envio>;
  confirmarRecogida(id: string, fotoUri: string, punto?: PuntoFoto): Promise<Envio>;
  iniciarRuta(id: string): Promise<Envio>;
  confirmarEntrega(id: string, pin: string, fotoUri: string, punto?: PuntoFoto): Promise<Envio>;
  enviarPosicion(entrada: EntradaUbicacion): Promise<ResultadoUbicacion>;
  rastro(envioId: string): Ubicacion[];
}
