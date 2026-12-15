import { apiBaseUrl, websocketOrigin } from '@/api/env'
import { ApiError } from '@/api/errors'
import { apiPaths } from '@/api/http/paths'
import type { Place, YvoApi } from '@/api/types'
import type { PerfilRepartidor } from '@/contrato/admin'
import type {
  Direccion,
  Envio,
  EventoTimeline,
  MarcoWs,
  Negocio,
  RastreoPublico,
  RepartidorMesa,
  ResumenMensual,
  Sesion,
  Ticket,
  Usuario,
} from '@/contrato/tipos'
import { lugarDeDireccion, searchPlaceList, stopEnPunto } from '@/domain/places'
import { uuidV4 } from '@/lib/uuid'
import { guardarSesion, MENSAJE_SESION, sesionVencida, tokenAcceso, tokenActualizacion, usuarioActual } from '@/session/sesion'
import { sucursalParaCotizar } from '@/session/sucursal'

export const MENSAJE_SIN_RED = 'No pudimos hablar con Yvo. Revisa tu conexión e inténtalo otra vez.'
export const MENSAJE_ENTRAR = 'Entra para seguir.'

/** Las listas del API llegan de a 100 como máximo. Se pide todo hasta este tope de páginas. */
const POR_PAGINA = 100
// Tope de seguridad: 10 páginas de 100 son 1000 elementos. Si una lista fuera más larga, se corta aquí sin avisar.
const MAX_PAGINAS = 10

type Cuerpo = {
  datos?: unknown
  message?: string
  error?: {
    codigo?: string
    mensaje?: string
    detalles?: { campos?: { campo?: string; mensaje?: string }[] } & Record<string, unknown>
  }
}

function baseUrl() {
  try {
    return apiBaseUrl()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falta VITE_API_URL.'
    throw new ApiError(message)
  }
}

/** Frase para cuando el servidor no mandó el sobre de error del contrato. */
function mensajePorEstado(estado: number) {
  if (estado === 429) return 'Vas muy rápido. Espera un momento y vuelve a probar.'
  if (estado >= 500) return 'Algo falló de nuestro lado. Inténtalo otra vez en un momento.'
  if (estado === 404) return 'No lo encontramos.'
  if (estado === 403) return 'No puedes hacer eso con tu cuenta.'
  return 'No pudimos completar eso. Inténtalo otra vez.'
}

async function errorDe(response: Response) {
  let cuerpo: Cuerpo = {}
  try {
    cuerpo = (await response.json()) as Cuerpo
  } catch {
    /* el cuerpo no vino en JSON */
  }
  const info = cuerpo.error
  const primerCampo = info?.detalles?.campos?.[0]?.mensaje
  const mensaje =
    (info?.codigo === 'VALIDACION' ? primerCampo : undefined) || info?.mensaje || cuerpo.message || mensajePorEstado(response.status)
  return new ApiError(mensaje, { codigo: info?.codigo, estado: response.status, detalles: info?.detalles ?? null })
}

type Opciones = RequestInit & { idempotente?: boolean }

/** Estas rutas no llevan sesión: un 401 ahí es una clave mala o un token de actualización vencido, no una sesión que renovar. */
const SIN_RENOVAR = [apiPaths.login, apiPaths.registro, apiPaths.refresh]

let renovando: Promise<'ok' | 'rechazada' | 'sin_red'> | null = null

/**
 * Cambia el token de actualización por una sesión nueva (POST /auth/refresh). El opaco rota y solo sirve una vez:
 * si varios pedidos reciben 401 a la vez, comparten este mismo intento.
 */
function renovarSesion() {
  const refresco = tokenActualizacion()
  if (!refresco) return Promise.resolve('rechazada' as const)
  if (!renovando) {
    renovando = (async () => {
      try {
        const response = await fetch(baseUrl() + apiPaths.refresh, {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({ token_actualizacion: refresco }),
        })
        if (!response.ok) return 'rechazada' as const
        const cuerpo = (await response.json()) as { datos?: Sesion }
        if (!cuerpo.datos?.token_acceso) return 'rechazada' as const
        guardarSesion(cuerpo.datos)
        return 'ok' as const
      } catch {
        return 'sin_red' as const
      }
    })().finally(() => {
      renovando = null
    })
  }
  return renovando
}

