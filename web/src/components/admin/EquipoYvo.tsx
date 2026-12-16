import { useEffect, useId, useRef, useState, type FormEvent } from 'react'

import { ConfirmarAccion } from '@/components/admin/ConfirmarAccion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { CrearUsuarioInterno, RolInterno } from '@/contrato/admin'
import type { Usuario } from '@/contrato/tipos'
import {
  ALTA_VACIA,
  erroresDeApiAlta,
  fraseDeCuenta,
  nombreCompleto,
  validarAlta,
  type CampoAlta,
  type ErroresAlta,
  type ValoresAlta,
} from '@/admin/equipo'
import { formatPhone } from '@/lib/format'
import { NOMBRE_ROL } from '@/session/roles'

const ROLES_INTERNOS: { valor: RolInterno; titulo: string; detalle: string }[] = [
  { valor: 'soporte', titulo: 'Soporte', detalle: 'Atiende casos y asigna repartidores en la mesa.' },
  { valor: 'admin', titulo: 'Admin', detalle: 'Ve y corrige toda la operación, y aprueba repartidores.' },
]

type Props = {
  /** null mientras carga. */
  equipo: Usuario[] | null
  yoId: string | null
  /** Crea la cuenta. Si falla, lanza el error del API para marcarlo en su campo. */
  alCrear: (pedido: CrearUsuarioInterno) => Promise<void>
}

