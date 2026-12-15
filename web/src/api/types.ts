import type { CambioRepartidor, CrearUsuarioInterno, FiltroUsuarios, PerfilRepartidor } from '@/contrato/admin'
import type {
  CambiarTicket,
  Confirmacion,
  Cotizacion,
  CrearEnvio,
  Envio,
  EventoTimeline,
  FiltroMesa,
  FiltroTickets,
  MarcoWs,
  Negocio,
  PedirAyuda,
  PedirCotizacion,
  RastreoPublico,
  RepartidorMesa,
  ResumenMensual,
  Registro,
  Sesion,
  Ticket,
  Usuario,
} from '@/contrato/tipos'

/** Lo que el cliente necesita para dibujar y elegir lugares. Todo lo demás es el contrato de specs/api.md (contrato/tipos.ts). */

export type MapPoint = {
  lat: number
  lng: number
}

export type Stop = {
  placeId?: string
  label: string
  address: string
  lat: number
  lng: number
}

export type Place = Stop & {
  id: string
  area: string
  aliases?: string[]
}

export type YvoApi = {
  /** Lugares conocidos primero. Con el API real, si no hay coincidencia y se escribe una dirección, la geocodifica. */
  searchPlaces(query: string): Promise<Place[]>
  /** El API no tiene geocodificación inversa: se usa el lugar conocido más cercano o el punto tal cual. */
  resolvePoint(point: MapPoint): Promise<Stop>
  cotizar(pedido: PedirCotizacion): Promise<Cotizacion>
  crearEnvio(pedido: CrearEnvio): Promise<Envio>
  confirmarEnvio(envioId: string): Promise<Confirmacion>
  obtenerEnvio(envioId: string): Promise<Envio>
  lineaDeTiempo(envioId: string): Promise<EventoTimeline[]>
  rastrear(token: string): Promise<RastreoPublico>
  suscribirRastreo(token: string, oyente: (marco: MarcoWs) => void): () => void
  listarMesa(filtro?: FiltroMesa): Promise<Envio[]>
  listarRepartidores(lat: number, lng: number): Promise<RepartidorMesa[]>
  asignarEnvio(envioId: string, repartidorId: string): Promise<Envio>
  pedirAyuda(envioId: string, ayuda: PedirAyuda): Promise<Ticket>
  listarTickets(filtro?: FiltroTickets): Promise<Ticket[]>
  obtenerTicket(ticketId: string): Promise<Ticket>
  escribirEnTicket(ticketId: string, cuerpo: string): Promise<Ticket>
  cambiarTicket(ticketId: string, cambio: CambiarTicket): Promise<Ticket>
  iniciarSesion(correo: string, contrasena: string): Promise<Sesion>
  /** POST /auth/registro: persona o negocio con su primera sucursal. Devuelve la sesión ya iniciada. */
  registrar(datos: Registro): Promise<Sesion>
  /** GET /auth/yo: quién es el dueño del token. */
  obtenerYo(): Promise<Usuario>
  /** POST /auth/logout: revoca el token de actualización. Nunca falla: el cierre local no espera a la red. */
  salir(): Promise<void>
  obtenerNegocio(): Promise<Negocio>
  resumenMes(mes: string): Promise<ResumenMensual>
  listarEnvios(filtro?: FiltroMesa & { q?: string }): Promise<Envio[]>
  /** GET /admin/usuarios. Solo admin. */
  listarUsuarios(filtro?: FiltroUsuarios): Promise<Usuario[]>
  /** POST /admin/usuarios: crea una cuenta de soporte o admin. */
  crearUsuario(pedido: CrearUsuarioInterno): Promise<Usuario>
  /** PATCH /admin/repartidores/{usuario_id}: aprobar a un repartidor pendiente (activo). */
  actualizarRepartidor(usuarioId: string, cambio: CambioRepartidor): Promise<PerfilRepartidor>
}


