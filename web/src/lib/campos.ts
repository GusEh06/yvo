/** Utilidades puras de los controles de formulario (Select y Calendar de shadcn). */

/** Radix Select no acepta un valor vacío; «Todos» viaja como este centinela y vuelve a '' antes de filtrar. */
export const VALOR_TODOS = '__todos'

export function aSelect(valor: string): string {
  return valor === '' ? VALOR_TODOS : valor
}

export function deSelect(valor: string): string {
  return valor === VALOR_TODOS ? '' : valor
}

/** 'aaaa-mm-dd' (lo que va al API) a fecha local, o null si no es válida. */
export function fechaDeIso(iso: string | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '')
  if (!m) return null
  const fecha = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(fecha.getTime()) ? null : fecha
}

/** Fecha local a 'aaaa-mm-dd', el mismo formato que daba el input date nativo. */
export function isoDeFecha(fecha: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`
}

/** 'aaaa-mm-dd' a 'dd/mm/aaaa' para mostrar. */
export function fechaVisible(iso: string): string {
  const fecha = fechaDeIso(iso)
  if (!fecha) return ''
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${dos(fecha.getDate())}/${dos(fecha.getMonth() + 1)}/${fecha.getFullYear()}`
}
