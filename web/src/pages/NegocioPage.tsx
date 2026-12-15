import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { textoDeError } from '@/api/errors'
import { useApi } from '@/components/api/ApiProvider'
import { EstadoVacio } from '@/components/brand/EstadoVacio'
import { EnviosEnMarcha } from '@/components/negocio/EnviosEnMarcha'
import { Historial, type FiltroHistorial } from '@/components/negocio/Historial'
import { RitmoDelMes } from '@/components/negocio/RitmoDelMes'
import { Sucursales } from '@/components/negocio/Sucursales'
import { useSesion } from '@/components/session/SesionProvider'
import { Button } from '@/components/ui/button'
import type { Envio, Negocio, ResumenMensual } from '@/contrato/tipos'
import { usePageTitle } from '@/hooks/usePageTitle'
import { conRetraso } from '@/lib/retraso'
import { diaPanama, mesAnterior, mesPanama, nombreMes, textoComparacion, ultimoDiaDelMes } from '@/negocio/gasto'
import { enMarcha, enviosPorDia, fraseDelGasto, masRecientesPrimero, textoEnviosContados, textoFacturacion } from '@/negocio/panel'

export function NegocioPage() {
  usePageTitle('Tu local')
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
        if (live) setError(textoDeError(reason, 'No pudimos abrir tu local.'))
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
        if (live) setErrorTodos(textoDeError(reason, 'No pudimos ver tus envíos.'))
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
        if (live) setErrorHistorial(textoDeError(reason, 'No pudimos ver tu historial.'))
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
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <EstadoVacio nivel="h1" avatar="idle" titulo="No pudimos abrir tu local." texto={error} anunciar>
          <Button onClick={reintentar}>Intentar otra vez</Button>
        </EstadoVacio>
      </div>
    )
  }

  const gasto = resumen ? fraseDelGasto(resumen) : null
  const comparacion =
    resumen && previo ? textoComparacion(resumen.monto_total, previo.monto_total, nombreMes(previo.mes)) : null
  const enCamino = todos?.filter(enMarcha) ?? null
  const dias = todos ? enviosPorDia(todos, mes, hoy) : null
  const hayEnviosEnElMes = dias ? dias.some((dia) => dia.envios > 0) : false

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:py-16">
      <header className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end" aria-busy={!resumen}>
        <div>
          {gasto ? (
            <h1 className="display text-5xl md:text-7xl">
              {gasto.antes} <span className="amount whitespace-nowrap text-[0.82em] text-primary">{gasto.monto}</span>
              {gasto.despues}
            </h1>
          ) : (
            <>
              <h1 className="sr-only">Tu local</h1>
              <div className="h-16 w-4/5 max-w-xl animate-pulse rounded-2xl bg-border motion-reduce:animate-none md:h-20" aria-hidden="true" />
            </>
          )}
          {resumen ? (
            <p className="mt-5 max-w-2xl text-xl md:text-2xl">
              {textoEnviosContados(resumen.envios_contados)}
              {comparacion ? ' ' + comparacion : ''}
            </p>
          ) : (
            <div className="mt-5 h-7 w-2/3 max-w-md animate-pulse rounded-lg bg-border motion-reduce:animate-none" aria-hidden="true" />
          )}
          {negocio ? (
            <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
              {negocio.nombre_comercial}. {textoFacturacion(negocio)}
            </p>
          ) : null}
        </div>
        <Button asChild size="lg" className="w-full sm:w-auto">
          <Link to="/enviar">Crear envío</Link>
        </Button>
      </header>

      {dias && hayEnviosEnElMes ? <RitmoDelMes dias={dias} mes={mes} /> : null}

      <div className="mt-14 grid gap-14 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-16">
        <EnviosEnMarcha envios={enCamino} error={errorTodos} alReintentar={reintentar} />
        <Sucursales resumen={resumen} />
      </div>

      <Historial envios={historial} error={errorHistorial} filtro={filtro} alCambiarFiltro={setFiltro} alReintentar={reintentar} />
    </div>
  )
}

