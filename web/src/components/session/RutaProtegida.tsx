import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { SinPermiso } from '@/components/session/SinPermiso'
import { useSesion } from '@/components/session/SesionProvider'
import { rolesDeArea, type Area } from '@/session/roles'
import { rutaDeEntrada } from '@/session/sesion'

/** Sin sesión, a la entrada (y de vuelta aquí al entrar). Con un rol que no corresponde, un aviso claro y un botón para volver. */
export function RutaProtegida({ area, children }: { area: Area; children: ReactNode }) {
  const { usuario } = useSesion()
  const ubicacion = useLocation()
  if (!usuario) return <Navigate to={rutaDeEntrada(ubicacion.pathname + ubicacion.search)} replace />
  const permitidos = rolesDeArea(area)
  if (!permitidos.includes(usuario.rol)) {
    return <SinPermiso rol={usuario.rol} nombre={usuario.nombre} permitidos={permitidos} />
  }
  return <>{children}</>
}
