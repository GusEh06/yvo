import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/errors'
import { createHttpApi, MENSAJE_ENTRAR, MENSAJE_SIN_RED } from '@/api/http/adapter'
import { apiPaths } from '@/api/http/paths'
import { guardarToken, MENSAJE_SESION, tokenAcceso, tomarAvisoSesion } from '@/session/sesion'

const memory = new Map<string, string>()

function json(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
}

function datos(valor: unknown, status = 200) {
  return json({ datos: valor }, status)
}

function error(codigo: string, mensaje: string, status: number, detalles?: unknown) {
  return json({ error: { codigo, mensaje, detalles } }, status)
}

function llamadas(mock: ReturnType<typeof vi.fn>) {
  return mock.mock.calls as [string, RequestInit][]
}

function cabeceras(init: RequestInit) {
  return init.headers as Record<string, string>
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

describe('rutas', () => {
  it('todas son del contrato, bajo /api/v1, y no queda ninguna de las viejas en inglés', () => {
    const rutas = Object.values(apiPaths).map((ruta) => (typeof ruta === 'function' ? (ruta as (...args: unknown[]) => string)('x', 'y') : ruta))
    for (const ruta of rutas) {
      expect(ruta).toMatch(/^\/api\/v1\//)
      expect(ruta).not.toMatch(/\/(rates|quotes|shipments|tracking|couriers|business|places)(\/|\?|$)/)
    }
  })
})

describe('flujo crear → confirmar → asignar con el API real', () => {
  it('cotiza, crea y confirma con el JWT, desenvuelve datos y manda Idempotency-Key solo al crear', async () => {
    guardarToken('jwt-ana')
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(datos({ id: 'cot_1', monto_total: '8.25' }, 201))
      .mockResolvedValueOnce(datos({ id: 'env_1', estado: 'cotizado' }, 201))
      .mockResolvedValueOnce(datos({ envio: { id: 'env_1', estado: 'confirmado' }, pin: '4821', pin_aviso: 'Díselo solo a quien recibe.' }))
    vi.stubGlobal('fetch', fetchMock)
    const api = createHttpApi()
    const direccion = { direccion: 'Calle 50', referencia: null, barrio: 'Obarrio', lat: 8.98, lng: -79.52 }
    const cotizacion = await api.cotizar({ origen: direccion, destino: direccion, tamano: 'mediano', valor_declarado: '80.00', quiere_seguro: true })
    const envio = await api.crearEnvio({
      cotizacion_id: cotizacion.id,
      destinatario_nombre: 'Luis Gómez',
      destinatario_telefono: '+50760003333',
      contenido: 'Caja',
      notas: null,
    })
    const confirmacion = await api.confirmarEnvio(envio.id)

    expect(confirmacion.pin).toBe('4821')
    const [cotizar, crear, confirmar] = llamadas(fetchMock)
    expect(cotizar[0]).toBe('http://api.test/api/v1/cotizaciones')
    expect(crear[0]).toBe('http://api.test/api/v1/envios')
    expect(confirmar[0]).toBe('http://api.test/api/v1/envios/env_1/confirmar')
    for (const [, init] of [cotizar, crear, confirmar]) expect(cabeceras(init).Authorization).toBe('Bearer jwt-ana')
    expect(cabeceras(cotizar[1])['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
    expect(cabeceras(crear[1])['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/)
    expect(cabeceras(crear[1])['Idempotency-Key']).not.toBe(cabeceras(cotizar[1])['Idempotency-Key'])
    expect(cabeceras(confirmar[1])['Idempotency-Key']).toBeUndefined()
    expect(JSON.parse(String(confirmar[1].body))).toEqual({})
  })

  it('la mesa asigna con modo manual y pide los repartidores por distancia', async () => {
    guardarToken('jwt-carla')
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(datos([{ usuario_id: 'r1', nombre: 'Pedro', distancia_km: '1.2' }]))
      .mockResolvedValueOnce(datos({ id: 'env_1', estado: 'asignado' }))
    vi.stubGlobal('fetch', fetchMock)
    const api = createHttpApi()
    const repartidores = await api.listarRepartidores(8.9824, -79.5196)
    await api.asignarEnvio('env_1', repartidores[0].usuario_id)
    const [lista, asignar] = llamadas(fetchMock)
    expect(lista[0]).toBe('http://api.test/api/v1/admin/repartidores/disponibles?lat=8.9824&lng=-79.5196')
    expect(asignar[0]).toBe('http://api.test/api/v1/envios/env_1/asignar')
    expect(JSON.parse(String(asignar[1].body))).toEqual({ modo: 'manual', repartidor_id: 'r1' })
  })

  it('lee la línea de tiempo y el envío por su id', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(datos([{ id: '1', tipo: 'creado', mensaje: 'Creado.', ocurrido_en: '2026-12-15T14:00:00-05:00' }])))
    vi.stubGlobal('fetch', fetchMock)
    const eventos = await createHttpApi().lineaDeTiempo('env 1')
    expect(eventos[0].mensaje).toBe('Creado.')
    expect(llamadas(fetchMock)[0][0]).toBe('http://api.test/api/v1/envios/env%201/linea-de-tiempo')
  })

  it('el seguimiento público no necesita sesión', async () => {
    const fetchMock = vi.fn().mockResolvedValue(datos({ codigo: 'YVO-4K7M' }))
    vi.stubGlobal('fetch', fetchMock)
    await createHttpApi().rastrear('trk_abc')
    const [url, init] = llamadas(fetchMock)[0]
    expect(url).toBe('http://api.test/api/v1/rastreo/trk_abc')
    expect(cabeceras(init).Authorization).toBeUndefined()
  })
})

describe('Idempotency-Key fuera de un contexto seguro', () => {
  it('sin crypto.randomUUID arma la llave igual y no lo confunde con falta de red', async () => {
    guardarToken('jwt')
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array) => {
        bytes.fill(171)
        return bytes
      },
    })
    const fetchMock = vi.fn().mockResolvedValue(datos({ id: 'cot_1' }, 201))
    vi.stubGlobal('fetch', fetchMock)
    await createHttpApi().cotizar({} as never)
    expect(cabeceras(llamadas(fetchMock)[0][1])['Idempotency-Key']).toBe('abababab-abab-4bab-abab-abababababab')
  })
})

describe('listas', () => {
  it('lee todas las páginas y manda los filtros', async () => {
    guardarToken('jwt')
    const envio = (id: string) => ({ id })
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ datos: [envio('a'), envio('b')], meta: { pagina: 1, por_pagina: 100, total: 3, paginas: 2 } }))
      .mockResolvedValueOnce(json({ datos: [envio('c')], meta: { pagina: 2, por_pagina: 100, total: 3, paginas: 2 } }))
    vi.stubGlobal('fetch', fetchMock)
    const todos = await createHttpApi().listarMesa({ estado: 'confirmado', desde: '2026-12-01', hasta: '' })
    expect(todos.map((item) => item.id)).toEqual(['a', 'b', 'c'])
    expect(llamadas(fetchMock).map((llamada) => llamada[0])).toEqual([
      'http://api.test/api/v1/admin/envios?estado=confirmado&desde=2026-12-01&pagina=1&por_pagina=100',
      'http://api.test/api/v1/admin/envios?estado=confirmado&desde=2026-12-01&pagina=2&por_pagina=100',
    ])
  })

  it('el panel del negocio busca por código', async () => {
    guardarToken('jwt')
    const fetchMock = vi.fn().mockResolvedValue(json({ datos: [], meta: { pagina: 1, por_pagina: 100, total: 0, paginas: 0 } }))
    vi.stubGlobal('fetch', fetchMock)
    await createHttpApi().listarEnvios({ q: 'YVO-4K7M' })
    expect(llamadas(fetchMock)[0][0]).toBe('http://api.test/api/v1/envios?q=YVO-4K7M&pagina=1&por_pagina=100')
  })
})

