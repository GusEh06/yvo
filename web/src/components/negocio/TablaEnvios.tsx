import { Link } from 'react-router-dom'

import type { Envio } from '@/contrato/tipos'
import { formatMoney } from '@/lib/format'
import { enlaceDeSeguimiento, etiquetaDeEstado, fechaCorta, ruta } from '@/negocio/panel'

export function textoSinMonto(envio: Pick<Envio, 'monto_total'>) {
  return envio.monto_total ? formatMoney(Number(envio.monto_total)) : 'Sin tarifa'
}

/** Insignia de estado: magenta mientras el envío sigue activo, neutra cuando se cerró. */
export function InsigniaDeEstado({ estado }: Pick<Envio, 'estado'>) {
  const cerrado = estado === 'entregado' || estado === 'cancelado'
  return (
    <span
      className={
        'inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-medium ' +
        (cerrado ? 'bg-muted text-muted-foreground' : 'bg-[#FCE7F1] text-[#A5154F] dark:bg-[#3A1630] dark:text-[#F7A8CC]')
      }
    >
      {etiquetaDeEstado(estado)}
    </span>
  )
}

type Props = {
  envios: readonly Envio[]
  /** Lo que lee un lector de pantalla como título de la tabla. */
  titulo: string
}

/** Tabla compacta de envíos: código, origen → destino, estado, repartidor, monto y fecha. */
export function TablaEnvios({ envios, titulo }: Props) {
  const celda = 'px-3 py-2.5 align-middle'
  const cabecera = 'px-3 py-2 text-left text-sm font-medium text-muted-foreground'
  return (
    <div className="borde-corp overflow-x-auto rounded-lg border bg-white dark:bg-card">
      <table className="w-full min-w-[52rem] border-collapse text-base">
        <caption className="sr-only">{titulo}</caption>
        <thead className="borde-corp border-b bg-muted/40">
          <tr>
            <th scope="col" className={cabecera}>
              Código
            </th>
            <th scope="col" className={cabecera}>
              Origen → destino
            </th>
            <th scope="col" className={cabecera}>
              Estado
            </th>
            <th scope="col" className={cabecera}>
              Repartidor
            </th>
            <th scope="col" className={cabecera + ' text-right'}>
              Monto
            </th>
            <th scope="col" className={cabecera}>
              Fecha
            </th>
            <th scope="col" className={cabecera}>
              Seguimiento
            </th>
          </tr>
        </thead>
        <tbody>
          {envios.map((envio) => (
            <tr key={envio.id} className="borde-corp border-b last:border-b-0">
              <td className={celda}>
                <Link className="amount text-primary underline-offset-4 hover:underline" to={`/envios/${encodeURIComponent(envio.id)}`}>
                  {envio.codigo}
                </Link>
              </td>
              <td className={celda}>{ruta(envio)}</td>
              <td className={celda}>
                <InsigniaDeEstado estado={envio.estado} />
              </td>
              <td className={celda + (envio.repartidor ? '' : ' text-muted-foreground')}>{envio.repartidor?.nombre ?? 'Sin asignar'}</td>
              <td className={celda + ' amount text-right' + (envio.estado === 'cancelado' ? ' text-muted-foreground line-through' : '')}>
                {textoSinMonto(envio)}
              </td>
              <td className={celda + ' amount text-muted-foreground'}>{fechaCorta(envio.creado_en)}</td>
              <td className={celda}>
                {enlaceDeSeguimiento(envio) ? (
                  <Link
                    className="whitespace-nowrap text-primary underline underline-offset-4"
                    to={enlaceDeSeguimiento(envio) as string}
                    aria-label={'Ver en el mapa el envío ' + envio.codigo}
                  >
                    Ver en el mapa
                  </Link>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
