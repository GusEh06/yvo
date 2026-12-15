import { ApiError } from '@/api/errors'
import { buildSeed, cafeUnido } from '@/api/mock/seed'
import type {
  Courier,
  CreateShipmentInput,
  MapPoint,
  QuoteInput,
  Shipment,
  ShipmentFilter,
  ShipmentStatus,
  Ticket,
} from '@/api/types'
import { buildRoute, haversineMeters, pointAlong, withinCity } from '@/domain/geo'
import { nearestPlace, searchPlaceList, stopFromPlace } from '@/domain/places'
import { rateFor } from '@/domain/rates'
import { digitsOnly, formatMoney, formatMonth, isPanamaMobile, nextTrackingCode, normalizeCode } from '@/lib/format'

const STORAGE_KEY = 'yvo.mock.v1'

type Database = {
  shipments: Shipment[]
  couriers: Courier[]
  tickets: Ticket[]
}

let database: Database | null = null
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | null = null

function clone<T>(value: T): T {
  return structuredClone(value)
}

function load(): Database {
  try {
    if (typeof localStorage === 'undefined') return buildSeed()
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { version?: number; data?: Database }
      if (parsed.version === 1 && parsed.data?.shipments && parsed.data.couriers && parsed.data.tickets) {
        return parsed.data
      }
    }
  } catch {
    /* volvemos a la semilla */
  }
  return buildSeed()
}

function getDb() {
  if (!database) {
    database = load()
    persist()
  }
  return database
}

function persist() {
  if (!database || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, data: database }))
  } catch {
    /* cuota llena o modo privado: seguimos solo en memoria */
  }
}

