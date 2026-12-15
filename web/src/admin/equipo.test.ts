import { describe, expect, it } from 'vitest'

import { ApiError } from '@/api/errors'
import type { Usuario } from '@/contrato/tipos'
import {
  ALTA_VACIA,
  AVISO_ACTIVADO,
  AVISO_CAMPOS,
  AVISO_CREADO,
  AVISO_SUSPENDIDO,
  erroresDeApiAlta,
  filtrarCuentas,
  fraseDeCuenta,
  fraseDeLaPagina,
  nombreCompleto,
  porAprobar,
  separarCuentas,
  textoCuentas,
  validarAlta,
} from '@/admin/equipo'

function cuenta(parcial: Partial<Usuario>): Usuario {
  return {
    id: 'u1',
    nombre: 'Ana',
    apellido: 'Pérez',
    correo: 'ana@ejemplo.pa',
    telefono: '+50760001111',
    rol: 'persona',
    estado: 'activo',
    negocio_id: null,
    sucursal_ids: [],
    creado_en: '2026-12-01T09:00:00-05:00',
    ...parcial,
  }
}

const LISTA: Usuario[] = [
  cuenta({ id: 'p1', nombre: 'María', apellido: 'Delgado', rol: 'persona', creado_en: '2026-12-01T09:00:00-05:00' }),
  cuenta({ id: 'r1', nombre: 'José', apellido: 'Mendoza', rol: 'repartidor', estado: 'activo', creado_en: '2026-12-02T09:00:00-05:00' }),
  cuenta({ id: 'r2', nombre: 'Marisol', apellido: 'Ortega', rol: 'repartidor', estado: 'pendiente', creado_en: '2026-12-15T08:45:00-05:00' }),
  cuenta({ id: 'r3', nombre: 'Diego', apellido: 'Castillo', rol: 'repartidor', estado: 'pendiente', creado_en: '2026-12-14T16:20:00-05:00' }),
  cuenta({ id: 'r4', nombre: 'Luz', apellido: 'Vega', rol: 'repartidor', estado: 'suspendido', creado_en: '2026-12-03T09:00:00-05:00' }),
  cuenta({ id: 's1', nombre: 'Carla', apellido: 'Ruiz', rol: 'soporte' }),
  cuenta({ id: 'a1', nombre: 'Admin', apellido: 'Yvo', rol: 'admin' }),
]

describe('separar las cuentas', () => {
  it('solo los repartidores pendientes esperan aprobación', () => {
    expect(LISTA.filter(porAprobar).map((u) => u.id)).toEqual(['r2', 'r3'])
    expect(porAprobar({ rol: 'persona', estado: 'pendiente' })).toBe(false)
  })

  it('por aprobar: el que lleva más esperando primero; equipo: soporte y admin por nombre', () => {
    const partes = separarCuentas(LISTA)
    expect(partes.porAprobar.map((u) => u.id)).toEqual(['r3', 'r2'])
    expect(partes.equipo.map((u) => u.id)).toEqual(['a1', 's1'])
  })

  it('no modifica la lista que recibe', () => {
    const copia = LISTA.map((u) => u.id)
    separarCuentas(LISTA)
    filtrarCuentas(LISTA, {})
    expect(LISTA.map((u) => u.id)).toEqual(copia)
  })

  it('nombre completo sin espacios de sobra', () => {
    expect(nombreCompleto({ nombre: 'Ana', apellido: 'Pérez' })).toBe('Ana Pérez')
    expect(nombreCompleto({ nombre: 'Ana', apellido: '' })).toBe('Ana')
  })
})

describe('filtrar las cuentas', () => {
  it('sin filtro, todas con las más nuevas primero', () => {
    expect(filtrarCuentas(LISTA, {}).map((u) => u.id).slice(0, 2)).toEqual(['r2', 'r3'])
    expect(filtrarCuentas(LISTA, { rol: '', estado: '' })).toHaveLength(LISTA.length)
  })

  it('por rol, por estado y por los dos', () => {
    expect(filtrarCuentas(LISTA, { rol: 'repartidor' })).toHaveLength(4)
    expect(filtrarCuentas(LISTA, { estado: 'suspendido' }).map((u) => u.id)).toEqual(['r4'])
    expect(filtrarCuentas(LISTA, { rol: 'repartidor', estado: 'pendiente' }).map((u) => u.id)).toEqual(['r2', 'r3'])
    expect(filtrarCuentas(LISTA, { rol: 'negocio' })).toEqual([])
  })
})

describe('las frases', () => {
  it('el título dice qué hay que hacer', () => {
    expect(fraseDeLaPagina(0)).toBe('No hay repartidores por aprobar.')
    expect(fraseDeLaPagina(1)).toBe('1 repartidor espera tu visto bueno.')
    expect(fraseDeLaPagina(3)).toBe('3 repartidores esperan tu visto bueno.')
  })

  it('cuenta las cuentas en singular y plural', () => {
    expect(textoCuentas(0)).toBe('No hay cuentas con ese filtro.')
    expect(textoCuentas(1)).toBe('1 cuenta.')
    expect(textoCuentas(7)).toBe('7 cuentas.')
  })

  it('cada cuenta se cuenta con una frase, sin etiquetas', () => {
    expect(fraseDeCuenta({ rol: 'repartidor', estado: 'pendiente', creado_en: '2026-12-15T08:45:00-05:00' })).toMatch(/^Se registró el 15 dic y espera tu visto bueno\.$/)
    expect(fraseDeCuenta({ rol: 'repartidor', estado: 'activo', creado_en: '2026-12-02T09:00:00-05:00' })).toMatch(/^Recibe ofertas\. Se registró el 2 dic\.$/)
    expect(fraseDeCuenta({ rol: 'repartidor', estado: 'suspendido', creado_en: '2026-12-03T09:00:00-05:00' })).toMatch(/^Suspendida\./)
    expect(fraseDeCuenta({ rol: 'persona', estado: 'activo', creado_en: '2026-12-01T09:00:00-05:00' })).toMatch(/^Se registró el 1 dic\.$/)
  })

  it('los avisos de resultado', () => {
    expect(AVISO_ACTIVADO('Diego')).toBe('Diego ya puede recibir ofertas.')
    expect(AVISO_SUSPENDIDO('Diego')).toBe('Diego quedó suspendido y no recibe ofertas.')
    expect(AVISO_CREADO('Carla', 'soporte')).toBe('Carla ya puede entrar como soporte.')
    expect(AVISO_CREADO('Admin', 'admin')).toBe('Admin ya puede entrar como admin.')
  })
})

