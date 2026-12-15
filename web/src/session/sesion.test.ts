import { afterEach, describe, expect, it, vi } from 'vitest'

import { createHttpApi } from '@/api/http/adapter'
import { CLAVE_DEMO, sesionDemo } from '@/session/demo'
import {
  cerrarSesion,
  guardarSesion,
  guardarToken,
  MENSAJE_SESION,
  rolActual,
  RUTA_ENTRADA,
  rutaDeEntrada,
  tokenAcceso,
  tokenActualizacion,
  tomarAvisoSesion,
  usuarioActual,
  verAvisoSesion,
} from '@/session/sesion'

function memoria() {
  const datos = new Map<string, string>()
  return {
    datos,
    caja: {
      getItem: (key: string) => datos.get(key) ?? null,
      setItem: (key: string, value: string) => {
        datos.set(key, value)
      },
      removeItem: (key: string) => {
        datos.delete(key)
      },
      clear: () => datos.clear(),
      key: (index: number) => [...datos.keys()][index] ?? null,
      get length() {
        return datos.size
      },
    },
  }
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('sesión por rol', () => {
  it('guarda tokens y usuario en sessionStorage, nunca en localStorage', () => {
    const sesion = memoria()
    const local = memoria()
    vi.stubGlobal('sessionStorage', sesion.caja)
    vi.stubGlobal('localStorage', local.caja)
    guardarSesion(sesionDemo('carla@yvo.pa', CLAVE_DEMO))
    expect(tokenAcceso()).toContain('.demo')
    expect(tokenActualizacion()).toMatch(/^demo-actualizacion-/)
    expect(usuarioActual()).toMatchObject({ nombre: 'Carla', rol: 'soporte', correo: 'carla@yvo.pa' })
    expect(rolActual()).toBe('soporte')
    expect(sesion.datos.get('yvo.token')).toBeTruthy()
    expect(local.datos.size).toBe(0)
  })

  it('cerrarSesion borra token, actualización y usuario', () => {
    const sesion = memoria()
    vi.stubGlobal('sessionStorage', sesion.caja)
    guardarSesion(sesionDemo('ana@ferreteriaelpuente.pa', CLAVE_DEMO))
    cerrarSesion()
    expect(tokenAcceso()).toBeNull()
    expect(tokenActualizacion()).toBeNull()
    expect(usuarioActual()).toBeNull()
    expect(sesion.datos.size).toBe(0)
  })

  it('un usuario guardado sin rol válido no cuenta como sesión', () => {
    const sesion = memoria()
    vi.stubGlobal('sessionStorage', sesion.caja)
    sesion.datos.set('yvo.usuario', JSON.stringify({ id: 'a1', nombre: 'Ana' }))
    expect(usuarioActual()).toBeNull()
    sesion.datos.set('yvo.usuario', JSON.stringify({ id: 'a1', nombre: 'Ana', rol: 'jefe' }))
    expect(usuarioActual()).toBeNull()
    sesion.datos.set('yvo.usuario', '{no es json')
    expect(usuarioActual()).toBeNull()
  })

  it('el aviso se puede ver sin gastarlo y se toma una sola vez', () => {
    const sesion = memoria()
    vi.stubGlobal('sessionStorage', sesion.caja)
    sesion.datos.set('yvo.aviso', MENSAJE_SESION)
    expect(verAvisoSesion()).toBe(MENSAJE_SESION)
    expect(verAvisoSesion()).toBe(MENSAJE_SESION)
    expect(tomarAvisoSesion()).toBe(MENSAJE_SESION)
    expect(tomarAvisoSesion()).toBeNull()
  })

  it('la ruta de entrada recuerda a dónde volver, pero solo dentro de la web', () => {
    expect(RUTA_ENTRADA).toBe('/entrar')
    expect(rutaDeEntrada('/negocio?mes=2026-12')).toBe('/entrar?volver=%2Fnegocio%3Fmes%3D2026-12')
    expect(rutaDeEntrada('/')).toBe('/entrar')
    expect(rutaDeEntrada('/entrar?volver=%2Fenviar')).toBe('/entrar')
    expect(rutaDeEntrada('https://otro.sitio/robo')).toBe('/entrar')
    expect(rutaDeEntrada('//otro.sitio')).toBe('/entrar')
    expect(rutaDeEntrada(null)).toBe('/entrar')
  })

  it('ante un 401 sin cómo renovar, borra la sesión y vuelve a la entrada con el aviso', async () => {
    const sesion = memoria()
    vi.stubGlobal('sessionStorage', sesion.caja)
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000')
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    guardarToken('vencido')
    sesion.datos.set('yvo.usuario', JSON.stringify(sesionDemo('admin@yvo.pa', CLAVE_DEMO).usuario))
    const assign = vi.fn()
    vi.stubGlobal('window', { location: { pathname: '/soporte', search: '?vista=tickets', assign } })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: { mensaje: 'No autorizado.' } }), { status: 401 })),
    )

    await expect(createHttpApi().listarMesa()).rejects.toThrow(MENSAJE_SESION)
    expect(tokenAcceso()).toBeNull()
    expect(usuarioActual()).toBeNull()
    expect(sesion.datos.has('yvo.usuario')).toBe(false)
    expect(sesion.datos.get('yvo.aviso')).toBe(MENSAJE_SESION)
    expect(assign).toHaveBeenCalledWith('/entrar?volver=%2Fsoporte%3Fvista%3Dtickets')
  })
})