export function EquipoYvo({ equipo, yoId, alCrear }: Props) {
  const base = useId()
  const [valores, setValores] = useState<ValoresAlta>(ALTA_VACIA)
  const [errores, setErrores] = useState<ErroresAlta>({})
  const [aviso, setAviso] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState(false)
  const [confirmando, setConfirmando] = useState<CrearUsuarioInterno | null>(null)
  const avisoRef = useRef<HTMLParagraphElement>(null)
  // Si el API marcó campos, el foco va al campo; si no, al aviso.
  const foco = useRef<'aviso' | 'campo'>('aviso')

  useEffect(() => {
    if (aviso && foco.current === 'aviso') avisoRef.current?.focus()
  }, [aviso])

  const idDe = (campo: CampoAlta) => base + '-' + campo

  function cambiar<K extends keyof ValoresAlta>(campo: K, valor: ValoresAlta[K]) {
    setValores((actual) => ({ ...actual, [campo]: valor }))
    if (campo in errores) {
      const siguiente = { ...errores }
      delete siguiente[campo as CampoAlta]
      setErrores(siguiente)
      if (foco.current === 'campo' && Object.keys(siguiente).length === 0) setAviso(null)
    }
  }

  function propsDe(campo: CampoAlta) {
    return {
      id: idDe(campo),
      'aria-invalid': errores[campo] ? (true as const) : undefined,
      'aria-describedby': errores[campo] ? idDe(campo) + '-error' : undefined,
    }
  }

  function mensaje(campo: CampoAlta) {
    return errores[campo] ? (
      <p id={idDe(campo) + '-error'} className="mt-2 text-danger">
        {errores[campo]}
      </p>
    ) : null
  }

  async function crear(pedido: CrearUsuarioInterno) {
    setPendiente(true)
    setAviso(null)
    try {
      await alCrear(pedido)
      setValores({ ...ALTA_VACIA, rol: pedido.rol })
      setErrores({})
    } catch (reason) {
      const delApi = erroresDeApiAlta(reason)
      foco.current = delApi.primero ? 'campo' : 'aviso'
      setErrores(delApi.errores)
      setAviso(delApi.general)
      if (delApi.primero) document.getElementById(idDe(delApi.primero))?.focus()
    } finally {
      setPendiente(false)
      setConfirmando(null)
    }
  }

  function enviar(event: FormEvent) {
    event.preventDefault()
    setAviso(null)
    const resultado = validarAlta(valores)
    if (!resultado.ok) {
      setErrores(resultado.errores)
      document.getElementById(idDe(resultado.primero))?.focus()
      return
    }
    setErrores({})
    // Un admin nuevo ve y corrige todo: se confirma antes de crearlo.
    if (resultado.pedido.rol === 'admin') setConfirmando(resultado.pedido)
    else void crear(resultado.pedido)
  }

  return (
    <section className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16" aria-labelledby="equipo">
      <div aria-busy={equipo === null}>
        <h2 id="equipo" className="font-sans text-xl font-semibold tracking-normal md:text-2xl">
          El equipo de Yvo
        </h2>
        {equipo === null ? (
          <div className="mt-6 space-y-5" aria-hidden="true">
            {[0, 1].map((n) => (
              <div key={n} className="h-14 rounded-md bg-[#F3F4F6] dark:bg-border" />
            ))}
          </div>
        ) : null}
        {equipo && equipo.length === 0 ? <p className="mt-5 text-xl">Todavía no hay nadie en soporte ni admin.</p> : null}
        {equipo && equipo.length > 0 ? (
          <ul className="mt-4">
            {equipo.map((usuario) => (
              <li key={usuario.id} className="border-b border-[#E5E7EB] dark:border-border py-3">
                <p className="text-lg font-semibold">
                  {nombreCompleto(usuario)}
                  {usuario.id === yoId ? <span className="font-sans text-lg font-normal tracking-normal text-muted-foreground"> · eres tú</span> : null}
                </p>
                <p className="mt-1 text-lg">
                  {NOMBRE_ROL[usuario.rol]} · <span className="break-all">{usuario.correo}</span>
                </p>
                <p className="text-muted-foreground">
                  <span className="amount">{formatPhone(usuario.telefono.replace(/^\+507/, ''))}</span> · {fraseDeCuenta(usuario)}
                </p>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div>
        <h2 id={base + '-alta'} className="font-sans text-xl font-semibold tracking-normal md:text-2xl">
          Agregar a alguien
        </h2>
        <p className="mt-2 text-lg text-muted-foreground">Soporte y admin no se registran solos: los creas tú, con una contraseña que luego pueden cambiar.</p>
        <form className="mt-6 space-y-6" onSubmit={enviar} noValidate aria-labelledby={base + '-alta'}>
          <fieldset>
            <legend className="mb-3 text-lg font-medium">Qué va a hacer</legend>
            <div className="divide-y divide-[#E5E7EB] dark:divide-border rounded-lg border border-[#E5E7EB] dark:border-border">
              {ROLES_INTERNOS.map((opcion, indice) => (
                <label key={opcion.valor} className="flex cursor-pointer gap-4 px-4 py-4">
                  <input
                    type="radio"
                    name={base + '-rol'}
                    id={indice === 0 ? idDe('rol') : undefined}
                    className="mt-1.5 h-5 w-5 accent-[#c81e68]"
                    checked={valores.rol === opcion.valor}
                    onChange={() => cambiar('rol', opcion.valor)}
                  />
                  <span>
                    <span className="block text-xl font-medium">{opcion.titulo}</span>
                    <span className="block">{opcion.detalle}</span>
                  </span>
                </label>
              ))}
            </div>
            {mensaje('rol')}
          </fieldset>
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <Label htmlFor={idDe('nombre')}>Nombre</Label>
              <Input {...propsDe('nombre')} autoComplete="off" value={valores.nombre} onChange={(event) => cambiar('nombre', event.target.value)} />
              {mensaje('nombre')}
            </div>
            <div>
              <Label htmlFor={idDe('apellido')}>Apellido</Label>
              <Input {...propsDe('apellido')} autoComplete="off" value={valores.apellido} onChange={(event) => cambiar('apellido', event.target.value)} />
              {mensaje('apellido')}
            </div>
          </div>
          <div>
            <Label htmlFor={idDe('correo')}>Correo</Label>
            <Input {...propsDe('correo')} type="email" inputMode="email" autoComplete="off" value={valores.correo} onChange={(event) => cambiar('correo', event.target.value)} />
            {mensaje('correo')}
          </div>
          <div>
            <Label htmlFor={idDe('telefono')}>Celular</Label>
            <Input
              {...propsDe('telefono')}
              inputMode="tel"
              autoComplete="off"
              value={formatPhone(valores.telefono)}
              onChange={(event) => cambiar('telefono', event.target.value.replace(/\D/g, '').slice(0, 8))}
            />
            {mensaje('telefono')}
          </div>
          <div>
            <Label htmlFor={idDe('contrasena')}>Contraseña inicial</Label>
            <Input {...propsDe('contrasena')} type="password" autoComplete="new-password" value={valores.contrasena} onChange={(event) => cambiar('contrasena', event.target.value)} />
            {errores.contrasena ? mensaje('contrasena') : <p className="mt-2">Al menos 8 caracteres.</p>}
          </div>

          {aviso ? (
            <p ref={avisoRef} tabIndex={-1} role="alert" className="text-danger outline-none">
              {aviso}
            </p>
          ) : null}
          <Button type="submit" size="lg" disabled={pendiente}>
            {pendiente && !confirmando ? 'Creando la cuenta…' : 'Crear cuenta'}
          </Button>
        </form>
      </div>

      <ConfirmarAccion
        abierto={confirmando !== null}
        titulo="¿Crear otro admin?"
        verbo="Crear admin"
        peligro
        pendiente={pendiente}
        alCancelar={() => setConfirmando(null)}
        alConfirmar={() => {
          if (confirmando) void crear(confirmando)
        }}
      >
        <p>
          {confirmando ? nombreCompleto(confirmando) : 'Esta persona'} va a poder ver y corregir toda la operación, aprobar repartidores y crear más cuentas. Hazlo solo si de verdad lo necesita.
        </p>
      </ConfirmarAccion>
    </section>
  )
}
