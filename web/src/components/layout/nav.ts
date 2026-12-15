export type NavItem = {
  to: string
  label: string
  end?: boolean
}

/** Rutas base por rol. Las páginas de F1 y F2 llenan cada una. */
export const primaryNav: NavItem[] = [
  { to: '/enviar', label: 'Enviar' },
  { to: '/persona', label: 'Persona' },
  { to: '/negocio', label: 'Negocio' },
  { to: '/soporte', label: 'Mesa' },
]
