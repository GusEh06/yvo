import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { YvoAvatar } from '@/brand/avatar/YvoAvatar'
import { textoDeError } from '@/api/errors'
import { useApi } from '@/components/api/ApiProvider'
import { CityMap } from '@/components/map/CityMap'
import type { MapMarker } from '@/components/map/types'
import { useTheme } from '@/components/theme/ThemeProvider'
import { usePageMeta } from '@/hooks/usePageMeta'
import { polilineaDe } from '@/domain/ruta'
import { avatarEnMapa } from '@/lib/avatar'
import { formatWhen } from '@/lib/format'
import { aplicarMarco, enlaceApp, enlacePublico, fraseEta, rumboDe, titularSeguimiento, type VistaSeguimiento } from '@/pages/seguimiento'

const vacia: VistaSeguimiento = { rastreo: null, error: null, aviso: null }

export function SeguimientoPage() {
  const { token = '' } = useParams()
  const api = useApi()
  const { theme } = useTheme()
  const [vista, setVista] = useState<VistaSeguimiento>(vacia)
  const [copiado, setCopiado] = useState(false)
  const rastreo = vista.rastreo
  const error = vista.error

  const titulo = rastreo ? rastreo.codigo + ' — ' + titularSeguimiento(vista) : 'Seguimiento'
  const descripcion = rastreo
    ? 'Tu envío ' + rastreo.codigo + ' va de ' + rastreo.origen.barrio + ' a ' + rastreo.destino.barrio + '. ' + rastreo.estado_texto
    : 'Sigue un envío de Yvo en el mapa.'
  usePageMeta(titulo, descripcion)

  useEffect(() => {
    let live = true
    setVista(vacia)
    api
      .rastrear(token)
      .then((next) => {
        if (live) setVista((actual) => ({ ...actual, rastreo: next, error: null }))
      })
      .catch((reason: unknown) => {
        if (!live) return
        const mensaje = textoDeError(reason, 'No encontramos ese seguimiento.')
        setVista((actual) => (actual.rastreo ? actual : { ...actual, error: mensaje }))
      })
    const stop = api.suscribirRastreo(token, (marco) => {
      if (!live) return
      setVista((actual) => aplicarMarco(actual, marco))
    })
    return () => {
      live = false
      stop()
    }
  }, [api, token])

  const entregado = rastreo?.estado === 'entregado'
  const caraEnMapa = rastreo ? avatarEnMapa(rastreo.fase_mapa ?? rastreo.estado, rastreo.eta_segundos) : 'searching'
  const eta = fraseEta(rastreo)
  const markers: MapMarker[] = []
  if (rastreo) {
    markers.push({
      id: 'origen',
      position: rastreo.origen,
      kind: 'origin',
      label: 'Sale de ' + rastreo.origen.barrio,
    })
    // Entregado, la casita se va: el repartidor queda en jade en el destino.
    if (!entregado) {
      markers.push({
        id: 'destino',
        position: rastreo.destino,
        kind: 'destination',
        label: 'Llega a ' + rastreo.destino.barrio,
      })
    }
    const donde = rastreo.ubicacion_actual ?? (entregado ? rastreo.destino : null)
    if (donde) {
      markers.push({
        id: 'repartidor',
        position: { lat: donde.lat, lng: donde.lng },
        kind: 'courier',
        label: rastreo.repartidor ? rastreo.repartidor.nombre + ' · ' + rastreo.repartidor.vehiculo : 'Repartidor',
        heading: rumboDe(rastreo.ubicacion_actual),
        state: caraEnMapa,
      })
    }
  }

  const enlace = enlacePublico(window.location.origin, token)
  const deepLink = enlaceApp(token)
  const whatsapp =
    'https://wa.me/?text=' +
    encodeURIComponent(
      rastreo ? 'Tu envío ' + rastreo.codigo + '. ' + rastreo.estado_texto + ' Síguelo aquí: ' + enlace : 'Sigue el envío aquí: ' + enlace,
    )

  async function copiar() {
    try {
      await navigator.clipboard.writeText(enlace)
      setCopiado(true)
    } catch {
      setCopiado(false)
    }
  }

  const sinEnlace = Boolean(error && !rastreo)
  const cara = rastreo ? caraEnMapa : sinEnlace ? 'idle' : 'searching'

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-5 py-8 md:py-12 lg:grid-cols-[minmax(0,28rem)_1fr] lg:gap-x-10">
      <div className="lg:col-start-1 lg:row-start-1">
        <div className="flex items-center gap-4 sm:gap-5">
          <YvoAvatar state={cara} theme={theme} size={88} />
          <h1 className="display min-w-0 text-4xl sm:text-5xl" aria-live="polite">
            {titularSeguimiento(vista)}
          </h1>
        </div>
        {eta ? (
          <p className="mt-4 text-xl" aria-live="polite">
            {eta.antes}
            <span className="amount">{eta.minutos}</span>
            {eta.despues}
          </p>
        ) : null}
        {vista.aviso ? (
          <p className="mt-4 text-xl" role="status">
            {vista.aviso}
          </p>
        ) : null}
        {sinEnlace ? (
          <div className="mt-4" role="alert">
            <p className="text-xl">{error}</p>
            <p className="mt-4">
              <Link to="/" className="text-lg font-medium text-primary underline underline-offset-4">
                Ir al inicio de Yvo
              </Link>
            </p>
          </div>
        ) : null}
      </div>

      <div className="h-72 sm:h-96 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-[calc(100dvh-8rem)]">
        <CityMap
          ariaLabel={rastreo ? 'Mapa del envío ' + rastreo.codigo : 'Mapa del seguimiento'}
          markers={markers}
          route={polilineaDe(rastreo?.ruta)}
          follow={Boolean(rastreo?.ubicacion_actual) && !entregado}
          className="h-full"
        />
      </div>

      {rastreo ? (
        <div className="lg:col-start-1 lg:row-start-2">
          <dl className="space-y-5">
            <div>
              <dt className="text-lg font-medium">Código</dt>
              <dd className="amount text-2xl">{rastreo.codigo}</dd>
            </div>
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
                {rastreo.repartidor ? rastreo.repartidor.nombre + ' · ' + rastreo.repartidor.vehiculo : 'Todavía no hay repartidor.'}
              </dd>
            </div>
          </dl>
          <h2 className="sr-only">Cómo va el envío</h2>
          <ol className="mt-10 border-t border-border">
            {rastreo.linea_de_tiempo.map((evento) => (
              <li key={evento.id} className="grid grid-cols-[6rem_1fr] gap-4 border-b border-border py-4">
                <time dateTime={evento.ocurrido_en} className="text-muted-foreground">
                  {formatWhen(evento.ocurrido_en)}
                </time>
                <p>{evento.mensaje}</p>
              </li>
            ))}
          </ol>
          <h2 className="sr-only">Compartir el seguimiento</h2>
          <div className="mt-8 flex flex-col items-start gap-3 text-lg">
            <a href={deepLink} className="font-medium text-primary underline underline-offset-4">
              Abrir en la app
            </a>
            <a href={whatsapp} target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-4">
              Mandar por WhatsApp
            </a>
            <button type="button" className="font-medium text-primary underline underline-offset-4" onClick={() => void copiar()}>
              {copiado ? 'Enlace copiado' : 'Copiar enlace'}
            </button>
            <p className="mt-1" role="status">
              {copiado ? 'Ya puedes pegarlo donde quieras.' : 'Si tienes Yvo en el celular, el primer enlace la abre. Si no, te quedas en esta página.'}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  )
}
