import { useCallback, useEffect, useRef, useState } from 'react'

import { textoDeError } from '@/api/errors'
import { useApi } from '@/components/api/ApiProvider'
import { EstadoVacio } from '@/components/brand/EstadoVacio'
import { Conversacion } from '@/components/tickets/Conversacion'
import { Button } from '@/components/ui/button'
import type { CambiarTicket, EstadoTicket, Ticket } from '@/contrato/tipos'
import { useSondeo } from '@/hooks/useSondeo'
import { cn } from '@/lib/utils'
import { usuarioActual } from '@/session/sesion'
import {
  ACCION_ESTADO,
  cuando,
  ESTADOS_FILTRO,
  etiquetaCategoria,
  etiquetaEstado,
  ordenarBandeja,
  siguientesEstados,
  ultimoMensaje,
  vistaPrevia,
} from '@/tickets/reglas'

type Props = {
  /** Si viene de un envío, se abre el ticket de ese envío. */
  envioInicial: string | null
  onAbrirEnvio: (envioId: string) => void
}

export function BandejaTickets({ envioInicial, onAbrirEnvio }: Props) {
  const api = useApi()
  const yo = usuarioActual()
  const [estado, setEstado] = useState<'' | EstadoTicket>('')
  const [lista, setLista] = useState<Ticket[]>([])
  const [elegido, setElegido] = useState<string | null>(null)
  const [detalle, setDetalle] = useState<Ticket | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState(false)
  const inicial = useRef(envioInicial)

  const cargar = useCallback(async () => {
    try {
      const siguiente = ordenarBandeja(await api.listarTickets({ estado }))
      setLista(siguiente)
      setError(null)
      setElegido((actual) => {
        if (actual && siguiente.some((item) => item.id === actual)) return actual
        const delEnvio = inicial.current ? siguiente.find((item) => item.envio_id === inicial.current) : undefined
        inicial.current = null
        return (delEnvio ?? siguiente[0])?.id ?? null
      })
    } catch (reason) {
      setError(textoDeError(reason, 'No pudimos abrir los tickets.'))
    } finally {
      setCargando(false)
    }
  }, [api, estado])

  useEffect(() => {
    void cargar()
  }, [cargar])

  useEffect(() => {
    if (!elegido) {
      setDetalle(null)
      return
    }
    let vivo = true
    api
      .obtenerTicket(elegido)
      .then((siguiente) => {
        if (vivo) setDetalle(siguiente)
      })
      .catch((reason: unknown) => {
        if (vivo) setError(textoDeError(reason, 'No pudimos abrir ese ticket.'))
      })
    return () => {
      vivo = false
    }
  }, [api, elegido])

  useSondeo(() => {
    void cargar()
    if (elegido) {
      api
        .obtenerTicket(elegido)
        .then(setDetalle)
        .catch(() => {
          /* se queda lo que ya se veía */
        })
    }
  })

  const ticket = detalle && detalle.id === elegido ? detalle : null

  function reemplazar(siguiente: Ticket) {
    setDetalle(siguiente)
    setLista((actual) => ordenarBandeja(actual.map((item) => (item.id === siguiente.id ? siguiente : item))))
  }

  async function cambiar(cambio: CambiarTicket, listo: string) {
    if (!ticket) return
    setPendiente(true)
    setError(null)
    setAviso(null)
    try {
      reemplazar(await api.cambiarTicket(ticket.id, cambio))
      setAviso(listo)
    } catch (reason) {
      setError(textoDeError(reason, 'No pudimos guardar el cambio.'))
    } finally {
      setPendiente(false)
    }
  }

  async function escribir(cuerpo: string) {
    if (!ticket) return
    reemplazar(await api.escribirEnTicket(ticket.id, cuerpo))
    setAviso(null)
  }

  const siguientes = ticket ? siguientesEstados(ticket.estado) : []
  const esMio = Boolean(ticket && yo && ticket.asignado_a?.id === yo.id)

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div>
        <label className="block">
          <span className="mb-2 block text-lg font-medium">Estado</span>
          <select
            className="h-12 w-full rounded-xl border border-border bg-card px-3 text-lg sm:w-64"
            value={estado}
            onChange={(event) => {
              setEstado(event.target.value as '' | EstadoTicket)
              setAviso(null)
            }}
          >
            {ESTADOS_FILTRO.map((opcion) => (
              <option key={opcion.etiqueta} value={opcion.valor}>
                {opcion.etiqueta}
              </option>
            ))}
          </select>
        </label>

        {error ? (
          <p className="mt-4 text-danger" role="alert">
            {error}
          </p>
        ) : null}

        {cargando ? (
          <EstadoVacio className="mt-8" compacto avatar="searching" titulo="Buscando los tickets." anunciar />
        ) : lista.length === 0 ? (
          <EstadoVacio className="mt-10" avatar="idle" titulo="No hay tickets con ese filtro." texto="Cuando alguien pida ayuda con un envío, aparece aquí." />
        ) : (
          <ul className="mt-8 divide-y divide-border border-t border-border">
            {lista.map((item) => {
              const ultimo = ultimoMensaje(item)
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-current={item.id === elegido ? 'true' : undefined}
                    className={cn('block w-full py-4 text-left', item.id === elegido ? 'border-l-4 border-magenta pl-4' : 'pl-5')}
                    onClick={() => {
                      setElegido(item.id)
                      setAviso(null)
                    }}
                  >
                    <span className="flex items-baseline justify-between gap-4">
                      <span className="amount text-2xl">{item.codigo_envio}</span>
                      <span className="text-base text-muted-foreground">{cuando(item.actualizado_en)}</span>
                    </span>
                    <span className="mt-1 block text-lg">
                      {etiquetaCategoria(item.categoria)} · {item.abierto_por.nombre}
                    </span>
                    <span className="block text-muted-foreground">{vistaPrevia(ultimo?.cuerpo ?? '')}</span>
                    <span className="mt-1 block text-base font-medium">
                      {etiquetaEstado(item.estado)}
                      {item.prioridad === 'alta' ? ' · Prioridad alta' : ''}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {ticket ? (
        <section aria-labelledby="ticket-detalle">
          <h2 id="ticket-detalle" className="amount text-4xl">
            {ticket.codigo_envio}
          </h2>
          <p className="mt-2 text-xl">
            {ticket.abierto_por.nombre} · {etiquetaCategoria(ticket.categoria)}
          </p>
          <p className="mt-1 text-lg">
            {etiquetaEstado(ticket.estado)}
            {ticket.prioridad === 'alta' ? ' · Prioridad alta' : ''} · Abierto {cuando(ticket.creado_en)}
          </p>
          <p className="mt-1 text-lg">
            {ticket.asignado_a ? 'Lo atiende ' + (esMio ? 'tú' : ticket.asignado_a.nombre) + '.' : 'Nadie lo ha tomado todavía.'}
          </p>
          <p className="mt-3">
            <button
              type="button"
              className="text-lg underline underline-offset-4"
              onClick={() => onAbrirEnvio(ticket.envio_id)}
            >
              Abrir el envío
            </button>
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            {siguientes.map((siguiente, indice) => (
              <Button
                key={siguiente}
                type="button"
                variant={indice === 0 ? 'default' : 'surface'}
                disabled={pendiente}
                onClick={() => void cambiar({ estado: siguiente }, 'Quedó ' + etiquetaEstado(siguiente).toLowerCase() + '.')}
              >
                {ACCION_ESTADO[siguiente]}
              </Button>
            ))}
            <Button
              type="button"
              variant="surface"
              disabled={pendiente}
              onClick={() =>
                void cambiar(
                  { prioridad: ticket.prioridad === 'alta' ? 'normal' : 'alta' },
                  ticket.prioridad === 'alta' ? 'Volvió a prioridad normal.' : 'Quedó con prioridad alta.',
                )
              }
            >
              {ticket.prioridad === 'alta' ? 'Volver a prioridad normal' : 'Subir a prioridad alta'}
            </Button>
            {yo && !esMio ? (
              <Button
                type="button"
                variant="surface"
                disabled={pendiente}
                onClick={() => void cambiar({ asignado_a: yo.id }, 'Ahora lo atiendes tú.')}
              >
                Tomarlo yo
              </Button>
            ) : null}
          </div>
          {aviso ? (
            <p className="mt-4 text-lg" role="status">
              {aviso}
            </p>
          ) : null}

          <div className="mt-10">
            <Conversacion
              ticket={ticket}
              soporte
              yoId={yo?.id ?? null}
              etiqueta="Tu respuesta"
              pista="Por ejemplo: Ya lo estoy viendo, te aviso en un momento."
              puedeEscribir={ticket.estado !== 'cerrado'}
              textoSinRespuesta="Este ticket está cerrado."
              onEnviar={escribir}
            />
          </div>
        </section>
      ) : !cargando && lista.length > 0 ? (
        <EstadoVacio compacto avatar="idle" titulo="Elige un ticket para leerlo." />
      ) : null}
    </div>
  )
}
