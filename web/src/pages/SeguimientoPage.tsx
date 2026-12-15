import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'

import { useApi } from '@/components/api/ApiProvider'
import { CityMap } from '@/components/map/CityMap'
import type { MapMarker } from '@/components/map/types'
import type { RastreoPublico } from '@/contrato/tipos'
import { usePageMeta } from '@/hooks/usePageMeta'
import { formatWhen } from '@/lib/format'

export function SeguimientoPage() {
  const { token = '' } = useParams()
  const api = useApi()
  const [rastreo, setRastreo] = useState<RastreoPublico | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)

  const titulo = rastreo ? `${rastreo.codigo} — ${rastreo.estado_texto}` : 'Seguimiento'
  const descripcion = rastreo
    ? `Tu envío ${rastreo.codigo} va de ${rastreo.origen.barrio} a ${rastreo.destino.barrio}. ${rastreo.estado_texto}`
    : 'Sigue un envío de Yvo en el mapa.'
  usePageMeta(titulo, descripcion)

  useEffect(() => {
    let live = true
    setRastreo(null)
    setError(null)
    api
      .rastrear(token)
      .then((next) => {
        if (live) setRastreo(next)
      })
      .catch((reason: unknown) => {
        if (live) setError(reason instanceof Error ? reason.message : 'No encontramos ese seguimiento.')
      })
    const stop = api.suscribirRastreo(token, (marco) => {
      if (!live) return
      if (marco.tipo === 'suscripcion.rechazada') {
        const datos = marco.datos as { mensaje?: string }
        if (datos.mensaje) setError(datos.mensaje)
        return
      }
      if (marco.tipo === 'envio.estado') {
        setRastreo(marco.datos as RastreoPublico)
      }
      if (marco.tipo === 'envio.ubicacion') {
        const punto = marco.datos as RastreoPublico['ubicacion_actual']
        setRastreo((actual) => (actual && punto ? { ...actual, ubicacion_actual: punto, actualizado_en: marco.ocurrido_en } : actual))
      }
      if (marco.tipo === 'envio.timeline') {
        const evento = marco.datos as RastreoPublico['linea_de_tiempo'][number]
        setRastreo((actual) =>
          actual ? { ...actual, linea_de_tiempo: [...actual.linea_de_tiempo, evento] } : actual,
        )
      }
    })
    return () => {
      live = false
      stop()
    }
  }, [api, token])

  const markers: MapMarker[] = []
  if (rastreo) {
    markers.push({
      id: 'origen',
      position: rastreo.origen,
      kind: 'origin',
      label: `Sale de ${rastreo.origen.barrio}`,
    })
    markers.push({
      id: 'destino',
      position: rastreo.destino,
      kind: 'destination',
      label: `Llega a ${rastreo.destino.barrio}`,
    })
    if (rastreo.ubicacion_actual) {
      markers.push({
        id: 'repartidor',
        position: rastreo.ubicacion_actual,
        kind: 'courier',
        label: rastreo.repartidor
          ? `${rastreo.repartidor.nombre} · ${rastreo.repartidor.vehiculo}`
          : 'Repartidor',
      })
    }
  }

  const enlace = `${window.location.origin}/r/${token}`
  const deepLink = `yvo://rastreo/${token}`
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(
    rastreo ? `Tu envío ${rastreo.codigo}. ${rastreo.estado_texto} Síguelo aquí: ${enlace}` : `Sigue el envío aquí: ${enlace}`,
  )}`

  async function copiar() {
    try {
      await navigator.clipboard.writeText(enlace)
      setCopiado(true)
    } catch {
      setCopiado(false)
    }
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 lg:grid-cols-[minmax(0,28rem)_1fr]">
      <div>
        <p className="section-kicker">
          <span className="section-kicker-rule" aria-hidden="true" />
          {rastreo ? rastreo.codigo : 'Seguimiento'}
        </p>
        <h1 className="display mt-5 text-5xl md:text-6xl">
          {error ? 'No encontramos ese enlace.' : rastreo ? rastreo.estado_texto : 'Buscando el envío.'}
        </h1>
        {error ? (
          <p className="mt-4 text-danger" role="alert">
            {error}
          </p>
        ) : null}
        {rastreo ? (
          <>
            <dl className="mt-8 space-y-5">
              <div>
                <dt className="text-lg font-medium">Sale de</dt>
                <dd className="text-xl">{rastreo.origen.barrio}</dd>
              </div>
              <div>
                <dt className="text-lg font-medium">Llega a</dt>
                <dd className="text-xl">{rastreo.destino.barrio}</dd>
              </div>
              <div>
                <dt className="text-lg font-medium">Lo lleva</dt>
                <dd className="text-xl">
                  {rastreo.repartidor ? `${rastreo.repartidor.nombre} · ${rastreo.repartidor.vehiculo}` : 'Todavía no hay repartidor.'}
                </dd>
              </div>
            </dl>
            <ol className="mt-10 border-t border-border">
              {rastreo.linea_de_tiempo.map((evento) => (
                <li key={evento.id} className="grid grid-cols-[7rem_1fr] gap-4 border-b border-border py-4">
                  <time dateTime={evento.ocurrido_en}>{formatWhen(evento.ocurrido_en)}</time>
                  <p>{evento.mensaje}</p>
                </li>
              ))}
            </ol>
            <div className="mt-8 flex flex-col items-start gap-3 text-lg">
              <a href={deepLink}>Abrir en la app</a>
              <a href={whatsapp} target="_blank" rel="noreferrer">
                Mandar por WhatsApp
              </a>
              <button type="button" className="underline underline-offset-4" onClick={() => void copiar()}>
                {copiado ? 'Enlace copiado' : 'Copiar enlace'}
              </button>
              <p>Si tienes Yvo en el celular, el primer enlace la abre. Si no, te quedas en esta página.</p>
            </div>
          </>
        ) : null}
      </div>
      <div className="h-80 lg:h-[calc(100dvh-8rem)]">
        <CityMap
          ariaLabel={rastreo ? `Mapa del envío ${rastreo.codigo}` : 'Mapa del seguimiento'}
          markers={markers}
          route={rastreo?.ruta}
          className="h-full"
        />
      </div>
    </div>
  )
}
