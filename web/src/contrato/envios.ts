import { ApiError } from '@/api/errors'
import { calcularMontos, FueraDeCobertura, kilometrosDeRuta, SeguroInvalido } from '@/contrato/cotizar'
import type { Confirmacion, Cotizacion, CrearEnvio, Direccion, Envio, EventoTimeline, FiltroMesa, MarcoWs, PedirCotizacion, RastreoPublico, RepartidorMesa, Tamano } from '@/contrato/tipos'
import { rutaConocida, rutaDeMock } from '@/contrato/rutaDemo'
import { buildRoute, haversineMeters, pointAlong } from '@/domain/geo'
import { metrosDe, metrosRestantes, rumboEntre } from '@/domain/ruta'
import { nextTrackingCode } from '@/lib/format'
import { digitsOnly, isPanamaMobile } from '@/lib/format'

const DEMO_TOKEN = 'trk_K7mQ2pL9xW4nR8sT1aB3cD'

// v2: la demo ya no lleva a José en YVO-4K7M sino a Ricardo (docs/mocks y specs/api.md). Lo guardado en v1 se descarta.
const CLAVE = 'yvo.contrato.v2'
const CLAVE_ANTERIOR = 'yvo.contrato.v1'

// Elenco de specs/api.md: José (simulado, disponible), Pedro (disponible) y Ricardo (ocupado con YVO-4K7M).
const JOSE_ID = 'a1000004-0000-4000-8000-000000000004'
const PEDRO_ID = 'a1000007-0000-4000-8000-000000000007'
const RICARDO_ID = 'a1000008-0000-4000-8000-000000000008'

function retirarVersionAnterior() {
  try {
    localStorage.removeItem(CLAVE_ANTERIOR)
  } catch {
    /* sin almacenamiento */
  }
}

type Punto = { lat: number; lng: number }

type Base = {
  cotizaciones: Cotizacion[]
  envios: Envio[]
  pines: Record<string, string>
  rutas: Record<string, Punto[]>
}

let base: Base | null = null

function vacia(): Base {
  return { cotizaciones: [], envios: [], pines: {}, rutas: {} }
}

function cargar(): Base {
  retirarVersionAnterior()
  try {
    if (typeof localStorage === 'undefined') return vacia()
    const crudo = localStorage.getItem(CLAVE)
    if (!crudo) return vacia()
    const parsed = JSON.parse(crudo) as Base
    if (!parsed.cotizaciones || !parsed.envios) return vacia()
    if (!parsed.rutas) parsed.rutas = {}
    return parsed
  } catch {
    return vacia()
  }
}

function guardar() {
  if (!base || typeof localStorage === 'undefined') return
  base.rutas = Object.fromEntries(rutas)
  try {
    localStorage.setItem(CLAVE, JSON.stringify(base))
  } catch {
    /* seguimos en memoria */
  }
}

function sincronizarRutas(data: Base) {
  rutas.clear()
  for (const [idRuta, puntos] of Object.entries(data.rutas)) {
    if (puntos.length > 0) rutas.set(idRuta, puntos)
  }
  for (const envio of data.envios) {
    if (rutas.has(envio.id) || !envio.cotizacion_id) continue
    const cotizacion = data.cotizaciones.find((item) => item.id === envio.cotizacion_id)
    if (cotizacion && cotizacion.ruta.length > 0) rutas.set(envio.id, cotizacion.ruta)
  }
}

const recorridos = new Map<string, { progress: number }>()
const rutas = new Map<string, { lat: number; lng: number }[]>()

function rutaDe(envio: Envio) {
  return rutaConocida(envio.origen, envio.destino) ?? rutas.get(envio.id) ?? buildRoute(envio.origen, envio.destino)
}

// La moto del simulador va a unos 28 km/h.
const METROS_POR_SEGUNDO = 28 / 3.6

