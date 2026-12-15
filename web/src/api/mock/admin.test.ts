import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/errors'
import { createMockApi } from '@/api/mock/adapter'
import { actualizarRepartidorMock, crearUsuarioMock, listarUsuariosMock, reiniciarAdminMock } from '@/api/mock/admin'
import { CLAVE_DEMO, sesionDemo } from '@/session/demo'
import { guardarSesion } from '@/session/sesion'

const memory = new Map<string, string>()

function entrarComo(correo: string) {
  guardarSesion(sesionDemo(correo, CLAVE_DEMO))
}

const PEDIDO = { rol: 'soporte' as const, nombre: 'Rosa', apellido: 'Vidal', correo: 'rosa@yvo.pa', telefono: '+50760009999', contrasena: 'clave-demo-123' }

beforeEach(() => {
  memory.clear()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value)
    },
    removeItem: (key: string) => memory.delete(key),
  })
  reiniciarAdminMock()
})

describe('permisos: las rutas de admin son solo de admin', () => {
  it.each(['maria@ejemplo.pa', 'ana@ferreteriaelpuente.pa', 'luis@ferreteriaelpuente.pa', 'jose.mendoza@yvo.pa', 'carla@yvo.pa'])('%s recibe 403 en las tres', (correo) => {
    entrarComo(correo)
    for (const llamar of [() => listarUsuariosMock(), () => crearUsuarioMock(PEDIDO), () => actualizarRepartidorMock('a1000010-0000-4000-8000-000000000010', { estado: 'activo' })]) {
      try {
        llamar()
        expect.unreachable()
      } catch (error) {
        expect(error).toBeInstanceOf(ApiError)
        expect(error).toMatchObject({ estado: 403, codigo: 'PROHIBIDO', message: 'No puedes hacer eso con tu cuenta.' })
      }
    }
  })

  it('sin sesión tampoco', () => {
    expect(() => listarUsuariosMock()).toThrow('No puedes hacer eso con tu cuenta.')
  })
})

describe('listar usuarios', () => {
  beforeEach(() => entrarComo('admin@yvo.pa'))

  it('trae las cuentas de la demo y dos repartidores pendientes', () => {
    const todos = listarUsuariosMock()
    expect(todos.length).toBeGreaterThanOrEqual(8)
    expect(listarUsuariosMock({ estado: 'pendiente' }).map((u) => u.nombre)).toEqual(['Diego', 'Marisol'])
    expect(listarUsuariosMock({ rol: 'repartidor' })).toHaveLength(3)
    expect(listarUsuariosMock({ rol: 'repartidor', estado: 'activo' }).map((u) => u.nombre)).toEqual(['José'])
    expect(listarUsuariosMock({ rol: 'admin', estado: 'pendiente' })).toEqual([])
  })

  it('devuelve copias: cambiar lo devuelto no cambia el mock', () => {
    listarUsuariosMock()[0].nombre = 'Otro'
    expect(listarUsuariosMock()[0].nombre).not.toBe('Otro')
  })
})

