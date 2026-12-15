import { ApiError } from '@/api/errors'
import type { CambioRepartidor, CrearUsuarioInterno, FiltroUsuarios, PerfilRepartidor } from '@/contrato/admin'
import type { Usuario } from '@/contrato/tipos'
import { USUARIOS_DEMO } from '@/session/demo'
import { usuarioActual } from '@/session/sesion'

function repartidor(id: string, nombre: string, apellido: string, correo: string, telefono: string, creado: string): Usuario {
  return { id, nombre, apellido, correo, telefono, rol: 'repartidor', estado: 'pendiente', negocio_id: null, sucursal_ids: [], creado_en: creado }
}

/** Repartidores que se registraron desde la app y esperan al admin (AC-04). Solo existen en el mock. */
const PENDIENTES: readonly Usuario[] = [
  repartidor('a1000010-0000-4000-8000-000000000010', 'Diego', 'Castillo', 'diego.castillo@ejemplo.pa', '+50760007777', '2026-12-14T16:20:00-05:00'),
  repartidor('a1000011-0000-4000-8000-000000000011', 'Marisol', 'Ortega', 'marisol.ortega@ejemplo.pa', '+50760008888', '2026-12-15T08:45:00-05:00'),
]

const PERFILES: Record<string, Pick<PerfilRepartidor, 'vehiculo' | 'placa'>> = {
  'a1000004-0000-4000-8000-000000000004': { vehiculo: 'moto', placa: 'M123456' },
  'a1000010-0000-4000-8000-000000000010': { vehiculo: 'moto', placa: 'M204518' },
  'a1000011-0000-4000-8000-000000000011': { vehiculo: 'bici', placa: 'B-0021' },
}

let cuentas: Usuario[] = []

export function reiniciarAdminMock() {
  cuentas = [...USUARIOS_DEMO, ...PENDIENTES].map((usuario) => ({ ...usuario }))
}
reiniciarAdminMock()

/** Lo mismo que el API: estas rutas son solo de admin. */
function soloAdmin() {
  if (usuarioActual()?.rol !== 'admin') {
    throw new ApiError('No puedes hacer eso con tu cuenta.', { codigo: 'PROHIBIDO', estado: 403 })
  }
}

export function listarUsuariosMock(filtro: FiltroUsuarios = {}): Usuario[] {
  soloAdmin()
  return cuentas
    .filter((usuario) => (!filtro.rol || usuario.rol === filtro.rol) && (!filtro.estado || usuario.estado === filtro.estado))
    .map((usuario) => ({ ...usuario }))
}

function falla(campo: string, mensaje: string) {
  return new ApiError(mensaje, { codigo: 'VALIDACION', estado: 422, detalles: { campos: [{ campo, mensaje }] } })
}

export function crearUsuarioMock(pedido: CrearUsuarioInterno): Usuario {
  soloAdmin()
  if (pedido.rol !== 'soporte' && pedido.rol !== 'admin') throw falla('rol', 'Ese tipo de cuenta no se crea por aquí.')
  if (pedido.contrasena.length < 8) throw falla('contrasena', 'La contraseña necesita entre 8 y 72 caracteres.')
  const correo = pedido.correo.trim().toLowerCase()
  if (cuentas.some((usuario) => usuario.correo.toLowerCase() === correo)) {
    throw new ApiError('Ese correo ya tiene cuenta.', { codigo: 'CONFLICTO', estado: 409 })
  }
  if (cuentas.some((usuario) => usuario.telefono === pedido.telefono)) {
    throw new ApiError('Ese teléfono ya tiene cuenta.', { codigo: 'CONFLICTO', estado: 409 })
  }
  const nuevo: Usuario = {
    id: 'a1' + String(cuentas.length + 100).padStart(6, '0') + '-0000-4000-8000-000000000' + String(cuentas.length + 100).padStart(3, '0'),
    nombre: pedido.nombre,
    apellido: pedido.apellido,
    correo: pedido.correo.trim(),
    telefono: pedido.telefono,
    rol: pedido.rol,
    estado: 'activo',
    negocio_id: null,
    sucursal_ids: [],
    creado_en: new Date().toISOString(),
  }
  cuentas.push(nuevo)
  return { ...nuevo }
}

export function actualizarRepartidorMock(usuarioId: string, cambio: CambioRepartidor): PerfilRepartidor {
  soloAdmin()
  const usuario = cuentas.find((item) => item.id === usuarioId && item.rol === 'repartidor')
  if (!usuario) throw new ApiError('No encontramos a ese repartidor.', { codigo: 'NO_ENCONTRADO', estado: 404 })
  if (cambio.estado) usuario.estado = cambio.estado
  const operativo = cambio.estado_operativo ?? (usuario.estado === 'activo' ? 'disponible' : 'pendiente')
  const perfil = PERFILES[usuario.id] ?? { vehiculo: 'moto', placa: 'M000000' }
  return { usuario_id: usuario.id, nombre: usuario.nombre, ...perfil, estado_operativo: operativo }
}
