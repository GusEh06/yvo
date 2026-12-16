import { useState } from 'react'

import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { CLASE_DISPARADOR } from '@/components/ui/select'
import { fechaDeIso, fechaVisible, isoDeFecha } from '@/lib/campos'
import { cn } from '@/lib/utils'

type Props = {
  id?: string
  /** Nombre del campo para lectores de pantalla («Desde», «Hasta»). */
  etiqueta: string
  /** 'aaaa-mm-dd' o '' (igual que el input date nativo). */
  valor: string
  alCambiar: (valor: string) => void
  min?: string
  max?: string
  className?: string
}

/** Popover + Calendar en lugar de input type=date. Muestra dd/mm/aaaa y entrega aaaa-mm-dd. */
export function CampoFecha({ id, etiqueta, valor, alCambiar, min, max, className }: Props) {
  const [abierto, setAbierto] = useState(false)
  const fecha = fechaDeIso(valor)
  const desde = fechaDeIso(min)
  const hasta = fechaDeIso(max)
  const deshabilitadas = [...(desde ? [{ before: desde }] : []), ...(hasta ? [{ after: hasta }] : [])]
  const elegir = (nuevo: string) => {
    alCambiar(nuevo)
    setAbierto(false)
  }
  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverTrigger asChild>
        <button id={id} type="button" aria-label={etiqueta + ': ' + (fecha ? fechaVisible(valor) : 'sin fecha')} className={cn(CLASE_DISPARADOR, 'amount', className)}>
          <span className={fecha ? '' : 'text-muted-foreground'}>{fecha ? fechaVisible(valor) : 'dd/mm/aaaa'}</span>
          <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground">
            <rect x="2.5" y="3.5" width="11" height="10" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      </PopoverTrigger>
      <PopoverContent>
        <Calendar
          mode="single"
          selected={fecha ?? undefined}
          defaultMonth={fecha ?? hasta ?? undefined}
          disabled={deshabilitadas}
          onSelect={(dia) => elegir(dia ? isoDeFecha(dia) : '')}
        />
        {fecha ? (
          <div className="border-t border-border p-2">
            <button type="button" className="w-full rounded-lg px-3 py-2 text-left text-base text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => elegir('')}>
              Quitar fecha
            </button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