/** Posición, rumbo y ETA en un punto del recorrido, con los nombres de specs/api.md (PR #109). */
function enMarcha(envio: Envio, progreso: number) {
  const ruta = rutaDe(envio)
  const punto = pointAlong(ruta, progreso)
  const adelante = pointAlong(ruta, Math.min(1, progreso + 0.01))
  const heading = Math.round(rumboEntre(punto, adelante.lat === punto.lat && adelante.lng === punto.lng ? envio.destino : adelante))
  const restante = Math.round(metrosRestantes(ruta, punto))
  return { punto, heading, distancia_restante_m: restante, eta_segundos: Math.round(restante / METROS_POR_SEGUNDO) }
}

function conRuta(envio: Envio): Envio {
  const ruta = rutaDe(envio)
  return { ...structuredClone(envio), ruta: { polyline: ruta, duracion_s: Math.round(metrosDe(ruta) / (25 / 3.6)) } }
}
const lineasPublicas = new Map<string, RastreoPublico['linea_de_tiempo']>()

const PUNTO_OBARRIO = { lat: 8.9824, lng: -79.5196 }
const PUNTO_SAN_FRANCISCO = { lat: 8.9925, lng: -79.5078 }
const PUNTO_CASCO_ANTIGUO = { lat: 8.9521, lng: -79.5347 }

/** Monto de la tarifa v1 para un par de puntos, con la misma función que usa la cotización. */
export function montoDeTarifa(origen: Punto, destino: Punto, tamano: Tamano, valorDeclarado: number, quiereSeguro: boolean) {
  const distancia = kilometrosDeRuta(origen, destino)
  const montos = calcularMontos({
    kmRecta: distancia.kmRecta,
    kmRuta: distancia.kmRuta,
    tamano,
    valorDeclarado,
    quiereSeguro,
  })
  return montos.total.toFixed(2)
}

function historial(codigo: string, estado: Envio['estado'], monto: string, creado: string, texto: string): Envio {
  return {
    id: `env_${codigo}`,
    codigo,
    token_rastreo: null,
    cotizacion_id: null,
    estado,
    estado_texto: texto,
    repartidor: null,
    origen: {
      barrio: 'Obarrio',
      direccion: 'Calle 50, Obarrio, Ciudad de Panamá',
      referencia: null,
      lat: 8.9824,
      lng: -79.5196,
    },
    destino: {
      barrio: 'San Francisco',
      direccion: 'Vía España, San Francisco, Ciudad de Panamá',
      referencia: null,
      lat: 8.9925,
      lng: -79.5078,
    },
    destinatario_nombre: 'Ana Pérez',
    destinatario_telefono: '+50760002222',
    contenido: 'Pedido del local',
    notas: null,
    tamano: 'sobre',
    valor_declarado: '0.00',
    quiere_seguro: false,
    monto_total: monto,
    moneda: 'PAB',
    enlace: null,
    confirmado_en: creado,
    creado_en: creado,
    actualizado_en: creado,
  }
}

function asegurarHistorial(data: Base) {
  // Lo guardado por versiones anteriores no traía confirmado_en.
  for (const envio of data.envios) {
    if (envio.confirmado_en === undefined) {
      envio.confirmado_en = envio.estado === 'borrador' || envio.estado === 'cotizado' ? null : envio.creado_en
    }
  }
  // Obarrio a San Francisco en sobre: recta de unos 1.7 km, anillo de B/. 3.50 y sin desvío.
  const monto = montoDeTarifa(PUNTO_OBARRIO, PUNTO_SAN_FRANCISCO, 'sobre', 0, false)
  const pasados = [
    historial('YVO-8D4C', 'entregado', monto, '2026-12-02T15:00:00.000Z', 'Ya llegó a San Francisco.'),
    historial('YVO-3N1A', 'entregado', monto, '2026-11-20T15:00:00.000Z', 'Ya llegó a San Francisco.'),
  ]
  for (const pasado of pasados) {
    const guardado = data.envios.find((item) => item.codigo === pasado.codigo)
    if (guardado) {
      guardado.monto_total = pasado.monto_total
      guardado.confirmado_en = pasado.confirmado_en
    } else {
      data.envios.push(pasado)
    }
  }
  const espera = data.envios.find((item) => item.codigo === 'YVO-2219')
  if (espera) espera.monto_total = montoDeTarifa(PUNTO_CASCO_ANTIGUO, PUNTO_OBARRIO, 'sobre', 0, false)
}

