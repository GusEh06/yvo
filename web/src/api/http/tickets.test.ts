import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createHttpApi } from '@/api/http/adapter'
import { guardarToken, MENSAJE_SESION, tokenAcceso, tomarAvisoSesion } from '@/session/sesion'

const memory = new Map<string, string>()

function respuesta(datos: unknown, status = 200) {
  return new Response(JSON.stringify({ datos }), { status, headers: { 'Content-Type': 'application/json' } })
}

const ticket = {
  id: 'tk_1',
  envio_id: 'env_1',
  codigo_envio: 'YVO-4K7M',
  asunto: 'Ayuda con YVO-4K7M',
  categoria: 'donde_esta',
  estado: 'abierto',
  prioridad: 'normal',
  abierto_por: { id: 'ana', nombre: 'Ana' },
  asignado_a: null,
  mensajes: [],
  creado_en: '2026-12-15T14:30:00-05:00',
  actualizado_en: '2026-12-15T14:30:00-05:00',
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
  vi.stubEnv('VITE_API_URL', 'http://api.test/')
  vi.stubEnv('VITE_USE_MOCKS', 'false')
  guardarToken('jwt-de-prueba')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('tickets con el API real', () => {
  it('pide ayuda en /api/v1/envios/{id}/ayuda con el JWT', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(ticket, 201))
    vi.stubGlobal('fetch', fetchMock)
    const resultado = await createHttpApi().pedirAyuda('env_1', { categoria: 'donde_esta', mensaje: 'No se mueve.' })
    expect(resultado.id).toBe('tk_1')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://api.test/api/v1/envios/env_1/ayuda')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-de-prueba')
    expect(JSON.parse(String(init.body))).toEqual({ categoria: 'donde_esta', mensaje: 'No se mueve.' })
  })

  it('lista con el filtro de estado y sin él', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(respuesta([ticket])))
    vi.stubGlobal('fetch', fetchMock)
    const api = createHttpApi()
    await api.listarTickets({ estado: 'abierto' })
    await api.listarTickets({ estado: '' })
    await api.listarTickets()
    expect(fetchMock.mock.calls.map((llamada) => llamada[0])).toEqual([
      'http://api.test/api/v1/tickets?estado=abierto&pagina=1&por_pagina=100',
      'http://api.test/api/v1/tickets?pagina=1&por_pagina=100',
      'http://api.test/api/v1/tickets?pagina=1&por_pagina=100',
    ])
  })

  it('escribe con { cuerpo } y devuelve el ticket al día', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respuesta({ id: 'msg_1', cuerpo: 'Ya lo estoy viendo.' }, 201))
      .mockResolvedValueOnce(respuesta({ ...ticket, estado: 'en_atencion' }))
    vi.stubGlobal('fetch', fetchMock)
    const resultado = await createHttpApi().escribirEnTicket('tk_1', 'Ya lo estoy viendo.')
    expect(resultado.estado).toBe('en_atencion')
    const [primera, segunda] = fetchMock.mock.calls as [string, RequestInit][]
    expect(primera[0]).toBe('http://api.test/api/v1/tickets/tk_1/mensajes')
    expect(JSON.parse(String(primera[1].body))).toEqual({ cuerpo: 'Ya lo estoy viendo.' })
    expect(segunda[0]).toBe('http://api.test/api/v1/tickets/tk_1')
  })

  it('cambia el ticket con PATCH', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta({ ...ticket, estado: 'resuelto', mensajes: [] }))
    vi.stubGlobal('fetch', fetchMock)
    const resultado = await createHttpApi().cambiarTicket('tk_1', { estado: 'resuelto', prioridad: 'alta' })
    expect(resultado.estado).toBe('resuelto')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://api.test/api/v1/tickets/tk_1')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({ estado: 'resuelto', prioridad: 'alta' })
  })

  it('con un 401 borra la sesión, deja el aviso y lanza el error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })))
    await expect(createHttpApi().listarTickets()).rejects.toThrow()
    expect(tokenAcceso()).toBeNull()
    expect(tomarAvisoSesion()).toBe(MENSAJE_SESION)
  })

  it('muestra el mensaje del servidor cuando rechaza', async () => {
    const cuerpo = { error: { codigo: 'PROHIBIDO', mensaje: 'No puedes mover ese ticket.' } }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(cuerpo), { status: 403 })))
    await expect(createHttpApi().cambiarTicket('tk_1', { estado: 'resuelto' })).rejects.toThrow('No puedes mover ese ticket.')
    expect(tokenAcceso()).toBe('jwt-de-prueba')
  })
})

describe('lista de tickets con varias páginas', () => {
  function pagina(numero: number, paginas: number, ids: string[]) {
    const cuerpo = {
      datos: ids.map((id) => ({ ...ticket, id })),
      meta: { pagina: numero, por_pagina: 100, total: 250, paginas },
    }
    return new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  it('sigue meta.paginas y junta todo en orden', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(pagina(1, 3, ['a', 'b']))
      .mockResolvedValueOnce(pagina(2, 3, ['c']))
      .mockResolvedValueOnce(pagina(3, 3, ['d']))
    vi.stubGlobal('fetch', fetchMock)
    const tickets = await createHttpApi().listarTickets({ estado: 'abierto' })
    expect(tickets.map((item) => item.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(fetchMock.mock.calls.map((llamada) => llamada[0])).toEqual([
      'http://api.test/api/v1/tickets?estado=abierto&pagina=1&por_pagina=100',
      'http://api.test/api/v1/tickets?estado=abierto&pagina=2&por_pagina=100',
      'http://api.test/api/v1/tickets?estado=abierto&pagina=3&por_pagina=100',
    ])
  })

  it('se detiene en el tope de 10 páginas aunque el API diga que hay más', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(pagina(1, 50, ['x'])))
    vi.stubGlobal('fetch', fetchMock)
    const tickets = await createHttpApi().listarTickets()
    expect(fetchMock).toHaveBeenCalledTimes(10)
    expect(tickets).toHaveLength(10)
  })

  it('una sola página no pide otra', async () => {
    const fetchMock = vi.fn().mockResolvedValue(pagina(1, 1, ['a']))
    vi.stubGlobal('fetch', fetchMock)
    await createHttpApi().listarTickets()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('el rol del autor de cada mensaje llega tal cual lo manda el API', async () => {
    const conMensajes = {
      ...ticket,
      mensajes: [
        { id: 'm1', autor: { id: 'ana', nombre: 'Ana', rol: 'persona' }, cuerpo: 'Hola.', creado_en: '2026-12-15T14:30:00-05:00' },
        { id: 'm2', autor: { id: 'jose', nombre: 'José', rol: 'repartidor' }, cuerpo: 'Voy llegando.', creado_en: '2026-12-15T14:31:00-05:00' },
      ],
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(conMensajes)))
    const leido = await createHttpApi().obtenerTicket('tk_1')
    expect(leido.mensajes.map((mensaje) => mensaje.autor.rol)).toEqual(['persona', 'repartidor'])
  })
})
