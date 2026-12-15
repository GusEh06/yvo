import type {
  EntradaUbicacion,
  Envio,
  NuevoEnvio,
  RastreoPublico,
  ResultadoUbicacion,
  Rol,
  Seguimiento,
  Sesion,
  Ubicacion,
} from './tipos';

/**
 * Contrato de specs/api.md. Prefijo `/api/v1`, sin alias en `/v1`.
 * EXPO_PUBLIC_USE_MOCKS=true lee docs/mocks. false llama a EXPO_PUBLIC_API_URL.
 */
export interface ClienteYvo {
  entrar(rol: Rol): Promise<Sesion>;
  salir(): Promise<void>;
  sesionActual(): Sesion | null;
  suscribir(oyente: () => void): () => void;

  listarEnvios(): Promise<Envio[]>;
  obtenerEnvio(id: string): Promise<Envio>;
  seguimiento(id: string): Promise<Seguimiento>;
  rastreo(token: string): Promise<RastreoPublico>;
  crearEnvio(datos: NuevoEnvio): Promise<Envio>;
  aceptarTarea(id: string): Promise<Envio>;
  confirmarRecogida(id: string, fotoUri: string): Promise<Envio>;
  iniciarRuta(id: string): Promise<Envio>;
  confirmarEntrega(id: string, pin: string, fotoUri: string): Promise<Envio>;
  enviarPosicion(entrada: EntradaUbicacion): Promise<ResultadoUbicacion>;
  rastro(envioId: string): Ubicacion[];
}
