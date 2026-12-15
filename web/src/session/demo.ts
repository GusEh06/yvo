import { ApiError } from '@/api/errors'
import type { Registro, RolUsuario, Sesion, Usuario } from '@/contrato/tipos'

/** La clave de todas las cuentas de la demo (specs/api.md, usuarios de la demo). */
export const CLAVE_DEMO = 'clave-demo-123'

const TOKEN_DEMO = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.demo'
const NEGOCIO_DEMO = 'b2000001-0000-4000-8000-000000000001'
const SUCURSAL_OBARRIO = 'c3000001-0000-4000-8000-000000000001'

function usuario(datos: Omit<Usuario, 'estado' | 'negocio_id' | 'sucursal_ids' | 'creado_en'> & Partial<Usuario>): Usuario {
  return { estado: 'activo', negocio_id: null, sucursal_ids: [], creado_en: '2026-12-01T09:00:00-05:00', ...datos }
}

/** Una cuenta por rol, con los ids y correos de specs/api.md. Con VITE_USE_MOCKS son las que entran. */
export const USUARIOS_DEMO: readonly Usuario[] = [
  usuario({ id: 'a1000001-0000-4000-8000-000000000001', nombre: 'María', apellido: 'Delgado', correo: 'maria@ejemplo.pa', telefono: '+50760001111', rol: 'persona' }),
  usuario({ id: 'a1000002-0000-4000-8000-000000000002', nombre: 'Ana', apellido: 'Pérez', correo: 'ana@ferreteriaelpuente.pa', telefono: '+50760002222', rol: 'negocio', negocio_id: NEGOCIO_DEMO }),
  usuario({ id: 'a1000003-0000-4000-8000-000000000003', nombre: 'Luis', apellido: 'Chen', correo: 'luis@ferreteriaelpuente.pa', telefono: '+50760003333', rol: 'sucursal', negocio_id: NEGOCIO_DEMO, sucursal_ids: [SUCURSAL_OBARRIO] }),
  usuario({ id: 'a1000004-0000-4000-8000-000000000004', nombre: 'José', apellido: 'Mendoza', correo: 'jose.mendoza@yvo.pa', telefono: '+50760006666', rol: 'repartidor' }),
  usuario({ id: 'a1000005-0000-4000-8000-000000000005', nombre: 'Carla', apellido: 'Ruiz', correo: 'carla@yvo.pa', telefono: '+50760005555', rol: 'soporte' }),
  usuario({ id: 'a1000006-0000-4000-8000-000000000006', nombre: 'Admin', apellido: 'Yvo', correo: 'admin@yvo.pa', telefono: '+50760006667', rol: 'admin' }),
]

/** Cuentas creadas con el registro del mock. Viven mientras la pestaña esté abierta. */
const creadas: Usuario[] = []

function sesionDe(quien: Usuario): Sesion {
  return {
    token_acceso: TOKEN_DEMO,
    token_actualizacion: 'demo-actualizacion-' + quien.id.slice(0, 8),
    expira_en: 3600,
    tipo_token: 'Bearer',
    usuario: { ...quien },
  }
}

function porCorreo(correo: string) {
  const buscado = correo.trim().toLowerCase()
  return [...USUARIOS_DEMO, ...creadas].find((item) => item.correo.toLowerCase() === buscado) ?? null
}

/** Login del mock: la clave del contrato y el correo de una cuenta de la demo (o una creada aquí). */
export function sesionDemo(correo: string, contrasena: string): Sesion {
  const quien = porCorreo(correo)
  if (!quien || contrasena !== CLAVE_DEMO) throw new ApiError('Correo o contraseña no cuadran.')
  return sesionDe(quien)
}

export function registroDemo(pedido: Registro): Sesion {
  if (porCorreo(pedido.correo)) throw new ApiError('CONFLICTO: Ese correo ya tiene cuenta. Entra con él.')
  const rol: RolUsuario = pedido.tipo
  const nuevo = usuario({
    id: 'a1' + Math.random().toString(16).slice(2, 8).padEnd(6, '0') + '-0000-4000-8000-000000000099',
    nombre: pedido.nombre,
    apellido: pedido.apellido,
    correo: pedido.correo,
    telefono: pedido.telefono,
    rol,
    negocio_id: pedido.tipo === 'negocio' ? NEGOCIO_DEMO : null,
    creado_en: new Date().toISOString(),
  })
  creadas.push(nuevo)
  return sesionDe(nuevo)
}
