import type { Envio, EstadoEnvio, Negocio, ResumenMensual } from '@/contrato/tipos'
import { formatMoney } from '@/lib/format'
import { diaPanama, nombreMes, ultimoDiaDelMes } from '@/negocio/gasto'

/** Los estados en que el envío todavía anda por la calle. Entregado y cancelado ya se cerraron; borrador y cotizado no se confirmaron. */
export const ESTADOS_EN_MARCHA: readonly EstadoEnvio[] = ['confirmado', 'asignado', 'aceptado', 'recogido', 'en_camino']

export function enMarcha(envio: Pick<Envio, 'estado'>) {
  return ESTADOS_EN_MARCHA.includes(envio.estado)
}

/** Lo más nuevo primero. No toca la lista que recibe. */
export function masRecientesPrimero<T extends Pick<Envio, 'creado_en'>>(envios: readonly T[]) {
  return [...envios].sort((a, b) => Date.parse(b.creado_en) - Date.parse(a.creado_en))
}

export type DiaDelMes = {
  /** 1 a 31. */
  dia: number
  /** Cuántos envíos cuentan ese día, con la misma regla que la cuenta del mes. */
  envios: number
  hoy: boolean
  /** Todavía no llega. */
  futuro: boolean
}

/**
 * Un renglón por día del mes. Cuenta lo mismo que la cuenta del mes (specs/business-rules.md):
 * envíos con `confirmado_en` dentro del mes, en hora de Panamá, y que no estén cancelados.
 * `hoy` es AAAA-MM-DD en Panamá.
 */
export function enviosPorDia(envios: readonly Pick<Envio, 'estado' | 'confirmado_en'>[], mes: string, hoy: string): DiaDelMes[] {
  const total = Number(ultimoDiaDelMes(mes).slice(8, 10))
  const cuenta = new Array<number>(total).fill(0)
  for (const envio of envios) {
    if (envio.estado === 'cancelado' || !envio.confirmado_en) continue
    const dia = diaPanama(envio.confirmado_en)
    if (dia.slice(0, 7) !== mes) continue
    cuenta[Number(dia.slice(8, 10)) - 1] += 1
  }
  return cuenta.map((envios, indice) => {
    const fecha = mes + '-' + String(indice + 1).padStart(2, '0')
    return { dia: indice + 1, envios, hoy: fecha === hoy, futuro: fecha > hoy }
  })
}

function plural(cantidad: number, uno: string, varios: string) {
  return cantidad === 1 ? uno : varios
}

/** La frase que acompaña a los cuadritos: cuántos días con envíos, de cuántos que van. */
export function fraseDelRitmo(dias: readonly DiaDelMes[], mes: string) {
  const mesTexto = nombreMes(mes)
  const corridos = dias.filter((dia) => !dia.futuro)
  const conEnvios = corridos.filter((dia) => dia.envios > 0).length
  if (corridos.length === 0) return `${mesTexto} todavía no empieza.`
  if (conEnvios === 0) return `Todavía no mandas nada en ${mesTexto}.`
  const textoDias = `${corridos.length} ${plural(corridos.length, 'día', 'días')}`
  if (corridos.length === dias.length) return `Mandaste envíos en ${conEnvios} de los ${textoDias} de ${mesTexto}.`
  return `Mandaste envíos en ${conEnvios} de los ${textoDias} que van de ${mesTexto}.`
}

export function mayorDelDia(dias: readonly DiaDelMes[]) {
  return dias.reduce((mayor, dia) => Math.max(mayor, dia.envios), 0)
}

/** «Este mes llevas B/. 13.00.» partido para poder pintar el monto aparte. */
export function fraseDelGasto(resumen: Pick<ResumenMensual, 'monto_total'>) {
  return { antes: 'Este mes llevas', monto: formatMoney(Number(resumen.monto_total)), despues: '.' }
}

export function textoEnviosContados(cantidad: number) {
  if (cantidad === 0) return 'Todavía no confirmas ningún envío este mes.'
  return cantidad === 1 ? '1 envío ya cuenta.' : `${cantidad} envíos ya cuentan.`
}

export function textoFacturacion(negocio: Pick<Negocio, 'modo_facturacion' | 'correo_facturacion'>) {
  return negocio.modo_facturacion === 'mensual'
    ? `Se factura una vez al mes, a ${negocio.correo_facturacion}.`
    : `Cada envío se factura al confirmarlo, a ${negocio.correo_facturacion}.`
}

export type ParteDeSucursal = {
  sucursal_id: string
  nombre: string
  monto: string
  envios: number
  /** De 0 a 1: cuánto del gasto del mes es de esta sucursal. */
  parte: number
}

/** La que más gasta primero; si empatan, por nombre. */
export function repartoPorSucursal(resumen: Pick<ResumenMensual, 'monto_total' | 'por_sucursal'>): ParteDeSucursal[] {
  const total = Number(resumen.monto_total)
  return resumen.por_sucursal
    .map((sucursal) => ({
      ...sucursal,
      parte: total > 0 ? Math.min(1, Math.max(0, Number(sucursal.monto) / total)) : 0,
    }))
    .sort((a, b) => Number(b.monto) - Number(a.monto) || a.nombre.localeCompare(b.nombre, 'es'))
}

export function textoDeSucursal(envios: number) {
  if (envios === 0) return 'Sin envíos este mes.'
  return envios === 1 ? '1 envío este mes.' : `${envios} envíos este mes.`
}

export function textoEnMarcha(cantidad: number) {
  if (cantidad === 0) return 'Nada en marcha ahora.'
  return cantidad === 1 ? '1 envío en marcha.' : `${cantidad} envíos en marcha.`
}

export function ruta(envio: Pick<Envio, 'origen' | 'destino'>) {
  return `${envio.origen.barrio} → ${envio.destino.barrio}`
}

/** Ruta del seguimiento público del envío, o null si todavía no tiene token. */
export function enlaceDeSeguimiento(envio: Pick<Envio, 'token_rastreo'>) {
  return envio.token_rastreo ? '/r/' + encodeURIComponent(envio.token_rastreo) : null
}

/** Etiqueta llana del estado para la tabla y las insignias. */
export function etiquetaDeEstado(estado: EstadoEnvio) {
  const textos: Partial<Record<EstadoEnvio, string>> = {
    borrador: 'Borrador',
    cotizado: 'Cotizado',
    confirmado: 'Confirmado',
    asignado: 'Asignado',
    aceptado: 'Aceptado',
    recogido: 'Recogido',
    en_camino: 'En camino',
    entregado: 'Entregado',
    cancelado: 'Cancelado',
  }
  const texto = textos[estado] ?? estado.replace(/_/g, ' ')
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/** «15 dic», en hora de Panamá. */
export function fechaCorta(iso: string) {
  return new Intl.DateTimeFormat('es-PA', { day: 'numeric', month: 'short', timeZone: 'America/Panama' })
    .format(new Date(iso))
    .replace('.', '')
}

export function textoDelHistorial(cantidad: number) {
  if (cantidad === 0) return 'No hay envíos con ese filtro.'
  return cantidad === 1 ? '1 envío.' : `${cantidad} envíos.`
}
