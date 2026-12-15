import { NavLink, Outlet, Link } from 'react-router-dom'

import { YvoAvatar } from '@/brand/avatar/YvoAvatar'
import { primaryNav } from '@/components/layout/nav'
import { useTheme } from '@/components/theme/ThemeProvider'
import { cn } from '@/lib/utils'

function ThemeToggle() {
  const { theme, toggle } = useTheme()
  const toDark = theme === 'light'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={theme === 'dark'}
      className="rounded-md px-1 text-lg font-medium underline-offset-4 hover:underline"
    >
      {toDark ? 'Oscuro' : 'Claro'}
    </button>
  )
}

function SectionLinks({ className }: { className?: string }) {
  if (primaryNav.length === 0) return null
  return (
    <nav aria-label="Secciones" className={className}>
      {primaryNav.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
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

export function AppShell() {
  const { theme } = useTheme()
  return (
    <div className="flex min-h-dvh flex-col">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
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
