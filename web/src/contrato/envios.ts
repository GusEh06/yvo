import { ApiError } from '@/api/errors'
import { calcularMontos, FueraDeCobertura, kilometrosDeRuta, SeguroInvalido } from '@/contrato/cotizar'
import type { Confirmacion, Cotizacion, CrearEnvio, Direccion, Envio, PedirCotizacion } from '@/contrato/tipos'
import { nextTrackingCode } from '@/lib/format'
import { digitsOnly, isPanamaMobile } from '@/lib/format'

const CLAVE = 'yvo.contrato.v1'

type Base = {
  cotizaciones: Cotizacion[]
  envios: Envio[]
  pines: Record<string, string>
}

let base: Base | null = null

function vacia(): Base {
  return { cotizaciones: [], envios: [], pines: {} }
}

function cargar(): Base {
  try {
    if (typeof localStorage === 'undefined') return vacia()
    const crudo = localStorage.getItem(CLAVE)
    if (!crudo) return vacia()
    const parsed = JSON.parse(crudo) as Base
    if (!parsed.cotizaciones || !parsed.envios) return vacia()
    return parsed
  } catch {
    return vacia()
  }
}

function guardar() {
  if (!base || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(CLAVE, JSON.stringify(base))
  } catch {
    /* seguimos en memoria */
  }
}

function db() {
  if (!base) base = cargar()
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
      return quien ? `${quien} ya lo tomó.` : 'Ya tiene repartidor.'
    case 'aceptado':
      return quien ? `${quien} aceptó el envío.` : 'El repartidor aceptó.'
    case 'recogido':
      return quien ? `${quien} ya tiene el paquete.` : 'El paquete ya se recogió.'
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
    creado_en: momento,
    actualizado_en: momento,
  }
  envio.estado_texto = textoEstado(envio)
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
  envio.actualizado_en = ahoraIso()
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
  return structuredClone(envio)
}

export function direccionDesde(lugar: {
  label: string
  address: string
  lat: number
  lng: number
}): Direccion {
  return {
    barrio: lugar.label,
    direccion: lugar.address,
    referencia: null,
    lat: lugar.lat,
    lng: lugar.lng,
  }
}
