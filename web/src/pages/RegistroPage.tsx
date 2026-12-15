import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'

import type { Stop } from '@/api/types'
import { useApi } from '@/components/api/ApiProvider'
import { PlaceField } from '@/components/places/PlaceField'
import { useSesion } from '@/components/session/SesionProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatPhone } from '@/lib/format'
import { destinoTrasEntrar, rutaSegura } from '@/session/roles'
import {
  MIN_CONTRASENA,
  erroresDeApi,
  VALORES_VACIOS,
  validarRegistro,
  type CampoRegistro,
  type ErroresRegistro,
  type TipoCuenta,
  type ValoresRegistro,
} from '@/session/registro'

const TIPOS: { valor: TipoCuenta; titulo: string; detalle: string }[] = [
  { valor: 'persona', titulo: 'Persona', detalle: 'Envías paquetes de vez en cuando.' },
  { valor: 'negocio', titulo: 'Negocio', detalle: 'Envías seguido desde un local y quieres tenerlo todo en un panel.' },
]

const FACTURACION: { valor: ValoresRegistro['modo_facturacion']; titulo: string; detalle: string }[] = [
  { valor: 'mensual', titulo: 'Una factura al mes', detalle: 'Confirmas los envíos y pagas todo junto a fin de mes.' },
  { valor: 'por_envio', titulo: 'Pagar cada envío', detalle: 'Pagas cuando confirmas cada envío.' },
]

