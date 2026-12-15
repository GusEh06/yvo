import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

import { useApi } from '@/components/api/ApiProvider'
import type { Sesion, Usuario } from '@/contrato/tipos'
import { cerrarSesion, guardarSesion, guardarUsuario, tokenAcceso, usuarioActual } from '@/session/sesion'

type Valor = {
  usuario: Usuario | null
  /** Guarda la sesión que devolvió el login o el registro. */
  entrar: (sesion: Sesion) => void
  /** Revoca el token de actualización, borra la sesión y vuelve al inicio (o a donde se diga). */
  salir: (destino?: string) => Promise<void>
}

const Contexto = createContext<Valor | null>(null)

export function SesionProvider({ children }: { children: ReactNode }) {
  const api = useApi()
  const navigate = useNavigate()
  const [usuario, setUsuario] = useState<Usuario | null>(() => (tokenAcceso() ? usuarioActual() : null))

  // Al cargar, el API dice quién es: si el rol cambió desde que se guardó, las rutas se acomodan solas.
  // Un 401 aquí lo maneja el adaptador (renueva o vuelve a la entrada).
  useEffect(() => {
    if (!tokenAcceso()) {
      if (usuarioActual()) cerrarSesion()
      return
    }
    let live = true
    api
      .obtenerYo()
      .then((yo) => {
        if (!live) return
        guardarUsuario(yo)
        setUsuario(yo)
      })
      .catch(() => {
        /* sin red se sigue con lo guardado */
      })
    return () => {
      live = false
    }
  }, [api])

  const entrar = useCallback((sesion: Sesion) => {
    guardarSesion(sesion)
    setUsuario(sesion.usuario)
  }, [])

  const salir = useCallback(
    async (destino = '/') => {
      await api.salir().catch(() => undefined)
      cerrarSesion()
      setUsuario(null)
      navigate(destino, { replace: true })
    },
    [api, navigate],
  )

  const valor = useMemo(() => ({ usuario, entrar, salir }), [usuario, entrar, salir])
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSesion() {
  const valor = useContext(Contexto)
  if (!valor) throw new Error('useSesion tiene que usarse dentro de SesionProvider.')
  return valor
}
