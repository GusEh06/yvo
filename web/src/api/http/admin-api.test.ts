import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createHttpApi } from '@/api/http/adapter'
import { CLAVE_DEMO, sesionDemo } from '@/session/demo'
import { guardarSesion } from '@/session/sesion'

const memory = new Map<string, string>()

function datos(valor: unknown, status = 200, meta?: unknown) {
  return new Response(JSON.stringify({ datos: valor, meta }), { status, headers: { 'Content-Type': 'application/json' } })
}

function llamadas(mock: ReturnType<typeof vi.fn>) {
  return mock.mock.calls as [string, RequestInit][]
}

beforeEach(() => {
  memory.clear()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value)
    },
    removeItem: (key: string) => memory.delete(key),
  })
  vi.stubEnv('VITE_API_URL', 'http://api.test')
  vi.stubEnv('VITE_USE_MOCKS', 'false')
  guardarSesion({ ...sesionDemo('admin@yvo.pa', CLAVE_DEMO), token_acceso: 'acceso-admin' })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('rutas de admin en el adaptador HTTP', () => {
  it('GET /admin/usuarios manda los filtros rol y estado, con el Bearer', async () => {
    const fetchMock = vi.fn().mockResolvedValue(datos([], 200, { paginas: 1 }))
    vi.stubGlobal('fetch', fetchMock)
    await createHttpApi().listarUsuarios({ rol: 'repartidor', estado: 'pendiente' })
    const [url, init] = llamadas(fetchMock)[0]
    const direccion = new URL(url)
    expect(direccion.pathname).toBe('/api/v1/admin/usuarios')
    expect(direccion.searchParams.get('rol')).toBe('repartidor')
    expect(direccion.searchParams.get('estado')).toBe('pendiente')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer acceso-admin')
  })

  it('sin filtros no manda rol ni estado, y lee todas las páginas', async () => {
    const uno = { id: 'u1' }
    const dos = { id: 'u2' }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(datos([uno], 200, { paginas: 2 }))
      .mockResolvedValueOnce(datos([dos], 200, { paginas: 2 }))
    vi.stubGlobal('fetch', fetchMock)
    const usuarios = await createHttpApi().listarUsuarios({ rol: '', estado: '' })
    expect(usuarios).toEqual([uno, dos])
    const direccion = new URL(llamadas(fetchMock)[0][0])
    expect(direccion.searchParams.has('rol')).toBe(false)
    expect(direccion.searchParams.has('estado')).toBe(false)
    expect(direccion.searchParams.get('pagina')).toBe('1')
  })

  it('POST /admin/usuarios lleva el cuerpo del contrato y una Idempotency-Key', async () => {
    const pedido = { rol: 'soporte' as const, nombre: 'Carla', apellido: 'Ruiz', correo: 'carla@yvo.pa', telefono: '+50760005555', contrasena: 'clave-demo-123' }
    const fetchMock = vi.fn().mockResolvedValue(datos({ id: 'u9', ...pedido }, 201))
    vi.stubGlobal('fetch', fetchMock)
    const creado = await createHttpApi().crearUsuario(pedido)
    expect(creado.id).toBe('u9')
    const [url, init] = llamadas(fetchMock)[0]
    expect(url).toBe('http://api.test/api/v1/admin/usuarios')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual(pedido)
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBeTruthy()
  })

  it('PATCH /admin/repartidores/{id} lleva el cambio y devuelve el perfil', async () => {
    const perfil = { usuario_id: 'a1000010-0000-4000-8000-000000000010', nombre: 'Diego', vehiculo: 'moto', placa: 'M204518', estado_operativo: 'disponible' }
    const fetchMock = vi.fn().mockResolvedValue(datos(perfil))
    vi.stubGlobal('fetch', fetchMock)
    const resultado = await createHttpApi().actualizarRepartidor(perfil.usuario_id, { estado: 'activo', estado_operativo: 'disponible' })
    expect(resultado).toEqual(perfil)
    const [url, init] = llamadas(fetchMock)[0]
    expect(url).toBe('http://api.test/api/v1/admin/repartidores/' + perfil.usuario_id)
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({ estado: 'activo', estado_operativo: 'disponible' })
  })

  it('un 403 llega como error con la frase del servidor', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { codigo: 'PROHIBIDO', mensaje: 'No puedes hacer eso con tu cuenta.' } }), { status: 403 })),
    )
    await expect(createHttpApi().listarUsuarios()).rejects.toMatchObject({ estado: 403, message: 'No puedes hacer eso con tu cuenta.' })
  })

  it('un 422 del alta trae los campos para marcarlos', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { codigo: 'VALIDACION', mensaje: 'Revisa los campos marcados.', detalles: { campos: [{ campo: 'correo', mensaje: 'Ese correo no parece válido.' }] } } }), { status: 422 }),
      ),
    )
    await expect(
      createHttpApi().crearUsuario({ rol: 'admin', nombre: 'A', apellido: 'B', correo: 'x', telefono: '+50760000000', contrasena: '12345678' }),
    ).rejects.toMatchObject({ estado: 422, detalles: { campos: [{ campo: 'correo' }] } })
  })
})
