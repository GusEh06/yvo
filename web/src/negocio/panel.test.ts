import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import type { Envio } from '@/contrato/tipos'
import {
  enMarcha,
  enviosPorDia,
  enlaceDeSeguimiento,
  etiquetaDeEstado,
  fechaCorta,
  fraseDelGasto,
  fraseDelRitmo,
  masRecientesPrimero,
  mayorDelDia,
  repartoPorSucursal,
  ruta,
  textoDeSucursal,
  textoDelHistorial,
  textoEnMarcha,
  textoEnviosContados,
  textoFacturacion,
} from '@/negocio/panel'

function envio(parcial: Partial<Envio>) {
  return { estado: 'confirmado', confirmado_en: '2026-12-10T15:00:00-05:00', ...parcial } as Pick<Envio, 'estado' | 'confirmado_en'>
}

describe('envíos en marcha', () => {
  it('cuenta los que todavía andan por la calle y deja fuera los cerrados y los sin confirmar', () => {
    const marcha = ['confirmado', 'asignado', 'aceptado', 'recogido', 'en_camino'] as const
    const fuera = ['borrador', 'cotizado', 'entregado', 'cancelado'] as const
    for (const estado of marcha) expect(enMarcha({ estado })).toBe(true)
    for (const estado of fuera) expect(enMarcha({ estado })).toBe(false)
  })

  it('ordena lo más nuevo primero sin tocar la lista original', () => {
    const lista = [{ creado_en: '2026-12-01T10:00:00-05:00' }, { creado_en: '2026-12-14T10:00:00-05:00' }, { creado_en: '2026-12-08T10:00:00-05:00' }]
    const copia = [...lista]
    expect(masRecientesPrimero(lista).map((item) => item.creado_en.slice(0, 10))).toEqual(['2026-12-14', '2026-12-08', '2026-12-01'])
    expect(lista).toEqual(copia)
  })

  it('las frases concuerdan en singular y plural', () => {
    expect(textoEnMarcha(0)).toBe('Nada en marcha ahora.')
    expect(textoEnMarcha(1)).toBe('1 envío en marcha.')
    expect(textoEnMarcha(3)).toBe('3 envíos en marcha.')
  })
})

describe('los cuadritos del mes', () => {
  it('cuenta con la misma regla de la cuenta del mes: confirmado_en en hora de Panamá, sin cancelados', () => {
    const dias = enviosPorDia(
      [
        envio({ confirmado_en: '2026-12-03T10:00:00-05:00' }),
        envio({ confirmado_en: '2026-12-03T18:30:00-05:00', estado: 'entregado' }),
        // 9 p. m. del 14 en Panamá ya es el 15 en UTC: cuenta el 14.
        envio({ confirmado_en: '2026-12-15T02:00:00Z', estado: 'en_camino' }),
        envio({ confirmado_en: '2026-12-05T09:00:00-05:00', estado: 'cancelado' }),
        envio({ confirmado_en: null, estado: 'cotizado' }),
        envio({ confirmado_en: '2026-11-30T09:00:00-05:00' }),
        // 11 p. m. del 31 de diciembre en Panamá ya es enero en UTC: sigue siendo diciembre.
        envio({ confirmado_en: '2027-01-01T04:30:00Z' }),
      ],
      '2026-12',
      '2026-12-15',
    )
    expect(dias).toHaveLength(31)
    expect(dias[2].envios).toBe(2)
    expect(dias[13].envios).toBe(1)
    expect(dias[4].envios).toBe(0)
    expect(dias[30].envios).toBe(1)
    expect(dias.reduce((suma, dia) => suma + dia.envios, 0)).toBe(4)
    expect(mayorDelDia(dias)).toBe(2)
  })

  it('marca hoy y los días que faltan', () => {
    const dias = enviosPorDia([], '2026-02', '2026-02-10')
    expect(dias).toHaveLength(28)
    expect(dias.find((dia) => dia.hoy)?.dia).toBe(10)
    expect(dias.filter((dia) => dia.futuro)).toHaveLength(18)
    expect(dias.every((dia) => dia.envios === 0)).toBe(true)
  })

  it('un mes que ya pasó no tiene días por venir, y uno que no empieza los tiene todos', () => {
    expect(enviosPorDia([], '2026-11', '2026-12-15').some((dia) => dia.futuro)).toBe(false)
    expect(enviosPorDia([], '2027-01', '2026-12-15').every((dia) => dia.futuro)).toBe(true)
  })

  it('dice cuántos días con envíos van', () => {
    const lista = [envio({ confirmado_en: '2026-12-03T10:00:00-05:00' }), envio({ confirmado_en: '2026-12-09T10:00:00-05:00' })]
    expect(fraseDelRitmo(enviosPorDia(lista, '2026-12', '2026-12-15'), '2026-12')).toBe('Mandaste envíos en 2 de los 15 días que van de diciembre.')
    expect(fraseDelRitmo(enviosPorDia(lista, '2026-12', '2027-01-02'), '2026-12')).toBe('Mandaste envíos en 2 de los 31 días de diciembre.')
    expect(fraseDelRitmo(enviosPorDia([], '2026-12', '2026-12-01'), '2026-12')).toBe('Todavía no mandas nada en diciembre.')
    expect(fraseDelRitmo(enviosPorDia(lista, '2026-12', '2026-11-30'), '2026-12')).toBe('diciembre todavía no empieza.')
  })
})

