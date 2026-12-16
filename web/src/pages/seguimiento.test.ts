import { describe, expect, it } from 'vitest'

import type { RastreoPublico } from '@/contrato/tipos'
import { aplicarMarco, enlaceApp, enlacePublico, fraseEta, rumboDe, titularSeguimiento, type VistaSeguimiento } from '@/pages/seguimiento'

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

describe('posición con rumbo y ETA', () => {
  it('toma heading y ETA del marco y conserva el ETA si el marco no lo trae', () => {
    const vista: VistaSeguimiento = { rastreo: { ...rastreo, eta_segundos: 600 }, error: null, aviso: null }
    const movido = aplicarMarco(vista, {
      tipo: 'envio.ubicacion',
      ocurrido_en: '2026-12-15T15:02:00.000Z',
      datos: { lat: 1.5, lng: 2.5, heading: 210, velocidad_kmh: 28, registrado_en: '2026-12-15T15:02:00.000Z', eta_segundos: 300, distancia_restante_m: 2300 },
    })
    expect(movido.rastreo?.ubicacion_actual).toMatchObject({ lat: 1.5, lng: 2.5, heading: 210 })
    expect(movido.rastreo?.eta_segundos).toBe(300)
    expect(movido.rastreo?.distancia_restante_m).toBe(2300)
    expect(rumboDe(movido.rastreo?.ubicacion_actual ?? null)).toBe(210)
    const otra = aplicarMarco(movido, {
      tipo: 'envio.ubicacion',
      ocurrido_en: '2026-12-15T15:03:00.000Z',
      datos: { lat: 1.6, lng: 2.6, rumbo: 200, velocidad_kmh: 28, registrado_en: '2026-12-15T15:03:00.000Z' },
    })
    expect(otra.rastreo?.eta_segundos).toBe(300)
    expect(rumboDe(otra.rastreo?.ubicacion_actual ?? null)).toBe(200)
  })

  it('sin ETA no hay frase, y con poco tiempo dice «Menos de 2 min»', () => {
    expect(fraseEta(rastreo)).toBeNull()
    expect(fraseEta({ ...rastreo, eta_segundos: null })).toBeNull()
    expect(
      fraseEta({ ...rastreo, ubicacion_actual: { lat: 1, lng: 2, velocidad_kmh: 28, eta_segundos: 300, registrado_en: '2026-12-15T15:00:00.000Z' } })?.minutos,
    ).toBe('5 min')
    expect(fraseEta({ ...rastreo, eta_segundos: 600 })).toMatchObject({ antes: 'Ricardo llega en unos ', minutos: '10 min' })
    expect(fraseEta({ ...rastreo, eta_segundos: 90 })?.minutos).toBe('2 min')
    expect(fraseEta({ ...rastreo, estado: 'entregado', eta_segundos: 90 })).toBeNull()
  })
})

describe('marco envio.estado del enlace público', () => {
  const completo = {
    ...rastreo,
    ruta: [
      { lat: 8.9824, lng: -79.5196 },
      { lat: 8.9521, lng: -79.5347 },
    ],
    linea_de_tiempo: [{ id: 'e1', tipo: 'confirmado', mensaje: 'Quedó confirmado.', ocurrido_en: '2026-12-15T14:00:00.000Z' }],
  } as RastreoPublico

  it('mezcla el marco y conserva ruta y linea_de_tiempo si no vienen', () => {
    const vista: VistaSeguimiento = { rastreo: completo, error: null, aviso: 'Se cortó el seguimiento. Reconectando…' }
    const siguiente = aplicarMarco(vista, {
      tipo: 'envio.estado',
      ocurrido_en: '2026-12-15T15:05:00.000Z',
      datos: { codigo: 'YVO-4K7M', estado: 'entregado', estado_texto: 'Ya llegó a Casco Antiguo.', ruta: undefined },
    })
    expect(siguiente.rastreo?.estado).toBe('entregado')
    expect(siguiente.rastreo?.estado_texto).toBe('Ya llegó a Casco Antiguo.')
    expect(siguiente.rastreo?.ruta).toEqual(completo.ruta)
    expect(siguiente.rastreo?.linea_de_tiempo).toEqual(completo.linea_de_tiempo)
    expect(siguiente.rastreo?.origen).toEqual(completo.origen)
    expect(siguiente.aviso).toBeNull()
  })

  it('sin rastreo previo deja listas vacías en vez de undefined', () => {
    const siguiente = aplicarMarco({ rastreo: null, error: null, aviso: null }, {
      tipo: 'envio.estado',
      ocurrido_en: '2026-12-15T15:05:00.000Z',
      datos: { codigo: 'YVO-4K7M', estado: 'en_camino', estado_texto: 'Ricardo va en camino a Casco Antiguo.' },
    })
    expect(siguiente.rastreo?.linea_de_tiempo).toEqual([])
    expect(siguiente.rastreo?.ruta).toEqual([])
  })

  it('si el marco trae ruta y linea_de_tiempo, mandan las del marco', () => {
    const nueva = [{ lat: 1, lng: 1 }, { lat: 2, lng: 2 }]
    const siguiente = aplicarMarco({ rastreo: completo, error: null, aviso: null }, {
      tipo: 'envio.estado',
      ocurrido_en: '2026-12-15T15:05:00.000Z',
      datos: { ...completo, ruta: nueva, linea_de_tiempo: [] },
    })
    expect(siguiente.rastreo?.ruta).toEqual(nueva)
    expect(siguiente.rastreo?.linea_de_tiempo).toEqual([])
  })
})