describe('crear soporte o admin', () => {
  beforeEach(() => entrarComo('admin@yvo.pa'))

  it('crea la cuenta activa y aparece en la lista', () => {
    const creado = crearUsuarioMock(PEDIDO)
    expect(creado).toMatchObject({ rol: 'soporte', estado: 'activo', correo: 'rosa@yvo.pa', negocio_id: null, sucursal_ids: [] })
    expect(listarUsuariosMock({ rol: 'soporte' }).map((u) => u.correo)).toContain('rosa@yvo.pa')
    expect(creado).not.toHaveProperty('contrasena')
  })

  it('un correo repetido es 409, sin importar mayúsculas', () => {
    crearUsuarioMock(PEDIDO)
    expect(() => crearUsuarioMock({ ...PEDIDO, correo: 'ROSA@yvo.pa', telefono: '+50760001234' })).toThrow(
      expect.objectContaining({ estado: 409, codigo: 'CONFLICTO', message: 'Ese correo ya tiene cuenta.' }),
    )
    expect(() => crearUsuarioMock({ ...PEDIDO, correo: 'carla@yvo.pa', telefono: '+50760001234' })).toThrow('Ese correo ya tiene cuenta.')
  })

  it('un celular repetido es 409', () => {
    expect(() => crearUsuarioMock({ ...PEDIDO, telefono: '+50760005555' })).toThrow(expect.objectContaining({ estado: 409, message: 'Ese teléfono ya tiene cuenta.' }))
  })

  it('una contraseña corta es 422 con el campo', () => {
    expect(() => crearUsuarioMock({ ...PEDIDO, contrasena: 'corta' })).toThrow(
      expect.objectContaining({ estado: 422, codigo: 'VALIDACION', detalles: { campos: [{ campo: 'contrasena', mensaje: 'La contraseña necesita entre 8 y 72 caracteres.' }] } }),
    )
  })

  it('no crea persona, negocio ni repartidor por aquí', () => {
    for (const rol of ['persona', 'negocio', 'repartidor', 'sucursal'] as const) {
      expect(() => crearUsuarioMock({ ...PEDIDO, rol: rol as never })).toThrow(expect.objectContaining({ estado: 422 }))
    }
  })
})

describe('aprobar y suspender repartidores', () => {
  const DIEGO = 'a1000010-0000-4000-8000-000000000010'
  beforeEach(() => entrarComo('admin@yvo.pa'))

  it('activar a uno pendiente lo deja activo y disponible', () => {
    const perfil = actualizarRepartidorMock(DIEGO, { estado: 'activo', estado_operativo: 'disponible' })
    expect(perfil).toMatchObject({ usuario_id: DIEGO, nombre: 'Diego', vehiculo: 'moto', estado_operativo: 'disponible' })
    expect(listarUsuariosMock({ rol: 'repartidor', estado: 'activo' }).map((u) => u.nombre)).toEqual(['José', 'Diego'])
    expect(listarUsuariosMock({ estado: 'pendiente' }).map((u) => u.nombre)).toEqual(['Marisol'])
  })

  it('suspender y reactivar', () => {
    actualizarRepartidorMock(DIEGO, { estado: 'activo' })
    expect(actualizarRepartidorMock(DIEGO, { estado: 'suspendido', estado_operativo: 'fuera_de_turno' }).estado_operativo).toBe('fuera_de_turno')
    expect(listarUsuariosMock({ estado: 'suspendido' }).map((u) => u.nombre)).toEqual(['Diego'])
    actualizarRepartidorMock(DIEGO, { estado: 'activo', estado_operativo: 'disponible' })
    expect(listarUsuariosMock({ estado: 'suspendido' })).toEqual([])
  })

  it('un id que no es de un repartidor es 404', () => {
    expect(() => actualizarRepartidorMock('no-existe', { estado: 'activo' })).toThrow(expect.objectContaining({ estado: 404 }))
    expect(() => actualizarRepartidorMock('a1000001-0000-4000-8000-000000000001', { estado: 'activo' })).toThrow(expect.objectContaining({ estado: 404 }))
  })
})

describe('el adaptador del mock expone las tres', () => {
  it('pasa por YvoApi', async () => {
    vi.useFakeTimers()
    try {
      entrarComo('admin@yvo.pa')
      const api = createMockApi()
      const lista = api.listarUsuarios({ estado: 'pendiente' })
      await vi.advanceTimersByTimeAsync(300)
      expect((await lista).map((u) => u.nombre)).toEqual(['Diego', 'Marisol'])
      const perfil = api.actualizarRepartidor('a1000011-0000-4000-8000-000000000011', { estado: 'activo' })
      await vi.advanceTimersByTimeAsync(300)
      expect((await perfil).nombre).toBe('Marisol')
      const creado = api.crearUsuario({ ...PEDIDO, rol: 'admin' })
      await vi.advanceTimersByTimeAsync(400)
      expect((await creado).rol).toBe('admin')
    } finally {
      vi.useRealTimers()
    }
  })
})
