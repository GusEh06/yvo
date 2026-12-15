import { useEffect, useId, useRef, useState, type FormEvent } from 'react'

import { textoDeError } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { Ticket } from '@/contrato/tipos'
import { cn } from '@/lib/utils'
import { cuando, esDeSoporte, validarMensaje } from '@/tickets/reglas'

type Props = {
  ticket: Ticket
  /** Quien mira es de soporte o admin. */
  soporte: boolean
  /** Id de quien mira, si se conoce. Sin él, la persona se reconoce como quien abrió el ticket. */
  yoId: string | null
  etiqueta: string
  pista?: string
  puedeEscribir: boolean
  textoSinRespuesta?: string
  onEnviar: (cuerpo: string) => Promise<void>
}

export function Conversacion({ ticket, soporte, yoId, etiqueta, pista, puedeEscribir, textoSinRespuesta, onEnviar }: Props) {
  const campo = useId()
  const [texto, setTexto] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState(false)
  const fin = useRef<HTMLDivElement>(null)
  const total = ticket.mensajes.length
  const previo = useRef(total)

  useEffect(() => {
    if (total > previo.current) fin.current?.scrollIntoView?.({ block: 'nearest' })
    previo.current = total
  }, [total])

  async function enviar(event?: FormEvent) {
    event?.preventDefault()
    const valido = validarMensaje(texto)
    if (!valido.ok) {
      setError(valido.error)
      return
    }
    setPendiente(true)
    setError(null)
    try {
      await onEnviar(valido.valor)
      setTexto('')
    } catch (reason) {
      setError(textoDeError(reason, 'No pudimos enviar el mensaje. Inténtalo otra vez.'))
    } finally {
      setPendiente(false)
    }
  }

  return (
    <div>
      <ol className="space-y-6" aria-label="Conversación">
        {ticket.mensajes.map((item) => {
          const deSoporte = esDeSoporte(ticket, item)
          const mio = yoId ? item.autor.id === yoId : !soporte && !deSoporte
          const nombre = mio ? 'Tú' : deSoporte ? item.autor.nombre + ' · Soporte' : item.autor.nombre
          return (
            <li key={item.id} className={cn('border-l-4 pl-4', deSoporte ? 'border-jade' : 'border-border')}>
              <p className="flex flex-wrap items-baseline gap-x-3">
                <span className="text-lg font-medium">{nombre}</span>
                <time dateTime={item.creado_en} className="text-base text-muted-foreground">
                  {cuando(item.creado_en)}
                </time>
              </p>
              <p className="mt-1 whitespace-pre-wrap text-xl">{item.cuerpo}</p>
            </li>
          )
        })}
      </ol>
      <div ref={fin} />
      {puedeEscribir ? (
        <form className="mt-8" onSubmit={(event) => void enviar(event)} noValidate>
          <label htmlFor={campo} className="mb-2 block text-lg font-medium">
            {etiqueta}
          </label>
          <Textarea
            id={campo}
            value={texto}
            placeholder={pista}
            onChange={(event) => setTexto(event.target.value)}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') void enviar()
            }}
          />
          {error ? (
            <p className="mt-2 text-danger" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="mt-4" disabled={pendiente}>
            {pendiente ? 'Enviando…' : 'Enviar'}
          </Button>
        </form>
      ) : textoSinRespuesta ? (
        <p className="mt-8 text-lg">{textoSinRespuesta}</p>
      ) : null}
    </div>
  )
}
