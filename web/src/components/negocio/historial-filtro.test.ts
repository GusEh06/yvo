import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { Historial, type FiltroHistorial } from '@/components/negocio/Historial'
import { VALOR_TODOS, aSelect, deSelect, fechaDeIso, fechaVisible, isoDeFecha } from '@/lib/campos'

const BASE: FiltroHistorial = { estado: '', desde: '', hasta: '', consulta: '' }

function pintar(filtro: FiltroHistorial) {
  return renderToStaticMarkup(createElement(Historial, { envios: null, error: null, filtro, alCambiarFiltro: () => {}, alReintentar: () => {} }))
}

describe('filtro del historial con controles shadcn', () => {
  it('cambiar el estado y elegir una fecha deja los mismos valores para el API', () => {
    // El Select de Radix entrega el valor del ítem; «Todos» viaja como centinela y vuelve a ''.
    expect(aSelect('')).toBe(VALOR_TODOS)
    expect(deSelect(VALOR_TODOS)).toBe('')
    let filtro: FiltroHistorial = { ...BASE, estado: deSelect('en_camino') as FiltroHistorial['estado'] }
    // El Calendar entrega una fecha local; se manda como aaaa-mm-dd, igual que el input date.
    filtro = { ...filtro, desde: isoDeFecha(new Date(2026, 11, 5)) }
    expect(filtro).toEqual({ estado: 'en_camino', desde: '2026-12-05', hasta: '', consulta: '' })
  })

  it('muestra dd/mm/aaaa y lee aaaa-mm-dd sin correr el día', () => {
    expect(fechaVisible('2026-12-05')).toBe('05/12/2026')
    expect(isoDeFecha(fechaDeIso('2026-01-31')!)).toBe('2026-01-31')
    expect(fechaDeIso('')).toBeNull()
    expect(fechaVisible('')).toBe('')
  })

  it('pinta un combobox para el estado y botones de calendario para las fechas', () => {
    const vacio = pintar(BASE)
    expect(vacio).toContain('role="combobox"')
    expect(vacio).not.toContain('type="date"')
    expect(vacio).toContain('aria-label="Desde: sin fecha"')
    const elegido = pintar({ ...BASE, estado: 'en_camino', desde: '2026-12-05' })
    expect(elegido).toContain('aria-label="Desde: 05/12/2026"')
  })
})
