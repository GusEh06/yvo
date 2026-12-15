import type { EstadoOperativo, RolUsuario } from '@/contrato/tipos'

/**
 * `estado` de la cuenta, igual que en specs/data-model.md (tabla usuarios). La web solo
 * muestra `suspendido`: no hay acción para suspender ni para reactivar.
 */
export type EstadoCuenta = 'activo' | 'pendiente' | 'suspendido'

/** Filtros de GET /admin/usuarios. */
export type FiltroUsuarios = {
  rol?: RolUsuario | ''
  estado?: EstadoCuenta | ''
}

/** Quién se crea desde el admin: soporte y admin no se autoregistran (specs/business-rules.md). */
export type RolInterno = 'soporte' | 'admin'

/** Cuerpo de POST /admin/usuarios. */
export type CrearUsuarioInterno = {
  rol: RolInterno
  nombre: string
  apellido: string
  correo: string
  telefono: string
  contrasena: string
}

/** Cuerpo de PATCH /admin/repartidores/{usuario_id}. Aprobar es `estado: 'activo'`. */
export type CambioRepartidor = {
  estado?: 'activo'
  estado_operativo?: EstadoOperativo
}

/** El perfil que devuelve el PATCH: el mismo de GET /repartidor/yo. */
export type PerfilRepartidor = {
  usuario_id: string
  nombre: string
  vehiculo: string
  placa: string
  estado_operativo: EstadoOperativo
  es_simulado?: boolean
}

