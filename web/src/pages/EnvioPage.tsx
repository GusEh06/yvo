import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'

import { useApi } from '@/components/api/ApiProvider'
import type { Envio } from '@/contrato/tipos'
import { AyudaEnvio } from '@/components/tickets/AyudaEnvio'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatMoney, formatPhone } from '@/lib/format'

type PinState = { pin?: string; aviso?: string }

export function EnvioPage() {
  const { envioId = '' } = useParams()
  const api = useApi()
  const location = useLocation()
  const pinState = (location.state ?? {}) as PinState
  const [envio, setEnvio] = useState<Envio | null>(null)
  const [error, setError] = useState<string | null>(null)
  usePageTitle(envio ? envio.codigo : 'Envío')

  useEffect(() => {
    let live = true
    api
      .obtenerEnvio(envioId)
      .then((next) => {
        if (live) setEnvio(next)
      })
      .catch((reason: unknown) => {
        if (live) setError(reason instanceof Error ? reason.message : 'No encontramos ese envío.')
      })
    return () => {
      live = false
    }
  }, [api, envioId])

  return (
    <div className="mx-auto max-w-3xl px-5 py-16">
      <p className="section-kicker">
        <span className="section-kicker-rule" aria-hidden="true" />
        Envío
      </p>
      {error ? (
        <p className="mt-6 text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {envio ? (
        <>
          <h1 className="display mt-5 text-6xl">{envio.codigo}</h1>
          <p className="mt-4 text-xl">{envio.estado_texto}</p>
          <dl className="mt-10 space-y-6">
            <div>
              <dt className="text-lg font-medium">Sale de</dt>
              <dd className="text-xl">{envio.origen.direccion}</dd>
            </div>
            <div>
              <dt className="text-lg font-medium">Llega a</dt>
              <dd className="text-xl">{envio.destino.direccion}</dd>
            </div>
            <div>
              <dt className="text-lg font-medium">Recibe</dt>
              <dd className="text-xl">
                {envio.destinatario_nombre} · {formatPhone(envio.destinatario_telefono)}
              </dd>
            </div>
            <div>
              <dt className="text-lg font-medium">Va dentro</dt>
              <dd className="text-xl">{envio.contenido}</dd>
            </div>
            <div>
              <dt className="text-lg font-medium">Tarifa</dt>
              <dd className="display text-4xl">{envio.monto_total ? formatMoney(Number(envio.monto_total)) : 'Sin tarifa'}</dd>
            </div>
          </dl>
          {pinState.pin ? (
            <section className="mt-10 rounded-2xl border border-border bg-card px-6 py-6">
              <h2 className="text-lg font-medium">PIN de entrega</h2>
              <p className="display mt-2 text-5xl">{pinState.pin}</p>
              <p className="mt-3">{pinState.aviso}</p>
            </section>
          ) : null}
          {envio.enlace ? (
            <p className="mt-8 text-xl">
              <Link to={new URL(envio.enlace).pathname} className="underline underline-offset-4">
                Abrir el seguimiento público
              </Link>
            </p>
          ) : null}
          <AyudaEnvio envioId={envio.id} codigo={envio.codigo} />
        </>
      ) : null}
    </div>
  )
}
