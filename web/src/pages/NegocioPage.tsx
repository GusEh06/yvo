import { useEffect, useState } from 'react'

import type { BusinessSummary } from '@/api/types'
import { useApi } from '@/components/api/ApiProvider'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatMoney } from '@/lib/format'

export function NegocioPage() {
  usePageTitle('Negocio')
  const api = useApi()
  const [summary, setSummary] = useState<BusinessSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    api
      .getBusinessSummary()
      .then((next) => {
        if (live) setSummary(next)
      })
      .catch((reason: unknown) => {
        if (live) setError(reason instanceof Error ? reason.message : 'No pudimos abrir el negocio.')
      })
    return () => {
      live = false
    }
  }, [api])

  return (
    <div className="mx-auto max-w-3xl px-5 py-16">
      <p className="section-kicker">
        <span className="section-kicker-rule" aria-hidden="true" />
        Negocio
      </p>
      <h1 className="display mt-6 text-5xl md:text-6xl">{summary?.customer.name ?? 'Tu local'}</h1>
      {error ? (
        <p className="mt-6 text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {summary ? (
        <p className="mt-6 max-w-xl text-xl">
          En {summary.monthLabel} van {formatMoney(summary.spent)} en {summary.shipmentCount}{' '}
          {summary.shipmentCount === 1 ? 'envío' : 'envíos'}.
        </p>
      ) : null}
    </div>
  )
}
