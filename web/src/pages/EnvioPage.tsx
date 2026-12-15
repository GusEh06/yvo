import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'

import { YvoAvatar } from '@/brand/avatar/YvoAvatar'
import { textoDeError } from '@/api/errors'
import { useApi } from '@/components/api/ApiProvider'
import { EstadoVacio } from '@/components/brand/EstadoVacio'
import { LineaDeTiempo } from '@/components/envio/LineaDeTiempo'
import { AyudaEnvio } from '@/components/tickets/AyudaEnvio'
import { useTheme } from '@/components/theme/ThemeProvider'
import type { Envio } from '@/contrato/tipos'
import { usePageTitle } from '@/hooks/usePageTitle'
import { avatarDeEstado } from '@/lib/avatar'
import { formatMoney, formatPhone } from '@/lib/format'

type PinState = { pin?: string; aviso?: string }

export function EnvioPage() {
  const { envioId = '' } = useParams()
  const api = useApi()
  const { theme } = useTheme()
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
        if (live) setError(textoDeError(reason, 'No encontramos ese envío.'))
      })
    return () => {
      live = false
    }
  }, [api, envioId])

  return (
    <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">
      {error ? (
        <EstadoVacio nivel="h1" avatar="idle" titulo="No encontramos ese envío." texto={error} anunciar>
          <Link to="/enviar" className="text-lg font-medium text-primary underline underline-offset-4">
            Crear un envío
          </Link>
        </EstadoVacio>
      ) : null}
      {!envio && !error ? <EstadoVacio nivel="h1" avatar="searching" titulo="Buscando tu envío." anunciar /> : null}
      {envio ? (
        <>
          <div className="flex items-center gap-5">
            <YvoAvatar state={avatarDeEstado(envio.estado)} theme={theme} size={96} />
            <div className="min-w-0">
              <h1 className="display text-4xl md:text-5xl">{envio.estado_texto}</h1>
              <p className="amount mt-3 text-2xl">{envio.codigo}</p>
            </div>
          </div>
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
              <dd className="amount text-4xl">{envio.monto_total ? formatMoney(Number(envio.monto_total)) : 'Sin tarifa'}</dd>
            </div>
          </dl>
          {pinState.pin ? (
            <section className="mt-10 rounded-2xl border border-border bg-card px-6 py-6" aria-labelledby="pin-entrega">
              <h2 id="pin-entrega" className="text-lg font-medium">
                PIN de entrega
              </h2>
              <p className="amount mt-2 text-5xl tracking-[0.2em]">{pinState.pin}</p>
              <p className="mt-3">{pinState.aviso}</p>
            </section>
          ) : null}
          {envio.enlace ? (
            <p className="mt-8 text-xl">
              <Link to={new URL(envio.enlace).pathname} className="text-primary underline underline-offset-4">
                Abrir el seguimiento público
              </Link>
            </p>
          ) : null}
          <LineaDeTiempo envioId={envio.id} />
          <AyudaEnvio envioId={envio.id} codigo={envio.codigo} />
        </>
      ) : null}
    </div>
  )
}
