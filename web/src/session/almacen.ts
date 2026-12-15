/** Usuario, rol y tokens viven aquí, en la misma sesión del navegador. No usa localStorage. */
export function caja() {
  if (typeof sessionStorage === 'undefined') return null
  return sessionStorage
}

export function leer(clave: string) {
  try {
    return caja()?.getItem(clave) ?? null
  } catch {
    return null
  }
}

export function escribir(clave: string, valor: string) {
  try {
    caja()?.setItem(clave, valor)
  } catch {
    /* la mesa sigue en memoria */
  }
}

export function borrar(clave: string) {
  try {
    caja()?.removeItem(clave)
  } catch {
    /* no había nada que borrar */
  }
}
