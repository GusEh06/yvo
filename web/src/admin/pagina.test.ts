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

  it('crear un admin pide confirmación antes de llamar al API', () => {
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
    // Backoffice corporativo (#126): el vacío es una línea de texto, sin el avatar animado.
    expect(fuente('components/admin/PorAprobar.tsx')).toContain('Nadie está esperando.')
    expect(fuente('components/admin/Cuentas.tsx')).toContain('No hay cuentas con ese filtro.')
    for (const archivo of ['components/admin/PorAprobar.tsx', 'components/admin/Cuentas.tsx', 'components/admin/EquipoYvo.tsx']) {
      expect(fuente(archivo)).not.toContain('EstadoVacio')
    }
    expect(fuente('pages/AdminPage.tsx')).toContain('Intentar otra vez')
    expect(fuente('pages/AdminPage.tsx')).toContain('role="status"')
    expect(fuente('components/admin/PorAprobar.tsx')).toContain('role="alert"')
  })

  it('cada botón de fila dice a quién afecta, para lectores de pantalla', () => {
    expect(fuente('components/admin/PorAprobar.tsx')).toMatch(/aria-label=\{ocupado \? 'Activando a ' \+ nombre : 'Activar a ' \+ nombre\}/)
  })

  it('solo se aprueba lo que define el contrato: no hay suspender ni reactivar', () => {
    for (const archivo of ['pages/AdminPage.tsx', 'components/admin/Cuentas.tsx', 'components/admin/PorAprobar.tsx', 'admin/equipo.ts', 'contrato/admin.ts', 'api/mock/admin.ts']) {
      // Mostrar el estado `suspendido` está bien; una acción para suspender o reactivar no.
      expect(fuente(archivo)).not.toMatch(/[Ss]uspender|[Rr]eactivar|fuera_de_turno/)
    }
    expect(fuente('components/admin/Cuentas.tsx')).not.toContain('<Button')
  })

  it('no usa degradados ni sombras; las cuentas van en tabla con encabezados (#126)', () => {
    for (const archivo of ['pages/AdminPage.tsx', 'components/admin/PorAprobar.tsx', 'components/admin/Cuentas.tsx', 'components/admin/EquipoYvo.tsx', 'components/admin/ConfirmarAccion.tsx']) {
      expect(fuente(archivo)).not.toMatch(/bg-gradient|backdrop-blur|shadow-/)
    }
    expect(fuente('components/admin/Cuentas.tsx')).toMatch(/<thead[\s\S]*scope="col"/)
  })
})

