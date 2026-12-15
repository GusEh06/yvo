import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { useApi } from '@/components/api/ApiProvider'
import { CityMap } from '@/components/map/CityMap'
import type { MapMarker } from '@/components/map/types'
import { PestanasMesa, type VistaMesa } from '@/components/mesa/PestanasMesa'
import { BandejaTickets } from '@/components/tickets/BandejaTickets'
import { Button } from '@/components/ui/button'
import type { Envio, EstadoEnvio, RepartidorMesa } from '@/contrato/tipos'
import { buildRoute } from '@/domain/geo'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatMoney } from '@/lib/format'
import { entrarMesa, rolMesa, type RolMesa } from '@/session/mesa'
import { cerrarSesion, guardarToken, guardarUsuario, tomarAvisoSesion } from '@/session/sesion'
import { sinAtender as contarSinAtender } from '@/tickets/reglas'

const estados: { valor: '' | EstadoEnvio; etiqueta: string }[] = [
  { valor: '', etiqueta: 'Todos' },
  { valor: 'confirmado', etiqueta: 'Confirmados' },
  { valor: 'asignado', etiqueta: 'Asignados' },
  { valor: 'en_camino', etiqueta: 'En camino' },
  { valor: 'entregado', etiqueta: 'Entregados' },
  { valor: 'cancelado', etiqueta: 'Cancelados' },
]

