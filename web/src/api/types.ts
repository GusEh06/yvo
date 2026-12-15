import type { CambiarTicket, FiltroTickets, PedirAyuda, Ticket as TicketContrato } from '@/contrato/tipos'
import type { Confirmacion, Cotizacion, CrearEnvio, Envio, FiltroMesa, MarcoWs, Negocio, PedirCotizacion, RastreoPublico, RepartidorMesa, ResumenMensual, Sesion } from '@/contrato/tipos'

/**
 * Formas provisionales del cliente.
 * Cuando exista specs/api.md, este archivo es el que hay que reconciliar.
 * Supuestos: dinero en número con currency "PAB", coordenadas WGS84,
 * estados en español y código público YVO- más cuatro dígitos.
 */

export type MapPoint = {
  lat: number
  lng: number
}

export type PackageSize = 'sobre' | 'pequeno' | 'mediano' | 'grande'

export type ShipmentStatus =
  | 'solicitado'
  | 'asignado'
  | 'recogido'
  | 'en_camino'
  | 'entregado'
  | 'cancelado'

export type Stop = {
  placeId?: string
  label: string
  address: string
  lat: number
  lng: number
}

export type Party = {
  name: string
  phone: string
}

export type Rate = {
  size: PackageSize
  name: string
  detail: string
  amount: number
  currency: 'PAB'
}

export type Quote = {
  id: string
  size: PackageSize
  amount: number
  currency: 'PAB'
  zone: 'ciudad-de-panama'
  summary: string
}

export type Customer = {
  id: string
  name: string
  kind: 'persona' | 'negocio'
}

export type Courier = {
  id: string
  name: string
  phone: string
  vehicle: string
  zone: string
  available: boolean
}

export type AssignedCourier = {
  id: string
  name: string
  phone: string
  vehicle: string
  lat: number
  lng: number
}

export type ShipmentEvent = {
  id: string
  status: ShipmentStatus
  at: string
  text: string
}

export type Playback = {
  assignedAt: number
  pickupAt: number
  movingAt: number
  durationMs: number
  settled: boolean
}

export type Shipment = {
  id: string
  code: string
  status: ShipmentStatus
  origin: Stop
  destination: Stop
  size: PackageSize
  quote: Quote
  sender: Party
  recipient: Party
  note: string
  customer: Customer
  courier: AssignedCourier | null
  events: ShipmentEvent[]
  route: MapPoint[]
  progress: number
  playback: Playback | null
  createdAt: string
}

export type TicketStatus = 'abierto' | 'respondido'

export type Ticket = {
  id: string
  subject: string
  message: string
  status: TicketStatus
  createdAt: string
  reply: string | null
}

export type BusinessSummary = {
  customer: Customer
  monthLabel: string
  shipmentCount: number
  spent: number
  currency: 'PAB'
  shipments: Shipment[]
}

export type TrackingEvent =
  | { type: 'snapshot'; shipment: Shipment }
  | { type: 'status'; shipment: Shipment }
  | { type: 'location'; lat: number; lng: number; progress: number }
  | { type: 'error'; message: string }

export type CreateShipmentInput = {
  origin: Stop
  destination: Stop
  size: PackageSize
  sender: Party
  recipient: Party
  note?: string
}

export type QuoteInput = {
  origin: Stop
  destination: Stop
  size: PackageSize
}

export type ShipmentFilter = {
  customerId?: string
}

export type Place = Stop & {
  id: string
  area: string
  aliases?: string[]
}

export type YvoApi = {
  getRates(): Promise<Rate[]>
  searchPlaces(query: string): Promise<Place[]>
  resolvePoint(point: MapPoint): Promise<Stop>
  createQuote(input: QuoteInput): Promise<Quote>
  createShipment(input: CreateShipmentInput): Promise<Shipment>
  listShipments(filter?: ShipmentFilter): Promise<Shipment[]>
  watchShipments(
    filter: ShipmentFilter | undefined,
    listener: (items: Shipment[]) => void,
  ): () => void
  getShipmentByCode(code: string): Promise<Shipment>
  listCouriers(): Promise<Courier[]>
  watchCouriers(listener: (items: Courier[]) => void): () => void
  assignCourier(shipmentId: string, courierId: string): Promise<Shipment>
  getBusinessSummary(): Promise<BusinessSummary>
  listTickets(): Promise<Ticket[]>
  watchTickets(listener: (items: Ticket[]) => void): () => void
  createTicket(input: { subject: string; message: string }): Promise<Ticket>
  subscribeTracking(code: string, listener: (event: TrackingEvent) => void): () => void
  cotizar(pedido: PedirCotizacion): Promise<Cotizacion>
  crearEnvio(pedido: CrearEnvio): Promise<Envio>
  confirmarEnvio(envioId: string): Promise<Confirmacion>
  obtenerEnvio(envioId: string): Promise<Envio>
  rastrear(token: string): Promise<RastreoPublico>
  suscribirRastreo(token: string, oyente: (marco: MarcoWs) => void): () => void
  listarMesa(filtro?: FiltroMesa): Promise<Envio[]>
  listarRepartidores(lat: number, lng: number): Promise<RepartidorMesa[]>
  asignarEnvio(envioId: string, repartidorId: string): Promise<Envio>
  pedirAyuda(envioId: string, ayuda: PedirAyuda): Promise<TicketContrato>
  listarTickets(filtro?: FiltroTickets): Promise<TicketContrato[]>
  obtenerTicket(ticketId: string): Promise<TicketContrato>
  escribirEnTicket(ticketId: string, cuerpo: string): Promise<TicketContrato>
  cambiarTicket(ticketId: string, cambio: CambiarTicket): Promise<TicketContrato>
  iniciarSesion(correo: string, contrasena: string): Promise<Sesion>
  obtenerNegocio(): Promise<Negocio>
  resumenMes(mes: string): Promise<ResumenMensual>
  listarEnvios(filtro?: FiltroMesa & { q?: string }): Promise<Envio[]>
}
