import { Button } from '@/components/ui/button'
import type { Usuario } from '@/contrato/tipos'
import { formatPhone } from '@/lib/format'
import { fraseDeCuenta, nombreCompleto } from '@/admin/equipo'

type Props = {
  /** null mientras carga. */
  usuarios: Usuario[] | null
  enCurso: ReadonlySet<string>
  errores: Readonly<Record<string, string>>
  alActivar: (usuario: Usuario) => void
}

/** Repartidores que se registraron desde la app y no reciben ofertas hasta que los actives (AC-04). */
export function PorAprobar({ usuarios, enCurso, errores, alActivar }: Props) {
  return (
    <section className="border-t-[3px] border-orange pt-7" aria-labelledby="por-aprobar" aria-busy={usuarios === null}>
      <h2 id="por-aprobar" className="font-sans text-xl font-semibold tracking-normal md:text-2xl">
        Repartidores por aprobar
      </h2>

      {usuarios === null ? (
        <div className="mt-6 space-y-5" aria-hidden="true">
          {[0, 1].map((n) => (
            <div key={n} className="h-16 rounded-md bg-[#F3F4F6] dark:bg-border" />
          ))}
        </div>
      ) : null}

      {usuarios && usuarios.length === 0 ? (
        <p className="mt-4 text-base text-muted-foreground">Nadie está esperando. Cuando un repartidor se registre desde la app, aparece aquí para que lo actives.</p>
      ) : null}

      {usuarios && usuarios.length > 0 ? (
        <ul className="mt-4">
          {usuarios.map((usuario) => {
            const nombre = nombreCompleto(usuario)
            const ocupado = enCurso.has(usuario.id)
            return (
              <li key={usuario.id} className="grid gap-x-6 gap-y-3 border-b border-[#E5E7EB] dark:border-border py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="text-lg font-semibold">{nombre}</p>
                  <p className="mt-1 flex flex-wrap gap-x-4 text-lg">
                    <span className="break-all">{usuario.correo}</span>
                    <span className="amount">{formatPhone(usuario.telefono.replace(/^\+507/, ''))}</span>
                  </p>
                  <p className="mt-1 text-muted-foreground">{fraseDeCuenta(usuario)}</p>
                  {errores[usuario.id] ? (
                    <p role="alert" className="mt-2 text-danger">
                      {errores[usuario.id]}
                    </p>
                  ) : null}
                </div>
                <Button type="button" disabled={ocupado} aria-label={ocupado ? 'Activando a ' + nombre : 'Activar a ' + nombre} onClick={() => alActivar(usuario)}>
                  {ocupado ? 'Activando…' : 'Activar'}
                </Button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </section>
  )
}
