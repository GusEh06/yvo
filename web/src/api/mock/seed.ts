import type {
  AssignedCourier,
  Courier,
  Customer,
  Playback,
  Shipment,
  ShipmentEvent,
  ShipmentStatus,
  Ticket,
} from '@/api/types'
import { buildRoute, pointAlong } from '@/domain/geo'
import { placeById, stopFromPlace } from '@/domain/places'
import { rateFor } from '@/domain/rates'
import { formatMoney } from '@/lib/format'

export const persona: Customer = {
  id: 'persona-demo',
  name: 'Persona',
  kind: 'persona',
}

export const cafeUnido: Customer = {
  id: 'cafe-unido',
  name: 'Café Unido',
  kind: 'negocio',
}

export const couriers: Courier[] = [
  {
    id: 'cor_diego',
    name: 'Diego Quintero',
    phone: '62348810',
    vehicle: 'Moto Honda Wave',
    zone: 'Obarrio',
    available: false,
  },
  {
    id: 'cor_maria',
    name: 'María González',
    phone: '67812290',
    vehicle: 'Moto Yamaha',
    zone: 'El Cangrejo',
    available: true,
  },
  {
    id: 'cor_luis',
    name: 'Luis Cedeño',
    phone: '65401173',
    vehicle: 'Moto Suzuki',
    zone: 'Punta Pacífica',
    available: false,
  },
  {
    id: 'cor_karla',
    name: 'Karla Morales',
    phone: '69124408',
    vehicle: 'Bicicleta',
    zone: 'Costa del Este',
    available: false,
  },
]

function courierById(id: string) {
  const courier = couriers.find((item) => item.id === id)
  if (!courier) throw new Error(`No existe el repartidor ${id}.`)
  return courier
}

function quoteFor(size: Shipment['size'], id: string) {
  const rate = rateFor(size)
  return {
    id,
    size,
    amount: rate.amount,
    currency: 'PAB' as const,
    zone: 'ciudad-de-panama' as const,
    summary: `Tarifa fija de ${formatMoney(rate.amount)} por un paquete ${rate.name.toLowerCase()} dentro de la ciudad.`,
  }
}

function hoursAgo(hours: number) {
  const start = new Date()
  start.setDate(1)
  start.setHours(8, 0, 0, 0)
  return new Date(Math.max(Date.now() - hours * 3_600_000, start.getTime())).toISOString()
}

function event(id: string, status: ShipmentStatus, at: string, text: string): ShipmentEvent {
  return { id, status, at, text }
}

function assigned(courier: Courier, point: { lat: number; lng: number }): AssignedCourier {
  return {
    id: courier.id,
    name: courier.name,
    phone: courier.phone,
    vehicle: courier.vehicle,
    lat: point.lat,
    lng: point.lng,
  }
}

function movingPlayback(progress: number): Playback {
  const durationMs = 90_000
  const now = Date.now()
  const elapsed = progress * durationMs
  return {
    assignedAt: now - elapsed - 20_000,
    pickupAt: now - elapsed - 8_000,
    movingAt: now - elapsed,
    durationMs,
    settled: false,
  }
}

