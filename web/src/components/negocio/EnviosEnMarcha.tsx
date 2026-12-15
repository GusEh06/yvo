import { Link } from 'react-router-dom'

import { YvoAvatar } from '@/brand/avatar/YvoAvatar'
import { EstadoVacio } from '@/components/brand/EstadoVacio'
import { useTheme } from '@/components/theme/ThemeProvider'
import { Button } from '@/components/ui/button'
import type { Envio } from '@/contrato/tipos'
import { avatarDeEstado } from '@/lib/avatar'
import { formatMoney } from '@/lib/format'
import { ruta, textoEnMarcha } from '@/negocio/panel'

/** Más de esto y la lista se vuelve un muro: el resto está en el historial. */
export const MAX_EN_MARCHA = 6

export function textoSinMonto(envio: Pick<Envio, 'monto_total'>) {
  return envio.monto_total ? formatMoney(Number(envio.monto_total)) : 'Sin tarifa'
}

type Props = {
  /** null mientras carga. */
  envios: Envio[] | null
  error: string | null
  alReintentar: () => void
}

export function EnviosEnMarcha({ envios, error, alReintentar }: Props) {
  const { theme } = useTheme()
  const visibles = envios?.slice(0, MAX_EN_MARCHA) ?? []
  const restantes = envios ? envios.length - visibles.length : 0

  return (
    <section className="border-t-[3px] border-orange pt-7" aria-labelledby="en-marcha" aria-busy={envios === null && !error}>
      <h2 id="en-marcha" className="display text-3xl md:text-4xl">
        {envios ? textoEnMarcha(envios.length) : 'Mirando tus envíos.'}
      </h2>

      {error ? (
        <div className="mt-6" role="alert">
          <p className="text-xl text-danger">{error}</p>
          <Button className="mt-4" variant="surface" onClick={alReintentar}>
            Intentar otra vez
          </Button>
        </div>
      ) : null}

      {envios === null && !error ? (
        <div className="mt-6 space-y-6" aria-hidden="true">
          {[0, 1].map((n) => (
            <div key={n} className="flex items-center gap-5">
              <div className="size-[72px] shrink-0 animate-pulse rounded-2xl bg-border motion-reduce:animate-none" />
              <div className="w-full space-y-3">
                <div className="h-6 w-3/4 animate-pulse rounded-lg bg-border motion-reduce:animate-none" />
                <div className="h-4 w-1/2 animate-pulse rounded-lg bg-border motion-reduce:animate-none" />
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {envios && envios.length === 0 ? (
        <EstadoVacio className="mt-6" compacto avatar="idle" titulo="Todo está tranquilo." texto="Cuando confirmes un envío, lo sigues desde aquí.">
          <Button asChild variant="surface">
            <Link to="/enviar">Crear envío</Link>
          </Button>
        </EstadoVacio>
      ) : null}

      {visibles.length > 0 ? (
        <ul className="mt-4">
          {visibles.map((envio) => (
            <li
              key={envio.id}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-5 gap-y-2 border-b border-border py-6 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
            >
              <YvoAvatar state={avatarDeEstado(envio.estado)} theme={theme} size={72} />
              <div className="min-w-0">
                <p className="display text-2xl md:text-3xl">{envio.estado_texto}</p>
                <p className="mt-2 text-lg">{ruta(envio)}</p>
                <p className="mt-2 flex flex-wrap items-baseline gap-x-5 gap-y-1">
                  <span className="amount text-lg">{envio.codigo}</span>
                  <Link className="text-primary underline underline-offset-4" to={`/envios/${encodeURIComponent(envio.id)}`}>
                    Ver envío
                  </Link>
                  {envio.token_rastreo ? (
                    <Link className="text-primary underline underline-offset-4" to={`/r/${encodeURIComponent(envio.token_rastreo)}`}>
                      Ver en el mapa
                    </Link>
                  ) : null}
                </p>
              </div>
              <p className="amount col-start-2 text-xl sm:col-start-3 sm:text-right">{textoSinMonto(envio)}</p>
            </li>
          ))}
        </ul>
      ) : null}

      {restantes > 0 ? (
        <p className="mt-5 text-lg text-muted-foreground">
          Y {restantes} más. Los ves todos en el historial, aquí abajo.
        </p>
      ) : null}
    </section>
  )
}