describe('validar el alta de soporte o admin', () => {
  const bueno = { ...ALTA_VACIA, nombre: 'Carla', apellido: 'Ruiz', correo: 'carla@yvo.pa', telefono: '60005555', contrasena: 'clave-demo-123' }

  it('arma el cuerpo de POST /admin/usuarios con el celular en +507', () => {
    const resultado = validarAlta({ ...bueno, rol: 'admin', correo: ' carla@yvo.pa ' })
    expect(resultado).toEqual({
      ok: true,
      pedido: { rol: 'admin', nombre: 'Carla', apellido: 'Ruiz', correo: 'carla@yvo.pa', telefono: '+50760005555', contrasena: 'clave-demo-123' },
    })
  })

  it('vacío: marca todo menos el rol y enfoca el nombre', () => {
    const resultado = validarAlta(ALTA_VACIA)
    expect(resultado.ok).toBe(false)
    if (resultado.ok) return
    expect(Object.keys(resultado.errores).sort()).toEqual(['apellido', 'contrasena', 'correo', 'nombre', 'telefono'])
    expect(resultado.primero).toBe('nombre')
  })

  it('cada campo dice qué hacer', () => {
    const resultado = validarAlta({ ...bueno, correo: 'carla', telefono: '12345678', contrasena: 'corta' })
    expect(resultado.ok).toBe(false)
    if (resultado.ok) return
    expect(resultado.errores.correo).toBe('Ese correo no se ve bien. Revísalo.')
    expect(resultado.errores.telefono).toBe('Escribe un celular de 8 dígitos, empieza con 6.')
    expect(resultado.errores.contrasena).toBe('Usa al menos 8 caracteres.')
    expect(resultado.primero).toBe('correo')
  })

  it('un rol que no es soporte ni admin se rechaza', () => {
    const resultado = validarAlta({ ...bueno, rol: 'persona' as never })
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.primero).toBe('rol')
  })
})

describe('los errores del API en el alta', () => {
  it('422: cada campo con el mensaje del servidor, y el primero en orden de formulario', () => {
    const error = new ApiError('La contraseña necesita entre 8 y 72 caracteres.', {
      codigo: 'VALIDACION',
      estado: 422,
      detalles: {
        campos: [
          { campo: 'contrasena', mensaje: 'La contraseña necesita entre 8 y 72 caracteres.' },
          { campo: 'correo', mensaje: 'Ese correo no parece válido.' },
          { campo: 'otro', mensaje: 'Algo más falló.' },
        ],
      },
    })
    const resultado = erroresDeApiAlta(error)
    expect(resultado.errores).toEqual({ contrasena: 'La contraseña necesita entre 8 y 72 caracteres.', correo: 'Ese correo no parece válido.' })
    expect(resultado.primero).toBe('correo')
    expect(resultado.general).toBe(AVISO_CAMPOS + ' Algo más falló.')
  })

  it('409: el correo o el celular repetido va en su campo', () => {
    expect(erroresDeApiAlta(new ApiError('Ese correo ya tiene cuenta.', { codigo: 'CONFLICTO', estado: 409 })).errores).toEqual({ correo: 'Ese correo ya tiene cuenta.' })
    const tel = erroresDeApiAlta(new ApiError('Ese teléfono ya tiene cuenta.', { codigo: 'CONFLICTO', estado: 409 }))
    expect(tel.errores).toEqual({ telefono: 'Ese teléfono ya tiene cuenta.' })
    expect(tel.primero).toBe('telefono')
    expect(tel.general).toBe(AVISO_CAMPOS)
  })

  it('un 403 o un error sin campos va al aviso general, sin el código', () => {
    const prohibido = erroresDeApiAlta(new ApiError('No puedes hacer eso con tu cuenta.', { codigo: 'PROHIBIDO', estado: 403 }))
    expect(prohibido).toEqual({ errores: {}, primero: null, general: 'No puedes hacer eso con tu cuenta.' })
    expect(erroresDeApiAlta(new ApiError('SIN_CONEXION: No hay conexión.')).general).toBe('No hay conexión.')
    expect(erroresDeApiAlta(new Error('')).general).toBe('No pudimos crear la cuenta. Inténtalo otra vez.')
  })

  it('un 409 sin campo claro queda como aviso', () => {
    const resultado = erroresDeApiAlta(new ApiError('Ese dato ya está registrado.', { codigo: 'CONFLICTO', estado: 409 }))
    expect(resultado.errores).toEqual({})
    expect(resultado.general).toBe('Ese dato ya está registrado.')
  })
})
