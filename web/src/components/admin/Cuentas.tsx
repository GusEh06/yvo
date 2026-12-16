import { CampoSelect } from '@/components/ui/campo-select'
import type { EstadoCuenta, FiltroUsuarios } from '@/contrato/admin'
import type { RolUsuario, Usuario } from '@/contrato/tipos'
import { filtrarCuentas, fraseDeCuenta, nombreCompleto, textoCuentas } from '@/admin/equipo'
import { NOMBRE_ROL, ROLES } from '@/session/roles'

const OPCIONES_ROL: { valor: RolUsuario | ''; etiqueta: string }[] = [{ valor: '', etiqueta: 'Todos' }, ...ROLES.map((rol) => ({ valor: rol, etiqueta: NOMBRE_ROL[rol] }))]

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
}

export function Cuentas({ usuarios, filtro, alCambiarFiltro }: Props) {
  const visibles = usuarios ? filtrarCuentas(usuarios, filtro) : null
  return (
    <section className="mt-10 border-t border-[#E5E7EB] dark:border-border pt-6" aria-labelledby="cuentas" aria-busy={usuarios === null}>
      <h2 id="cuentas" className="font-sans text-xl font-semibold tracking-normal md:text-2xl">
        Todas las cuentas
      </h2>

      <form className="mt-6 grid gap-4 sm:grid-cols-2 lg:max-w-xl" onSubmit={(event) => event.preventDefault()} aria-label="Filtrar las cuentas">
        <label>
          <span className="mb-2 block text-lg font-medium">Rol</span>
          <CampoSelect<RolUsuario> valor={filtro.rol ?? ''} opciones={OPCIONES_ROL} alCambiar={(rol) => alCambiarFiltro({ ...filtro, rol })} />
        </label>
        <label>
          <span className="mb-2 block text-lg font-medium">Estado</span>
          <CampoSelect<EstadoCuenta> valor={filtro.estado ?? ''} opciones={ESTADOS} alCambiar={(estado) => alCambiarFiltro({ ...filtro, estado })} />
        </label>
      </form>

      <p className="mt-5 text-lg text-muted-foreground" role="status">
        {visibles ? textoCuentas(visibles.length) : ''}
      </p>

      {usuarios === null ? (
        <div className="mt-6 space-y-5" aria-hidden="true">
          {[0, 1, 2].map((n) => (
            <div key={n} className="h-14 rounded-md bg-[#F3F4F6] dark:bg-border" />
          ))}
        </div>
      ) : null}

      {visibles && visibles.length === 0 ? (
        <p className="mt-4 text-base text-muted-foreground">No hay cuentas con ese filtro. Cambia el rol o el estado y vuelve a mirar.</p>
      ) : null}

      {visibles && visibles.length > 0 ? (
        <div className="mt-2 overflow-x-auto rounded-lg border border-[#E5E7EB] bg-white dark:border-border dark:bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold text-muted-foreground dark:border-border dark:bg-transparent">
              <tr>
                <th scope="col" className="px-4 py-2.5">Nombre</th>
                <th scope="col" className="px-4 py-2.5">Rol</th>
                <th scope="col" className="px-4 py-2.5">Correo</th>
                <th scope="col" className="px-4 py-2.5">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-border">
              {visibles.map((usuario) => (
                <tr key={usuario.id}>
                  <td className="px-4 py-2.5 font-medium text-foreground">{nombreCompleto(usuario)}</td>
                  <td className="px-4 py-2.5">{NOMBRE_ROL[usuario.rol]}</td>
                  <td className="break-all px-4 py-2.5">{usuario.correo}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{fraseDeCuenta(usuario)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  )
}

