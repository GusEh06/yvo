import { Link } from 'react-router-dom'

import { CityMap } from '@/components/map/CityMap'
import { Button } from '@/components/ui/button'
import { cityPreview } from '@/content/cityPreview'
import { ANILLOS, MULTIPLICADOR } from '@/contrato/cotizar'
import type { Tamano } from '@/contrato/tipos'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatMoney } from '@/lib/format'

const TAMANOS: { clave: Tamano; nombre: string }[] = [
  { clave: 'sobre', nombre: 'Sobre' },
  { clave: 'pequeno', nombre: 'Pequeño' },
  { clave: 'mediano', nombre: 'Mediano' },
  { clave: 'grande', nombre: 'Grande' },
]

const PASOS = [
  { titulo: 'Dices de dónde a dónde.', texto: 'Marcas la salida y la entrega en el mapa de la ciudad.' },
  { titulo: 'Ves el precio antes de confirmar.', texto: 'Sale de la distancia y del tamaño. Si aceptas, ese es el precio.' },
  { titulo: 'Lo ves moverse.', texto: 'El repartidor aparece en el mapa hasta que llega.' },
]

function tramo(indice: number) {
  const hasta = ANILLOS[indice].hastaKm
  if (indice === 0) return 'Hasta ' + hasta + ' km'
  return 'De ' + ANILLOS[indice - 1].hastaKm + ' a ' + hasta + ' km'
}

export function HomePage() {
  usePageTitle('Yvo')

  return (
    <div className="mx-auto max-w-6xl px-5 pb-16 pt-12 md:pt-20">
      <div className="grid items-end gap-12 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,0.8fr)]">
        <div>
          <h1 className="display max-w-4xl text-[clamp(2.8rem,8vw,6.1rem)]">
            Lo llevamos por la ciudad. El precio lo ves antes de confirmar.
          </h1>
          <p className="mt-6 max-w-xl text-xl leading-relaxed">
            De Casco Antiguo a Costa del Este, el precio sale de la distancia y del tamaño. No cambia después de que aceptas.
          </p>
          <Button asChild className="mt-8">
            <Link to="/enviar">Crear un envío</Link>
          </Button>
        </div>

        <section className="rounded-2xl border border-border bg-card px-6 py-7 sm:px-8" aria-labelledby="tarifa-titulo">
          <h2 id="tarifa-titulo" className="display text-4xl">
            Lo que cuesta
          </h2>
          <p className="amount mt-4 text-5xl">{formatMoney(ANILLOS[0].monto)}</p>
          <p className="mt-2">Un sobre dentro de los primeros 3 km. Así sube con la distancia:</p>
          <dl className="mt-4">
            {ANILLOS.map((anillo, indice) => (
              <div key={anillo.hastaKm} className="flex items-baseline justify-between gap-4 border-t border-border py-3">
                <dt>{tramo(indice)}</dt>
                <dd className="amount text-xl">{formatMoney(anillo.monto)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4">
            El tamaño multiplica el precio: {TAMANOS.map((tamano) => tamano.nombre.toLowerCase() + ' ×' + MULTIPLICADOR[tamano.clave].toFixed(2)).join(', ')}.
          </p>
          <p className="mt-3">
            Si la ruta da muchas vueltas, sumamos {formatMoney(0.35)} por cada kilómetro de más. El seguro es opcional: 1.5 % del valor, entre {formatMoney(0.5)} y {formatMoney(15)}.
          </p>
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
          className="h-[22rem] md:h-[34rem]"
        />
        <p className="mt-4 text-xl">{cityPreview.caption}</p>
      </section>

      <section className="mt-20 border-t-[3px] border-orange pt-10" aria-labelledby="como-va">
        <h2 id="como-va" className="display text-4xl md:text-5xl">
          Así va un envío.
        </h2>
        <ol className="mt-8">
          {PASOS.map((paso) => (
            <li key={paso.titulo} className="border-t border-border py-6">
              <h3 className="text-2xl font-medium">{paso.titulo}</h3>
              <p className="mt-2 max-w-xl text-xl">{paso.texto}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
