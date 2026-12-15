import type { Usuario } from '@/contrato/tipos'

/**
 * La sucursal desde la que se cotiza (specs/api.md: `sucursal_id` es obligatorio para `sucursal`, opcional para `negocio`, y la persona no lo manda).
 * - Rol `sucursal`: la que pida el pedido si es una de las suyas (`sucursal_ids` de la sesión); si no pide ninguna o pide una ajena, la primera de las suyas.
 * - Rol `negocio`: la que pida el pedido, o ninguna.
 * - Los demás roles: ninguna.
 */
export function sucursalParaCotizar(usuario: Pick<Usuario, 'rol' | 'sucursal_ids'> | null, pedida?: string | null) {
  if (!usuario) return undefined
  if (usuario.rol === 'negocio') return pedida || undefined
  if (usuario.rol !== 'sucursal') return undefined
  const propias = usuario.sucursal_ids ?? []
  return pedida && propias.includes(pedida) ? pedida : propias[0]
}
