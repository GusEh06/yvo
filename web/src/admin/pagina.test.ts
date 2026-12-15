import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

function fuente(ruta: string) {
  return readFileSync(fileURLToPath(new URL('../' + ruta, import.meta.url)), 'utf8')
}

describe('el área de admin', () => {
  it('/admin está detrás de la guarda del área admin', () => {
    expect(fuente('App.tsx')).toMatch(/path="admin"\s+element=\{\s*<RutaProtegida area="admin">\s*<AdminPage \/>/)
  })

  it('suspender y crear un admin piden confirmación antes de llamar al API', () => {
    const pagina = fuente('pages/AdminPage.tsx')
    expect(pagina).toMatch(/alSuspender=\{setPorSuspender\}/)
    expect(pagina).toMatch(/verbo="Suspender"/)
    expect(fuente('components/admin/EquipoYvo.tsx')).toMatch(/rol === 'admin'\) setConfirmando/)
    expect(fuente('components/admin/EquipoYvo.tsx')).toContain('verbo="Crear admin"')
  })

  it('la confirmación es un diálogo modal con el foco en Cancelar', () => {
    const dialogo = fuente('components/admin/ConfirmarAccion.tsx')
    expect(dialogo).toContain('showModal()')
    expect(dialogo).toMatch(/autoFocus onClick=\{alCancelar\}/)
    expect(dialogo).toContain('aria-labelledby')
  })

  it('los estados de carga, vacío y error están en cada sección', () => {
    for (const archivo of ['components/admin/PorAprobar.tsx', 'components/admin/Cuentas.tsx', 'components/admin/EquipoYvo.tsx']) {
      expect(fuente(archivo)).toContain('aria-busy')
    }
    expect(fuente('components/admin/PorAprobar.tsx')).toContain('EstadoVacio')
    expect(fuente('components/admin/Cuentas.tsx')).toContain('EstadoVacio')
    expect(fuente('pages/AdminPage.tsx')).toContain('Intentar otra vez')
    expect(fuente('pages/AdminPage.tsx')).toContain('role="status"')
    expect(fuente('components/admin/PorAprobar.tsx')).toContain('role="alert"')
  })

  it('cada botón de fila dice a quién afecta, para lectores de pantalla', () => {
    expect(fuente('components/admin/PorAprobar.tsx')).toMatch(/aria-label=\{ocupado \? 'Activando a ' \+ nombre : 'Activar a ' \+ nombre\}/)
    expect(fuente('components/admin/Cuentas.tsx')).toContain("aria-label={'Suspender a ' + nombre}")
  })

  it('no usa tablas, degradados ni sombras', () => {
    for (const archivo of ['pages/AdminPage.tsx', 'components/admin/PorAprobar.tsx', 'components/admin/Cuentas.tsx', 'components/admin/EquipoYvo.tsx', 'components/admin/ConfirmarAccion.tsx']) {
      expect(fuente(archivo)).not.toMatch(/<table|<thead|bg-gradient|backdrop-blur|shadow-/)
    }
  })
})