function sembrarDemo(data: Base) {
  const ya = data.envios.find((item) => item.token_rastreo === DEMO_TOKEN)
  if (ya) {
    reiniciarDemo(ya, ya.creado_en)
    asegurarHistorial(data)
    return
  }
  const origen: Direccion = {
    barrio: 'Obarrio',
    direccion: 'Calle 50, Obarrio, Ciudad de Panamá',
    referencia: null,
    lat: 8.9824,
    lng: -79.5196,
  }
  const destino: Direccion = {
    barrio: 'Casco Antiguo',
    direccion: 'Plaza de la Independencia, Casco Antiguo, Ciudad de Panamá',
    referencia: null,
    lat: 8.9521,
    lng: -79.5347,
  }
  const momento = new Date().toISOString()
  const envio: Envio = {
    id: 'env_demo_4k7m',
    codigo: 'YVO-4K7M',
    token_rastreo: DEMO_TOKEN,
    cotizacion_id: null,
    estado: 'en_camino',
    estado_texto: 'Ricardo va en camino a Casco Antiguo.',
    repartidor: { id: RICARDO_ID, nombre: 'Ricardo', vehiculo: 'moto' },
    origen,
    destino,
    destinatario_nombre: 'Luis Gómez',
    destinatario_telefono: '+50760003333',
    contenido: 'Caja con tornillos',
    notas: null,
    tamano: 'mediano',
    valor_declarado: '80.00',
    quiere_seguro: true,
    monto_total: '8.25',
    moneda: 'PAB',
    enlace: `http://localhost:5173/r/${DEMO_TOKEN}`,
    confirmado_en: momento,
    creado_en: momento,
    actualizado_en: momento,
  }
  const espera: Envio = {
    id: 'env_demo_espera',
    codigo: 'YVO-2219',
    token_rastreo: 'trk_esperaYvo2219demo0001',
    cotizacion_id: null,
    estado: 'confirmado',
    estado_texto: 'Quedó confirmado. Falta un repartidor.',
    repartidor: null,
    origen: destino,
    destino: origen,
    destinatario_nombre: 'Lucía Wong',
    destinatario_telefono: '+50769883310',
    contenido: 'Sobre con documentos',
    notas: null,
    tamano: 'sobre',
    valor_declarado: '0.00',
    quiere_seguro: false,
    monto_total: montoDeTarifa(destino, origen, 'sobre', 0, false),
    moneda: 'PAB',
    enlace: 'http://localhost:5173/r/trk_esperaYvo2219demo0001',
    confirmado_en: momento,
    creado_en: momento,
    actualizado_en: momento,
  }
  data.envios.unshift(espera, envio)
  rutas.set(envio.id, rutaDeMock(origen, destino))
  rutas.set(espera.id, rutaDeMock(espera.origen, espera.destino))
  reiniciarDemo(envio, momento)
  asegurarHistorial(data)
}

/** El recorrido simulado no se guarda. Si una visita anterior lo dejó entregado, vuelve a salir. */
function minutosAntes(momento: string, minutos: number) {
  return new Date(Date.parse(momento) - minutos * 60_000).toISOString()
}

function reiniciarDemo(envio: Envio, momento: string) {
  envio.estado = 'en_camino'
  envio.estado_texto = 'Ricardo va en camino a Casco Antiguo.'
  envio.repartidor = { id: RICARDO_ID, nombre: 'Ricardo', vehiculo: 'moto' }
  if (!rutas.has(envio.id)) rutas.set(envio.id, buildRoute(envio.origen, envio.destino))
  recorridos.set(envio.id, { progress: 0.42 })
  const linea = [
    { id: 'tl_1', tipo: 'confirmado', mensaje: 'Quedó confirmado.', publico: true, actor_rol: 'sistema', metadatos: {}, ocurrido_en: minutosAntes(momento, 4) },
    { id: 'tl_2', tipo: 'asignado', mensaje: 'Le ofrecimos el envío a Ricardo.', publico: true, actor_rol: 'sistema', metadatos: {}, ocurrido_en: minutosAntes(momento, 3) },
    { id: 'tl_3', tipo: 'aceptado', mensaje: 'Ricardo va hacia el punto de recogida.', publico: true, actor_rol: 'repartidor', metadatos: {}, ocurrido_en: minutosAntes(momento, 2) },
    { id: 'tl_4', tipo: 'recogido', mensaje: 'Ricardo ya recogió el paquete.', publico: true, actor_rol: 'repartidor', metadatos: {}, ocurrido_en: minutosAntes(momento, 1) },
    { id: 'tl_5', tipo: 'en_camino', mensaje: 'Ricardo va en camino a Casco Antiguo.', publico: true, actor_rol: 'repartidor', metadatos: {}, ocurrido_en: momento },
  ]
  lineasPublicas.set(envio.id, linea)
}

