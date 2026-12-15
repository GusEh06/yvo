/** Cuánto se espera después de la última tecla antes de buscar. */
export const RETRASO_BUSQUEDA_MS = 300

export type ConRetraso<A extends unknown[]> = ((...args: A) => void) & {
  /** Descarta la llamada pendiente, si hay. */
  cancelar: () => void
}

/**
 * Llama a `accion` una sola vez, `ms` milisegundos después de la última llamada, con los argumentos de esa última.
 * Sirve para no pedir al servidor en cada tecla.
 */
export function conRetraso<A extends unknown[]>(accion: (...args: A) => void, ms: number = RETRASO_BUSQUEDA_MS): ConRetraso<A> {
  let espera: ReturnType<typeof setTimeout> | undefined
  const cancelar = () => {
    if (espera !== undefined) clearTimeout(espera)
    espera = undefined
  }
  const llamar = (...args: A) => {
    cancelar()
    espera = setTimeout(() => {
      espera = undefined
      accion(...args)
    }, ms)
  }
  return Object.assign(llamar, { cancelar })
}
