import type { DiaDelMes } from '@/negocio/panel'
import { fraseDelRitmo, mayorDelDia } from '@/negocio/panel'

const MAX_CUADRITOS = 12
const DIAS_CON_NUMERO = new Set([1, 8, 15, 22, 29])

type Props = { dias: DiaDelMes[]; mes: string }

/** Un cuadrito por envío, apilados por día. Es la misma cuenta del mes, sin proyecciones. */
export function RitmoDelMes({ dias, mes }: Props) {
  const frase = fraseDelRitmo(dias, mes)
  const filas = Math.max(1, Math.min(MAX_CUADRITOS, mayorDelDia(dias)))
  return (
    <section className="mt-14" aria-labelledby="ritmo-mes">
      <h2 id="ritmo-mes" className="display text-2xl md:text-3xl">
        Cada cuadrito es un envío
      </h2>
      <p className="mt-2 text-lg text-muted-foreground">{frase}</p>
      <div
        role="img"
        aria-label={frase}
        className="mt-6 grid max-w-3xl gap-x-[3px] md:gap-x-1.5"
        style={{ gridTemplateColumns: `repeat(${dias.length}, minmax(0, 1fr))` }}
      >
        {dias.map((dia) => (
          <div key={dia.dia} className="min-w-0">
            <div className="flex flex-col-reverse gap-[2px] border-b border-border pb-1.5 md:gap-[3px]">
              {Array.from({ length: filas }, (_, indice) => (
                <i
                  key={indice}
                  className={'block aspect-square rounded-[2px] ' + (indice < dia.envios ? 'bg-primary' : 'bg-transparent')}
                />
              ))}
            </div>
            <span
              className={
                'amount mt-2 block text-center text-xs ' +
                (dia.hoy ? 'font-medium text-foreground' : dia.futuro ? 'text-muted-foreground/60' : 'text-muted-foreground')
              }
            >
              {DIAS_CON_NUMERO.has(dia.dia) || dia.hoy ? dia.dia : '\u00a0'}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}
