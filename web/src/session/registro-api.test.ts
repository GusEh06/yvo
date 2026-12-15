import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { ApiError } from '@/api/errors'
import { AVISO_CAMPOS, campoDeApi, erroresDeApi } from '@/session/registro'

function validacion(campos: { campo: string; mensaje: string }[]) {
  return new ApiError(campos[0].mensaje, { codigo: 'VALIDACION', estado: 422, detalles: { campos } })
}

describe('campoDeApi', () => {
  it('conoce los campos del registro, con o sin prefijo', () => {
    expect(campoDeApi('correo', 'persona')).toBe('correo')
    expect(campoDeApi('contrasena', 'persona')).toBe('contrasena')
    expect(campoDeApi('negocio.nombre_comercial', 'negocio')).toBe('nombre_comercial')
    expect(campoDeApi('negocio.ruc', 'negocio')).toBe('ruc')
    expect(campoDeApi('negocio.correo_facturacion', 'negocio')).toBe('correo_facturacion')
    expect(campoDeApi('sucursal.nombre', 'negocio')).toBe('sucursal_nombre')
    for (const campo of ['sucursal', 'sucursal.direccion', 'sucursal.barrio', 'sucursal.lat', 'sucursal.lng']) {
      expect(campoDeApi(campo, 'negocio')).toBe('ubicacion')
    }
    expect(campoDeApi('body.Correo', 'persona')).toBe('correo')
    expect(campoDeApi('negocio/ruc', 'negocio')).toBe('ruc')
  })

  it('lo que no está en la pantalla no tiene campo', () => {
    for (const campo of ['tipo', 'placa', 'cuerpo', 'negocio.modo_facturacion', 'algo.raro', '']) {
      expect(campoDeApi(campo, 'negocio')).toBeNull()
    }
  })

  it('una persona no tiene los campos del negocio', () => {
    expect(campoDeApi('negocio.ruc', 'persona')).toBeNull()
    expect(campoDeApi('sucursal.nombre', 'persona')).toBeNull()
    expect(campoDeApi('correo', 'persona')).toBe('correo')
  })
})

