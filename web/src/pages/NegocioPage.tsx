import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { textoDeError } from '@/api/errors'
import { useApi } from '@/components/api/ApiProvider'
import { EnviosEnMarcha } from '@/components/negocio/EnviosEnMarcha'
import { Historial, type FiltroHistorial } from '@/components/negocio/Historial'
import { RitmoDelMes } from '@/components/negocio/RitmoDelMes'
import { Sucursales } from '@/components/negocio/Sucursales'
import { useSesion } from '@/components/session/SesionProvider'
import { Button } from '@/components/ui/button'
import type { Envio, Negocio, ResumenMensual } from '@/contrato/tipos'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatMoney } from '@/lib/format'
import { conRetraso } from '@/lib/retraso'
import { diaPanama, mesAnterior, mesPanama, nombreMes, textoComparacion, ultimoDiaDelMes } from '@/negocio/gasto'
import { enMarcha, enviosPorDia, masRecientesPrimero, textoFacturacion } from '@/negocio/panel'

export function NegocioPage() {
  usePageTitle('Panel del negocio')
  const api = useApi()
  const { usuario } = useSesion()
  // GET /negocios/mio es solo del dueño: quien entra con rol sucursal ve su sucursal y no el negocio entero.
  const esDueno = usuario?.rol !== 'sucursal'
  const hoy = diaPanama(new Date().toISOString())
  const mes = mesPanama(new Date())
  const anterior = mesAnterior(mes)
  const [intento, setIntento] = useState(0)
  const [negocio, setNegocio] = useState<Negocio | null>(null)
  const [resumen, setResumen] = useState<ResumenMensual | null>(null)
  const [previo, setPrevio] = useState<ResumenMensual | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [todos, setTodos] = useState<Envio[] | null>(null)
  const [errorTodos, setErrorTodos] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<FiltroHistorial>({
    estado: '',
    desde: `${anterior}-01`,
    hasta: ultimoDiaDelMes(mes),
    consulta: '',
  })
  // El campo del código se ve al instante en filtro.consulta; la búsqueda usa este valor, que llega ~300 ms después de la última tecla.
  const [consultaAplicada, setConsultaAplicada] = useState('')
  const [historial, setHistorial] = useState<Envio[] | null>(null)
  const [errorHistorial, setErrorHistorial] = useState<string | null>(null)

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
        if (live) setError(textoDeError(reason, 'No se pudo abrir el panel del negocio.'))
      })
    return () => {
      live = false
    }
  }, [api, esDueno, mes, anterior, intento])

  // Todo lo del negocio, sin filtro: de aquí salen los envíos en marcha y los cuadritos del mes.
  useEffect(() => {
    let live = true
    api
      .listarEnvios()
      .then((lista) => {
        if (!live) return
        setTodos(masRecientesPrimero(lista))
        setErrorTodos(null)
      })
      .catch((reason: unknown) => {
        if (live) setErrorTodos(textoDeError(reason, 'No se pudieron cargar los envíos.'))
      })
    return () => {
      live = false
    }
  }, [api, intento])

  useEffect(() => {
    const aplicar = conRetraso(setConsultaAplicada)
    aplicar(filtro.consulta)
    return aplicar.cancelar
  }, [filtro.consulta])

  useEffect(() => {
    let live = true
    api
      .listarEnvios({ estado: filtro.estado, desde: filtro.desde, hasta: filtro.hasta, q: consultaAplicada })
      .then((lista) => {
        if (!live) return
        setHistorial(masRecientesPrimero(lista))
        setErrorHistorial(null)
      })
      .catch((reason: unknown) => {
        if (live) setErrorHistorial(textoDeError(reason, 'No se pudo cargar el historial.'))
      })
    return () => {
      live = false
    }
  }, [api, filtro.estado, filtro.desde, filtro.hasta, consultaAplicada, intento])

  const reintentar = () => {
    setError(null)
    setErrorTodos(null)
    setErrorHistorial(null)
    setTodos(null)
    setHistorial(null)
    setIntento((n) => n + 1)
  }

  if (error && !resumen) {
    return (
      <div className="fondo-corp mx-auto max-w-6xl px-5 py-8 md:py-10">
        <h1 className="titulo-pagina">No se pudo abrir el panel del negocio</h1>
        <p className="mt-3 text-danger" role="alert">
          {error}
        </p>
        <Button className="mt-4" onClick={reintentar}>
          Reintentar
        </Button>
      </div>
    )
  }

  const comparacion =
    resumen && previo ? textoComparacion(resumen.monto_total, previo.monto_total, nombreMes(previo.mes)) : null
  const enCamino = todos?.filter(enMarcha) ?? null
  const dias = todos ? enviosPorDia(todos, mes, hoy) : null
  const hayEnviosEnElMes = dias ? dias.some((dia) => dia.envios > 0) : false

  return (
    <div className="fondo-corp mx-auto max-w-6xl px-5 py-8 md:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4" aria-busy={!resumen}>
        <div>
          <h1 className="titulo-pagina">Panel del negocio</h1>
          {negocio ? (
            <p className="mt-1 text-muted-foreground">
              {negocio.nombre_comercial}. {textoFacturacion(negocio)}
            </p>
          ) : null}
        </div>
        <Button asChild>
          <Link to="/enviar">Crear envío</Link>
        </Button>
      </header>

      <dl className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="borde-corp rounded-lg border bg-white dark:bg-card px-4 py-3">
          <dt className="text-sm text-muted-foreground">Gasto de {nombreMes(mes)}</dt>
          <dd className="amount mt-1 text-2xl">{resumen ? formatMoney(Number(resumen.monto_total)) : '—'}</dd>
          {comparacion ? <dd className="mt-1 text-sm text-muted-foreground">{comparacion}</dd> : null}
        </div>
        <div className="borde-corp rounded-lg border bg-white dark:bg-card px-4 py-3">
          <dt className="text-sm text-muted-foreground">Envíos contados en {nombreMes(mes)}</dt>
          <dd className="amount mt-1 text-2xl">{resumen ? resumen.envios_contados : '—'}</dd>
        </div>
      </dl>

      <div className="mt-8">
        <EnviosEnMarcha envios={enCamino} error={errorTodos} alReintentar={reintentar} />
      </div>

      <Historial envios={historial} error={errorHistorial} filtro={filtro} alCambiarFiltro={setFiltro} alReintentar={reintentar} />

      <div className="mt-10 grid gap-10 border-t border-border pt-8 lg:grid-cols-2">
        <Sucursales resumen={resumen} />
        {dias && hayEnviosEnElMes ? <RitmoDelMes dias={dias} mes={mes} /> : null}
      </div>
    </div>
  )
}
