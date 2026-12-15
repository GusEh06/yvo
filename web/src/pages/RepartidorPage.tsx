import { Link } from 'react-router-dom'

import { useSesion } from '@/components/session/SesionProvider'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/usePageTitle'

/** El repartidor trabaja desde el celular. En la web solo se le explica y puede salir. */
export function RepartidorPage() {
  usePageTitle('Repartidores')
  const { usuario, salir } = useSesion()
  return (
    <div className="mx-auto max-w-2xl px-5 py-16">
      <h1 className="display text-5xl md:text-6xl">Tu trabajo está en la app.</h1>
      <p className="mt-5 max-w-xl text-xl">
        {usuario ? usuario.nombre + ', ' : ''}las ofertas, la foto de recogida, el GPS y el PIN de entrega se hacen desde el celular. Aquí en la web no hay nada que
        te toque.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <Button type="button" onClick={() => void salir()}>
          Salir
        </Button>
        <Link to="/" className="text-lg font-medium text-primary underline underline-offset-4">
          Ir al inicio
        </Link>
      </div>
    </div>
  )
}
