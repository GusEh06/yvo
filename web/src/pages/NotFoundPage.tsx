import { Link } from 'react-router-dom'

import { EstadoVacio } from '@/components/brand/EstadoVacio'
import { usePageTitle } from '@/hooks/usePageTitle'

export function NotFoundPage() {
  usePageTitle('No está')
  return (
    <div className="mx-auto max-w-3xl px-5 py-16 md:py-24">
      <EstadoVacio nivel="h1" avatar="idle" titulo="Esa página no está." texto="Puede que el enlace esté mal escrito o que ya no exista.">
        <Link to="/" className="text-lg font-medium text-primary underline underline-offset-4">
          Volver al inicio
        </Link>
      </EstadoVacio>
    </div>
  )
}
