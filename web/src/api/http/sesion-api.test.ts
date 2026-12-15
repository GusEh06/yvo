import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createHttpApi } from '@/api/http/adapter'
import { CLAVE_DEMO, sesionDemo } from '@/session/demo'
import { guardarSesion, MENSAJE_SESION, tokenAcceso, tokenActualizacion, tomarAvisoSesion, usuarioActual } from '@/session/sesion'

const memory = new Map<string, string>()

function datos(valor: unknown, status = 200) {
  return new Response(JSON.stringify({ datos: valor }), { status, headers: { 'Content-Type': 'application/json' } })
}

function sinPermiso(status = 401) {
  return new Response(JSON.stringify({ error: { codigo: 'TOKEN_VENCIDO', mensaje: 'El acceso expiró.' } }), { status })
}

function llamadas(mock: ReturnType<typeof vi.fn>) {
  return mock.mock.calls as [string, RequestInit][]
}

function auth(init: RequestInit) {
  return (init.headers as Record<string, string>).Authorization
}

function nueva(token: string, refresco: string) {
  const base = sesionDemo('ana@ferreteriaelpuente.pa', CLAVE_DEMO)
  return { ...base, token_acceso: token, token_actualizacion: refresco }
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
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('login, registro y yo', () => {
  it('login y registro van a su ruta sin token y devuelven la sesión', async () => {
    const sesion = sesionDemo('maria@ejemplo.pa', CLAVE_DEMO)
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(datos(sesion)))
    vi.stubGlobal('fetch', fetchMock)
    const api = createHttpApi()
    expect((await api.iniciarSesion('maria@ejemplo.pa', CLAVE_DEMO)).usuario.rol).toBe('persona')
    await api.registrar({ tipo: 'persona', nombre: 'María', apellido: 'Delgado', correo: 'maria@ejemplo.pa', telefono: '+50760001111', contrasena: CLAVE_DEMO })
    const [login, registro] = llamadas(fetchMock)
    expect(login[0]).toBe('http://api.test/api/v1/auth/login')
    expect(JSON.parse(String(login[1].body))).toEqual({ correo: 'maria@ejemplo.pa', contrasena: CLAVE_DEMO })
    expect(registro[0]).toBe('http://api.test/api/v1/auth/registro')
    expect(JSON.parse(String(registro[1].body)).tipo).toBe('persona')
    expect(auth(login[1])).toBeUndefined()
  })

  it('un correo repetido en el registro muestra lo que dice el servidor', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { codigo: 'CONFLICTO', mensaje: 'Ese correo ya tiene cuenta.' } }), { status: 409 })),
    )
    await expect(createHttpApi().registrar({ tipo: 'persona', nombre: 'A', apellido: 'B', correo: 'a@b.pa', telefono: '+50760001111', contrasena: 'x' })).rejects.toMatchObject({
      message: 'Ese correo ya tiene cuenta.',
      codigo: 'CONFLICTO',
    })
  })

  it('GET /auth/yo lleva el Bearer', async () => {
    guardarSesion(nueva('acceso-1', 'refresco-1'))
    const fetchMock = vi.fn().mockResolvedValue(datos(sesionDemo('ana@ferreteriaelpuente.pa', CLAVE_DEMO).usuario))
    vi.stubGlobal('fetch', fetchMock)
    const yo = await createHttpApi().obtenerYo()
    expect(yo.rol).toBe('negocio')
    const [url, init] = llamadas(fetchMock)[0]
    expect(url).toBe('http://api.test/api/v1/auth/yo')
    expect(auth(init)).toBe('Bearer acceso-1')
  })
})