async function request<T>(path: string, opciones: Opciones = {}, reintento = false): Promise<T> {
  const { idempotente, ...init } = opciones
  const token = tokenAcceso()
  // La llave se arma antes del try: un error propio no debe verse como falta de red.
  const llave = idempotente ? uuidV4() : null
  let response: Response
  try {
    response = await fetch(baseUrl() + path, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(llave ? { 'Idempotency-Key': llave } : {}),
        ...init.headers,
      },
    })
  } catch (reason) {
    if (reason instanceof ApiError) throw reason
    throw new ApiError(MENSAJE_SIN_RED, { codigo: 'SIN_CONEXION' })
  }
  if (response.status === 401 && !SIN_RENOVAR.some((ruta) => path.endsWith(ruta))) {
    if (!token) throw new ApiError(MENSAJE_ENTRAR, { codigo: 'NO_AUTENTICADO', estado: 401 })
    // Con token, venció: se intenta renovarlo una vez. Si no hay cómo, se limpia y se vuelve a la entrada.
    if (!reintento) {
      const resultado = await renovarSesion()
      if (resultado === 'ok') return request<T>(path, opciones, true)
      if (resultado === 'sin_red') throw new ApiError(MENSAJE_SIN_RED, { codigo: 'SIN_CONEXION' })
    }
    sesionVencida()
    throw new ApiError(MENSAJE_SESION, { codigo: 'TOKEN_VENCIDO', estado: 401 })
  }
  if (!response.ok) throw await errorDe(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** La sucursal sale de la sesión (specs/api.md): la sucursal respeta la que pida el pedido si es suya, el negocio puede elegir, la persona no manda nada. */
function conSucursal<T extends { sucursal_id?: string }>(pedido: T) {
  const { sucursal_id: pedida, ...resto } = pedido
  const sucursal = sucursalParaCotizar(usuarioActual(), pedida)
  return sucursal ? { ...resto, sucursal_id: sucursal } : resto
}

function datos<T>(path: string, init?: Opciones) {
  return request<{ datos: T }>(path, init).then((body) => body.datos)
}

/** Lee todas las páginas de una lista del contrato. */
async function lista<T>(path: string): Promise<T[]> {
  const todos: T[] = []
  const union = path.includes('?') ? '&' : '?'
  for (let pagina = 1; pagina <= MAX_PAGINAS; pagina += 1) {
    const cuerpo = await request<{ datos: T[]; meta?: { paginas?: number } }>(
      path + union + 'pagina=' + pagina + '&por_pagina=' + POR_PAGINA,
    )
    todos.push(...cuerpo.datos)
    if (!cuerpo.meta?.paginas || pagina >= cuerpo.meta.paginas) break
  }
  return todos
}

function consulta(filtro: Record<string, string | undefined>) {
  const params = new URLSearchParams()
  for (const [clave, valor] of Object.entries(filtro)) if (valor) params.set(clave, valor)
  const texto = params.toString()
  return texto ? '?' + texto : ''
}

const MIN_GEOCODIFICAR = 6
const geocodificadas = new Map<string, Place[]>()

export function createHttpApi(): YvoApi {
  return {
    async searchPlaces(query) {
      const conocidos = searchPlaceList(query)
      const texto = query.trim()
      if (conocidos.length > 0 || texto.length < MIN_GEOCODIFICAR) return conocidos
      const guardado = geocodificadas.get(texto.toLowerCase())
      if (guardado) return guardado
      try {
        const direccion = await datos<Direccion>(apiPaths.geocodificar, { method: 'POST', body: JSON.stringify({ consulta: texto }) })
        const encontrado = [lugarDeDireccion(direccion)]
        geocodificadas.set(texto.toLowerCase(), encontrado)
        return encontrado
      } catch {
        // Sin llave de mapas el servidor solo conoce las direcciones de la demo: queda el mapa para marcar el punto.
        return []
      }
    },
    resolvePoint(point) {
      try {
        return Promise.resolve(stopEnPunto(point))
      } catch (reason) {
        return Promise.reject(reason)
      }
    },
    cotizar(pedido) {
      return datos(apiPaths.cotizaciones, { method: 'POST', body: JSON.stringify(conSucursal(pedido)), idempotente: true })
    },
    crearEnvio(pedido) {
      return datos(apiPaths.envios, { method: 'POST', body: JSON.stringify(pedido), idempotente: true })
    },
    confirmarEnvio(envioId) {
      return datos(apiPaths.confirmarEnvio(envioId), { method: 'POST', body: '{}' })
    },
    obtenerEnvio(envioId) {
      return datos(apiPaths.envio(envioId))
    },
    lineaDeTiempo(envioId) {
      return datos<EventoTimeline[]>(apiPaths.lineaDeTiempo(envioId))
    },
    rastrear(token) {
      return datos(apiPaths.rastreo(token))
    },
    listarMesa(filtro) {
      return lista<Envio>(apiPaths.adminEnvios + consulta({ estado: filtro?.estado, desde: filtro?.desde, hasta: filtro?.hasta }))
    },
    listarRepartidores(lat, lng) {
      return datos<RepartidorMesa[]>(apiPaths.repartidores(lat, lng))
    },
    obtenerNegocio() {
      return datos<Negocio>(apiPaths.negocioMio)
    },
    resumenMes(mes) {
      return datos<ResumenMensual>(apiPaths.resumenNegocio(mes))
    },
    listarUsuarios(filtro) {
      return lista<Usuario>(apiPaths.adminUsuarios + consulta({ rol: filtro?.rol, estado: filtro?.estado }))
    },
    crearUsuario(pedido) {
      return datos<Usuario>(apiPaths.adminUsuarios, { method: 'POST', body: JSON.stringify(pedido), idempotente: true })
    },
    actualizarRepartidor(usuarioId, cambio) {
      return datos<PerfilRepartidor>(apiPaths.adminRepartidor(usuarioId), { method: 'PATCH', body: JSON.stringify(cambio) })
    },
    listarEnvios(filtro) {
      return lista<Envio>(apiPaths.envios + consulta({ estado: filtro?.estado, desde: filtro?.desde, hasta: filtro?.hasta, q: filtro?.q }))
    },
    pedirAyuda(envioId, ayuda) {
      return datos<Ticket>(apiPaths.ayuda(envioId), { method: 'POST', body: JSON.stringify(ayuda), idempotente: true })
    },
    listarTickets(filtro) {
      return lista<Ticket>(apiPaths.tickets + consulta({ estado: filtro?.estado }))
    },
    obtenerTicket(ticketId) {
      return datos<Ticket>(apiPaths.ticket(ticketId))
    },
    async escribirEnTicket(ticketId, cuerpo) {
      await request<unknown>(apiPaths.ticketMensajes(ticketId), { method: 'POST', body: JSON.stringify({ cuerpo }) })
      return datos<Ticket>(apiPaths.ticket(ticketId))
    },
    async cambiarTicket(ticketId, cambio) {
      const respuesta = await datos<Ticket>(apiPaths.ticket(ticketId), { method: 'PATCH', body: JSON.stringify(cambio) })
      return respuesta && Array.isArray(respuesta.mensajes) ? respuesta : datos<Ticket>(apiPaths.ticket(ticketId))
    },
    iniciarSesion(correo, contrasena) {
      return datos<Sesion>(apiPaths.login, { method: 'POST', body: JSON.stringify({ correo, contrasena }) })
    },
    registrar(pedido) {
      return datos<Sesion>(apiPaths.registro, { method: 'POST', body: JSON.stringify(pedido) })
    },
    obtenerYo() {
      return datos<Usuario>(apiPaths.yo)
    },
    async salir() {
      const refresco = tokenActualizacion()
      if (!refresco) return
      try {
        await fetch(baseUrl() + apiPaths.logout, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            ...(tokenAcceso() ? { Authorization: 'Bearer ' + tokenAcceso() } : {}),
          },
          body: JSON.stringify({ token_actualizacion: refresco }),
        })
      } catch {
        /* sin red, el cierre local sigue igual */
      }
    },
    asignarEnvio(envioId, repartidorId) {
      return datos(apiPaths.asignarEnvio(envioId), {
        method: 'POST',
        body: JSON.stringify({ modo: 'manual', repartidor_id: repartidorId }),
      })
    },
    suscribirRastreo(token, oyente) {
      return abrirRastreo(token, oyente)
    },
  }
}