export function buildSeed() {
  const obarrio = stopFromPlace(placeById('obarrio'))
  const costa = stopFromPlace(placeById('costa-del-este'))
  const casco = stopFromPlace(placeById('casco'))
  const sanFrancisco = stopFromPlace(placeById('san-francisco'))
  const albrook = stopFromPlace(placeById('albrook'))
  const cangrejo = stopFromPlace(placeById('cangrejo'))
  const punta = stopFromPlace(placeById('punta-pacifica'))
  const bethania = stopFromPlace(placeById('bethania'))
  const clayton = stopFromPlace(placeById('clayton'))
  const multiplaza = stopFromPlace(placeById('multiplaza'))
  const panamaViejo = stopFromPlace(placeById('panama-viejo'))
  const parqueOmar = stopFromPlace(placeById('parque-omar'))
  const rioAbajo = stopFromPlace(placeById('rio-abajo'))
  const santaAna = stopFromPlace(placeById('santa-ana'))

  const diego = courierById('cor_diego')
  const maria = courierById('cor_maria')
  const luis = courierById('cor_luis')
  const karla = courierById('cor_karla')

  const routeDiego = buildRoute(obarrio, costa)
  const diegoPoint = pointAlong(routeDiego, 0.38)
  const diegoPlay = movingPlayback(0.38)

  const routeKarla = buildRoute(costa, multiplaza)
  const karlaPoint = pointAlong(routeKarla, 0.22)
  const karlaPlay = movingPlayback(0.22)

  const now = Date.now()
  const luisPlay: Playback = {
    assignedAt: now - 25_000,
    pickupAt: now - 6_000,
    movingAt: now + 8_000,
    durationMs: 90_000,
    settled: false,
  }

  const shipments: Shipment[] = [
    {
      id: 'shp_1048',
      code: 'YVO-1048',
      status: 'en_camino',
      origin: obarrio,
      destination: costa,
      size: 'mediano',
      quote: quoteFor('mediano', 'qte_1048'),
      sender: { name: 'Camila Pérez', phone: '66712045' },
      recipient: { name: 'Jorge Chen', phone: '63881220' },
      note: 'Dejarlo en recepción.',
      customer: persona,
      courier: assigned(diego, diegoPoint),
      route: routeDiego,
      progress: 0.38,
      playback: diegoPlay,
      createdAt: hoursAgo(3),
      events: [
        event('evt_1048_a', 'solicitado', new Date(diegoPlay.assignedAt - 60_000).toISOString(), 'Recibimos el envío. Está esperando repartidor.'),
        event('evt_1048_b', 'asignado', new Date(diegoPlay.assignedAt).toISOString(), 'Diego Quintero lo tomó.'),
        event('evt_1048_c', 'recogido', new Date(diegoPlay.pickupAt).toISOString(), 'Diego Quintero ya tiene el paquete.'),
        event('evt_1048_d', 'en_camino', new Date(diegoPlay.movingAt).toISOString(), 'Diego Quintero va hacia Costa del Este.'),
      ],
    },
    {
      id: 'shp_2219',
      code: 'YVO-2219',
      status: 'solicitado',
      origin: casco,
      destination: sanFrancisco,
      size: 'sobre',
      quote: quoteFor('sobre', 'qte_2219'),
      sender: { name: 'Andrés Molina', phone: '61230988' },
      recipient: { name: 'Lucía Wong', phone: '69883310' },
      note: '',
      customer: persona,
      courier: null,
      route: buildRoute(casco, sanFrancisco),
      progress: 0,
      playback: null,
      createdAt: hoursAgo(1),
      events: [
        event('evt_2219_a', 'solicitado', hoursAgo(1), 'Recibimos el envío. Está esperando repartidor.'),
      ],
    },
    {
      id: 'shp_3302',
      code: 'YVO-3302',
      status: 'entregado',
      origin: albrook,
      destination: cangrejo,
      size: 'pequeno',
      quote: quoteFor('pequeno', 'qte_3302'),
      sender: { name: 'Paola Ríos', phone: '64021877' },
      recipient: { name: 'Héctor Díaz', phone: '62119940' },
      note: '',
      customer: persona,
      courier: assigned(maria, cangrejo),
      route: buildRoute(albrook, cangrejo),
      progress: 1,
      playback: null,
      createdAt: hoursAgo(20),
      events: [
        event('evt_3302_a', 'solicitado', hoursAgo(22), 'Recibimos el envío. Está esperando repartidor.'),
        event('evt_3302_b', 'asignado', hoursAgo(21), 'María González lo tomó.'),
        event('evt_3302_c', 'entregado', hoursAgo(20), 'Ya llegó a El Cangrejo.'),
      ],
    },
    {
      id: 'shp_1180',
      code: 'YVO-1180',
      status: 'recogido',
      origin: punta,
      destination: bethania,
      size: 'grande',
      quote: quoteFor('grande', 'qte_1180'),
      sender: { name: 'Ricardo Tejada', phone: '65501923' },
      recipient: { name: 'Nadia Franco', phone: '68774412' },
      note: 'Tocar el timbre del piso 4.',
      customer: persona,
      courier: assigned(luis, punta),
      route: buildRoute(punta, bethania),
      progress: 0,
      playback: luisPlay,
      createdAt: hoursAgo(2),
      events: [
        event('evt_1180_a', 'solicitado', new Date(luisPlay.assignedAt - 30_000).toISOString(), 'Recibimos el envío. Está esperando repartidor.'),
        event('evt_1180_b', 'asignado', new Date(luisPlay.assignedAt).toISOString(), 'Luis Cedeño lo tomó.'),
        event('evt_1180_c', 'recogido', new Date(luisPlay.pickupAt).toISOString(), 'Luis Cedeño ya tiene el paquete.'),
      ],
    },
    {
      id: 'shp_4410',
      code: 'YVO-4410',
      status: 'entregado',
      origin: clayton,
      destination: obarrio,
      size: 'mediano',
      quote: quoteFor('mediano', 'qte_4410'),
      sender: { name: 'Café Unido', phone: '60445521' },
      recipient: { name: 'Estudio Loma', phone: '66330018' },
      note: '',
      customer: cafeUnido,
      courier: assigned(maria, obarrio),
      route: buildRoute(clayton, obarrio),
      progress: 1,
      playback: null,
      createdAt: hoursAgo(30),
      events: [
        event('evt_4410_a', 'solicitado', hoursAgo(32), 'Recibimos el envío. Está esperando repartidor.'),
        event('evt_4410_b', 'entregado', hoursAgo(30), 'Ya llegó a Obarrio.'),
      ],
    },
    {
      id: 'shp_4522',
      code: 'YVO-4522',
      status: 'en_camino',
      origin: costa,
      destination: multiplaza,
      size: 'pequeno',
      quote: quoteFor('pequeno', 'qte_4522'),
      sender: { name: 'Café Unido', phone: '60445521' },
      recipient: { name: 'Bodega Norte', phone: '67128843' },
      note: '',
      customer: cafeUnido,
      courier: assigned(karla, karlaPoint),
      route: routeKarla,
      progress: 0.22,
      playback: karlaPlay,
      createdAt: hoursAgo(4),
      events: [
        event('evt_4522_a', 'solicitado', new Date(karlaPlay.assignedAt - 40_000).toISOString(), 'Recibimos el envío. Está esperando repartidor.'),
        event('evt_4522_b', 'asignado', new Date(karlaPlay.assignedAt).toISOString(), 'Karla Morales lo tomó.'),
        event('evt_4522_c', 'recogido', new Date(karlaPlay.pickupAt).toISOString(), 'Karla Morales ya tiene el paquete.'),
        event('evt_4522_d', 'en_camino', new Date(karlaPlay.movingAt).toISOString(), 'Karla Morales va hacia Multiplaza.'),
      ],
    },
    {
      id: 'shp_4601',
      code: 'YVO-4601',
      status: 'entregado',
      origin: panamaViejo,
      destination: parqueOmar,
      size: 'grande',
      quote: quoteFor('grande', 'qte_4601'),
      sender: { name: 'Café Unido', phone: '60445521' },
      recipient: { name: 'Taller Íbano', phone: '69221108' },
      note: '',
      customer: cafeUnido,
      courier: assigned(diego, parqueOmar),
      route: buildRoute(panamaViejo, parqueOmar),
      progress: 1,
      playback: null,
      createdAt: hoursAgo(50),
      events: [
        event('evt_4601_a', 'solicitado', hoursAgo(52), 'Recibimos el envío. Está esperando repartidor.'),
        event('evt_4601_b', 'entregado', hoursAgo(50), 'Ya llegó a Parque Omar.'),
      ],
    },
    {
      id: 'shp_4707',
      code: 'YVO-4707',
      status: 'entregado',
      origin: santaAna,
      destination: rioAbajo,
      size: 'sobre',
      quote: quoteFor('sobre', 'qte_4707'),
      sender: { name: 'Café Unido', phone: '60445521' },
      recipient: { name: 'Farmacia Sol', phone: '63447790' },
      note: '',
      customer: cafeUnido,
      courier: assigned(karla, rioAbajo),
      route: buildRoute(santaAna, rioAbajo),
      progress: 1,
      playback: null,
      createdAt: hoursAgo(70),
      events: [
        event('evt_4707_a', 'solicitado', hoursAgo(72), 'Recibimos el envío. Está esperando repartidor.'),
        event('evt_4707_b', 'entregado', hoursAgo(70), 'Ya llegó a Río Abajo.'),
      ],
    },
  ]

  const tickets: Ticket[] = [
    {
      id: 'tkt_1',
      subject: 'No encontraban el local',
      message: 'El repartidor dio vueltas en Town Center y no halló la puerta de servicio.',
      status: 'respondido',
      createdAt: hoursAgo(26),
      reply: 'Quedó anotado. La próxima salida entra por la puerta de servicio, al lado del estacionamiento.',
    },
  ]

  return { shipments, couriers: couriers.map((courier) => ({ ...courier })), tickets }
}