export function RegistroPage() {
  usePageTitle('Crear cuenta')
  const api = useApi()
  const { usuario, entrar } = useSesion()
  const [params] = useSearchParams()
  const volver = rutaSegura(params.get('volver'))
  const base = useId()
  const [valores, setValores] = useState<ValoresRegistro>(VALORES_VACIOS)
  const [errores, setErrores] = useState<ErroresRegistro>({})
  const [error, setError] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState(false)
  const errorRef = useRef<HTMLParagraphElement>(null)
  // Si el API marcó campos, el foco va al primero y el aviso general solo se anuncia.
  const foco = useRef<'aviso' | 'campo'>('aviso')
  const esNegocio = valores.tipo === 'negocio'

  useEffect(() => {
    if (error && foco.current === 'aviso') errorRef.current?.focus()
  }, [error])

  if (usuario) return <Navigate to={destinoTrasEntrar(usuario.rol, volver)} replace />

  const idDe = (campo: CampoRegistro) => base + '-' + campo

  function cambiar<K extends keyof ValoresRegistro>(campo: K, valor: ValoresRegistro[K]) {
    setValores((actual) => ({ ...actual, [campo]: valor }))
    // Cuando arreglas el último campo que marcó el API, el aviso de «revisa los campos» ya no hace falta.
    if (foco.current === 'campo' && campo in errores && Object.keys(errores).length === 1) setError(null)
    setErrores((actual) => {
      if (!(campo in actual)) return actual
      const siguiente = { ...actual }
      delete siguiente[campo as CampoRegistro]
      return siguiente
    })
  }

  function propsDe(campo: CampoRegistro) {
    return {
      id: idDe(campo),
      'aria-invalid': errores[campo] ? (true as const) : undefined,
      'aria-describedby': errores[campo] ? idDe(campo) + '-error' : undefined,
    }
  }

  function mensaje(campo: CampoRegistro) {
    return errores[campo] ? (
      <p id={idDe(campo) + '-error'} className="mt-2 text-danger">
        {errores[campo]}
      </p>
    ) : null
  }

  async function enviar(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const resultado = validarRegistro(valores)
    if (!resultado.ok) {
      setErrores(resultado.errores)
      document.getElementById(idDe(resultado.primero))?.focus()
      return
    }
    setErrores({})
    setPendiente(true)
    try {
      entrar(await api.registrar(resultado.pedido))
    } catch (reason) {
      // 422 con detalles.campos y 409 (correo o celular repetido) se marcan en su campo.
      const delApi = erroresDeApi(reason, valores.tipo)
      foco.current = delApi.primero ? 'campo' : 'aviso'
      setErrores(delApi.errores)
      setError(delApi.general)
      if (delApi.primero) document.getElementById(idDe(delApi.primero))?.focus()
    } finally {
      setPendiente(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-5 py-16">
      <h1 className="display text-5xl md:text-6xl">Crea tu cuenta.</h1>
      <p className="mt-4 max-w-xl text-xl">Con ella pides envíos, ves cómo van y recibes ayuda si algo se complica.</p>

      <form className="mt-10 space-y-8" onSubmit={(event) => void enviar(event)} noValidate>
        <fieldset>
          <legend className="mb-3 text-lg font-medium">Cómo vas a usar Yvo</legend>
          <div className="divide-y divide-border rounded-2xl border border-border">
            {TIPOS.map((opcion) => (
              <label key={opcion.valor} className="flex cursor-pointer gap-4 px-4 py-4">
                <input
                  type="radio"
                  name="tipo"
                  className="mt-1.5 h-5 w-5 accent-[#c81e68]"
                  checked={valores.tipo === opcion.valor}
                  onChange={() => cambiar('tipo', opcion.valor)}
                />
                <span>
                  <span className="block text-xl font-medium">{opcion.titulo}</span>
                  <span className="block">{opcion.detalle}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="mt-3">¿Eres repartidor? Te registras desde la app del celular.</p>
        </fieldset>

        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <Label htmlFor={idDe('nombre')}>Nombre</Label>
            <Input {...propsDe('nombre')} autoComplete="given-name" value={valores.nombre} onChange={(event) => cambiar('nombre', event.target.value)} />
            {mensaje('nombre')}
          </div>
          <div>
            <Label htmlFor={idDe('apellido')}>Apellido</Label>
            <Input {...propsDe('apellido')} autoComplete="family-name" value={valores.apellido} onChange={(event) => cambiar('apellido', event.target.value)} />
            {mensaje('apellido')}
          </div>
        </div>
        <div>
          <Label htmlFor={idDe('correo')}>Correo</Label>
          <Input {...propsDe('correo')} type="email" inputMode="email" autoComplete="email" value={valores.correo} onChange={(event) => cambiar('correo', event.target.value)} />
          {mensaje('correo')}
        </div>
        <div>
          <Label htmlFor={idDe('telefono')}>Celular</Label>
          <Input
            {...propsDe('telefono')}
            inputMode="tel"
            autoComplete="tel-national"
            value={formatPhone(valores.telefono)}
            onChange={(event) => cambiar('telefono', event.target.value.replace(/\D/g, '').slice(0, 8))}
          />
          {mensaje('telefono')}
        </div>
        <div>
          <Label htmlFor={idDe('contrasena')}>Contraseña</Label>
          <Input
            {...propsDe('contrasena')}
            type="password"
            autoComplete="new-password"
            value={valores.contrasena}
            onChange={(event) => cambiar('contrasena', event.target.value)}
          />
          {errores.contrasena ? mensaje('contrasena') : <p className="mt-2">Al menos {MIN_CONTRASENA} caracteres.</p>}
        </div>

        {esNegocio ? (
          <>
            <section className="space-y-6 border-t border-border pt-8" aria-labelledby={base + '-negocio'}>
              <h2 id={base + '-negocio'} className="display text-3xl">
                Tu negocio
              </h2>
              <div>
                <Label htmlFor={idDe('nombre_comercial')}>Nombre del negocio</Label>
                <Input
                  {...propsDe('nombre_comercial')}
                  autoComplete="organization"
                  value={valores.nombre_comercial}
                  onChange={(event) => cambiar('nombre_comercial', event.target.value)}
                />
                {mensaje('nombre_comercial')}
              </div>
              <div>
                <Label htmlFor={idDe('ruc')}>RUC</Label>
                <Input {...propsDe('ruc')} className="font-mono" value={valores.ruc} onChange={(event) => cambiar('ruc', event.target.value)} />
                {mensaje('ruc')}
              </div>
              <fieldset>
                <legend className="mb-3 text-lg font-medium">Cómo pagas</legend>
                <div className="divide-y divide-border rounded-2xl border border-border">
                  {FACTURACION.map((opcion) => (
                    <label key={opcion.valor} className="flex cursor-pointer gap-4 px-4 py-4">
                      <input
                        type="radio"
                        name="facturacion"
                        className="mt-1.5 h-5 w-5 accent-[#c81e68]"
                        checked={valores.modo_facturacion === opcion.valor}
                        onChange={() => cambiar('modo_facturacion', opcion.valor)}
                      />
                      <span>
                        <span className="block text-xl font-medium">{opcion.titulo}</span>
                        <span className="block">{opcion.detalle}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div>
                <Label htmlFor={idDe('correo_facturacion')}>Correo para las facturas</Label>
                <Input
                  {...propsDe('correo_facturacion')}
                  type="email"
                  inputMode="email"
                  value={valores.correo_facturacion}
                  onChange={(event) => cambiar('correo_facturacion', event.target.value)}
                />
                {errores.correo_facturacion ? mensaje('correo_facturacion') : <p className="mt-2">Si lo dejas vacío, usamos tu correo.</p>}
              </div>
            </section>

            <section className="space-y-6 border-t border-border pt-8" aria-labelledby={base + '-sucursal'}>
              <h2 id={base + '-sucursal'} className="display text-3xl">
                Tu primera sucursal
              </h2>
              <div>
                <Label htmlFor={idDe('sucursal_nombre')}>Nombre de la sucursal</Label>
                <Input {...propsDe('sucursal_nombre')} value={valores.sucursal_nombre} onChange={(event) => cambiar('sucursal_nombre', event.target.value)} />
                {mensaje('sucursal_nombre')}
              </div>
              <PlaceField
                label="Dónde queda"
                selected={valores.ubicacion}
                onSelect={(stop: Stop | null) => cambiar('ubicacion', stop)}
                error={errores.ubicacion}
              />
              <div>
                <Label htmlFor={base + '-referencia'}>Referencia (opcional)</Label>
                <Input id={base + '-referencia'} value={valores.referencia} onChange={(event) => cambiar('referencia', event.target.value)} />
                <p className="mt-2">Algo que ayude al repartidor a encontrarte, como "local 2".</p>
              </div>
            </section>
          </>
        ) : null}

        {error ? (
          <p ref={errorRef} tabIndex={-1} role="alert" className="text-danger outline-none">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={pendiente}>
          {pendiente ? 'Creando tu cuenta…' : 'Crear cuenta'}
        </Button>
      </form>

      <p className="mt-8">
        ¿Ya tienes cuenta?{' '}
        <Link
          to={'/entrar' + (volver ? '?volver=' + encodeURIComponent(volver) : '')}
          className="font-medium text-primary underline underline-offset-4"
        >
          Entra aquí
        </Link>
        .
      </p>
    </div>
  )
}

