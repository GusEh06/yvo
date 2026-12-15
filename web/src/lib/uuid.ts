/**
 * UUID v4 para las llaves de idempotencia. `crypto.randomUUID` solo existe en contexto seguro (HTTPS o localhost):
 * abriendo la demo por HTTP desde otro equipo de la red no está. Entonces se arma con `getRandomValues`, y si
 * tampoco hay, con `Math.random` (sirve de llave de reintento, no de secreto).
 */
export function uuidV4(): string {
  const cripto = (globalThis as { crypto?: Partial<Crypto> }).crypto
  if (typeof cripto?.randomUUID === 'function') {
    try {
      return cripto.randomUUID()
    } catch {
      /* contexto no seguro: sigue el respaldo */
    }
  }
  const bytes = new Uint8Array(16)
  let lleno = false
  if (typeof cripto?.getRandomValues === 'function') {
    try {
      cripto.getRandomValues(bytes)
      lleno = true
    } catch {
      /* sigue el último recurso */
    }
  }
  if (!lleno) for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}
