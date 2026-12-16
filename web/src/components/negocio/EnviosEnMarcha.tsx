import { Link } from 'react-router-dom'

import { TablaEnvios, textoSinMonto } from '@/components/negocio/TablaEnvios'
import { Button } from '@/components/ui/button'
import type { Envio } from '@/contrato/tipos'

export { textoSinMonto }

/** Más de esto y la tabla se vuelve un muro: el resto está en el historial. */
export const MAX_EN_MARCHA = 6

type Props = {
  /** null mientras carga. */
  envios: Envio[] | null
  error: string | null
  alReintentar: () => void
}

export function EnviosEnMarcha({ envios, error, alReintentar }: Props) {
  const visibles = envios?.slice(0, MAX_EN_MARCHA) ?? []
  const restantes = envios ? envios.length - visibles.length : 0

  return (
    <section aria-labelledby="en-marcha" aria-busy={envios === null && !error}>
      <h2 id="en-marcha" className="titulo-seccion">
        {envios ? `Envíos en curso (${envios.length})` : 'Envíos en curso'}
      </h2>

      {error ? (
        <div className="mt-4" role="alert">
          <p className="text-danger">{error}</p>
          <Button className="mt-3" variant="surface" onClick={alReintentar}>
            Reintentar
          </Button>
        </div>
      ) : null}

      {envios === null && !error ? <p className="mt-4 text-muted-foreground">Cargando envíos…</p> : null}

      {envios && envios.length === 0 && !error ? (
        <p className="mt-4 text-muted-foreground">
          No hay envíos en curso.{' '}
          <Link className="text-primary underline underline-offset-4" to="/enviar">
            Crear envío
          </Link>
        </p>
      ) : null}

      {visibles.length > 0 ? (
        <div className="mt-3">
          <TablaEnvios envios={visibles} titulo="Envíos en curso" />
        </div>
      ) : null}

      {restantes > 0 ? <p className="mt-3 text-muted-foreground">Y {restantes} más en el historial.</p> : null}
    </section>
  )
}