describe('401: renovar con el token de actualización', () => {
  it('renueva una vez, guarda la sesión nueva y repite el pedido con el token nuevo', async () => {
    guardarSesion(nueva('acceso-viejo', 'refresco-viejo'))
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(sinPermiso())
      .mockResolvedValueOnce(datos(nueva('acceso-nuevo', 'refresco-nuevo')))
      .mockResolvedValueOnce(datos({ id: 'env_1' }))
    vi.stubGlobal('fetch', fetchMock)
    const envio = await createHttpApi().obtenerEnvio('env_1')
    expect(envio).toMatchObject({ id: 'env_1' })
    const [primero, renovar, repetido] = llamadas(fetchMock)
    expect(auth(primero[1])).toBe('Bearer acceso-viejo')
    expect(renovar[0]).toBe('http://api.test/api/v1/auth/refresh')
    expect(JSON.parse(String(renovar[1].body))).toEqual({ token_actualizacion: 'refresco-viejo' })
    expect(auth(repetido[1])).toBe('Bearer acceso-nuevo')
    expect(tokenAcceso()).toBe('acceso-nuevo')
    expect(tokenActualizacion()).toBe('refresco-nuevo')
    expect(usuarioActual()?.rol).toBe('negocio')
  })

  it('varios pedidos con 401 a la vez comparten una sola renovación', async () => {
    guardarSesion(nueva('acceso-viejo', 'refresco-viejo'))
    let renovaciones = 0
    const fetchMock = vi.fn().mockImplementation((url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        renovaciones += 1
        return Promise.resolve(datos(nueva('acceso-nuevo', 'refresco-nuevo')))
      }
      return Promise.resolve(auth(init) === 'Bearer acceso-nuevo' ? datos({ ok: true }) : sinPermiso())
    })
    vi.stubGlobal('fetch', fetchMock)
    const api = createHttpApi()
    await Promise.all([api.obtenerEnvio('a'), api.obtenerEnvio('b'), api.obtenerTicket('c')])
    expect(renovaciones).toBe(1)
  })

  it('si el token de actualización también venció, borra la sesión, deja el aviso y vuelve a la entrada', async () => {
    guardarSesion(nueva('acceso-viejo', 'refresco-viejo'))
    const assign = vi.fn()
    vi.stubGlobal('window', { location: { pathname: '/negocio', search: '', assign } })
    const fetchMock = vi.fn().mockResolvedValueOnce(sinPermiso()).mockResolvedValueOnce(sinPermiso())
    vi.stubGlobal('fetch', fetchMock)
    await expect(createHttpApi().obtenerNegocio()).rejects.toMatchObject({ message: MENSAJE_SESION, codigo: 'TOKEN_VENCIDO' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(tokenAcceso()).toBeNull()
    expect(tokenActualizacion()).toBeNull()
    expect(usuarioActual()).toBeNull()
    expect(tomarAvisoSesion()).toBe(MENSAJE_SESION)
    expect(assign).toHaveBeenCalledWith('/entrar?volver=%2Fnegocio')
  })

  it('si el pedido repetido vuelve a dar 401, no renueva otra vez: cierra la sesión', async () => {
    guardarSesion(nueva('acceso-viejo', 'refresco-viejo'))
    vi.stubGlobal('window', { location: { pathname: '/enviar', search: '', assign: vi.fn() } })
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(sinPermiso())
      .mockResolvedValueOnce(datos(nueva('acceso-nuevo', 'refresco-nuevo')))
      .mockResolvedValueOnce(sinPermiso())
    vi.stubGlobal('fetch', fetchMock)
    await expect(createHttpApi().obtenerEnvio('x')).rejects.toThrow(MENSAJE_SESION)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(tokenAcceso()).toBeNull()
  })

  it('si no hay red al renovar, no se cierra la sesión: se avisa de la conexión', async () => {
    guardarSesion(nueva('acceso-viejo', 'refresco-viejo'))
    const fetchMock = vi.fn().mockResolvedValueOnce(sinPermiso()).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(createHttpApi().obtenerEnvio('x')).rejects.toMatchObject({ codigo: 'SIN_CONEXION' })
    expect(tokenAcceso()).toBe('acceso-viejo')
  })

  it('un 401 del propio refresh o del login no intenta renovar', async () => {
    guardarSesion(nueva('acceso-viejo', 'refresco-viejo'))
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { codigo: 'NO_AUTENTICADO', mensaje: 'Correo o contraseña no cuadran.' } }), { status: 401 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(createHttpApi().iniciarSesion('a@b.pa', 'mala-clave')).rejects.toThrow('Correo o contraseña no cuadran.')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(tokenAcceso()).toBe('acceso-viejo')
  })
})