function commit() {
  persist()
  listeners.forEach((listener) => listener())
}

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`
}

function statusText(status: ShipmentStatus, shipment: Shipment) {
  const who = shipment.courier?.name
  const destination = shipment.destination.label
  switch (status) {
    case 'solicitado':
      return 'Recibimos el envío. Está esperando repartidor.'
    case 'asignado':
      return `${who ?? 'Un repartidor'} lo tomó.`
    case 'recogido':
      return `${who ?? 'El repartidor'} ya tiene el paquete.`
    case 'en_camino':
      return `${who ?? 'El repartidor'} va hacia ${destination}.`
    case 'entregado':
      return `Ya llegó a ${destination}.`
    case 'cancelado':
      return 'Se canceló el envío.'
  }
}

function pushEvent(shipment: Shipment, status: ShipmentStatus, at: number) {
  shipment.events.push({
    id: uid('evt'),
    status,
    at: new Date(at).toISOString(),
    text: statusText(status, shipment),
  })
}

function project(shipment: Shipment, now: number) {
  const playback = shipment.playback
  if (!playback || playback.settled) {
    return {
      status: shipment.status,
      progress: shipment.progress,
      point: shipment.courier
        ? { lat: shipment.courier.lat, lng: shipment.courier.lng }
        : shipment.origin,
    }
  }
  if (now < playback.pickupAt) {
    return { status: 'asignado' as const, progress: 0, point: shipment.origin }
  }
  if (now < playback.movingAt) {
    return { status: 'recogido' as const, progress: 0, point: shipment.origin }
  }
  const progress = Math.min(1, (now - playback.movingAt) / playback.durationMs)
  return {
    status: progress >= 1 ? ('entregado' as const) : ('en_camino' as const),
    progress,
    point: pointAlong(shipment.route, progress),
  }
}

const playbackOrder: ShipmentStatus[] = ['asignado', 'recogido', 'en_camino', 'entregado']

function statusesAfter(from: ShipmentStatus, to: ShipmentStatus) {
  const start = playbackOrder.indexOf(from)
  const end = playbackOrder.indexOf(to)
  if (start === -1 || end === -1 || end <= start) return [to]
  return playbackOrder.slice(start + 1, end + 1)
}

function instantFor(shipment: Shipment, status: ShipmentStatus, now: number) {
  const playback = shipment.playback
  if (!playback) return now
  if (status === 'asignado') return playback.assignedAt
  if (status === 'recogido') return playback.pickupAt
  if (status === 'en_camino') return playback.movingAt
  if (status === 'entregado') return playback.movingAt + playback.durationMs
  return now
}

function projectAll(now: number, notify: boolean) {
  const db = getDb()
  let changed = false
  let active = false

  for (const shipment of db.shipments) {
    if (!shipment.playback || shipment.playback.settled) continue
    active = true
    const next = project(shipment, now)
    if (next.status !== shipment.status) {
      for (const status of statusesAfter(shipment.status, next.status)) {
        shipment.status = status
        pushEvent(shipment, status, instantFor(shipment, status, now))
      }
      changed = true
    }
    if (Math.abs(next.progress - shipment.progress) > 0.0005) {
      shipment.progress = next.progress
      changed = true
    }
    if (shipment.courier) {
      const moved =
        Math.abs(shipment.courier.lat - next.point.lat) > 0.000001 ||
        Math.abs(shipment.courier.lng - next.point.lng) > 0.000001
      if (moved) {
        shipment.courier = { ...shipment.courier, lat: next.point.lat, lng: next.point.lng }
        changed = true
      }
    }
    if (next.status === 'entregado') {
      shipment.playback.settled = true
      shipment.progress = 1
      const courier = db.couriers.find((item) => item.id === shipment.courier?.id)
      if (courier) courier.available = true
      changed = true
    }
  }

  if (changed && notify) commit()
  else if (changed) persist()
  if (!active && timer) {
    clearInterval(timer)
    timer = null
  }
}

export function advancePlayback(now = Date.now()) {
  projectAll(now, true)
}

/** Solo para pruebas: olvida la base en memoria y detiene el reloj. */
export function resetMockForTests() {
  if (timer) clearInterval(timer)
  timer = null
  database = null
  listeners.clear()
}

export function ensureMockClock() {
  if (timer) return
  const db = getDb()
  const active = db.shipments.some((shipment) => shipment.playback && !shipment.playback.settled)
  if (!active) return
  timer = setInterval(() => advancePlayback(), 1200)
}

export function bootMock() {
  projectAll(Date.now(), false)
  ensureMockClock()
}

function assertTrip(input: QuoteInput) {
  if (!withinCity(input.origin) || !withinCity(input.destination)) {
    throw new ApiError('La tarifa fija cubre solo Ciudad de Panamá.')
  }
  if (haversineMeters(input.origin, input.destination) < 80) {
    throw new ApiError('El destino tiene que ser otro lugar.')
  }
}

function party(name: string, phone: string, who: string) {
  const cleanName = name.trim()
  const cleanPhone = digitsOnly(phone)
  if (cleanName.length < 2) throw new ApiError(`Escribe el nombre de ${who}.`)
  if (!isPanamaMobile(cleanPhone)) {
    throw new ApiError(`El celular de ${who} tiene que ser de Panamá: 8 dígitos y empieza con 6.`)
  }
  return { name: cleanName, phone: cleanPhone }
}

function makeQuote(input: QuoteInput) {
  assertTrip(input)
  const rate = rateFor(input.size)
  return {
    id: uid('qte'),
    size: input.size,
    amount: rate.amount,
    currency: 'PAB' as const,
    zone: 'ciudad-de-panama' as const,
    summary: `Tarifa fija de ${formatMoney(rate.amount)} por un paquete ${rate.name.toLowerCase()} dentro de la ciudad.`,
  }
}

function filterShipments(filter?: ShipmentFilter) {
  return getDb()
    .shipments.filter((shipment) => {
      if (filter?.customerId && shipment.customer.id !== filter.customerId) return false
      return true
    })
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

function findByCode(code: string) {
  const normalized = normalizeCode(code)
  if (!normalized) return null
  return getDb().shipments.find((shipment) => shipment.code === normalized) ?? null
}

export function readRates() {
  return clone([rateFor('sobre'), rateFor('pequeno'), rateFor('mediano'), rateFor('grande')])
}

export function readPlaces(query: string) {
  return clone(searchPlaceList(query))
}

export function readPoint(point: MapPoint) {
  if (!withinCity(point)) throw new ApiError('Ese punto queda fuera de la ciudad.')
  const near = nearestPlace(point)
  if (near) return stopFromPlace(near)
  return {
    label: 'Punto en el mapa',
    address: `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`,
    lat: point.lat,
    lng: point.lng,
  }
}

export function readQuote(input: QuoteInput) {
  return makeQuote(input)
}

export function createShipment(input: CreateShipmentInput) {
  assertTrip(input)
  const db = getDb()
  const quote = makeQuote(input)
  const note = (input.note ?? '').trim().slice(0, 240)
  const shipment: Shipment = {
    id: uid('shp'),
    code: nextCode(db.shipments),
    status: 'solicitado',
    origin: input.origin,
    destination: input.destination,
    size: input.size,
    quote,
    sender: party(input.sender.name, input.sender.phone, 'quien envía'),
    recipient: party(input.recipient.name, input.recipient.phone, 'quien recibe'),
    note,
    customer: { id: 'persona-demo', name: input.sender.name.trim(), kind: 'persona' },
    courier: null,
    events: [],
    route: buildRoute(input.origin, input.destination),
    progress: 0,
    playback: null,
    createdAt: new Date().toISOString(),
  }
  pushEvent(shipment, 'solicitado', Date.now())
  db.shipments.unshift(shipment)
  commit()
  return clone(shipment)
}

function nextCode(shipments: Shipment[]) {
  try {
    return nextTrackingCode(shipments.map((shipment) => shipment.code))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No quedan códigos.'
    throw new ApiError(message)
  }
}

export function readShipments(filter?: ShipmentFilter) {
  return clone(filterShipments(filter))
}

export function readShipmentByCode(code: string) {
  const shipment = findByCode(code)
  if (!shipment) throw new ApiError('No encontramos ese código.')
  return clone(shipment)
}

export function readCouriers() {
  return clone(getDb().couriers)
}

export function assignCourier(shipmentId: string, courierId: string) {
  const db = getDb()
  const shipment = db.shipments.find((item) => item.id === shipmentId)
  if (!shipment) throw new ApiError('Ese envío no está.')
  if (shipment.status !== 'solicitado') {
    throw new ApiError('Ese envío ya tiene repartidor.')
  }
  const courier = db.couriers.find((item) => item.id === courierId)
  if (!courier) throw new ApiError('Ese repartidor no está.')
  if (!courier.available) throw new ApiError(`${courier.name} ya va en otro envío.`)

  const now = Date.now()
  courier.available = false
  shipment.courier = {
    id: courier.id,
    name: courier.name,
    phone: courier.phone,
    vehicle: courier.vehicle,
    lat: shipment.origin.lat,
    lng: shipment.origin.lng,
  }
  shipment.playback = {
    assignedAt: now,
    pickupAt: now + 6_000,
    movingAt: now + 12_000,
    durationMs: 90_000,
    settled: false,
  }
  shipment.progress = 0
  shipment.status = 'asignado'
  pushEvent(shipment, 'asignado', now)
  commit()
  ensureMockClock()
  return clone(shipment)
}

export function readBusinessSummary() {
  const now = new Date()
  const shipments = getDb()
    .shipments.filter((shipment) => {
      if (shipment.customer.id !== cafeUnido.id) return false
      if (shipment.status === 'cancelado') return false
      const created = new Date(shipment.createdAt)
      return created.getFullYear() === now.getFullYear() && created.getMonth() === now.getMonth()
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const spent = shipments.reduce((total, shipment) => total + shipment.quote.amount, 0)
  return {
    customer: clone(cafeUnido),
    monthLabel: formatMonth(now),
    shipmentCount: shipments.length,
    spent,
    currency: 'PAB' as const,
    shipments: clone(shipments),
  }
}

export function readTickets() {
  return clone(
    getDb()
      .tickets.slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  )
}

export function createTicket(input: { subject: string; message: string }) {
  const subject = input.subject.trim()
  const message = input.message.trim()
  if (subject.length < 4) throw new ApiError('Cuéntanos el asunto en unas palabras.')
  if (message.length < 8) throw new ApiError('Escribe qué pasó, aunque sea breve.')
  const ticket: Ticket = {
    id: uid('tkt'),
    subject,
    message,
    status: 'abierto',
    createdAt: new Date().toISOString(),
    reply: null,
  }
  getDb().tickets.unshift(ticket)
  commit()
  return clone(ticket)
}

export function watch(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function readTracking(code: string) {
  const normalized = normalizeCode(code)
  if (!normalized) {
    throw new ApiError('El código tiene cuatro números, por ejemplo YVO-1048.')
  }
  const shipment = getDb().shipments.find((item) => item.code === normalized)
  if (!shipment) throw new ApiError('No encontramos ese código.')
  return clone(shipment)
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    if (timer) clearInterval(timer)
    timer = null
    database = null
    listeners.clear()
  })
}
