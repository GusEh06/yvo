import type { Envio, EstadoEnvio, Negocio, ResumenMensual } from '@/contrato/tipos'
import { formatMoney } from '@/lib/format'

const NOMBRES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

export const SUCURSAL_OBARRIO = 'c3000001-0000-4000-8000-000000000001'

export const NEGOCIO_DEMO: Negocio = {
  id: 'b2000001-0000-4000-8000-000000000001',
  nombre_comercial: 'Ferretería El Puente',
  ruc: '1555555-1-555555',
  modo_facturacion: 'mensual',
  correo_facturacion: 'facturas@ferreteriaelpuente.pa',
  dueno_id: 'a1000002-0000-4000-8000-000000000002',
}

export function mesPanama(fecha: Date) {
  const dia = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Panama',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(fecha)
  return dia.slice(0, 7)
}

export function mesAnterior(mes: string) {
  const [anio, numero] = mes.split('-').map(Number)
  const fecha = new Date(Date.UTC(anio, numero - 2, 1))
  const siguienteAnio = fecha.getUTCFullYear()
  const siguienteMes = String(fecha.getUTCMonth() + 1).padStart(2, '0')
  return `${siguienteAnio}-${siguienteMes}`
}

export function nombreMes(mes: string) {
  const indice = Number(mes.slice(5, 7)) - 1
  return NOMBRES[indice] ?? mes
}

export function diaPanama(iso: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Panama',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso))
}

/** Primer día del mes siguiente, como YYYY-MM-DD. Diciembre pasa a enero del año que sigue. */
export function primerDiaDelMesSiguiente(mes: string) {
  const [anio, numero] = mes.split('-').map(Number)
  const fecha = new Date(Date.UTC(anio, numero, 1))
  const siguienteMes = String(fecha.getUTCMonth() + 1).padStart(2, '0')
  return String(fecha.getUTCFullYear()) + '-' + siguienteMes + '-01'
}

/** Último día real del mes (28, 29, 30 o 31): el día antes del primero del mes siguiente. */
export function ultimoDiaDelMes(mes: string) {
  const [anio, numero] = mes.split('-').map(Number)
  const fecha = new Date(Date.UTC(anio, numero, 0))
  return mes + '-' + String(fecha.getUTCDate()).padStart(2, '0')
}

/**
 * Según specs/business-rules.md, el gasto del mes suma el monto de todos los envíos con
 * `confirmado_en` dentro del mes (hora de Panamá) y estado distinto de `cancelado`.
 * Un confirmado cuenta. Uno solo cotizado no tiene `confirmado_en`, así que queda fuera.
 */
export function cuentaDelMes(envios: Pick<Envio, 'estado' | 'monto_total' | 'confirmado_en'>[], mes: string) {
  const propios = envios.filter(
    (envio) =>
      envio.estado !== 'cancelado' &&
      envio.confirmado_en != null &&
      mesPanama(new Date(envio.confirmado_en)) === mes,
  )
  const centavos = propios.reduce((suma, envio) => suma + Math.round(Number(envio.monto_total ?? 0) * 100), 0)
  return { monto: (centavos / 100).toFixed(2), envios: propios.length }
}

export function armarResumen(mes: string, envios: Pick<Envio, 'estado' | 'monto_total' | 'confirmado_en'>[]): ResumenMensual {
  const cuenta = cuentaDelMes(envios, mes)
  return {
    mes,
    moneda: 'PAB',
    monto_total: cuenta.monto,
    envios_contados: cuenta.envios,
    por_sucursal: [
      {
        sucursal_id: SUCURSAL_OBARRIO,
        nombre: 'Obarrio',
        monto: cuenta.monto,
        envios: cuenta.envios,
      },
    ],
  }
}

/** Una sola sucursal. Si el API manda más, el panel usa la primera y no ofrece un filtro. */
export function sucursalDelPanel(resumen: ResumenMensual) {
  return resumen.por_sucursal[0] ?? null
}

export function textoComparacion(actual: string, anterior: string, nombreAnterior: string) {
  const diferencia = Math.round((Number(actual) - Number(anterior)) * 100) / 100
  if (diferencia === 0) return `Igual que en ${nombreAnterior}.`
  if (diferencia > 0) return `Van ${formatMoney(diferencia)} más que en ${nombreAnterior}.`
  return `Van ${formatMoney(Math.abs(diferencia))} menos que en ${nombreAnterior}.`
}

export function filtrarEnvios(
  envios: Envio[],
  filtro: { estado?: EstadoEnvio | ''; desde?: string; hasta?: string; q?: string } = {},
) {
  const consulta = filtro.q?.trim().toUpperCase() ?? ''
  return envios.filter((envio) => {
    if (filtro.estado && envio.estado !== filtro.estado) return false
    const dia = diaPanama(envio.creado_en)
    if (filtro.desde && dia < filtro.desde) return false
    if (filtro.hasta && dia > filtro.hasta) return false
    if (consulta && !envio.codigo.toUpperCase().includes(consulta)) return false
    return true
  })
}
