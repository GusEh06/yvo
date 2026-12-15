import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import type { Rate } from '@/api/types'
import { useApi } from '@/components/api/ApiProvider'
import { Button } from '@/components/ui/button'
import { CityMap } from '@/components/map/CityMap'
import { cityPreview } from '@/content/cityPreview'
import { RATES } from '@/domain/rates'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatMoney } from '@/lib/format'

const steps = [
  {
    number: '01',
    title: 'Dices de dónde a dónde.',
    text: 'Marcas la salida y la entrega en el mapa de la ciudad.',
  },
  {
    number: '02',
    title: 'El precio queda fijo.',
    text: 'Es el mismo en toda la ciudad. No depende de los kilómetros.',
  },
  {
    number: '03',
    title: 'Lo ves moverse.',
    text: 'El repartidor aparece en el mapa hasta que llega.',
  },
]

export function HomePage() {
  usePageTitle('Yvo')
  const api = useApi()
  const [rates, setRates] = useState<Rate[]>(RATES)
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    let live = true
    api
      .getRates()
      .then((next) => {
        if (live) setRates(next)
      })
      .catch(() => {
        if (live) setFallback(true)
      })
    return () => {
      live = false
    }
  }, [api])

  return (
    <div className="mx-auto max-w-6xl px-5 pb-16 pt-12 md:pt-20">
      <div className="grid items-end gap-12 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,0.8fr)]">
        <div>
          <p className="section-kicker">
            <span className="section-kicker-rule" aria-hidden="true" />
            Ciudad de Panamá
          </p>
          <h1 className="display mt-6 max-w-4xl text-[clamp(3.1rem,8vw,6.1rem)]">
            Lo llevamos por la ciudad. El precio no se mueve.
          </h1>
          <p className="mt-6 max-w-xl text-xl leading-relaxed">
            De Casco Antiguo a Costa del Este la tarifa sale del anillo, el desvío y el tamaño. Tú la ves antes de confirmar.
          </p>
          <Button asChild className="mt-8">
            <Link to="/enviar">Crear un envío</Link>
          </Button>
        </div>

        <section className="rounded-2xl border border-border bg-card px-6 py-7 sm:px-8" aria-labelledby="tarifa-titulo">
          <h2 id="tarifa-titulo" className="display text-4xl">
            La tarifa
          </h2>
          <p className="display mt-4 text-6xl">{formatMoney(rates[0]?.amount ?? 0)}</p>
          <p className="mt-3">La misma dentro de la ciudad. El tamaño no la cambia.</p>
          {fallback ? (
            <p className="mt-3 text-danger" role="alert">
              No pudimos consultar la tarifa. Mostramos la de respaldo.
            </p>
          ) : null}
          <ul className="mt-4">
            {rates.map((rate) => (
              <li key={rate.size} className="border-t border-border py-4">
                <p className="text-xl font-medium">{rate.name}</p>
                <p className="mt-1">{rate.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="mt-16" aria-labelledby="mapa-muestra">
        <h2 id="mapa-muestra" className="sr-only">
          Mapa de un envío de muestra
        </h2>
        <CityMap
          ariaLabel="Mapa de muestra de Obarrio a Costa del Este"
          markers={cityPreview.markers}
          route={cityPreview.route}
          className="h-[28rem] md:h-[34rem]"
        />
        <p className="mt-4 text-xl">{cityPreview.caption}</p>
      </section>

      <section className="mt-20" aria-labelledby="como-va">
        <h2 id="como-va" className="section-kicker">
          <span className="section-kicker-rule" aria-hidden="true" />
          Cómo va
        </h2>
        <ol className="mt-8">
          {steps.map((step) => (
            <li key={step.number} className="grid gap-3 border-t border-border py-7 md:grid-cols-[7rem_1fr] md:gap-8">
              <p className="display text-5xl">{step.number}</p>
              <div className="max-w-xl">
                <h3 className="text-2xl font-medium">{step.title}</h3>
                <p className="mt-2">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
