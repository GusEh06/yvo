import { useEffect, useState } from 'react'

import type { Shipment } from '@/api/types'
import { useApi } from '@/components/api/ApiProvider'
import { usePageTitle } from '@/hooks/usePageTitle'

export function SoportePage() {
  usePageTitle('Mesa')
  const api = useApi()
  const [shipments, setShipments] = useState<Shipment[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    api
      .listShipments()
      .then((next) => {
        if (live) setShipments(next)
      })
      .catch((reason: unknown) => {
        if (live) setError(reason instanceof Error ? reason.message : 'No pudimos abrir la mesa.')
      })
    return () => {
      live = false
    }
  }, [api])

  const waiting = shipments?.filter((shipment) => shipment.status === 'solicitado').length ?? 0

  return (
    <div className="mx-auto max-w-3xl px-5 py-16">
      <p className="section-kicker">
        <span className="section-kicker-rule" aria-hidden="true" />
        Mesa
      </p>
      <h1 className="display mt-6 text-5xl md:text-6xl">Los envíos de ahora.</h1>
      {error ? (
        <p className="mt-6 text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {shipments ? (
        <p className="mt-6 max-w-xl text-xl">
          {waiting === 0
            ? 'Nadie está esperando repartidor.'
            : waiting === 1
              ? 'Hay un envío esperando repartidor.'
              : `Hay ${waiting} envíos esperando repartidor.`}
        </p>
      ) : null}
    </div>
  )
}