describe('el gasto y la facturación', () => {
  it('parte la frase para pintar el monto aparte, con dos decimales y miles', () => {
    expect(fraseDelGasto({ monto_total: '13.00' })).toEqual({ antes: 'Este mes llevas', monto: 'B/. 13.00', despues: '.' })
    expect(fraseDelGasto({ monto_total: '1234.5' }).monto).toBe('B/. 1,234.50')
    expect(fraseDelGasto({ monto_total: '0.00' }).monto).toBe('B/. 0.00')
  })

  it('cuenta los envíos en singular y plural', () => {
    expect(textoEnviosContados(0)).toBe('Todavía no confirmas ningún envío este mes.')
    expect(textoEnviosContados(1)).toBe('1 envío ya cuenta.')
    expect(textoEnviosContados(2)).toBe('2 envíos ya cuentan.')
  })

  it('dice cómo y a dónde se factura', () => {
    expect(textoFacturacion({ modo_facturacion: 'mensual', correo_facturacion: 'facturas@ferreteriaelpuente.pa' })).toBe(
      'Se factura una vez al mes, a facturas@ferreteriaelpuente.pa.',
    )
    expect(textoFacturacion({ modo_facturacion: 'por_envio', correo_facturacion: 'a@b.pa' })).toBe('Cada envío se factura al confirmarlo, a a@b.pa.')
  })
})

describe('el reparto por sucursal', () => {
  const resumen = {
    monto_total: '13.00',
    por_sucursal: [
      { sucursal_id: 's2', nombre: 'San Francisco', monto: '0.00', envios: 0 },
      { sucursal_id: 's1', nombre: 'Obarrio', monto: '13.00', envios: 2 },
    ],
  }

  it('pone primero a la que más gasta y le da su parte del total', () => {
    const reparto = repartoPorSucursal(resumen)
    expect(reparto.map((sucursal) => sucursal.nombre)).toEqual(['Obarrio', 'San Francisco'])
    expect(reparto[0].parte).toBe(1)
    expect(reparto[1].parte).toBe(0)
  })

  it('con el mes en cero nadie tiene parte, y si empatan va por nombre', () => {
    const vacio = repartoPorSucursal({
      monto_total: '0.00',
      por_sucursal: [
        { sucursal_id: 'b', nombre: 'Costa del Este', monto: '0.00', envios: 0 },
        { sucursal_id: 'a', nombre: 'Albrook', monto: '0.00', envios: 0 },
      ],
    })
    expect(vacio.map((sucursal) => sucursal.nombre)).toEqual(['Albrook', 'Costa del Este'])
    expect(vacio.every((sucursal) => sucursal.parte === 0)).toBe(true)
  })

  it('reparte varias sucursales sin pasarse de 1', () => {
    const reparto = repartoPorSucursal({
      monto_total: '30.00',
      por_sucursal: [
        { sucursal_id: 'a', nombre: 'A', monto: '10.00', envios: 2 },
        { sucursal_id: 'b', nombre: 'B', monto: '20.00', envios: 4 },
      ],
    })
    expect(reparto.map((sucursal) => Math.round(sucursal.parte * 100))).toEqual([67, 33])
  })

  it('las frases de cada sucursal concuerdan', () => {
    expect(textoDeSucursal(0)).toBe('Sin envíos este mes.')
    expect(textoDeSucursal(1)).toBe('1 envío este mes.')
    expect(textoDeSucursal(5)).toBe('5 envíos este mes.')
  })
})

