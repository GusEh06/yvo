/** Por defecto hay mocks. Solo `false` o `0` piden el API real. */
export function usarMocks() {
  const flag = import.meta.env.VITE_USE_MOCKS
  if (flag === undefined || flag === '') return true
  return flag !== 'false' && flag !== '0'
}

export function apiBaseUrl() {
  const value = import.meta.env.VITE_API_URL?.replace(/\/$/, '')
  if (!value) throw new Error('Falta VITE_API_URL para usar el API real.')
  return value
}

/** Conserva la ruta de la base HTTP para que el socket y el REST coincidan. */
export function toWebsocketBase(httpBase: string) {
  const url = new URL(httpBase)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  const path = url.pathname.replace(/\/$/, '')
  return `${url.origin}${path === '/' ? '' : path}`
}

export function websocketOrigin() {
  return toWebsocketBase(apiBaseUrl())
}
