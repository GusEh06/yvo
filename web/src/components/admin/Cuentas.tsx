import { EstadoVacio } from '@/components/brand/EstadoVacio'
import { Button } from '@/components/ui/button'
import type { EstadoCuenta, FiltroUsuarios } from '@/contrato/admin'
import type { RolUsuario, Usuario } from '@/contrato/tipos'
import { filtrarCuentas, fraseDeCuenta, nombreCompleto, textoCuentas } from '@/admin/equipo'
import { NOMBRE_ROL, ROLES } from '@/session/roles'

const CAMPO = 'h-12 w-full rounded-xl border border-border bg-card px-3 text-lg'

const ESTADOS: { valor: EstadoCuenta | ''; etiqueta: string }[] = [
  { valor: '', etiqueta: 'Todos' },
  { valor: 'activo', etiqueta: 'Activos' },
  { valor: 'pendiente', etiqueta: 'Pendientes' },
  { valor: 'suspendido', etiqueta: 'Suspendidos' },
]

type Props = {
  /** null mientras carga. */
  usuarios: Usuario[] | null
  filtro: FiltroUsuarios
  alCambiarFiltro: (filtro: FiltroUsuarios) => void
  enCurso: ReadonlySet<string>
  errores: Readonly<Record<string, string>>
  alSuspender: (usuario: Usuario) => void
  alReactivar: (usuario: Usuario) => void
}

export function Cuentas({ usuarios, filtro, alCambiarFiltro, enCurso, errores, alSuspender, alReactivar }: Props) {
  const visibles = usuarios ? filtrarCuentas(usuarios, filtro) : null
  return (
    <section className="mt-16 border-t border-border pt-10" aria-labelledby="cuentas" aria-busy={usuarios === null}>
      <h2 id="cuentas" className="display text-3xl md:text-4xl">
        Todas las cuentas
      </h2>

      <form className="mt-6 grid gap-4 sm:grid-cols-2 lg:max-w-xl" onSubmit={(event) => event.preventDefault()} aria-label="Filtrar las cuentas">
        <label>
          <span className="mb-2 block text-lg font-medium">Rol</span>
          <select className={CAMPO} value={filtro.rol ?? ''} onChange={(event) => alCambiarFiltro({ ...filtro, rol: event.target.value as RolUsuario | '' })}>
            <option value="">Todos</option>
            {ROLES.map((rol) => (
              <option key={rol} value={rol}>
                {NOMBRE_ROL[rol]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-2 block text-lg font-medium">Estado</span>
          <select className={CAMPO} value={filtro.estado ?? ''} onChange={(event) => alCambiarFiltro({ ...filtro, estado: event.target.value as EstadoCuenta | '' })}>
            {ESTADOS.map((opcion) => (
              <option key={opcion.etiqueta} value={opcion.valor}>
                {opcion.etiqueta}
              </option>
            ))}
          </select>
        </label>
      </form>

      <p className="mt-5 text-lg text-muted-foreground" role="status">
        {visibles ? textoCuentas(visibles.length) : ''}
      </p>

      {usuarios === null ? (
        <div className="mt-6 space-y-5" aria-hidden="true">
          {[0, 1, 2].map((n) => (
            <div key={n} className="h-14 animate-pulse rounded-xl bg-border motion-reduce:animate-none" />
          ))}
        </div>
      ) : null}

      {visibles && visibles.length === 0 ? (
        <EstadoVacio className="mt-6" compacto avatar="idle" titulo="No hay cuentas con ese filtro." texto="Cambia el rol o el estado y vuelve a mirar." />
      ) : null}

      {visibles && visibles.length > 0 ? (
        <ul className="mt-2 border-t border-border">
          {visibles.map((usuario) => {
            const nombre = nombreCompleto(usuario)
            const ocupado = enCurso.has(usuario.id)
            const esRepartidor = usuario.rol === 'repartidor'
            return (
              <li key={usuario.id} className="grid gap-x-6 gap-y-2 border-b border-border py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="text-xl font-medium">
                    {nombre} <span className="font-normal text-muted-foreground">· {NOMBRE_ROL[usuario.rol]}</span>
                  </p>
                  <p className="break-all text-lg">{usuario.correo}</p>
                  <p className="text-muted-foreground">{fraseDeCuenta(usuario)}</p>
                  {errores[usuario.id] ? (
                    <p role="alert" className="mt-1 text-danger">
                      {errores[usuario.id]}
                    </p>
                  ) : null}
                </div>
                {esRepartidor && usuario.estado === 'activo' ? (
                  <Button type="button" variant="surface" disabled={ocupado} aria-label={'Suspender a ' + nombre} onClick={() => alSuspender(usuario)}>
                    {ocupado ? 'Un momento…' : 'Suspender'}
                  </Button>
                ) : null}
                {esRepartidor && usuario.estado === 'suspendido' ? (
                  <Button type="button" variant="surface" disabled={ocupado} aria-label={'Reactivar a ' + nombre} onClick={() => alReactivar(usuario)}>
                    {ocupado ? 'Un momento…' : 'Reactivar'}
                  </Button>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </section>
  )
}
