export type RolMesa = 'soporte' | 'admin'

const CLAVE = 'yvo.mesa'

export function rolMesa(): RolMesa | null {
  const valor = localStorage.getItem(CLAVE)
  if (valor === 'soporte' || valor === 'admin') return valor
  return null
}

export function entrarMesa(rol: RolMesa) {
  localStorage.setItem(CLAVE, rol)
}

export function salirMesa() {
  localStorage.removeItem(CLAVE)
}
