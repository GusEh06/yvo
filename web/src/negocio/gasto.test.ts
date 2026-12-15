import { describe, expect, it } from 'vitest'

import type { Envio } from '@/contrato/tipos'
import { armarResumen, cuentaDelMes, filtrarEnvios, mesAnterior, sucursalDelPanel, textoComparacion } from '@/negocio/gasto'

function envio(parcial: Pick<Envio, 'codigo' | 'estado' | 'monto_total' | 'creado_en'>): Envio {
  return {
    id: parcial.codigo,
    codigo: parcial.codigo,
    token_rastreo: null,
    cotizacion_id: null,
    estado: parcial.estado,
    estado_texto: parcial.estado,
    repartidor: null,
    origen: { barrio: 'Obarrio', direccion: 'Calle 50', referencia: null, lat: 8.98, lng: -79.52 },
    destino: { barrio: 'Casco Antiguo', direccion: 'Plaza', referencia: null, lat: 8.95, lng: -79.53 },
    destinatario_nombre: 'Luis',
    destinatario_telefono: '+50760003333',
    contenido: 'Caja',
    notas: null,
    tamano: 'mediano',
    valor_declarado: '0.00',
    quiere_seguro: false,
    monto_total: parcial.monto_total,
    moneda: 'PAB',
    enlace: null,
    creado_en: parcial.creado_en,
    actualizado_en: parcial.creado_en,
  }
}

const diciembre = [
  envio({ codigo: 'YVO-4K7M', estado: 'en_camino', monto_total: '8.25', creado_en: '2026-12-15T19:00:00.000Z' }),
  envio({ codigo: 'YVO-8D4C', estado: 'entregado', monto_total: '4.75', creado_en: '2026-12-02T15:00:00.000Z' }),
  envio({ codigo: 'YVO-2219', estado: 'confirmado', monto_total: '3.50', creado_en: '2026-12-15T19:00:00.000Z' }),
  envio({ codigo: 'YVO-3N1A', estado: 'entregado', monto_total: '8.50', creado_en: '2026-11-20T15:00:00.000Z' }),
]

describe('cuenta del negocio', () => {
  it('suma diciembre sin el confirmado y compara con noviembre', () => {
    expect(cuentaDelMes(diciembre, '2026-12')).toEqual({ monto: '13.00', envios: 2 })
    expect(cuentaDelMes(diciembre, '2026-11')).toEqual({ monto: '8.50', envios: 1 })
    expect(mesAnterior('2026-12')).toBe('2026-11')
    expect(mesAnterior('2026-01')).toBe('2025-12')
    expect(textoComparacion('13.00', '8.50', 'noviembre')).toBe('Van B/. 4.50 más que en noviembre.')
    expect(textoComparacion('4.75', '8.50', 'octubre')).toBe('Van B/. 3.75 menos que en octubre.')
    expect(textoComparacion('8.50', '8.50', 'octubre')).toBe('Igual que en octubre.')
  })

  it('el resumen es de una sola sucursal', () => {
    const resumen = armarResumen('2026-12', diciembre)
    expect(resumen.monto_total).toBe('13.00')
    expect(resumen.por_sucursal).toHaveLength(1)
    expect(sucursalDelPanel(resumen)?.nombre).toBe('Obarrio')
  })

  it('filtra por estado, día de Panamá y código', () => {
    const codigos = filtrarEnvios(diciembre, { estado: 'entregado', desde: '2026-12-01', hasta: '2026-12-31' }).map(
      (item) => item.codigo,
    )
    expect(codigos).toEqual(['YVO-8D4C'])
    expect(filtrarEnvios(diciembre, { q: '4k7' }).map((item) => item.codigo)).toEqual(['YVO-4K7M'])
    const borde = filtrarEnvios(diciembre, { desde: '2026-12-15', hasta: '2026-12-15' }).map((item) => item.codigo)
    expect(borde).toContain('YVO-4K7M')
    expect(borde).not.toContain('YVO-8D4C')
  })
})