describe('errores del contrato', () => {
  it('conserva código, estado y detalles de FUERA_DE_COBERTURA', async () => {
    guardarToken('jwt')
    const detalles = { km_recta: '17.445', km_max: '15.000' }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(error('FUERA_DE_COBERTURA', 'Esa ruta se pasa de 15 km en línea recta. Por ahora no la cubrimos.', 422, detalles)))
    const fallo = await createHttpApi()
      .cotizar({} as never)
      .catch((reason: unknown) => reason)
    expect(fallo).toBeInstanceOf(ApiError)
    expect(fallo).toMatchObject({
      message: 'Esa ruta se pasa de 15 km en línea recta. Por ahora no la cubrimos.',
      codigo: 'FUERA_DE_COBERTURA',
      estado: 422,
      detalles,
    })
  })

  it('TRANSICION_INVALIDA y SIN_REPARTIDOR llegan con su frase', async () => {
    guardarToken('jwt')
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(error('TRANSICION_INVALIDA', 'Ese envío ya no se puede asignar.', 409, { desde: 'entregado', hacia: 'asignado' }))
      .mockResolvedValueOnce(error('SIN_REPARTIDOR', 'No hay repartidores disponibles ahora.', 409))
    vi.stubGlobal('fetch', fetchMock)
    const api = createHttpApi()
    await expect(api.asignarEnvio('e', 'r')).rejects.toMatchObject({ codigo: 'TRANSICION_INVALIDA', message: 'Ese envío ya no se puede asignar.' })
    await expect(api.asignarEnvio('e', 'r')).rejects.toMatchObject({ codigo: 'SIN_REPARTIDOR', estado: 409 })
  })

  it('en VALIDACION muestra la frase del primer campo', async () => {
    guardarToken('jwt')
    const campos = [{ campo: 'contenido', mensaje: 'Cuéntanos qué va dentro.' }]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(error('VALIDACION', 'Revisa los campos marcados.', 422, { campos })))
    await expect(createHttpApi().crearEnvio({} as never)).rejects.toThrow('Cuéntanos qué va dentro.')
  })

  it('sin el sobre de error, usa una frase nuestra según el estado', async () => {
    guardarToken('jwt')
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 429 }))
      .mockResolvedValueOnce(new Response('<html>', { status: 502 }))
    vi.stubGlobal('fetch', fetchMock)
    const api = createHttpApi()
    await expect(api.obtenerEnvio('e')).rejects.toThrow('Vas muy rápido. Espera un momento y vuelve a probar.')
    await expect(api.obtenerEnvio('e')).rejects.toThrow('Algo falló de nuestro lado. Inténtalo otra vez en un momento.')
  })

  it('si no hay red, el mensaje es nuestro y el código SIN_CONEXION', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(createHttpApi().rastrear('trk_a')).rejects.toMatchObject({ message: MENSAJE_SIN_RED, codigo: 'SIN_CONEXION' })
  })

  it('un 401 sin sesión solo pide entrar: no borra nada ni redirige', async () => {
    const assign = vi.fn()
    vi.stubGlobal('window', { location: { assign } })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(error('NO_AUTENTICADO', 'Falta el Bearer.', 401)))
    await expect(createHttpApi().obtenerNegocio()).rejects.toMatchObject({ message: MENSAJE_ENTRAR, codigo: 'NO_AUTENTICADO' })
    expect(assign).not.toHaveBeenCalled()
    expect(tomarAvisoSesion()).toBeNull()
  })

  it('un 401 con sesión (TOKEN_VENCIDO) la borra y deja el aviso', async () => {
    guardarToken('viejo')
    const assign = vi.fn()
    vi.stubGlobal('window', { location: { assign } })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(error('TOKEN_VENCIDO', 'El acceso expiró.', 401)))
    await expect(createHttpApi().obtenerNegocio()).rejects.toMatchObject({ message: MENSAJE_SESION, codigo: 'TOKEN_VENCIDO' })
    expect(tokenAcceso()).toBeNull()
    expect(tomarAvisoSesion()).toBe(MENSAJE_SESION)
    expect(assign).toHaveBeenCalledTimes(1)
  })

  it('el 401 del login es una contraseña mala, no una sesión vencida', async () => {
    guardarToken('otro')
    const assign = vi.fn()
    vi.stubGlobal('window', { location: { assign } })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(error('NO_AUTENTICADO', 'Correo o contraseña no cuadran.', 401)))
    await expect(createHttpApi().iniciarSesion('a@b.pa', 'mala')).rejects.toThrow('Correo o contraseña no cuadran.')
    expect(assign).not.toHaveBeenCalled()
    expect(tokenAcceso()).toBe('otro')
  })
})

