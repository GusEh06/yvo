import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

function fuente(ruta: string) {
  return readFileSync(fileURLToPath(new URL('../' + ruta, import.meta.url)), 'utf8')
}

describe('las rutas cuelgan de la sesión', () => {
  const app = fuente('App.tsx')

  it('enviar, envíos, negocio y soporte van detrás de RutaProtegida con su área', () => {
    for (const [ruta, area, pagina] of [
      ['enviar', 'enviar', 'EnviarPage'],
      ['envios/:envioId', 'envios', 'EnvioPage'],
      ['negocio', 'negocio', 'NegocioPage'],
      ['soporte', 'soporte', 'SoportePage'],
    ]) {
      const patron = new RegExp('path="' + ruta + '"\\s+element=\\{\\s*<RutaProtegida area="' + area + '">\\s*<' + pagina + ' />')
      expect(app).toMatch(patron)
    }
  })

  it('el seguimiento público, entrar y registro no piden sesión', () => {
    expect(app).toMatch(/path="r\/:token" element=\{<SeguimientoPage \/>\}/)
    expect(app).toMatch(/path="entrar" element=\{<EntrarPage \/>\}/)
    expect(app).toMatch(/path="registro" element=\{<RegistroPage \/>\}/)
  })

  it('el SesionProvider envuelve las rutas, dentro del router', () => {
    expect(app.indexOf('<BrowserRouter>')).toBeLessThan(app.indexOf('<SesionProvider>'))
    expect(app.indexOf('<SesionProvider>')).toBeLessThan(app.indexOf('<Routes>'))
  })

  it('la mesa ya no trae el selector de rol: la sesión real lo reemplaza', () => {
    const mesa = fuente('pages/SoportePage.tsx')
    expect(mesa).not.toMatch(/Entro como|entrarMesa|rolMesa|sesionDemo/)
  })

  it('ninguna página guarda en localStorage el rol ni el token', () => {
    for (const archivo of ['session/sesion.ts', 'session/almacen.ts', 'components/session/SesionProvider.tsx']) {
      const sinComentarios = fuente(archivo).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      expect(sinComentarios).not.toMatch(/localStorage/)
    }
  })
})
