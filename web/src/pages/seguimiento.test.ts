import { describe, expect, it } from 'vitest'

import type { RastreoPublico } from '@/contrato/tipos'
import { aplicarMarco, enlaceApp, enlacePublico, titularSeguimiento, type VistaSeguimiento } from '@/pages/seguimiento'

const rastreo = {
  codigo: 'YVO-4K7M',
  estado: 'en_camino',
  fase_mapa: 'en_camino',
  estado_texto: 'Ricardo va en camino a Casco Antiguo.',
  origen: { barrio: 'Obarrio', lat: 1, lng: 2 },
  destino: { barrio: 'Casco Antiguo', lat: 3, lng: 4 },
  repartidor: { nombre: 'Ricardo', vehiculo: 'moto' },
  ubicacion_actual: null,
  ruta: [],
  linea_de_tiempo: [],
  actualizado_en: '2026-12-15T15:00:00.000Z',
} as RastreoPublico

describe('enlaces del seguimiento', () => {
  it('codifica el token en la página y en el enlace de la app', () => {
    expect(enlacePublico('https://yvo.pa/', 'trk_a/b c')).toBe('https://yvo.pa/r/trk_a%2Fb%20c')
    expect(enlaceApp('trk_a/b c')).toBe('yvo://rastreo/trk_a%2Fb%20c')
  })
})

describe('corte del socket', () => {
  it('mantiene el último rastreo y no cambia el titular a enlace inexistente', () => {
    const vista: VistaSeguimiento = { rastreo, error: null, aviso: null }
    const cortado = aplicarMarco(vista, {
      tipo: 'seguimiento.reconectando',
      ocurrido_en: '2026-12-15T15:01:00.000Z',
      datos: { mensaje: 'Se cortó el seguimiento. Reconectando…' },
    })
    expect(cortado.rastreo).toBe(rastreo)
    expect(cortado.aviso).toBe('Se cortó el seguimiento. Reconectando…')
    expect(titularSeguimiento(cortado)).toBe('Ricardo va en camino a Casco Antiguo.')
    expect(titularSeguimiento(cortado)).not.toBe('No encontramos ese enlace.')
  })

  it('deja el error de token solo cuando todavía no hay datos', () => {
    const vacia: VistaSeguimiento = { rastreo: null, error: null, aviso: null }
    const fallo = aplicarMarco(vacia, {
      tipo: 'suscripcion.rechazada',
      ocurrido_en: '2026-12-15T15:01:00.000Z',
      datos: { mensaje: 'No encontramos ese seguimiento.' },
    })
    expect(fallo.rastreo).toBeNull()
    expect(fallo.error).toBe('No encontramos ese seguimiento.')
    expect(titularSeguimiento(fallo)).toBe('No encontramos ese enlace.')
  })
})
