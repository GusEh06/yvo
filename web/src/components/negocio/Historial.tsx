import { TablaEnvios } from '@/components/negocio/TablaEnvios'
import { Button } from '@/components/ui/button'
import type { Envio, EstadoEnvio } from '@/contrato/tipos'
import { textoDelHistorial } from '@/negocio/panel'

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
    <section className="mt-10 border-t border-border pt-8" aria-labelledby="historial" aria-busy={envios === null && !error}>
      <h2 id="historial" className="titulo-seccion">
        Historial de envíos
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
          <p className="text-danger">{error}</p>
          <Button className="mt-4" variant="surface" onClick={alReintentar}>
            Reintentar
          </Button>
        </div>
      ) : null}

      {envios === null && !error ? (
        <p className="mt-6 text-muted-foreground">Cargando envíos…</p>
      ) : null}

      {envios && envios.length === 0 && !error ? (
        <p className="mt-6 text-muted-foreground">No hay envíos con ese filtro. Cambia el estado o las fechas.</p>
      ) : null}

      {envios && envios.length > 0 ? (
        <div className="mt-4">
          <TablaEnvios envios={envios} titulo="Historial de envíos" />
        </div>
      ) : null}
    </section>
  )
}