function db() {
  if (!base) {
    base = cargar()
    sincronizarRutas(base)
    sembrarDemo(base)
    guardar()
  }
  return base
}

function ahoraIso() {
  return new Date().toISOString()
}

function dinero(valor: number, decimales = 2) {
  return valor.toFixed(decimales)
}

function id(prefijo: string) {
  return `${prefijo}_${Math.random().toString(36).slice(2, 10)}`
}

function tokenRastreo() {
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let cuerpo = ''
  for (let index = 0; index < 22; index += 1) {
    cuerpo += alfabeto[Math.floor(Math.random() * alfabeto.length)]
  }
  return `trk_${cuerpo}`
}

function textoEstado(envio: Envio) {
  const barrio = envio.destino.barrio
  const quien = envio.repartidor?.nombre
  switch (envio.estado) {
    case 'borrador':
      return 'Todavía es un borrador.'
    case 'cotizado':
      return 'La tarifa ya está lista.'
    case 'confirmado':
      return 'Quedó confirmado. Falta un repartidor.'
    case 'asignado':
      return quien ? `Le ofrecimos el envío a ${quien}.` : 'Le ofrecimos el envío a un repartidor.'
    case 'aceptado':
      return quien ? `${quien} va hacia el punto de recogida.` : 'El repartidor aceptó.'
    case 'recogido':
      return quien ? `${quien} ya recogió el paquete.` : 'El paquete ya se recogió.'
    case 'en_camino':
      return quien ? `${quien} va en camino a ${barrio}.` : `Va en camino a ${barrio}.`
    case 'entregado':
      return `Ya llegó a ${barrio}.`
    case 'cancelado':
      return 'Este envío se canceló.'
  }
}

export function pedirCotizacion(pedido: PedirCotizacion): Cotizacion {
  let distancia: ReturnType<typeof kilometrosDeRuta>
  try {
    distancia = kilometrosDeRuta(pedido.origen, pedido.destino)
  } catch (error) {
    if (error instanceof FueraDeCobertura) throw new ApiError(error.message)
    throw error
  }
  const valor = Number(pedido.valor_declarado)
  if (!Number.isFinite(valor) || valor < 0) {
    throw new ApiError('El valor declarado tiene que ser un número de cero para arriba.')
  }
  let montos: ReturnType<typeof calcularMontos>
  try {
    montos = calcularMontos({
      kmRecta: distancia.kmRecta,
      kmRuta: distancia.kmRuta,
      tamano: pedido.tamano,
      valorDeclarado: valor,
      quiereSeguro: pedido.quiere_seguro,
    })
  } catch (error) {
    if (error instanceof FueraDeCobertura || error instanceof SeguroInvalido) throw new ApiError(error.message)
    throw error
  }
  const creada = ahoraIso()
  const vence = new Date(Date.now() + 30 * 60_000).toISOString()
  const cotizacion: Cotizacion = {
    id: id('cot'),
    tarifa_version: 1,
    estado: 'vigente',
    vence_en: vence,
    moneda: 'PAB',
    tamano: pedido.tamano,
    multiplicador: dinero(montos.multiplicador, 2),
    valor_declarado: dinero(valor),
    quiere_seguro: pedido.quiere_seguro,
    km_recta: distancia.kmRecta.toFixed(3),
    km_ruta: distancia.kmRuta.toFixed(3),
    km_umbral: montos.kmUmbral.toFixed(3),
    km_exceso: montos.kmExceso.toFixed(3),
    monto_anillo: dinero(montos.anillo),
    monto_recargo: montos.recargo.toFixed(4),
    monto_tamano: montos.montoTamano.toFixed(4),
    monto_seguro: dinero(montos.seguro),
    monto_crudo: montos.crudo.toFixed(4),
    monto_total: dinero(montos.total),
    dentro_de_cobertura: true,
    origen: pedido.origen,
    destino: pedido.destino,
    ruta: distancia.ruta,
    creado_en: creada,
  }
  db().cotizaciones.unshift(cotizacion)
  guardar()
  return structuredClone(cotizacion)
}