describe('lugares', () => {
  it('lo conocido sale de la lista local sin llamar al API', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const lugares = await createHttpApi().searchPlaces('obarrio')
    expect(lugares[0]?.label).toBe('Obarrio')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('una dirección desconocida se geocodifica una sola vez', async () => {
    guardarToken('jwt')
    const direccion = { direccion: 'Calle 50, Obarrio, Ciudad de Panamá', referencia: null, barrio: 'Obarrio', lat: 8.9824, lng: -79.5196 }
    const fetchMock = vi.fn().mockResolvedValue(datos(direccion))
    vi.stubGlobal('fetch', fetchMock)
    const api = createHttpApi()
    const primera = await api.searchPlaces('Calle 50 con Vía Brasil 123')
    const segunda = await api.searchPlaces('calle 50 con vía brasil 123')
    expect(primera[0]).toMatchObject({ label: 'Obarrio', address: direccion.direccion, lat: 8.9824, lng: -79.5196 })
    expect(segunda).toEqual(primera)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = llamadas(fetchMock)[0]
    expect(url).toBe('http://api.test/api/v1/geo/geocodificar')
    expect(JSON.parse(String(init.body))).toEqual({ consulta: 'Calle 50 con Vía Brasil 123' })
  })

  it('con el proveedor de mapas simulado, o con poco texto, no se queda esperando: devuelve vacío', async () => {
    guardarToken('jwt')
    const fetchMock = vi.fn().mockResolvedValue(error('PROVEEDOR_NO_DISPONIBLE', 'Sin clave de mapas. Usa una dirección de la demo.', 503))
    vi.stubGlobal('fetch', fetchMock)
    const api = createHttpApi()
    expect(await api.searchPlaces('xy')).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
    expect(await api.searchPlaces('una calle que no existe 77')).toEqual([])
  })

  it('un punto del mapa toma el lugar conocido cerca, o queda como punto; fuera de la ciudad no vale', async () => {
    const api = createHttpApi()
    expect((await api.resolvePoint({ lat: 8.9838, lng: -79.5196 })).label).toBe('Obarrio')
    expect(await api.resolvePoint({ lat: 9.1, lng: -79.5 })).toMatchObject({ label: 'Punto en el mapa', address: '9.1000, -79.5000' })
    await expect(api.resolvePoint({ lat: 10, lng: -80 })).rejects.toThrow('Ese punto queda fuera de la ciudad.')
  })
})