describe('el historial', () => {
  it('la ruta va de barrio a barrio', () => {
    expect(ruta({ origen: { barrio: 'Obarrio' }, destino: { barrio: 'Casco Antiguo' } } as Pick<Envio, 'origen' | 'destino'>)).toBe('Obarrio → Casco Antiguo')
  })

  it('la fecha corta usa el día de Panamá', () => {
    // 9 p. m. del 14 en Panamá es el 15 en UTC.
    expect(fechaCorta('2026-12-15T02:00:00Z')).toMatch(/^14 dic/)
    expect(fechaCorta('2026-12-15T15:00:00Z')).toMatch(/^15 dic/)
  })

  it('cuenta lo que muestra', () => {
    expect(textoDelHistorial(0)).toBe('No hay envíos con ese filtro.')
    expect(textoDelHistorial(1)).toBe('1 envío.')
    expect(textoDelHistorial(12)).toBe('12 envíos.')
  })
})

describe('el enlace al seguimiento', () => {
  it('lleva a /r/<token> y no existe sin token', () => {
    expect(enlaceDeSeguimiento({ token_rastreo: 'trk_K7mQ2pL9' })).toBe('/r/trk_K7mQ2pL9')
    expect(enlaceDeSeguimiento({ token_rastreo: null })).toBeNull()
  })

  it('cada fila de la tabla ofrece «Ver en el mapa» solo si hay token, como enlace con nombre accesible', () => {
    const tabla = readFileSync(fileURLToPath(new URL('../components/negocio/TablaEnvios.tsx', import.meta.url)), 'utf8')
    expect(tabla).toContain('enlaceDeSeguimiento(envio) ? (')
    expect(tabla).toContain('Ver en el mapa')
    expect(tabla).toMatch(/<Link[^>]*\n[^]*aria-label=\{'Ver en el mapa el envío ' \+ envio.codigo\}/)
  })
})

describe('la etiqueta del estado', () => {
  it('es texto llano y con mayúscula inicial', () => {
    expect(etiquetaDeEstado('en_camino')).toBe('En camino')
    expect(etiquetaDeEstado('entregado')).toBe('Entregado')
    expect(etiquetaDeEstado('confirmado')).toBe('Confirmado')
  })
})

describe('la página del panel', () => {
  function fuente(ruta: string) {
    return readFileSync(fileURLToPath(new URL('../' + ruta, import.meta.url)), 'utf8')
  }

  it('abre con el gasto del mes y ofrece crear un envío', () => {
    const pagina = fuente('pages/NegocioPage.tsx')
    expect(pagina).toContain('Gasto de {nombreMes(mes)}')
    expect(pagina).toMatch(/<Link to="\/enviar">Crear envío<\/Link>/)
    for (const parte of ['RitmoDelMes', 'EnviosEnMarcha', 'Sucursales', 'Historial']) expect(pagina).toContain('<' + parte)
  })

  it('sin degradados, desenfoques ni sombras, y sin animaciones decorativas', () => {
    for (const archivo of ['pages/NegocioPage.tsx', 'components/negocio/Historial.tsx', 'components/negocio/EnviosEnMarcha.tsx', 'components/negocio/TablaEnvios.tsx', 'components/negocio/Sucursales.tsx', 'components/negocio/RitmoDelMes.tsx']) {
      expect(fuente(archivo)).not.toMatch(/bg-gradient|backdrop-blur|shadow-|animate-|YvoAvatar/)
    }
  })

  it('los envíos van en una tabla con código, origen → destino, estado, repartidor, monto y fecha', () => {
    const tabla = fuente('components/negocio/TablaEnvios.tsx')
    for (const columna of ['Código', 'Origen → destino', 'Estado', 'Repartidor', 'Monto', 'Fecha', 'Seguimiento']) expect(tabla).toContain('\n              ' + columna + '\n')
    expect(fuente('components/negocio/EnviosEnMarcha.tsx')).toContain('<TablaEnvios')
    expect(fuente('components/negocio/Historial.tsx')).toContain('<TablaEnvios')
  })

  it('cada estado de carga y de error tiene su aviso para lectores de pantalla', () => {
    for (const archivo of ['components/negocio/EnviosEnMarcha.tsx', 'components/negocio/Historial.tsx']) {
      const texto = fuente(archivo)
      expect(texto).toContain('role="alert"')
      expect(texto).toContain('aria-busy')
    }
    expect(fuente('components/negocio/Historial.tsx')).toContain('role="status"')
  })
})