export function SoportePage() {
  usePageTitle('Mesa')
  const api = useApi()
  const [params, setParams] = useSearchParams()
  const vista: VistaMesa = params.get('vista') === 'tickets' ? 'tickets' : 'envios'
  const [sinAtender, setSinAtender] = useState(0)
  const [rol, setRol] = useState<RolMesa | null>(() => rolMesa())
  const [estado, setEstado] = useState<'' | EstadoEnvio>('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [envios, setEnvios] = useState<Envio[]>([])
  const [repartidores, setRepartidores] = useState<RepartidorMesa[]>([])
  const [elegido, setElegido] = useState<string | null>(() => params.get('envio'))
  const [repartidorId, setRepartidorId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState(false)
  const [entrando, setEntrando] = useState(false)
  const [avisoEntrada, setAvisoEntrada] = useState<string | null>(() => tomarAvisoSesion())

  const envio = envios.find((item) => item.id === elegido) ?? null

  useEffect(() => {
    if (!rol) return
    let live = true
    api
      .listarMesa({ estado, desde, hasta })
      .then((next) => {
        if (!live) return
        setEnvios(next)
        setError(null)
        setElegido((actual) => (actual && next.some((item) => item.id === actual) ? actual : (next[0]?.id ?? null)))
      })
      .catch((reason: unknown) => {
        if (live) setError(reason instanceof Error ? reason.message : 'No pudimos abrir la mesa.')
      })
    return () => {
      live = false
    }
  }, [api, rol, estado, desde, hasta])

  useEffect(() => {
    setRepartidorId('')
  }, [elegido])

  useEffect(() => {
    if (!rol || !envio) return
    let live = true
    api
      .listarRepartidores(envio.origen.lat, envio.origen.lng)
      .then((next) => {
        if (live) setRepartidores(next)
      })
      .catch(() => {
        if (live) setRepartidores([])
      })
    return () => {
      live = false
    }
  }, [api, rol, envio])

  useEffect(() => {
    if (!rol) return
    let live = true
    api
      .listarTickets({ estado: 'abierto' })
      .then((lista) => {
        if (live) setSinAtender(contarSinAtender(lista))
      })
      .catch(() => {
        if (live) setSinAtender(0)
      })
    return () => {
      live = false
    }
  }, [api, rol, vista])

  function cambiarVista(siguiente: VistaMesa) {
    setParams(siguiente === 'tickets' ? { vista: 'tickets' } : {})
  }

  function abrirEnvio(envioId: string) {
    setElegido(envioId)
    setAviso(null)
    setParams({})
  }

  async function asignar() {
    if (!envio || !repartidorId) return
    setPendiente(true)
    setError(null)
    setAviso(null)
    try {
      const actualizado = await api.asignarEnvio(envio.id, repartidorId)
      setEnvios((lista) => lista.map((item) => (item.id === actualizado.id ? actualizado : item)))
      const libres = await api.listarRepartidores(envio.origen.lat, envio.origen.lng)
      setRepartidores(libres)
      setAviso(`Le ofrecimos el envío a ${actualizado.repartidor?.nombre ?? 'un repartidor'}.`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No pudimos asignar.')
    } finally {
      setPendiente(false)
    }
  }

  async function entrar(siguiente: RolMesa) {
    setEntrando(true)
    setError(null)
    try {
      const sesion = await api.iniciarSesion(
        siguiente === 'admin' ? 'admin@yvo.pa' : 'carla@yvo.pa',
        'clave-demo-123',
      )
      guardarToken(sesion.token_acceso)
      guardarUsuario({ id: sesion.usuario.id, nombre: sesion.usuario.nombre })
      entrarMesa(siguiente)
      setRol(siguiente)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No pudimos entrar.')
    } finally {
      setEntrando(false)
    }
  }

  if (!rol) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16">
        <p className="section-kicker">
          <span className="section-kicker-rule" aria-hidden="true" />
          Mesa
        </p>
        <h1 className="display mt-5 text-5xl md:text-6xl">Esta mesa es de soporte y de admin.</h1>
        <p className="mt-4 max-w-xl text-xl">
          Entras como Carla Ruiz o como el admin de la demo. El cliente guarda el JWT y lo manda en cada pedido.
        </p>
        {avisoEntrada ? (
          <p className="mt-4 text-xl" role="status">
            {avisoEntrada}
          </p>
        ) : null}
        {error ? (
          <p className="mt-4 text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <div className="mt-8 flex flex-col items-start gap-4">
          <Button type="button" disabled={entrando} onClick={() => void entrar('soporte')}>
            Entro como soporte
          </Button>
          <Button type="button" variant="surface" disabled={entrando} onClick={() => void entrar('admin')}>
            Entro como admin
          </Button>
        </div>
      </div>
    )
  }

  if (vista === 'tickets') {
    return (
      <div className="mx-auto max-w-6xl px-5 py-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="section-kicker">
              <span className="section-kicker-rule" aria-hidden="true" />
              {rol === 'admin' ? 'Admin' : 'Soporte'}
            </p>
            <h1 className="display mt-4 text-5xl">Lo que te escribe la gente.</h1>
          </div>
          <button
            type="button"
            className="underline underline-offset-4"
            onClick={() => {
              cerrarSesion()
              setAvisoEntrada(null)
              setRol(null)
            }}
          >
            Salir
          </button>
        </div>
        <div className="mt-8">
          <PestanasMesa vista={vista} sinAtender={sinAtender} onCambiar={cambiarVista} />
          <BandejaTickets envioInicial={params.get('envio')} onAbrirEnvio={abrirEnvio} />
        </div>
      </div>
    )
  }

  const markers: MapMarker[] = envio
    ? [
        { id: 'origen', position: envio.origen, kind: 'origin', label: envio.origen.barrio },
        { id: 'destino', position: envio.destino, kind: 'destination', label: envio.destino.barrio },
      ]
    : []

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <div>
        <PestanasMesa vista={vista} sinAtender={sinAtender} onCambiar={cambiarVista} />
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="section-kicker">
              <span className="section-kicker-rule" aria-hidden="true" />
              {rol === 'admin' ? 'Admin' : 'Soporte'}
            </p>
            <h1 className="display mt-4 text-5xl">Los envíos de ahora.</h1>
          </div>
          <button
            type="button"
            className="underline underline-offset-4"
            onClick={() => {
              cerrarSesion()
              setAvisoEntrada(null)
              setRol(null)
            }}
          >
            Salir
          </button>
        </div>

        <form className="mt-8 grid gap-4 sm:grid-cols-3" onSubmit={(event) => event.preventDefault()}>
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
        </form>

        {error ? (
          <p className="mt-4 text-danger" role="alert">
            {error}
          </p>
        ) : null}

        {envios.length === 0 ? (
          <p className="mt-8 text-xl">No hay envíos con ese filtro.</p>
        ) : (
          <ul className="mt-8 divide-y divide-border border-t border-border">
            {envios.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={`block w-full py-4 text-left ${item.id === elegido ? 'border-l-4 border-magenta pl-4' : 'pl-5'}`}
                  onClick={() => {
                    setElegido(item.id)
                    setAviso(null)
                  }}
                >
                  <span className="display text-3xl">{item.codigo}</span>
                  <span className="mt-1 block text-lg">
                    {item.origen.barrio} → {item.destino.barrio}
                  </span>
                  <span className="block">{item.estado_texto}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {envio ? (
        <section aria-labelledby="detalle-envio">
          <h2 id="detalle-envio" className="display text-4xl">
            {envio.codigo}
          </h2>
          <p className="mt-2 text-xl">{envio.estado_texto}</p>
          <p className="amount mt-2">{envio.monto_total ? formatMoney(Number(envio.monto_total)) : 'Sin tarifa'}</p>
          <div className="mt-4 h-72">
            <CityMap
              ariaLabel={`Mapa de ${envio.codigo}`}
              markers={markers}
              route={buildRoute(envio.origen, envio.destino)}
              fitRoute
              className="h-full"
            />
          </div>
          {envio.token_rastreo ? (
            <p className="mt-4">
              <Link to={`/r/${encodeURIComponent(envio.token_rastreo)}`} className="underline underline-offset-4">
                Ver el seguimiento público
              </Link>
            </p>
          ) : null}
          {envio.estado === 'confirmado' ? (
            <>
              <fieldset className="mt-8">
                <legend className="text-lg font-medium">¿A quién se lo ofrecemos?</legend>
                <div className="mt-3 divide-y divide-border">
                  {repartidores.map((persona) => (
                    <label key={persona.usuario_id} className="flex items-start gap-3 py-3">
                      <input
                        type="radio"
                        name="repartidor"
                        className="mt-1.5 h-5 w-5 accent-[#c81e68]"
                        disabled={persona.estado_operativo !== 'disponible'}
                        checked={repartidorId === persona.usuario_id}
                        onChange={() => setRepartidorId(persona.usuario_id)}
                      />
                      <span>
                        <span className="block text-lg">{persona.nombre}</span>
                        <span className="block">
                          {persona.vehiculo} · {persona.placa} · {persona.distancia_km} km
                          {persona.estado_operativo === 'disponible' ? '' : ' · ya va en otro envío'}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <Button type="button" className="mt-4" disabled={!repartidorId || pendiente} onClick={() => void asignar()}>
                {pendiente ? 'Asignando…' : 'Asignar'}
              </Button>
            </>
          ) : (
            <p className="mt-8">Este envío ya no se reasigna. Solo se ofrece uno que está confirmado.</p>
          )}
          {aviso ? <p className="mt-4 text-lg">{aviso}</p> : null}
        </section>
      ) : null}
    </div>
  )
}
