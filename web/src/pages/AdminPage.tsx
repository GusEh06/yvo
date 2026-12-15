import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { textoDeError } from '@/api/errors'
import { useApi } from '@/components/api/ApiProvider'
import { Cuentas } from '@/components/admin/Cuentas'
import { EquipoYvo } from '@/components/admin/EquipoYvo'
import { PorAprobar } from '@/components/admin/PorAprobar'
import { EstadoVacio } from '@/components/brand/EstadoVacio'
import { useSesion } from '@/components/session/SesionProvider'
import { Button } from '@/components/ui/button'
import type { CrearUsuarioInterno, FiltroUsuarios } from '@/contrato/admin'
import type { Usuario } from '@/contrato/tipos'
import {
  AVISO_ACTIVADO,
  AVISO_CREADO,
  fraseDeLaPagina,
  nombreCompleto,
  separarCuentas,
} from '@/admin/equipo'
import { usePageTitle } from '@/hooks/usePageTitle'

export function AdminPage() {
  usePageTitle('Equipo')
  const api = useApi()
  const { usuario: yo } = useSesion()
  const [intento, setIntento] = useState(0)
  const [usuarios, setUsuarios] = useState<Usuario[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<FiltroUsuarios>({ rol: '', estado: '' })
  const [enCurso, setEnCurso] = useState<ReadonlySet<string>>(new Set())
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    api
      .listarUsuarios()
      .then((lista) => {
        if (!live) return
        setUsuarios(lista)
        setError(null)
      })
      .catch((reason: unknown) => {
        if (live) setError(textoDeError(reason, 'No pudimos abrir el equipo.'))
      })
    return () => {
      live = false
    }
  }, [api, intento])

  const reintentar = () => {
    setError(null)
    setUsuarios(null)
    setIntento((n) => n + 1)
  }

  function marcar(id: string, activo: boolean) {
    setEnCurso((actual) => {
      const siguiente = new Set(actual)
      if (activo) siguiente.add(id)
      else siguiente.delete(id)
      return siguiente
    })
  }

  /** Aprobar a un repartidor pendiente: un PATCH y la lista se acomoda sin volver a pedirla. */
  async function activar(objetivo: Usuario) {
    marcar(objetivo.id, true)
    setErrores((actual) => {
      const siguiente = { ...actual }
      delete siguiente[objetivo.id]
      return siguiente
    })
    setAviso(null)
    try {
      await api.actualizarRepartidor(objetivo.id, { estado: 'activo', estado_operativo: 'disponible' })
      setUsuarios((lista) => lista?.map((item) => (item.id === objetivo.id ? { ...item, estado: 'activo' } : item)) ?? lista)
      setAviso(AVISO_ACTIVADO(objetivo.nombre))
    } catch (reason) {
      setErrores((actual) => ({ ...actual, [objetivo.id]: textoDeError(reason, 'No pudimos activar a ' + nombreCompleto(objetivo) + '. Inténtalo otra vez.') }))
    } finally {
      marcar(objetivo.id, false)
    }
  }

  async function crear(pedido: CrearUsuarioInterno) {
    const creado = await api.crearUsuario(pedido)
    setUsuarios((lista) => (lista ? [...lista, creado] : [creado]))
    setAviso(AVISO_CREADO(creado.nombre, pedido.rol))
  }

  if (error && !usuarios) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-12 md:py-16">
        <EstadoVacio nivel="h1" avatar="idle" titulo="No pudimos abrir el equipo." texto={error} anunciar>
          <Button onClick={reintentar}>Intentar otra vez</Button>
        </EstadoVacio>
      </div>
    )
  }

  const partes = usuarios ? separarCuentas(usuarios) : null

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 md:py-16">
      <header aria-busy={usuarios === null}>
        {partes ? (
          <h1 className="display text-5xl md:text-6xl">{fraseDeLaPagina(partes.porAprobar.length)}</h1>
        ) : (
          <>
            <h1 className="sr-only">Equipo</h1>
            <div className="h-14 w-4/5 max-w-xl animate-pulse rounded-2xl bg-border motion-reduce:animate-none" aria-hidden="true" />
          </>
        )}
        <p className="mt-4 max-w-2xl text-xl">
          Aquí apruebas a los repartidores y creas las cuentas de soporte y admin. Los envíos y los tickets siguen en{' '}
          <Link className="text-primary underline underline-offset-4" to="/soporte">
            la mesa
          </Link>
          .
        </p>
        <p role="status" className="mt-4 min-h-7 text-xl text-[color:var(--success-text)]">
          {aviso ?? ''}
        </p>
      </header>

      <div className="mt-6">
        <PorAprobar usuarios={partes?.porAprobar ?? null} enCurso={enCurso} errores={errores} alActivar={(item) => void activar(item)} />
      </div>

      <EquipoYvo equipo={partes?.equipo ?? null} yoId={yo?.id ?? null} alCrear={crear} />

      <Cuentas usuarios={usuarios} filtro={filtro} alCambiarFiltro={setFiltro} />
    </div>
  )
}

