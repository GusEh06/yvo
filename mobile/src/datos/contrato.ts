import type { Envio, NuevoEnvio, Posicion, Rol, Seguimiento, Sesion } from './tipos';

/**
 * Contrato de la app. Cuando llegue specs/api.md, un cliente HTTP
 * implementa esta misma interfaz. Equivalencia prevista:
 *
 * REST
 *   POST /v1/sesion                         entrar
 *   GET  /v1/envios                         listarEnvios
 *   GET  /v1/envios/:id                     obtenerEnvio
 *   GET  /v1/envios/:id/seguimiento         seguimiento
 *   POST /v1/envios                         crearEnvio
 *   POST /v1/envios/:id/aceptar             aceptarTarea
 *   POST /v1/envios/:id/recogida            confirmarRecogida
 *   POST /v1/envios/:id/en-camino           iniciarRuta
 *   POST /v1/envios/:id/entrega             confirmarEntrega
 *   POST /v1/envios/:id/posiciones          enviarPosicion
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
