import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const SRC = fileURLToPath(new URL('.', import.meta.url))

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre)
    return statSync(ruta).isDirectory() ? archivos(ruta) : [ruta]
  })
}

const todos = archivos(SRC)
const pantallas = todos.filter((ruta) => ruta.endsWith('.tsx') && !ruta.includes('.test.'))
const css = readFileSync(join(SRC, 'index.css'), 'utf8')

function conTexto(patron: RegExp) {
  return pantallas.filter((ruta) => patron.test(readFileSync(ruta, 'utf8'))).map((ruta) => ruta.replace(SRC, ''))
}

describe('reglas de DESIGN.md que se pueden vigilar', () => {
  it('no hay rótulos de esquina ni kickers', () => {
    expect(conTexto(/section-kicker|eyebrow|kicker/i)).toEqual([])
    expect(css).not.toMatch(/kicker/)
  })

  it('no hay pastillas ni mayúsculas decorativas', () => {
    expect(conTexto(/rounded-full|\buppercase\b|tracking-widest/)).toEqual([])
  })

  it('el naranja solo marca una sección y nunca es un botón ni un enlace', () => {
    const usos = pantallas.flatMap((ruta) =>
      readFileSync(ruta, 'utf8')
        .split('\n')
        .filter((linea) => /orange/.test(linea))
        .map((linea) => ruta.replace(SRC, '') + ': ' + linea.trim()),
    )
    for (const uso of usos) {
      expect(uso).toMatch(/border-t-\[3px\] border-orange/)
      expect(uso).not.toMatch(/<button|<a |Button/)
    }
  })

  it('el modo oscuro usa el azul noche y sus tarjetas', () => {
    const tokens = readFileSync(join(SRC, 'brand', 'yvo-tokens.css'), 'utf8')
    const oscuro = tokens.slice(tokens.indexOf('.dark'))
    expect(oscuro.toLowerCase()).toContain('#0b1224')
    expect(oscuro.toLowerCase()).toContain('#121b31')
  })

  it('el texto de la web está en español de Panamá, de tú', () => {
    expect(conTexto(/\b(usted|ustedes|vosotros|ordenador|coger|ahorita)\b/i)).toEqual([])
  })

  it('los tickets viejos del primer mock ya no existen en api/', () => {
    const api = todos.filter((ruta) => ruta.includes(join(SRC, 'api')) && /\.tsx?$/.test(ruta) && !ruta.includes('.test.'))
    for (const ruta of api) expect(readFileSync(ruta, 'utf8')).not.toMatch(/\b(createTicket|listTickets|watchTickets)\b/)
  })
})
