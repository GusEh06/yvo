import { Link } from 'react-router-dom'

import { EstadoVacio } from '@/components/brand/EstadoVacio'
import { Button } from '@/components/ui/button'
import type { Envio, EstadoEnvio } from '@/contrato/tipos'
import { fechaCorta, ruta, textoDelHistorial } from '@/negocio/panel'
import { textoSinMonto } from '@/components/negocio/EnviosEnMarcha'

export type FiltroHistorial = {
  estado: '' | EstadoEnvio
  desde: string
  hasta: string
  consulta: string
}

const ESTADOS: { valor: '' | EstadoEnvio; etiqueta: string }[] = [
  { valor: '', etiqueta: 'Todos' },
  { valor: 'confirmado', etiqueta: 'Confirmados' },
  { valor: 'en_camino', etiqueta: 'En camino' },
  { valor: 'entregado', etiqueta: 'Entregados' },
  { valor: 'cancelado', etiqueta: 'Cancelados' },
]

const CAMPO = 'h-12 w-full rounded-xl border border-border bg-card px-3 text-lg'

type Props = {
  /** null mientras carga. */
  envios: Envio[] | null
  error: string | null
  filtro: FiltroHistorial
  alCambiarFiltro: (filtro: FiltroHistorial) => void
  alReintentar: () => void
}

export function Historial({ envios, error, filtro, alCambiarFiltro, alReintentar }: Props) {
  const cambiar = (parcial: Partial<FiltroHistorial>) => alCambiarFiltro({ ...filtro, ...parcial })
  return (
    <section className="mt-16 border-t border-border pt-10" aria-labelledby="historial" aria-busy={envios === null && !error}>
      <h2 id="historial" className="display text-3xl md:text-4xl">
        Historial
      </h2>

      <form className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(event) => event.preventDefault()} aria-label="Filtrar el historial">
        <label>
          <span className="mb-2 block text-lg font-medium">Estado</span>
          <select className={CAMPO} value={filtro.estado} onChange={(event) => cambiar({ estado: event.target.value as '' | EstadoEnvio })}>
            {ESTADOS.map((opcion) => (
              <option key={opcion.etiqueta} value={opcion.valor}>
                {opcion.etiqueta}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-2 block text-lg font-medium">Desde</span>
          <input type="date" className={CAMPO} value={filtro.desde} max={filtro.hasta || undefined} onChange={(event) => cambiar({ desde: event.target.value })} />
        </label>
        <label>
          <span className="mb-2 block text-lg font-medium">Hasta</span>
          <input type="date" className={CAMPO} value={filtro.hasta} min={filtro.desde || undefined} onChange={(event) => cambiar({ hasta: event.target.value })} />
        </label>
        <label>
          <span className="mb-2 block text-lg font-medium">Código</span>
          <input className={CAMPO + ' amount'} value={filtro.consulta} placeholder="YVO-4K7M" autoComplete="off" onChange={(event) => cambiar({ consulta: event.target.value })} />
        </label>
      </form>

      <p className="sr-only" role="status">
        {envios ? textoDelHistorial(envios.length) : ''}
      </p>

      {error ? (
        <div className="mt-8" role="alert">
          <p className="text-xl text-danger">{error}</p>
          <Button className="mt-4" variant="surface" onClick={alReintentar}>
            Intentar otra vez
          </Button>
        </div>
      ) : null}

      {envios === null && !error ? (
        <div className="mt-8 space-y-5" aria-hidden="true">
          {[0, 1, 2].map((n) => (
            <div key={n} className="h-14 animate-pulse rounded-xl bg-border motion-reduce:animate-none" />
          ))}
        </div>
      ) : null}

      {envios && envios.length === 0 && !error ? (
        <EstadoVacio className="mt-10" compacto avatar="idle" titulo="No hay envíos con ese filtro." texto="Cambia el estado o las fechas y vuelve a mirar." />
      ) : null}

      {envios && envios.length > 0 ? (
        <ul className="mt-6 border-t border-border">
          {envios.map((envio) => {
            const cancelado = envio.estado === 'cancelado'
            const entregado = envio.estado === 'entregado'
            return (
              <li
                key={envio.id}
                className="grid gap-x-6 gap-y-1 border-b border-border py-5 md:grid-cols-[5.5rem_7.5rem_minmax(0,1fr)_auto] md:items-baseline"
              >
                <p className="amount text-base text-muted-foreground">{fechaCorta(envio.creado_en)}</p>
                <p className="amount text-lg">{envio.codigo}</p>
                <div className="min-w-0">
                  <p className="text-lg">{ruta(envio)}</p>
                  <p className={entregado ? 'text-[color:var(--success-text)]' : 'text-muted-foreground'}>{envio.estado_texto}</p>
                  <p className="mt-1">
                    <Link className="text-primary underline underline-offset-4" to={`/envios/${encodeURIComponent(envio.id)}`}>
                      Ver envío
                    </Link>
                  </p>
                </div>
                <p className={'amount text-lg md:text-right ' + (cancelado ? 'text-muted-foreground line-through' : '')}>
                  {textoSinMonto(envio)}
                </p>
              </li>
            )
          })}
        </ul>
      ) : null}
    </section>
  )
}
