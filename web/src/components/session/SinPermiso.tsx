import { useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { useSesion } from '@/components/session/SesionProvider'
import { Button } from '@/components/ui/button'
import type { RolUsuario } from '@/contrato/tipos'
import { usePageTitle } from '@/hooks/usePageTitle'
import { inicioDe, listaDeRoles, NOMBRE_ROL } from '@/session/roles'

/** Lo que ve alguien que entró bien pero con un rol que no usa esta parte. Tiene a dónde volver. */
export function SinPermiso({ rol, nombre, permitidos }: { rol: RolUsuario; nombre: string; permitidos: readonly RolUsuario[] }) {
  usePageTitle('Sin acceso')
  const { salir } = useSesion()
  const navigate = useNavigate()
  const titulo = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    titulo.current?.focus()
  }, [])

  return (
    <div className="mx-auto max-w-2xl px-5 py-16">
      <h1 ref={titulo} tabIndex={-1} className="display text-5xl outline-none md:text-6xl">
        Esta parte no es para tu cuenta.
      </h1>
      <p className="mt-5 max-w-xl text-xl">
        Entraste como {nombre}, con cuenta de {NOMBRE_ROL[rol].toLowerCase()}. Aquí entran {listaDeRoles(permitidos)}.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <Button asChild>
          <Link to={inicioDe(rol)}>Volver a mi área</Link>
        </Button>
        <Button
          type="button"
          variant="surface"
          onClick={() => {
            void salir('/entrar').then(() => navigate('/entrar', { replace: true }))
          }}
        >
          Entrar con otra cuenta
        </Button>
      </div>
    </div>
  )
}
