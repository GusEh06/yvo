import type { ResumenMensual } from '@/contrato/tipos'
import { formatMoney } from '@/lib/format'
import { repartoPorSucursal, textoDeSucursal } from '@/negocio/panel'

type Props = { resumen: ResumenMensual | null }

export function Sucursales({ resumen }: Props) {
  const reparto = resumen ? repartoPorSucursal(resumen) : null
  return (
    <section className="border-t border-border pt-7 lg:border-t-0 lg:pt-[calc(1.75rem+3px)]" aria-labelledby="sucursales">
      <h2 id="sucursales" className="display text-3xl md:text-4xl">
        {reparto && reparto.length === 1 ? 'Tu sucursal este mes.' : 'Así va cada sucursal.'}
      </h2>

      {reparto === null ? (
        <div className="mt-6 space-y-5" aria-hidden="true">
          {[0, 1].map((n) => (
            <div key={n} className="space-y-3">
              <div className="h-6 w-2/3 animate-pulse rounded-lg bg-border motion-reduce:animate-none" />
              <div className="h-1.5 w-full animate-pulse rounded-[3px] bg-border motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      ) : null}

      {reparto && reparto.length === 0 ? <p className="mt-5 text-xl">Todavía no hay sucursales con envíos.</p> : null}

      {reparto && reparto.length > 0 ? (
        <ul className="mt-4">
          {reparto.map((sucursal) => (
            <li key={sucursal.sucursal_id} className="border-b border-border py-5">
              <div className="flex items-baseline justify-between gap-4">
                <p className="display text-2xl">{sucursal.nombre}</p>
                <p className="amount text-xl">{formatMoney(Number(sucursal.monto))}</p>
              </div>
              <div className="mt-3 h-1.5 rounded-[3px] bg-border" aria-hidden="true">
                <div className="h-full rounded-[3px] bg-primary" style={{ width: `${Math.round(sucursal.parte * 100)}%` }} />
              </div>
              <p className="mt-2 text-lg text-muted-foreground">{textoDeSucursal(sucursal.envios)}</p>
            </li>
          ))}
        </ul>
      ) : null}

    </section>
  )
}
