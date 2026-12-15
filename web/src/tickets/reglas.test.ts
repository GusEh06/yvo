import { describe, expect, it } from 'vitest'

import type { Ticket } from '@/contrato/tipos'
import {
  cuando,
  esDeSoporte,
  rotuloDeAutor,
  rotuloDeRol,
  MENSAJE_YA_ESTABA_ABIERTA,
  yaEstabaAbierta,
  MENSAJE_YA_HAY_ABIERTO,
  otroAbiertoDelEnvio,
  estadoTrasMensaje,
  etiquetaEstado,
  ordenarBandeja,
  siguientesEstados,
  sinAtender,
  textoParaPersona,
  ticketDelEnvio,
  validarMensaje,
  vistaPrevia,
} from '@/tickets/reglas'

function ticket(parcial: Partial<Ticket> & Pick<Ticket, 'id' | 'estado'>): Ticket {
  return {
    envio_id: 'env_1',
    codigo_envio: 'YVO-4K7M',
    asunto: 'Ayuda con YVO-4K7M',
    categoria: 'donde_esta',
    prioridad: 'normal',
    abierto_por: { id: 'ana', nombre: 'Ana' },
    asignado_a: null,
    mensajes: [],
    creado_en: '2026-12-15T14:00:00.000Z',
    actualizado_en: '2026-12-15T14:00:00.000Z',
    ...parcial,
  }
}

describe('validarMensaje', () => {
  it('pide algo escrito, ni muy corto ni muy largo', () => {
    expect(validarMensaje('   ')).toEqual({ ok: false, error: 'Escribe un mensaje.' })
    expect(validarMensaje('ay')).toEqual({ ok: false, error: 'Cuéntanos un poco más.' })
    expect(validarMensaje('  No se mueve  ')).toEqual({ ok: true, valor: 'No se mueve' })
    const largo = validarMensaje('a'.repeat(1001))
    expect(largo.ok).toBe(false)
    expect(validarMensaje('a'.repeat(1000)).ok).toBe(true)
  })
})

describe('estados del ticket', () => {
  it('soporte solo avanza: abierto, en atención, resuelto y cerrado', () => {
    expect(siguientesEstados('abierto')).toEqual(['en_atencion', 'resuelto'])
    expect(siguientesEstados('en_atencion')).toEqual(['resuelto'])
    expect(siguientesEstados('resuelto')).toEqual(['cerrado'])
    expect(siguientesEstados('cerrado')).toEqual([])
  })

  it('cuando soporte escribe en uno abierto, pasa a en atención', () => {
    expect(estadoTrasMensaje({ estado: 'abierto', esSoporte: true, esQuienAbrio: false })).toBe('en_atencion')
    expect(estadoTrasMensaje({ estado: 'en_atencion', esSoporte: true, esQuienAbrio: false })).toBe('en_atencion')
    expect(estadoTrasMensaje({ estado: 'resuelto', esSoporte: true, esQuienAbrio: false })).toBe('resuelto')
  })

  it('quien lo abrió lo reabre desde resuelto o cerrado, y en otro estado no cambia nada', () => {
    expect(estadoTrasMensaje({ estado: 'resuelto', esSoporte: false, esQuienAbrio: true })).toBe('abierto')
    expect(estadoTrasMensaje({ estado: 'cerrado', esSoporte: false, esQuienAbrio: true })).toBe('abierto')
    expect(estadoTrasMensaje({ estado: 'en_atencion', esSoporte: false, esQuienAbrio: true })).toBe('en_atencion')
    expect(estadoTrasMensaje({ estado: 'resuelto', esSoporte: false, esQuienAbrio: false })).toBe('resuelto')
  })

  it('los textos para la persona existen para cada estado', () => {
    expect(etiquetaEstado('en_atencion')).toBe('En atención')
    for (const estado of ['abierto', 'en_atencion', 'resuelto', 'cerrado'] as const) {
      expect(textoParaPersona(estado).length).toBeGreaterThan(10)
    }
  })

  it('un mensaje es de soporte según el rol del autor, no según quién abrió el ticket', () => {
    expect(esDeSoporte({ autor: { rol: 'persona' } })).toBe(false)
    expect(esDeSoporte({ autor: { rol: 'soporte' } })).toBe(true)
    expect(esDeSoporte({ autor: { rol: 'admin' } })).toBe(true)
    // Quien no abrió el ticket pero participa en el envío no es de soporte.
    for (const rol of ['negocio', 'sucursal', 'repartidor']) expect(esDeSoporte({ autor: { rol } })).toBe(false)
  })
})

