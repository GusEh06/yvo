import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'

import { usarMocks } from '@/api/env'
import { textoDeError } from '@/api/errors'
import { useApi } from '@/components/api/ApiProvider'
import { useSesion } from '@/components/session/SesionProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { usePageTitle } from '@/hooks/usePageTitle'
import { CLAVE_DEMO, USUARIOS_DEMO } from '@/session/demo'
import { destinoTrasEntrar, NOMBRE_ROL, rutaSegura } from '@/session/roles'
import { tomarAvisoSesion, verAvisoSesion } from '@/session/sesion'

export function EntrarPage() {
  usePageTitle('Entrar')
  const api = useApi()
  const { usuario, entrar } = useSesion()
  const [params] = useSearchParams()
  const volver = rutaSegura(params.get('volver'))
  const idBase = useId()
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [errores, setErrores] = useState<{ correo?: string; contrasena?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState(false)
  const [aviso] = useState(() => verAvisoSesion())
  const errorRef = useRef<HTMLParagraphElement>(null)
  const idCorreo = idBase + '-correo'
  const idClave = idBase + '-clave'

  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])

  if (usuario) return <Navigate to={destinoTrasEntrar(usuario.rol, volver)} replace />

  async function enviar(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const faltan: { correo?: string; contrasena?: string } = {}
    if (!correo.trim()) faltan.correo = 'Escribe tu correo.'
    if (!contrasena) faltan.contrasena = 'Escribe tu contraseña.'
    setErrores(faltan)
    if (faltan.correo || faltan.contrasena) {
      document.getElementById(faltan.correo ? idCorreo : idClave)?.focus()
      return
    }
    setPendiente(true)
    try {
      const sesion = await api.iniciarSesion(correo.trim(), contrasena)
      tomarAvisoSesion()
      entrar(sesion)
    } catch (reason) {
      setError(textoDeError(reason, 'No pudimos entrar. Inténtalo otra vez.'))
    } finally {
      setPendiente(false)
    }
  }

  return (
    <div className="mx-auto max-w-xl px-5 py-16">
      <h1 className="display text-5xl md:text-6xl">Entra a tu cuenta.</h1>
      {aviso || volver ? (
        <p className="mt-4 text-xl" role="status">
          {aviso ?? 'Entra para seguir.'}
        </p>
      ) : null}

      <form className="mt-8 space-y-6" onSubmit={(event) => void enviar(event)} noValidate>
        <div>
          <Label htmlFor={idCorreo}>Correo</Label>
          <Input
            id={idCorreo}
            type="email"
            autoComplete="email"
            inputMode="email"
            value={correo}
            aria-invalid={errores.correo ? true : undefined}
            aria-describedby={errores.correo ? idCorreo + '-error' : undefined}
            onChange={(event) => setCorreo(event.target.value)}
          />
          {errores.correo ? (
            <p id={idCorreo + '-error'} className="mt-2 text-danger">
              {errores.correo}
            </p>
          ) : null}
        </div>
        <div>
          <Label htmlFor={idClave}>Contraseña</Label>
          <Input
            id={idClave}
            type="password"
            autoComplete="current-password"
            value={contrasena}
            aria-invalid={errores.contrasena ? true : undefined}
            aria-describedby={errores.contrasena ? idClave + '-error' : undefined}
            onChange={(event) => setContrasena(event.target.value)}
          />
          {errores.contrasena ? (
            <p id={idClave + '-error'} className="mt-2 text-danger">
              {errores.contrasena}
            </p>
          ) : null}
        </div>
        {error ? (
          <p ref={errorRef} tabIndex={-1} role="alert" className="text-danger outline-none">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={pendiente}>
          {pendiente ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>

      <p className="mt-8">
        ¿Primera vez en Yvo?{' '}
        <Link
          to={'/registro' + (volver ? '?volver=' + encodeURIComponent(volver) : '')}
          className="font-medium text-primary underline underline-offset-4"
        >
          Crea tu cuenta
        </Link>
        .
      </p>

      {usarMocks() ? (
        <section className="mt-12 border-t border-border pt-8" aria-labelledby={idBase + '-demo'}>
          <h2 id={idBase + '-demo'} className="display text-3xl">
            Cuentas de la demo
          </h2>
          <p className="mt-2">
            Todas usan la clave <span className="font-mono">{CLAVE_DEMO}</span>. Toca una y se llena el formulario.
          </p>
          <ul className="mt-4 divide-y divide-border">
            {USUARIOS_DEMO.map((cuenta) => (
              <li key={cuenta.id}>
                <button
                  type="button"
                  className="flex w-full items-baseline justify-between gap-4 py-3 text-left underline-offset-4 hover:underline"
                  onClick={() => {
                    setCorreo(cuenta.correo)
                    setContrasena(CLAVE_DEMO)
                    setErrores({})
                    setError(null)
                  }}
                >
                  <span className="text-lg font-medium">
                    {cuenta.nombre} {cuenta.apellido}
                  </span>
                  <span>{NOMBRE_ROL[cuenta.rol]}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
