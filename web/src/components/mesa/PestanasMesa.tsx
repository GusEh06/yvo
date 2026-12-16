import type { KeyboardEvent } from 'react'

import { cn } from '@/lib/utils'

export type VistaMesa = 'envios' | 'tickets'

type Props = {
  vista: VistaMesa
  sinAtender: number
  onCambiar: (vista: VistaMesa) => void
}

const ORDEN: VistaMesa[] = ['envios', 'tickets']

export function PestanasMesa({ vista, sinAtender, onCambiar }: Props) {
  function etiqueta(item: VistaMesa) {
    if (item === 'envios') return 'Envíos'
    return sinAtender > 0 ? 'Tickets (' + sinAtender + ' sin atender)' : 'Tickets'
  }

  function teclas(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const siguiente = ORDEN[(ORDEN.indexOf(vista) + 1) % ORDEN.length]
    onCambiar(siguiente)
    requestAnimationFrame(() => document.getElementById('pestana-' + siguiente)?.focus())
  }

  return (
    <div role="tablist" aria-label="Qué quieres ver en la mesa" className="mb-6 flex flex-wrap gap-x-6 border-b border-[#E5E7EB] dark:border-border">
      {ORDEN.map((item) => (
        <button
          key={item}
          id={'pestana-' + item}
          type="button"
          role="tab"
          aria-selected={vista === item}
          tabIndex={vista === item ? 0 : -1}
          onClick={() => onCambiar(item)}
          onKeyDown={teclas}
          className={cn(
            '-mb-px border-b-2 pb-2 text-base font-semibold',
            vista === item ? 'border-magenta text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {etiqueta(item)}
        </button>
      ))}
    </div>
  )
}
