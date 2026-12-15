import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { textoDeError } from '@/api/errors'
import { useApi } from '@/components/api/ApiProvider'
import { useSesion } from '@/components/session/SesionProvider'
import { EstadoVacio } from '@/components/brand/EstadoVacio'
import type { Envio, EstadoEnvio, Negocio, ResumenMensual } from '@/contrato/tipos'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatMoney } from '@/lib/format'
import { mesAnterior, mesPanama, nombreMes, sucursalDelPanel, textoComparacion, ultimoDiaDelMes } from '@/negocio/gasto'

const estados: { valor: '' | EstadoEnvio; etiqueta: string }[] = [
  { valor: '', etiqueta: 'Todos' },
  { valor: 'confirmado', etiqueta: 'Confirmados' },
  { valor: 'en_camino', etiqueta: 'En camino' },
  { valor: 'entregado', etiqueta: 'Entregados' },
  { valor: 'cancelado', etiqueta: 'Cancelados' },
]

export function NegocioPage() {
  usePageTitle('Tu local')
  const api = useApi()
  const { usuario } = useSesion()
  // GET /negocios/mio es solo del dueño: quien entra con rol sucursal ve su sucursal y no el negocio entero.
  const esDueno = usuario?.rol !== 'sucursal'
  const mes = mesPanama(new Date())
  const anterior = mesAnterior(mes)
  const [negocio, setNegocio] = useState<Negocio | null>(null)
  const [resumen, setResumen] = useState<ResumenMensual | null>(null)
  const [previo, setPrevio] = useState<ResumenMensual | null>(null)
  const [envios, setEnvios] = useState<Envio[]>([])
  const [estado, setEstado] = useState<'' | EstadoEnvio>('')
  const [desde, setDesde] = useState(`${mes}-01`)
  const [hasta, setHasta] = useState(ultimoDiaDelMes(mes))
  const [consulta, setConsulta] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    Promise.all([esDueno ? api.obtenerNegocio() : Promise.resolve(null), api.resumenMes(mes), api.resumenMes(anterior)])
      .then(([local, actual, pasado]) => {
        if (!live) return
        setNegocio(local)
        setResumen(actual)
        setPrevio(pasado)
        setError(null)
      })
      .catch((reason: unknown) => {
        if (live) setError(textoDeError(reason, 'No pudimos abrir tu local.'))
      })
    return () => {
      live = false
    }
  }, [api, esDueno, mes, anterior])

  useEffect(() => {
    let live = true
    api
      .listarEnvios({ estado, desde, hasta, q: consulta })
      .then((lista) => {
        if (live) setEnvios(lista)
      })
      .catch((reason: unknown) => {
        if (live) setError(textoDeError(reason, 'No pudimos ver tus envíos.'))
      })
    return () => {
      live = false
    }
  }, [api, estado, desde, hasta, consulta])

  const sucursal = resumen ? sucursalDelPanel(resumen) : null
  const comparacion =
    resumen && previo ? textoComparacion(resumen.monto_total, previo.monto_total, nombreMes(previo.mes)) : null

  return (
    <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
      <h1 className="display mt-5 max-w-3xl text-5xl md:text-6xl">{negocio?.nombre_comercial ?? 'Tu local'}</h1>
      <p className="mt-4 max-w-xl text-xl">
        {sucursal ? 'Sucursal de ' + sucursal.nombre + '. ' : ''}Lo que confirmas se factura al mes
        {negocio?.modo_facturacion === 'mensual' ? `, a ${negocio.correo_facturacion}` : ''}.
      </p>

      {error ? (
        <p className="mt-6 text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <section className="mt-10 max-w-xl border-t border-border pt-8" aria-labelledby="cuenta-mes">
        <h2 id="cuenta-mes" className="text-lg font-medium">
          La cuenta de {nombreMes(mes)}
        </h2>
        <p className="amount mt-3 text-6xl">{resumen ? formatMoney(Number(resumen.monto_total)) : 'B/. —'}</p>
        <p className="mt-4 text-xl">
          {resumen
            ? `${resumen.envios_contados} ${resumen.envios_contados === 1 ? 'envío ya cuenta' : 'envíos ya cuentan'}.`
            : 'Estamos mirando el mes.'}
        </p>
        {comparacion ? <p className="mt-2 text-xl">{comparacion}</p> : null}
      </section>

      <section className="mt-16" aria-labelledby="envios-local">
        <h2 id="envios-local" className="display text-4xl">
          Tus envíos
        </h2>
        <form className="mt-8 grid gap-4 md:grid-cols-4" onSubmit={(event) => event.preventDefault()}>
          <label>
            <span className="mb-2 block text-lg font-medium">Estado</span>
            <select
              className="h-12 w-full rounded-xl border border-border bg-card px-3 text-lg"
              value={estado}
              onChange={(event) => setEstado(event.target.value as '' | EstadoEnvio)}
            >
              {estados.map((opcion) => (
                <option key={opcion.etiqueta} value={opcion.valor}>
                  {opcion.etiqueta}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="mb-2 block text-lg font-medium">Desde</span>
            <input
              type="date"
              className="h-12 w-full rounded-xl border border-border bg-card px-3 text-lg"
              value={desde}
              onChange={(event) => setDesde(event.target.value)}
            />
          </label>
          <label>
            <span className="mb-2 block text-lg font-medium">Hasta</span>
            <input
              type="date"
              className="h-12 w-full rounded-xl border border-border bg-card px-3 text-lg"
              value={hasta}
              onChange={(event) => setHasta(event.target.value)}
            />
          </label>
          <label>
            <span className="mb-2 block text-lg font-medium">Código</span>
            <input
              className="h-12 w-full rounded-xl border border-border bg-card px-3 text-lg"
              value={consulta}
              placeholder="YVO-4K7M"
              onChange={(event) => setConsulta(event.target.value)}
            />
          </label>
        </form>

        {envios.length === 0 ? (
          <EstadoVacio className="mt-10" avatar="idle" titulo="No hay envíos con ese filtro." texto="Cambia el estado o las fechas y vuelve a mirar." />
        ) : (
          <ul className="mt-8 border-t border-border">
            {envios.map((envio) => (
              <li key={envio.id} className="grid gap-3 border-b border-border py-6 md:grid-cols-[10rem_1fr_auto] md:items-baseline">
                <p className="amount text-2xl">{envio.codigo}</p>
                <div>
                  <p className="text-xl">
                    {envio.origen.barrio} → {envio.destino.barrio}
                  </p>
                  <p className="mt-1">{envio.estado_texto}</p>
                  {envio.token_rastreo ? (
                    <p className="mt-2">
                      <Link className="underline underline-offset-4" to={`/r/${encodeURIComponent(envio.token_rastreo)}`}>
                        Ver en el mapa
                      </Link>
                    </p>
                  ) : null}
                </div>
                <p className="amount text-2xl">{envio.monto_total ? formatMoney(Number(envio.monto_total)) : 'Sin tarifa'}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
