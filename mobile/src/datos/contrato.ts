import type { Envio, NuevoEnvio, Posicion, Rol, Seguimiento, Sesion } from './tipos';

/**
 * Contrato de la app. `EXPO_PUBLIC_USE_MOCKS=true` usa fixtures;
 * `false` usa el cliente HTTP contra `EXPO_PUBLIC_API_URL`.
 * Los caminos siguen el prefijo del backend (`/api/v1`, como /health).
 * Cuando llegue specs/api.md, solo cambia `http.ts`.
 *
 * REST
 *   POST /api/v1/sesion                         entrar
 *   GET  /api/v1/envios                         listarEnvios
 *   GET  /api/v1/envios/:id                     obtenerEnvio
 *   GET  /api/v1/envios/:id/seguimiento         seguimiento
 *   POST /api/v1/envios                         crearEnvio
 *   POST /api/v1/envios/:id/aceptar             aceptarTarea
 *   POST /api/v1/envios/:id/recogida            confirmarRecogida
 *   POST /api/v1/envios/:id/en-camino           iniciarRuta
 *   POST /api/v1/envios/:id/entrega             confirmarEntrega
 *   POST /api/v1/envios/:id/posiciones          enviarPosicion
 *
 * WebSocket
 *   canal envio:{id}
 *   eventos: posicion, estado
 *   El cliente HTTP alimenta la misma caché que lee `rastro`.
 */
export interface ClienteYvo {
  entrar(rol: Rol): Promise<Sesion>;
  salir(): Promise<void>;
  sesionActual(): Sesion | null;
  suscribir(oyente: () => void): () => void;

  listarEnvios(): Promise<Envio[]>;
  obtenerEnvio(id: string): Promise<Envio>;
  seguimiento(id: string): Promise<Seguimiento>;
  crearEnvio(datos: NuevoEnvio): Promise<Envio>;
  aceptarTarea(id: string): Promise<Envio>;
  confirmarRecogida(id: string, fotoUri: string): Promise<Envio>;
  iniciarRuta(id: string): Promise<Envio>;
  confirmarEntrega(id: string, pin: string, fotoUri: string): Promise<Envio>;
  enviarPosicion(posicion: Omit<Posicion, 'ts'> & { ts?: number }): Promise<Posicion>;
  rastro(envioId: string): Posicion[];
}
