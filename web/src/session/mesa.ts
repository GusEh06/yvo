import { borrar, leer, escribir } from '@/session/almacen'

export type RolMesa = 'soporte' | 'admin'

const CLAVE = 'yvo.mesa'

export function rolMesa(): RolMesa | null {
  const valor = leer(CLAVE)
  if (valor === 'soporte' || valor === 'admin') return valor
  return null
}

export function entrarMesa(rol: RolMesa) {
  escribir(CLAVE, rol)
}

export function salirMesa() {
  borrar(CLAVE)
}