describe('bandeja', () => {
  it('ordena lo pendiente primero, con prioridad alta arriba y lo más viejo antes', () => {
    const lista = [
      ticket({ id: 'cerrado', estado: 'cerrado' }),
      ticket({ id: 'resuelto', estado: 'resuelto' }),
      ticket({ id: 'atencion', estado: 'en_atencion' }),
      ticket({ id: 'nuevo', estado: 'abierto', actualizado_en: '2026-12-15T15:00:00.000Z' }),
      ticket({ id: 'viejo', estado: 'abierto', actualizado_en: '2026-12-15T13:00:00.000Z' }),
      ticket({ id: 'urgente', estado: 'abierto', prioridad: 'alta', actualizado_en: '2026-12-15T16:00:00.000Z' }),
    ]
    expect(ordenarBandeja(lista).map((item) => item.id)).toEqual([
      'urgente',
      'viejo',
      'nuevo',
      'atencion',
      'resuelto',
      'cerrado',
    ])
  })

  it('lo resuelto sale con lo más reciente primero y no cambia la lista original', () => {
    const lista = [
      ticket({ id: 'a', estado: 'resuelto', actualizado_en: '2026-12-10T10:00:00.000Z' }),
      ticket({ id: 'b', estado: 'resuelto', actualizado_en: '2026-12-12T10:00:00.000Z' }),
    ]
    expect(ordenarBandeja(lista).map((item) => item.id)).toEqual(['b', 'a'])
    expect(lista.map((item) => item.id)).toEqual(['a', 'b'])
  })

  it('cuenta los que esperan a soporte', () => {
    const lista = [ticket({ id: '1', estado: 'abierto' }), ticket({ id: '2', estado: 'abierto' }), ticket({ id: '3', estado: 'en_atencion' })]
    expect(sinAtender(lista)).toBe(2)
  })

  it('el ticket del envío es el abierto; si no hay, el más reciente', () => {
    const lista = [
      ticket({ id: 'viejo', estado: 'cerrado', actualizado_en: '2026-12-01T10:00:00.000Z' }),
      ticket({ id: 'reciente', estado: 'resuelto', actualizado_en: '2026-12-10T10:00:00.000Z' }),
      ticket({ id: 'otro-envio', estado: 'abierto', envio_id: 'env_2' }),
    ]
    expect(ticketDelEnvio(lista, 'env_1')?.id).toBe('reciente')
    expect(ticketDelEnvio([...lista, ticket({ id: 'activo', estado: 'en_atencion' })], 'env_1')?.id).toBe('activo')
    expect(ticketDelEnvio(lista, 'env_9')).toBeNull()
  })
})

describe('pedir ayuda cuando ya había una abierta', () => {
  it('detecta que el ticket devuelto es el de antes porque no trae el mensaje enviado', () => {
    const mensaje = (cuerpo: string) => ({ id: cuerpo, autor: { id: 'ana', nombre: 'Ana', rol: 'persona' as const }, cuerpo, creado_en: '2026-12-15T14:00:00.000Z' })
    const previo = ticket({ id: 'a', estado: 'abierto', mensajes: [mensaje('No se mueve.')] })
    expect(yaEstabaAbierta(previo, 'Otra cosa.')).toBe(true)
    expect(yaEstabaAbierta(previo, 'No se mueve.')).toBe(false)
    expect(MENSAJE_YA_ESTABA_ABIERTA).toMatch(/Ya había una ayuda abierta/)
  })
})