export function crearEnvio(pedido: CrearEnvio): Envio {
  const cotizacion = db().cotizaciones.find((item) => item.id === pedido.cotizacion_id)
  if (!cotizacion) throw new ApiError('Esa cotización no está.')
  if (new Date(cotizacion.vence_en).getTime() < Date.now()) {
    throw new ApiError('Esa cotización ya venció. Pide otra.')
  }
  const contenido = pedido.contenido.trim()
  if (contenido.length < 2) throw new ApiError('Cuéntanos qué va dentro.')
  const nombre = pedido.destinatario_nombre.trim()
  if (nombre.length < 2) throw new ApiError('Escribe el nombre de quien recibe.')
  let telefono = digitsOnly(pedido.destinatario_telefono)
  if (telefono.startsWith('507') && telefono.length === 11) telefono = telefono.slice(3)
  if (!isPanamaMobile(telefono)) {
    throw new ApiError('El celular de quien recibe tiene que ser de Panamá: 8 dígitos y empieza con 6.')
  }
  const momento = ahoraIso()
  const envio: Envio = {
    id: id('env'),
    codigo: nextTrackingCode(db().envios.map((item) => item.codigo)),
    token_rastreo: null,
    cotizacion_id: cotizacion.id,
    estado: 'cotizado',
    estado_texto: '',
    repartidor: null,
    origen: cotizacion.origen,
    destino: cotizacion.destino,
    destinatario_nombre: nombre,
    destinatario_telefono: `+507${telefono}`,
    contenido,
    notas: pedido.notas?.trim() ? pedido.notas.trim() : null,
    tamano: cotizacion.tamano,
    valor_declarado: cotizacion.valor_declarado,
    quiere_seguro: cotizacion.quiere_seguro,
    monto_total: cotizacion.monto_total,
    moneda: 'PAB',
    enlace: null,
    confirmado_en: null,
    creado_en: momento,
    actualizado_en: momento,
  }
  envio.estado_texto = textoEstado(envio)
  rutas.set(envio.id, cotizacion.ruta)
  db().envios.unshift(envio)
  guardar()
  return structuredClone(envio)
}

export function confirmarEnvio(envioId: string): Confirmacion {
  const envio = db().envios.find((item) => item.id === envioId)
  if (!envio) throw new ApiError('Ese envío no está.')
  if (envio.estado !== 'cotizado') throw new ApiError('Ese envío ya no se puede confirmar.')
  const token = tokenRastreo()
  const pin = String(1000 + Math.floor(Math.random() * 9000))
  envio.estado = 'confirmado'
  envio.token_rastreo = token
  envio.enlace = `${typeof location !== 'undefined' ? location.origin : 'http://localhost:5173'}/r/${token}`
  const momento = ahoraIso()
  envio.confirmado_en = momento
  envio.actualizado_en = momento
  envio.estado_texto = textoEstado(envio)
  db().pines[envio.id] = pin
  guardar()
  return {
    envio: structuredClone(envio),
    pin,
    pin_aviso: 'Díselo solo a quien recibe. No vuelve a mostrarse.',
  }
}

export function obtenerEnvio(envioId: string): Envio {
  const envio = db().envios.find((item) => item.id === envioId)
  if (!envio) throw new ApiError('Ese envío no está.')
  return conRuta(envio)
}