describe('salir', () => {
  it('manda el token de actualización a /auth/logout', async () => {
    guardarSesion(nueva('acceso-1', 'refresco-1'))
    const fetchMock = vi.fn().mockResolvedValue(datos({ cerrada: true }))
    vi.stubGlobal('fetch', fetchMock)
    await createHttpApi().salir()
    const [url, init] = llamadas(fetchMock)[0]
    expect(url).toBe('http://api.test/api/v1/auth/logout')
    expect(auth(init)).toBe('Bearer acceso-1')
    expect(JSON.parse(String(init.body))).toEqual({ token_actualizacion: 'refresco-1' })
  })

  it('sin red o con error del servidor no falla: el cierre local no espera', async () => {
    guardarSesion(nueva('acceso-1', 'refresco-1'))
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(createHttpApi().salir()).resolves.toBeUndefined()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sinPermiso()))
    await expect(createHttpApi().salir()).resolves.toBeUndefined()
  })

  it('sin token de actualización no llama a nada', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await createHttpApi().salir()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('la sucursal cotiza desde su sucursal', () => {
  it('el rol sucursal manda su sucursal_id; negocio y persona no mandan nada', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(datos({ id: 'cot_1' }, 201)))
    vi.stubGlobal('fetch', fetchMock)
    const pedido = { origen: {}, destino: {}, tamano: 'sobre', valor_declarado: '0.00', quiere_seguro: false } as never
    const api = createHttpApi()

    guardarSesion(sesionDemo('luis@ferreteriaelpuente.pa', CLAVE_DEMO))
    await api.cotizar(pedido)
    guardarSesion(sesionDemo('ana@ferreteriaelpuente.pa', CLAVE_DEMO))
    await api.cotizar(pedido)
    guardarSesion(sesionDemo('maria@ejemplo.pa', CLAVE_DEMO))
    await api.cotizar(pedido)

    const cuerpos = llamadas(fetchMock).map(([, init]) => JSON.parse(String(init.body)) as Record<string, unknown>)
    expect(cuerpos[0].sucursal_id).toBe('c3000001-0000-4000-8000-000000000001')
    expect(cuerpos[1]).not.toHaveProperty('sucursal_id')
    expect(cuerpos[2]).not.toHaveProperty('sucursal_id')
  })
})


describe('la sucursal con varias sucursales', () => {
  const A = 'c3000001-0000-4000-8000-000000000001'
  const B = 'c3000002-0000-4000-8000-000000000002'
  const pedido = { origen: {}, destino: {}, tamano: 'sobre', valor_declarado: '0.00', quiere_seguro: false }

  function entrarConSucursales(ids: string[]) {
    const base = sesionDemo('luis@ferreteriaelpuente.pa', CLAVE_DEMO)
    guardarSesion({ ...base, usuario: { ...base.usuario, sucursal_ids: ids } })
  }

  async function cotizarCon(extra: Record<string, unknown>) {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(datos({ id: 'cot_1' }, 201)))
    vi.stubGlobal('fetch', fetchMock)
    await createHttpApi().cotizar({ ...pedido, ...extra } as never)
    return JSON.parse(String(llamadas(fetchMock)[0][1].body)) as Record<string, unknown>
  }

  it('respeta la sucursal del pedido si es una de las suyas', async () => {
    entrarConSucursales([A, B])
    expect((await cotizarCon({ sucursal_id: B })).sucursal_id).toBe(B)
  })

  it('sin sucursal en el pedido usa la primera, y una ajena no se manda', async () => {
    entrarConSucursales([A, B])
    expect((await cotizarCon({})).sucursal_id).toBe(A)
    expect((await cotizarCon({ sucursal_id: 'c3000009-0000-4000-8000-000000000009' })).sucursal_id).toBe(A)
  })

  it('el negocio elige su sucursal y la persona no manda ninguna', async () => {
    guardarSesion(sesionDemo('ana@ferreteriaelpuente.pa', CLAVE_DEMO))
    expect((await cotizarCon({ sucursal_id: B })).sucursal_id).toBe(B)
    guardarSesion(sesionDemo('maria@ejemplo.pa', CLAVE_DEMO))
    expect(await cotizarCon({ sucursal_id: B })).not.toHaveProperty('sucursal_id')
  })
})
