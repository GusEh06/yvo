import { aSelect, deSelect } from '@/lib/campos'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Opcion<T extends string> = { valor: T | ''; etiqueta: string }

type Props<T extends string> = {
  id?: string
  valor: T | ''
  opciones: Opcion<T>[]
  alCambiar: (valor: T | '') => void
  className?: string
}

/** Select de marca con los mismos valores que el select nativo ('' = todos). */
export function CampoSelect<T extends string>({ id, valor, opciones, alCambiar, className }: Props<T>) {
  return (
    <Select value={aSelect(valor)} onValueChange={(nuevo) => alCambiar(deSelect(nuevo) as T | '')}>
      <SelectTrigger id={id} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opciones.map((opcion) => (
          <SelectItem key={opcion.etiqueta} value={aSelect(opcion.valor)}>
            {opcion.etiqueta}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
