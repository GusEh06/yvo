import { Link } from 'react-router-dom'

import { usePageTitle } from '@/hooks/usePageTitle'

export function NotFoundPage() {
  usePageTitle('No está')
  return (
    <div className="mx-auto max-w-3xl px-5 py-20">
      <p className="section-kicker">
        <span className="section-kicker-rule" aria-hidden="true" />
        404
      </p>
      <h1 className="display mt-6 text-6xl">Esa página no está.</h1>
      <p className="mt-6 text-xl">
        <Link to="/" className="underline underline-offset-4">
          Vuelve al inicio
        </Link>
      </p>
    </div>
  )
}
