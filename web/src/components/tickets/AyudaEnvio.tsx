import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'

import { textoDeError } from '@/api/errors'
import { useApi } from '@/components/api/ApiProvider'
import { Conversacion } from '@/components/tickets/Conversacion'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { CategoriaTicket, Ticket } from '@/contrato/tipos'
import { useSondeo } from '@/hooks/useSondeo'
import { usuarioActual } from '@/session/sesion'
import {
  CATEGORIAS,
  estaAbierto,
  etiquetaCategoria,
  MENSAJE_YA_HAY_ABIERTO,
  MENSAJE_YA_ESTABA_ABIERTA,
  otroAbiertoDelEnvio,
  textoParaPersona,
  ticketDelEnvio,
  validarMensaje,
  yaEstabaAbierta,
} from '@/tickets/reglas'

/** «Pedir ayuda» del detalle de un envío. Solo para quien participa: la página pública de seguimiento no lo usa. */
export function AyudaEnvio({ envioId, codigo }: { envioId: string; codigo: string }) {
  const api = useApi()
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [cargando, setCargando] = useState(true)
  const [formulario, setFormulario] = useState(false)
  const [categoria, setCategoria] = useState<CategoriaTicket | ''>('')
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState(false)
  const campo = useId()
  const grupo = useRef<HTMLFieldSetElement>(null)

  const refrescar = useCallback(async () => {
    const lista = await api.listarTickets()
    const propio = ticketDelEnvio(lista, envioId)
    setTicket(propio ? await api.obtenerTicket(propio.id) : null)
  }, [api, envioId])

  useEffect(() => {
    let vivo = true
    refrescar()
      .catch(() => {
        /* sin lista, se ofrece el formulario y el pedido dirá qué pasó */
      })
      .finally(() => {
        if (vivo) setCargando(false)
      })
    return () => {
      vivo = false
    }
  }, [refrescar])

  useSondeo(
    () => {
      refrescar().catch(() => {
        /* se queda la última conversación */
      })
    },
    6000,
    ticket !== null,
  )

  useEffect(() => {
    if (formulario) grupo.current?.querySelector('input')?.focus()
  }, [formulario])

  async function pedir(event: FormEvent) {
    event.preventDefault()
    if (!categoria) {
      setError('Elige qué pasa.')
      return
    }
    const valido = validarMensaje(mensaje)
    if (!valido.ok) {
      setError(valido.error)
      return
    }
    setPendiente(true)
    setError(null)
    try {
      const nuevo = await api.pedirAyuda(envioId, { categoria, mensaje: valido.valor })
      setTicket(nuevo)
      setFormulario(false)
      setCategoria('')
      setMensaje('')
      setAviso(yaEstabaAbierta(nuevo, valido.valor) ? MENSAJE_YA_ESTABA_ABIERTA : 'Listo. Soporte ya recibió tu mensaje y te responde aquí mismo.')
    } catch (reason) {
      setError(textoDeError(reason, 'No pudimos pedir la ayuda. Inténtalo otra vez.'))
    } finally {
      setPendiente(false)
    }
  }

  async function escribir(cuerpo: string) {
    if (!ticket) return
    // Un ticket resuelto o cerrado no se reabre si el envío ya tiene otro abierto: se muestra ese.
    if (!estaAbierto(ticket.estado)) {
      const abierto = otroAbiertoDelEnvio(await api.listarTickets(), ticket)
      if (abierto) {
        setTicket(await api.obtenerTicket(abierto.id))
        throw new Error(MENSAJE_YA_HAY_ABIERTO)
      }
    }
    try {
      setTicket(await api.escribirEnTicket(ticket.id, cuerpo))
      setAviso(null)
    } catch (reason) {
      if (reason instanceof Error && reason.message.startsWith('CONFLICTO')) {
        await refrescar().catch(() => undefined)
      }
      throw reason
    }
  }

  if (cargando) return null

  return (
    <section className="mt-10 border-t border-[#E5E7EB] dark:border-border pt-6" aria-labelledby="ayuda-envio">
      {ticket ? (
        <>
          <h2 id="ayuda-envio" className="font-sans text-xl font-semibold tracking-normal md:text-2xl">
            Tu ayuda con {codigo}
          </h2>
          <p className="mt-3 text-xl">
            {etiquetaCategoria(ticket.categoria)}. {textoParaPersona(ticket.estado)}
          </p>
          {aviso ? (
            <p className="mt-3 text-lg" role="status">
              {aviso}
            </p>
          ) : null}
          <div className="mt-8">
            <Conversacion
              ticket={ticket}
              soporte={false}
              yoId={usuarioActual()?.id ?? null}
              etiqueta={estaAbierto(ticket.estado) ? 'Escríbele a soporte' : '¿Sigue igual? Cuéntanos y lo reabrimos'}
              pista="Cuéntanos lo que haya cambiado."
              puedeEscribir
              onEnviar={escribir}
            />
          </div>
        </>
      ) : (
        <>
          <h2 id="ayuda-envio" className="font-sans text-xl font-semibold tracking-normal md:text-2xl">
            ¿Algo no va bien con este envío?
          </h2>
          <p className="mt-3 max-w-xl text-xl">
            Cuéntale a soporte y te responde aquí mismo. Tu envío sigue su camino mientras tanto.
          </p>
          {formulario ? (
            <form className="mt-8 max-w-2xl" onSubmit={(event) => void pedir(event)} noValidate>
              <fieldset ref={grupo}>
                <legend className="text-lg font-medium">¿Qué pasa?</legend>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {CATEGORIAS.map((opcion) => (
                    <label
                      key={opcion.valor}
                      className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E5E7EB] dark:border-border bg-card px-4 py-3 has-[:checked]:border-magenta has-[:checked]:ring-1 has-[:checked]:ring-magenta"
                    >
                      <input
                        type="radio"
                        name="categoria"
                        value={opcion.valor}
                        checked={categoria === opcion.valor}
                        onChange={() => setCategoria(opcion.valor)}
                        className="mt-1.5 h-5 w-5 accent-[#c81e68]"
                      />
                      <span>
                        <span className="block text-lg font-medium">{opcion.etiqueta}</span>
                        <span className="block text-base text-muted-foreground">{opcion.detalle}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label htmlFor={campo} className="mb-2 mt-6 block text-lg font-medium">
                Cuéntanos con tus palabras
              </label>
              <Textarea
                id={campo}
                value={mensaje}
                placeholder="Por ejemplo: el mapa no se mueve desde hace un rato."
                onChange={(event) => setMensaje(event.target.value)}
              />
              {error ? (
                <p className="mt-3 text-danger" role="alert">
                  {error}
                </p>
              ) : null}
              <div className="mt-5 flex flex-wrap items-center gap-4">
                <Button type="submit" disabled={pendiente}>
                  {pendiente ? 'Enviando…' : 'Pedir ayuda'}
                </Button>
                <button
                  type="button"
                  className="text-lg underline underline-offset-4"
                  onClick={() => {
                    setFormulario(false)
                    setError(null)
                  }}
                >
                  Ahora no
                </button>
              </div>
            </form>
          ) : (
            <Button type="button" className="mt-6" onClick={() => setFormulario(true)}>
              Pedir ayuda
            </Button>
          )}
        </>
      )}
    </section>
  )
}