/** Lo que se ve en el detalle del envío: lo guardado si hay y, si no, lo que cuentan las fechas y el estado. */
export function lineaDelEnvio(envioId: string): EventoTimeline[] {
  const envio = db().envios.find((item) => item.id === envioId)
  if (!envio) throw new ApiError('NO_ENCONTRADO: Ese envío no está.')
  const guardada = lineasPublicas.get(envio.id)
  if (guardada && guardada.length > 0) return structuredClone(guardada)
  const eventos: EventoTimeline[] = [
    { id: 'creado', tipo: 'creado', mensaje: 'Creaste el envío.', publico: false, actor_rol: 'persona', ocurrido_en: envio.creado_en },
  ]
  if (envio.confirmado_en) {
    eventos.push({ id: 'confirmado', tipo: 'confirmado', mensaje: 'Quedó confirmado.', publico: true, actor_rol: 'persona', ocurrido_en: envio.confirmado_en })
  }
  if (envio.estado !== 'borrador' && envio.estado !== 'cotizado' && envio.estado !== 'confirmado') {
    eventos.push({ id: envio.estado, tipo: envio.estado, mensaje: envio.estado_texto, publico: true, actor_rol: 'sistema', ocurrido_en: envio.actualizado_en })
  }
  return eventos
}

function recortePublico(envio: Envio): RastreoPublico {
  const recorrido = recorridos.get(envio.id)
  const marcha = recorrido && envio.estado !== 'entregado' ? enMarcha(envio, recorrido.progress) : null
  const punto = marcha?.punto ?? null
  return {
    codigo: envio.codigo,
    estado: envio.estado,
    fase_mapa: envio.estado,
    estado_texto: envio.estado_texto,
    origen: { barrio: envio.origen.barrio, lat: envio.origen.lat, lng: envio.origen.lng },
    destino: { barrio: envio.destino.barrio, lat: envio.destino.lat, lng: envio.destino.lng },
    repartidor: envio.repartidor ? { nombre: envio.repartidor.nombre, vehiculo: envio.repartidor.vehiculo } : null,
    ubicacion_actual: punto
      ? {
          lat: punto.lat,
          lng: punto.lng,
          heading: marcha?.heading ?? null,
          rumbo: marcha?.heading ?? null,
          velocidad_kmh: 28,
          distancia_restante_m: marcha?.distancia_restante_m ?? null,
          eta_segundos: marcha?.eta_segundos ?? null,
          registrado_en: new Date().toISOString(),
        }
      : null,
    // En el rastreo la ruta sigue siendo un arreglo (specs/api.md); en Envio va como `ruta.polyline`.
    ruta: rutaDe(envio),
    eta_segundos: marcha?.eta_segundos ?? null,
    distancia_restante_m: marcha?.distancia_restante_m ?? null,
    linea_de_tiempo: lineasPublicas.get(envio.id) ?? [],
    actualizado_en: envio.actualizado_en,
  }
}

export function obtenerRastreo(token: string): RastreoPublico {
  const envio = db().envios.find((item) => item.token_rastreo === token)
  if (!envio) throw new ApiError('No encontramos ese seguimiento.')
  return recortePublico(envio)
}

export function suscribirRastreo(token: string, oyente: (marco: MarcoWs) => void) {
  const envio = db().envios.find((item) => item.token_rastreo === token)
  const ocurrido = () => new Date().toISOString()
  const canal = `rastreo.${token}`
  if (!envio) {
    oyente({
      tipo: 'suscripcion.rechazada',
      canal,
      ocurrido_en: ocurrido(),
      datos: { canal, codigo: 'NO_ENCONTRADO', mensaje: 'No encontramos ese seguimiento.' },
    })
    return () => {}
  }
  oyente({ tipo: 'conexion.lista', ocurrido_en: ocurrido(), datos: { servicio: 'yvo-api' } })
  oyente({ tipo: 'suscripcion.ok', canal, ocurrido_en: ocurrido(), datos: { canal } })
  oyente({ tipo: 'envio.estado', canal, ocurrido_en: ocurrido(), datos: recortePublico(envio) })

  if (envio.estado !== 'en_camino' && envio.estado !== 'recogido') return () => {}
  if (!envio.repartidor) return () => {}

  const timer = setInterval(() => {
    const recorrido = recorridos.get(envio.id) ?? { progress: 0.2 }
    recorrido.progress = recorrido.progress >= 0.98 ? 0.2 : recorrido.progress + 0.012
    recorridos.set(envio.id, recorrido)
    const marcha = enMarcha(envio, recorrido.progress)
    const marca = ocurrido()
    oyente({
      tipo: 'envio.ubicacion',
      canal,
      ocurrido_en: marca,
      datos: {
        lat: marcha.punto.lat,
        lng: marcha.punto.lng,
        heading: marcha.heading,
        rumbo: marcha.heading,
        velocidad_kmh: 28,
        registrado_en: marca,
        eta_segundos: marcha.eta_segundos,
        distancia_restante_m: marcha.distancia_restante_m,
      },
    })
  }, 1200)

  return () => clearInterval(timer)
}

