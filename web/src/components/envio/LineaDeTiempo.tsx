import { useCallback, useEffect, useState } from 'react'

import { useApi } from '@/components/api/ApiProvider'
import type { EventoTimeline } from '@/contrato/tipos'
import { useSondeo } from '@/hooks/useSondeo'
import { formatDateTime } from '@/lib/format'

/** Cómo va el envío, de lo primero a lo último. Se actualiza solo mientras la pestaña se ve. */
export function LineaDeTiempo({ envioId }: { envioId: string }) {
  const api = useApi()
  const [eventos, setEventos] = useState<EventoTimeline[] | null>(null)
  const [fallo, setFallo] = useState(false)

  const leer = useCallback(() => {
    return api
      .lineaDeTiempo(envioId)
      .then((siguiente) => {
        setEventos(siguiente)
        setFallo(false)
      })
      .catch(() => setFallo(true))
  }, [api, envioId])

  useEffect(() => {
    void leer()
  }, [leer])

  useSondeo(
    () => {
      void leer()
    },
    8000,
    eventos !== null,
  )

  if (eventos === null && !fallo) return null

  return (
    <section className="mt-12" aria-labelledby="linea-del-envio">
      <h2 id="linea-del-envio" className="display text-3xl">
        Cómo va
      </h2>
      {eventos === null ? (
        <p className="mt-4 text-xl" role="alert">
          No pudimos cargar cómo va el envío. Recarga la página en un momento.
        </p>
      ) : (
        <ol className="mt-4 border-t border-border">
          {eventos.map((evento) => (
            <li key={evento.id} className="grid grid-cols-[8.5rem_1fr] gap-4 border-b border-border py-4">
              <time dateTime={evento.ocurrido_en} className="text-muted-foreground">
                {formatDateTime(evento.ocurrido_en)}
              </time>
              <p>{evento.mensaje}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
