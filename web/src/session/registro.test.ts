import { describe, expect, it } from 'vitest'

import { registroDemo, sesionDemo, CLAVE_DEMO, USUARIOS_DEMO } from '@/session/demo'
import { validarRegistro, VALORES_VACIOS, type ValoresRegistro } from '@/session/registro'

const persona: ValoresRegistro = {
  ...VALORES_VACIOS,
  nombre: ' María ',
  apellido: 'Delgado',
  correo: ' maria.nueva@ejemplo.pa ',
  telefono: '60001111',
  contrasena: 'clave-demo-123',
}

const negocio: ValoresRegistro = {
  ...persona,
  tipo: 'negocio',
  nombre_comercial: 'Ferretería El Puente',
  ruc: '1555555-1-555555',
  sucursal_nombre: 'Obarrio',
  ubicacion: { label: 'Obarrio', address: 'Calle 50, Obarrio, Ciudad de Panamá', lat: 8.9824, lng: -79.5196 },
  referencia: ' Local 2 ',
}

describe('validarRegistro', () => {
  it('arma el cuerpo de persona de specs/api.md, con el celular en +507', () => {
    const resultado = validarRegistro(persona)
    expect(resultado).toEqual({
      ok: true,
      pedido: {
        tipo: 'persona',
        nombre: 'María',
        apellido: 'Delgado',
        correo: 'maria.nueva@ejemplo.pa',
        telefono: '+50760001111',
        contrasena: 'clave-demo-123',
      },
    })
  })

  it('arma el de negocio con su primera sucursal y usa el correo de la cuenta para las facturas si no pone otro', () => {
    const resultado = validarRegistro(negocio)
    if (!resultado.ok || resultado.pedido.tipo !== 'negocio') throw new Error('debía ser un negocio válido')
    expect(resultado.pedido.negocio).toEqual({
      nombre_comercial: 'Ferretería El Puente',
      ruc: '1555555-1-555555',
      modo_facturacion: 'mensual',
      correo_facturacion: 'maria.nueva@ejemplo.pa',
    })
    expect(resultado.pedido.sucursal).toEqual({
      nombre: 'Obarrio',
      direccion: 'Calle 50, Obarrio, Ciudad de Panamá',
      referencia: 'Local 2',
      barrio: 'Obarrio',
      lat: 8.9824,
      lng: -79.5196,
    })
  })

  it('dice qué falta, con frases de tú, y señala el primer campo', () => {
    const resultado = validarRegistro({ ...VALORES_VACIOS })
    if (resultado.ok) throw new Error('no debía pasar')
    expect(resultado.primero).toBe('nombre')
    expect(resultado.errores).toEqual({
      nombre: 'Escribe tu nombre.',
      apellido: 'Escribe tu apellido.',
      correo: 'Ese correo no se ve bien. Revísalo.',
      telefono: 'Escribe tu celular de 8 dígitos, empieza con 6.',
      contrasena: 'Usa al menos 8 caracteres.',
    })
  })

  it('rechaza una contraseña corta, un celular que no es móvil y un correo mal escrito', () => {
    const resultado = validarRegistro({ ...persona, contrasena: 'corta', telefono: '23001111', correo: 'maria@' })
    if (resultado.ok) throw new Error('no debía pasar')
    expect(Object.keys(resultado.errores).sort()).toEqual(['contrasena', 'correo', 'telefono'])
    expect(resultado.primero).toBe('correo')
  })

  it('un negocio sin datos del local o sin ubicación no pasa', () => {
    const resultado = validarRegistro({ ...negocio, nombre_comercial: '', ruc: '', sucursal_nombre: '', ubicacion: null, correo_facturacion: 'mal' })
    if (resultado.ok) throw new Error('no debía pasar')
    expect(Object.keys(resultado.errores).sort()).toEqual(['correo_facturacion', 'nombre_comercial', 'ruc', 'sucursal_nombre', 'ubicacion'])
    expect(resultado.primero).toBe('nombre_comercial')
  })

  it('en persona no pide nada del negocio', () => {
    expect(validarRegistro({ ...persona, nombre_comercial: '', ruc: '' }).ok).toBe(true)
  })
})

describe('cuentas del mock', () => {
  it('hay una por cada rol, con los ids y correos de specs/api.md', () => {
    expect(USUARIOS_DEMO.map((cuenta) => cuenta.rol)).toEqual(['persona', 'negocio', 'sucursal', 'repartidor', 'soporte', 'admin'])
    expect(USUARIOS_DEMO.find((cuenta) => cuenta.rol === 'sucursal')?.sucursal_ids).toEqual(['c3000001-0000-4000-8000-000000000001'])
    expect(USUARIOS_DEMO.find((cuenta) => cuenta.rol === 'negocio')?.negocio_id).toBe('b2000001-0000-4000-8000-000000000001')
  })

  it('entra con la clave del contrato, sin importar mayúsculas del correo', () => {
    for (const cuenta of USUARIOS_DEMO) {
      const sesion = sesionDemo(cuenta.correo.toUpperCase(), CLAVE_DEMO)
      expect(sesion.usuario.id).toBe(cuenta.id)
      expect(sesion.tipo_token).toBe('Bearer')
    }
  })

  it('rechaza una clave o un correo que no cuadran, sin decir cuál falló', () => {
    expect(() => sesionDemo('carla@yvo.pa', 'otra')).toThrow('Correo o contraseña no cuadran.')
    expect(() => sesionDemo('nadie@yvo.pa', CLAVE_DEMO)).toThrow('Correo o contraseña no cuadran.')
  })

  it('el registro crea la cuenta, devuelve la sesión y no deja repetir el correo', () => {
    const pedido = { tipo: 'persona' as const, nombre: 'Rosa', apellido: 'Vega', correo: 'rosa@ejemplo.pa', telefono: '+50760009999', contrasena: 'clave-demo-123' }
    const sesion = registroDemo(pedido)
    expect(sesion.usuario).toMatchObject({ nombre: 'Rosa', rol: 'persona', correo: 'rosa@ejemplo.pa' })
    expect(sesionDemo('rosa@ejemplo.pa', CLAVE_DEMO).usuario.id).toBe(sesion.usuario.id)
    expect(() => registroDemo(pedido)).toThrow(/CONFLICTO/)
    expect(() => registroDemo({ ...pedido, correo: 'carla@yvo.pa' })).toThrow(/CONFLICTO/)
  })
})
