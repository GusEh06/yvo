import type { ResumenMensual } from '@/contrato/tipos'
import { formatMoney } from '@/lib/format'
import { repartoPorSucursal, textoDeSucursal } from '@/negocio/panel'

type Props = { resumen: ResumenMensual | null }

export function Sucursales({ resumen }: Props) {
  const reparto = resumen ? repartoPorSucursal(resumen) : null
  return (
    <section aria-labelledby="sucursales">
      <h2 id="sucursales" className="titulo-seccion">
        Gasto por sucursal este mes
      </h2>

      {reparto === null ? (
        <p className="mt-4 text-muted-foreground">Cargando sucursales…</p>
      ) : null}

      {reparto && reparto.length === 0 ? <p className="mt-4 text-muted-foreground">No hay sucursales con envíos este mes.</p> : null}

      {reparto && reparto.length > 0 ? (
        <ul className="mt-4">
          {reparto.map((sucursal) => (
            <li key={sucursal.sucursal_id} className="borde-corp border-b py-4">
              <div className="flex items-baseline justify-between gap-4">
                <p className="font-medium">{sucursal.nombre}</p>
                <p className="amount">{formatMoney(Number(sucursal.monto))}</p>
              </div>
              <div className="mt-3 h-1.5 rounded-[3px] bg-border" aria-hidden="true">
                <div className="h-full rounded-[3px] bg-primary" style={{ width: `${Math.round(sucursal.parte * 100)}%` }} />
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{textoDeSucursal(sucursal.envios)}</p>
            </li>
          ))}
        </ul>
      ) : null}

    </section>
  )
}