describe('erroresDeApi', () => {
  it('422: marca cada campo con el mensaje del servidor y el primero va en el orden del formulario', () => {
    const resultado = erroresDeApi(
      validacion([
        { campo: 'contrasena', mensaje: 'La contraseña necesita entre 8 y 72 caracteres.' },
        { campo: 'correo', mensaje: 'Ese correo no parece válido.' },
      ]),
      'persona',
    )
    expect(resultado.errores).toEqual({
      contrasena: 'La contraseña necesita entre 8 y 72 caracteres.',
      correo: 'Ese correo no parece válido.',
    })
    expect(resultado.primero).toBe('correo')
    expect(resultado.general).toBe(AVISO_CAMPOS)
  })

  it('422 del negocio: marca el RUC y la sucursal', () => {
    const resultado = erroresDeApi(
      validacion([
        { campo: 'negocio.ruc', mensaje: 'Ese RUC es demasiado largo.' },
        { campo: 'sucursal.lat', mensaje: 'Falta una latitud válida.' },
        { campo: 'sucursal.lng', mensaje: 'Falta una longitud válida.' },
      ]),
      'negocio',
    )
    expect(resultado.errores).toEqual({ ruc: 'Ese RUC es demasiado largo.', ubicacion: 'Falta una latitud válida.' })
    expect(resultado.primero).toBe('ruc')
  })

  it('422 con un campo que la pantalla no tiene: va al aviso general, junto a los marcados', () => {
    const resultado = erroresDeApi(
      validacion([
        { campo: 'correo', mensaje: 'Ese correo no parece válido.' },
        { campo: 'negocio.modo_facturacion', mensaje: 'El modo es por_envio o mensual.' },
      ]),
      'negocio',
    )
    expect(resultado.errores).toEqual({ correo: 'Ese correo no parece válido.' })
    expect(resultado.general).toBe(AVISO_CAMPOS + ' El modo es por_envio o mensual.')
  })

  it('422 donde ningún campo cabe: no marca nada, el aviso lleva el mensaje y se enfoca', () => {
    const resultado = erroresDeApi(validacion([{ campo: 'tipo', mensaje: 'Ese tipo de cuenta no se registra por aquí.' }]), 'persona')
    expect(resultado.errores).toEqual({})
    expect(resultado.primero).toBeNull()
    expect(resultado.general).toBe('Ese tipo de cuenta no se registra por aquí.')
  })

  it('422 de una persona con campos del negocio no marca campos que no se ven', () => {
    const resultado = erroresDeApi(validacion([{ campo: 'negocio.ruc', mensaje: 'Ese RUC es demasiado largo.' }]), 'persona')
    expect(resultado.errores).toEqual({})
    expect(resultado.general).toBe('Ese RUC es demasiado largo.')
  })

  it('409: el correo repetido se marca en el correo, con la frase del servidor', () => {
    const resultado = erroresDeApi(new ApiError('Ese correo ya tiene cuenta.', { codigo: 'CONFLICTO', estado: 409 }), 'persona')
    expect(resultado.errores).toEqual({ correo: 'Ese correo ya tiene cuenta.' })
    expect(resultado.primero).toBe('correo')
    expect(resultado.general).toBe(AVISO_CAMPOS)
  })

  it('409 del mock (con el código antepuesto): lo limpia y marca el correo', () => {
    const resultado = erroresDeApi(new ApiError('CONFLICTO: Ese correo ya tiene cuenta. Entra con él.'), 'persona')
    expect(resultado.errores).toEqual({ correo: 'Ese correo ya tiene cuenta. Entra con él.' })
  })

  it('409: el celular repetido se marca en el celular', () => {
    const resultado = erroresDeApi(new ApiError('Ese teléfono ya tiene cuenta.', { codigo: 'CONFLICTO', estado: 409 }), 'persona')
    expect(resultado.errores).toEqual({ telefono: 'Ese teléfono ya tiene cuenta.' })
    expect(resultado.primero).toBe('telefono')
  })

  it('409 sin campo claro: aviso general', () => {
    const resultado = erroresDeApi(new ApiError('Ese dato ya está registrado.', { codigo: 'CONFLICTO', estado: 409 }), 'persona')
    expect(resultado.errores).toEqual({})
    expect(resultado.primero).toBeNull()
    expect(resultado.general).toBe('Ese dato ya está registrado.')
  })

  it('cualquier otro error va al aviso general, sin el código del servidor', () => {
    expect(erroresDeApi(new ApiError('Vas muy rápido. Espera un momento y vuelve a probar.', { estado: 429 }), 'persona')).toEqual({
      errores: {},
      primero: null,
      general: 'Vas muy rápido. Espera un momento y vuelve a probar.',
    })
    expect(erroresDeApi(new ApiError('SIN_CONEXION: No hay conexión.'), 'persona').general).toBe('No hay conexión.')
    expect(erroresDeApi(new Error(''), 'persona').general).toBe('No pudimos crear tu cuenta. Inténtalo otra vez.')
    expect(erroresDeApi('raro', 'persona').general).toBe('No pudimos crear tu cuenta. Inténtalo otra vez.')
  })

  it('un 422 sin detalles.campos queda como aviso general', () => {
    const resultado = erroresDeApi(new ApiError('Revisa los campos marcados.', { codigo: 'VALIDACION', estado: 422 }), 'persona')
    expect(resultado.errores).toEqual({})
    expect(resultado.general).toBe('Revisa los campos marcados.')
  })

  it('ignora campos mal formados y repetidos: gana el primero', () => {
    const error = new ApiError('x', {
      codigo: 'VALIDACION',
      detalles: { campos: [null, { campo: 3 }, { campo: 'correo', mensaje: '  ' }, { campo: 'nombre', mensaje: 'Escribe tu nombre.' }, { campo: 'nombre', mensaje: 'Otra.' }] },
    })
    expect(erroresDeApi(error, 'persona').errores).toEqual({ nombre: 'Escribe tu nombre.' })
  })
})

describe('la página de registro usa los errores del API', () => {
  const fuente = readFileSync(fileURLToPath(new URL('../pages/RegistroPage.tsx', import.meta.url)), 'utf8')

  it('marca los campos, enfoca el primero y deja el aviso general anunciado', () => {
    expect(fuente).toContain('erroresDeApi(reason, valores.tipo)')
    expect(fuente).toMatch(/getElementById\(idDe\(delApi\.primero\)\)\?\.focus\(\)/)
    expect(fuente).toContain("'aria-invalid'")
    expect(fuente).toContain('role="alert"')
  })
})