const IDLE_DEL_SERVIDOR = 4001

/**
 * Socket público del seguimiento. El servidor lo deja suscrito a rastreo.{token}.
 * Se reconecta solo con espera creciente y, al volver, pide el estado actual por REST
 * porque lo que pasó mientras estuvo cortado no se reenvía.
 */
function abrirRastreo(token: string, oyente: (marco: MarcoWs) => void) {
  let socketBase: string
  try {
    socketBase = websocketOrigin()
  } catch {
    oyente({
      tipo: 'suscripcion.rechazada',
      ocurrido_en: new Date().toISOString(),
      datos: { mensaje: 'Falta VITE_API_URL para el seguimiento en vivo.' },
    })
    return () => {}
  }
  let cerrado = false
  let reabriendo = false
  let intento = 0
  let espera: ReturnType<typeof setTimeout> | undefined
  let ping: ReturnType<typeof setInterval> | undefined
  let socket: WebSocket | undefined

  const ahora = () => new Date().toISOString()

  const resincronizar = () => {
    datos<RastreoPublico>(apiPaths.rastreo(token))
      .then((rastreo) => {
        if (!cerrado) oyente({ tipo: 'envio.estado', canal: 'rastreo.' + token, ocurrido_en: ahora(), datos: rastreo })
      })
      .catch(() => {
        /* se queda lo último que se vio */
      })
  }

  const abrir = () => {
    if (cerrado) return
    const reconexion = intento > 0
    socket = new WebSocket(socketBase + apiPaths.ws(token))
    socket.onopen = () => {
      intento = 0
      oyente({ tipo: 'seguimiento.listo', ocurrido_en: ahora(), datos: {} })
      if (reconexion) resincronizar()
    }
    let rechazado = false
    socket.onmessage = (event) => {
      let marco: MarcoWs
      try {
        marco = JSON.parse(String(event.data)) as MarcoWs
      } catch {
        // Un marco que no se lee no es un rechazo del seguimiento: el socket sigue abierto y se ignora.
        return
      }
      if (marco.tipo === 'suscripcion.rechazada') rechazado = true
      oyente(marco)
    }
    socket.onclose = (event) => {
      if (ping) clearInterval(ping)
      const codigo = event?.code ?? 0
      // Un cierre 4xxx es una decisión del servidor. El 4001 es solo que no oyó el ping a tiempo: se vuelve a abrir.
      if (rechazado || (codigo >= 4000 && codigo < 5000 && codigo !== IDLE_DEL_SERVIDOR)) {
        cerrado = true
        return
      }
      if (cerrado || reabriendo) return
      reabriendo = true
      intento += 1
      oyente({
        tipo: 'seguimiento.reconectando',
        ocurrido_en: ahora(),
        datos: { mensaje: 'Se cortó el seguimiento. Reconectando…' },
      })
      espera = setTimeout(() => {
        reabriendo = false
        abrir()
      }, Math.min(15_000, 1000 * intento))
    }
    ping = setInterval(() => {
      if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ accion: 'ping' }))
    }, 30_000)
  }
  abrir()
  return () => {
    cerrado = true
    if (espera) clearTimeout(espera)
    if (ping) clearInterval(ping)
    socket?.close()
  }
}

