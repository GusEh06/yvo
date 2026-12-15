export class ApiError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ApiError'
  }
}

/** Quita el código del servidor («CONFLICTO: ...») y deja solo la frase para quien usa la web. */
export function textoDeError(reason: unknown, respaldo: string) {
  if (!(reason instanceof Error) || !reason.message) return respaldo
  return reason.message.replace(/^[A-Z_]{4,}: /, '')
}
