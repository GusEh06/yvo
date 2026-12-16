import { useEffect, useRef, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Props = {
  abierto: boolean
  titulo: string
  children: ReactNode
  /** El verbo exacto de lo que va a pasar: «Crear admin». */
  verbo: string
  peligro?: boolean
  pendiente?: boolean
  alConfirmar: () => void
  alCancelar: () => void
}

/**
 * Confirmación de una acción que no se deshace sola. Usa el <dialog> del navegador: atrapa el foco, Esc cancela
 * y el foco empieza en «Cancelar», para que un Enter distraído no confirme.
 */
export function ConfirmarAccion({ abierto, titulo, children, verbo, peligro = false, pendiente = false, alConfirmar, alCancelar }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const el = dialogo.current
    if (!el) return
    if (abierto && !el.open) el.showModal()
    if (!abierto && el.open) el.close()
  }, [abierto])

  return (
    <dialog
      ref={dialogo}
      aria-labelledby="confirmar-titulo"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-[#E5E7EB] dark:border-border bg-card p-6 text-foreground backdrop:bg-black/50"
      onClose={alCancelar}
    >
      <h2 id="confirmar-titulo" className="font-sans text-xl font-semibold tracking-normal md:text-2xl">
        {titulo}
      </h2>
      <div className="mt-3 text-lg">{children}</div>
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button type="button" variant="surface" autoFocus onClick={alCancelar} disabled={pendiente}>
          Cancelar
        </Button>
        <Button
          type="button"
          className={cn(peligro && 'bg-danger text-background hover:bg-danger hover:opacity-90')}
          onClick={alConfirmar}
          disabled={pendiente}
        >
          {pendiente ? 'Un momento…' : verbo}
        </Button>
      </div>
    </dialog>
  )
}