export function resetContratoForTests() {
  base = null
  recorridos.clear()
  rutas.clear()
  lineasPublicas.clear()
}

const mesa: (RepartidorMesa & { lat: number; lng: number })[] = [
  {
    usuario_id: RICARDO_ID,
    nombre: 'Ricardo',
    vehiculo: 'moto',
    placa: 'M246801',
    estado_operativo: 'ocupado',
    distancia_km: '0.000',
    lat: 8.9748,
    lng: -79.5382,
  },
  {
    usuario_id: JOSE_ID,
    nombre: 'José',
    vehiculo: 'moto',
    placa: 'M123456',
    estado_operativo: 'disponible',
    distancia_km: '0.000',
    lat: 8.9824,
    lng: -79.5196,
  },
  {
    usuario_id: PEDRO_ID,
    nombre: 'Pedro',
    vehiculo: 'moto',
    placa: 'M654321',
    estado_operativo: 'disponible',
    distancia_km: '0.000',
    lat: 8.981,
    lng: -79.521,
  },
]

function diaPanama(iso: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Panama',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso))
}

export function listarParaMesa(filtro: FiltroMesa = {}): Envio[] {
  return db()
    .envios.filter((envio) => {
      if (filtro.estado && envio.estado !== filtro.estado) return false
      const dia = diaPanama(envio.creado_en)
      if (filtro.desde && dia < filtro.desde) return false
      if (filtro.hasta && dia > filtro.hasta) return false
      return true
    })
    .map((envio) => conRuta(envio))
}

export function listarRepartidores(lat: number, lng: number): RepartidorMesa[] {
  return mesa
    .map(({ lat: plat, lng: plng, ...item }) => ({
      ...item,
      distancia_km: (haversineMeters({ lat, lng }, { lat: plat, lng: plng }) / 1000).toFixed(3),
    }))
    .filter((item) => item.estado_operativo === 'disponible')
    .sort((a, b) => Number(a.distancia_km) - Number(b.distancia_km) || a.usuario_id.localeCompare(b.usuario_id))
}

export function asignarRepartidor(envioId: string, repartidorId: string): Envio {
  const envio = db().envios.find((item) => item.id === envioId)
  if (!envio) throw new ApiError('Ese envío no está.')
  if (envio.estado !== 'confirmado') {
    throw new ApiError('TRANSICION_INVALIDA: solo se ofrece un envío que está confirmado.')
  }
  const repartidor = mesa.find((item) => item.usuario_id === repartidorId)
  if (!repartidor) throw new ApiError('Ese repartidor no está.')
  if (repartidor.estado_operativo !== 'disponible') {
    throw new ApiError(`${repartidor.nombre} no está disponible.`)
  }
  envio.repartidor = { id: repartidor.usuario_id, nombre: repartidor.nombre, vehiculo: repartidor.vehiculo }
  envio.estado = 'asignado'
  envio.estado_texto = `Le ofrecimos el envío a ${repartidor.nombre}.`
  envio.actualizado_en = new Date().toISOString()
  const previas = lineasPublicas.get(envio.id) ?? []
  lineasPublicas.set(envio.id, [
    ...previas,
    {
      id: `tl_${Date.now()}`,
      tipo: 'asignado',
      mensaje: envio.estado_texto,
      publico: true,
      actor_rol: 'soporte',
      metadatos: {},
      ocurrido_en: envio.actualizado_en,
    },
  ])
  guardar()
  return structuredClone(envio)
}

export { direccionDesde } from '@/contrato/direccion'
