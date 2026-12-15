import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

function fuente(nombre: string) {
  return readFileSync(fileURLToPath(new URL('./' + nombre, import.meta.url)), 'utf8')
}

describe('pedir ayuda solo con sesión de participante', () => {
  it('la página pública /r/:token no trae el botón ni llama a los tickets', () => {
    const publica = fuente('SeguimientoPage.tsx')
    expect(publica).not.toMatch(/AyudaEnvio/)
    expect(publica).not.toMatch(/pedirAyuda/)
    expect(publica).not.toMatch(/Pedir ayuda/)
    expect(publica).not.toMatch(/Ticket/i)
  })

  it('el detalle del envío sí ofrece la ayuda', () => {
    expect(fuente('EnvioPage.tsx')).toMatch(/<AyudaEnvio /)
  })

  it('la bandeja de tickets vive en la mesa de soporte', () => {
    expect(fuente('SoportePage.tsx')).toMatch(/<BandejaTickets /)
  })
})
