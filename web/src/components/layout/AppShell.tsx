import { NavLink, Outlet, Link } from 'react-router-dom'

import { YvoAvatar } from '@/brand/avatar/YvoAvatar'
import { useSesion } from '@/components/session/SesionProvider'
import { useTheme } from '@/components/theme/ThemeProvider'
import { cn } from '@/lib/utils'
import { enlacesDe, NOMBRE_ROL } from '@/session/roles'

function ThemeToggle() {
  const { theme, toggle } = useTheme()
  const toDark = theme === 'light'
  return (
    <button
      type="button"
      onClick={toggle}
      className="rounded-md px-1 text-lg font-medium underline-offset-4 hover:underline"
    >
      {toDark ? 'Modo oscuro' : 'Modo claro'}
    </button>
  )
}

/** Solo lo que el rol de la sesión puede usar. Sin sesión no hay secciones: está Entrar. */
function SectionLinks({ className }: { className?: string }) {
  const { usuario } = useSesion()
  const enlaces = enlacesDe(usuario?.rol ?? null)
  if (enlaces.length === 0) return null
  return (
    <nav aria-label="Secciones" className={className}>
      {enlaces.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            cn(
              'text-lg text-foreground underline-offset-8',
              isActive ? 'underline decoration-magenta decoration-2' : 'hover:underline',
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}

function Cuenta() {
  const { usuario, salir } = useSesion()
  const enlace = 'text-lg font-medium underline-offset-4 hover:underline'
  if (!usuario) {
    return (
      <div className="flex items-center gap-4">
        <Link to="/entrar" className={enlace}>
          Entrar
        </Link>
        <Link to="/registro" className={enlace}>
          Crear cuenta
        </Link>
      </div>
    )
  }
  return (
    <div className="flex items-center gap-4">
      <span className="hidden text-lg md:inline">
        {usuario.nombre} <span className="text-muted-foreground">· {NOMBRE_ROL[usuario.rol]}</span>
      </span>
      <button type="button" onClick={() => void salir()} className={enlace}>
        Salir
      </button>
    </div>
  )
}

export function AppShell() {
  const { theme } = useTheme()
  return (
    <div className="flex min-h-dvh flex-col">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4">
          <Link
            to="/"
            className="flex items-center gap-3 rounded-lg"
            aria-label="Yvo, inicio"
          >
            <YvoAvatar state="idle" theme={theme} size={44} />
            <span className="display text-4xl">Yvo</span>
          </Link>
          <div className="flex items-center gap-6">
            <SectionLinks className="hidden items-center gap-5 sm:flex" />
            <Cuenta />
            <ThemeToggle />
          </div>
        </div>
        <SectionLinks className="flex gap-4 overflow-x-auto px-5 pb-3 sm:hidden" />
      </header>
      <main id="contenido" className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-8">
          <YvoAvatar state="idle" theme={theme} size={36} />
          <p>Yvo mueve paquetes dentro de Ciudad de Panamá.</p>
        </div>
      </footer>
    </div>
  )
}
