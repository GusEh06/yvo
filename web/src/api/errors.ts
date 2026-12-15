export type DetallesError = Record<string, unknown>

type Extra = { codigo?: string; estado?: number; detalles?: DetallesError | null }

/**
 * Error del API o del mock. El mensaje está en español de Panamá y se puede mostrar tal cual.
 * El mock antepone el código a la frase («CONFLICTO: ...»); aquí se lee de ahí si no viene aparte.
 */
export class ApiError extends Error {
  readonly codigo: string | null
  readonly estado: number | null
  readonly detalles: DetallesError | null

  constructor(message: string, extra: Extra = {}) {
    super(message)
    this.name = 'ApiError'
    this.codigo = extra.codigo ?? /^([A-Z_]{4,}): /.exec(message)?.[1] ?? null
    this.estado = extra.estado ?? null
    this.detalles = extra.detalles ?? null
  }
}

/** ¿Es un error del contrato con alguno de estos códigos? */
export function esErrorDe(reason: unknown, ...codigos: string[]) {
  return reason instanceof ApiError && reason.codigo !== null && codigos.includes(reason.codigo)
}

/** Quita el código del servidor («CONFLICTO: ...») y deja solo la frase para quien usa la web. */
export function textoDeError(reason: unknown, respaldo: string) {
  if (!(reason instanceof Error) || !reason.message) return respaldo
  return reason.message.replace(/^[A-Z_]{4,}: /, '')
}