describe('reabrir', () => {
  it('un resuelto o cerrado no se reabre si el mismo envío tiene otro abierto o en atención', () => {
    const resuelto = ticket({ id: 'viejo', estado: 'resuelto' })
    const lista = [resuelto, ticket({ id: 'nuevo', estado: 'en_atencion' }), ticket({ id: 'ajeno', estado: 'abierto', envio_id: 'env_2' })]
    expect(otroAbiertoDelEnvio(lista, resuelto)?.id).toBe('nuevo')
    expect(otroAbiertoDelEnvio([resuelto, ticket({ id: 'c', estado: 'cerrado' })], resuelto)).toBeNull()
    expect(otroAbiertoDelEnvio([resuelto, ticket({ id: 'ajeno', estado: 'abierto', envio_id: 'env_2' })], resuelto)).toBeNull()
    expect(otroAbiertoDelEnvio([ticket({ id: 'solo', estado: 'abierto' })], { id: 'solo', envio_id: 'env_1' })).toBeNull()
  })

  it('el mensaje le dice qué hacer, de tú', () => {
    expect(MENSAJE_YA_HAY_ABIERTO).toMatch(/Ya tienes otra ayuda abierta/)
    expect(MENSAJE_YA_HAY_ABIERTO).toMatch(/envía tu mensaje ahí/)
  })
})

describe('textos', () => {
  it('la vista previa junta espacios y corta con puntos suspensivos', () => {
    expect(vistaPrevia('Lleva   un rato\nsin moverse')).toBe('Lleva un rato sin moverse')
    const corta = vistaPrevia('a'.repeat(200), 50)
    expect(corta).toHaveLength(50)
    expect(corta.endsWith('…')).toBe(true)
  })

  it('la hora sale en hora de Panamá: hoy, ayer o la fecha', () => {
    const ahora = new Date('2026-12-15T20:00:00.000Z')
    expect(cuando('2026-12-15T19:30:00.000Z', ahora)).toMatch(/^hoy, 2:30/)
    expect(cuando('2026-12-14T14:05:00.000Z', ahora)).toMatch(/^ayer, 9:05/)
    expect(cuando('2026-12-12T21:10:00.000Z', ahora)).toMatch(/^12 dic.*4:10/)
    // 2 a. m. UTC del 16 son las 9 p. m. del 15 en Panamá: todavía es hoy.
    expect(cuando('2026-12-16T02:00:00.000Z', ahora)).toMatch(/^hoy, 9:00/)
  })
})

describe('rótulos de quien escribe', () => {
  it('cada rol del contrato tiene su palabra y uno desconocido no rompe', () => {
    expect(['persona', 'negocio', 'sucursal', 'repartidor', 'soporte', 'admin'].map(rotuloDeRol)).toEqual([
      'Cliente',
      'Negocio',
      'Sucursal',
      'Repartidor',
      'Soporte',
      'Admin',
    ])
    expect(rotuloDeRol('mensajero')).toBeNull()
  })

  it('a quien mira lo llama Tú, y a los demás por nombre y rol', () => {
    const base = { abiertoPorId: 'ana', yoId: 'ana', soporteMira: false }
    expect(rotuloDeAutor({ ...base, autor: { id: 'ana', nombre: 'Ana', rol: 'persona' } })).toEqual({ nombre: 'Tú', mio: true, equipo: false })
    expect(rotuloDeAutor({ ...base, autor: { id: 'carla', nombre: 'Carla', rol: 'soporte' } })).toEqual({ nombre: 'Carla · Soporte', mio: false, equipo: true })
    expect(rotuloDeAutor({ ...base, autor: { id: 'jose', nombre: 'José', rol: 'repartidor' } })).toEqual({ nombre: 'José · Repartidor', mio: false, equipo: false })
  })

  it('quien no es de soporte ni de la persona que abrió no se toma por soporte', () => {
    const base = { abiertoPorId: 'ana', yoId: null, soporteMira: false }
    expect(rotuloDeAutor({ ...base, autor: { id: 'luis', nombre: 'Luis', rol: 'negocio' } })).toEqual({ nombre: 'Luis · Negocio', mio: false, equipo: false })
    expect(rotuloDeAutor({ ...base, autor: { id: 'ana', nombre: 'Ana', rol: 'persona' } }).mio).toBe(true)
  })

  it('soporte sin id conocido no se reconoce como autor de la persona', () => {
    const base = { abiertoPorId: 'ana', yoId: null, soporteMira: true }
    expect(rotuloDeAutor({ ...base, autor: { id: 'ana', nombre: 'Ana', rol: 'persona' } })).toEqual({ nombre: 'Ana · Cliente', mio: false, equipo: false })
  })
})
