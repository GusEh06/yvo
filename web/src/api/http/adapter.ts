import type { Ticket as TicketContrato } from '@/contrato/tipos'
import { ApiError } from '@/api/errors'
import { apiBaseUrl, websocketOrigin } from '@/api/env'
import { apiPaths } from '@/api/http/paths'
import type { ShipmentFilter, TrackingEvent, YvoApi } from '@/api/types'
import type { Envio, MarcoWs, Negocio, RepartidorMesa, ResumenMensual, Sesion } from '@/contrato/tipos'
import { sesionVencida, tokenAcceso } from '@/session/sesion'

function baseUrl() {
  try {
    return apiBaseUrl()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falta VITE_API_URL.'
    throw new ApiError(message)
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${baseUrl()}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(tokenAcceso() ? { Authorization: `Bearer ${tokenAcceso()}` } : {}),
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })
  if (response.status === 401 && !path.includes('/auth/login')) {
    sesionVencida()
  }
  if (!response.ok) {
    let message = `El servidor respondió ${response.status}.`
    try {
      const body = (await response.json()) as { message?: string; error?: { mensaje?: string } }
      if (body.error?.mensaje) message = body.error.mensaje
      else if (body.message) message = body.message
    } catch {
      /* el cuerpo no vino en JSON */
    }
    throw new ApiError(message)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

function datos<T>(path: string, init?: RequestInit) {
  return request<{ datos: T }>(path, init).then((body) => body.datos)
}

function poll<T>(read: () => Promise<T>, listener: (value: T) => void) {
  let stopped = false
  const run = () => {
    read()
      .then((value) => {
        if (!stopped) listener(value)
      })
      .catch(() => {
        /* se conserva el último valor visible */
      })
  }
  run()
  const id = window.setInterval(run, 4000)
  return () => {
    stopped = true
    window.clearInterval(id)
  }
}

export function createHttpApi(): YvoApi {
  return {
    getRates() {
      return request(apiPaths.rates)
    },
    searchPlaces(query) {
      return request(apiPaths.places(query))
    },
    resolvePoint(point) {
      return request(apiPaths.resolve, { method: 'POST', body: JSON.stringify(point) })
    },
    createQuote(input) {
      return request(apiPaths.quotes, { method: 'POST', body: JSON.stringify(input) })
    },
    createShipment(input) {
      return request(apiPaths.shipments, { method: 'POST', body: JSON.stringify(input) })
    },
    listShipments(filter?: ShipmentFilter) {
      const query = filter?.customerId ? `?customerId=${encodeURIComponent(filter.customerId)}` : ''
      return request(`${apiPaths.shipments}${query}`)
    },
    watchShipments(filter, listener) {
      return poll(() => this.listShipments(filter), listener)
    },
    getShipmentByCode(code) {
      return request(apiPaths.tracking(code))
    },
    listCouriers() {
      return request(apiPaths.couriers)
    },
    watchCouriers(listener) {
      return poll(() => this.listCouriers(), listener)
    },
    assignCourier(shipmentId, courierId) {
      return request(apiPaths.assign(shipmentId), {
        method: 'POST',
        body: JSON.stringify({ courierId }),
      })
    },
    getBusinessSummary() {
      return request(apiPaths.business)
    },
    listTickets() {
      return request(apiPaths.tickets)
    },
    watchTickets(listener) {
      return poll(() => this.listTickets(), listener)
    },
    createTicket(input) {
      return request(apiPaths.tickets, { method: 'POST', body: JSON.stringify(input) })
    },
    subscribeTracking(code, listener) {
      let socketBase: string
      try {
        socketBase = websocketOrigin()
      } catch {
        listener({ type: 'error', message: 'Falta VITE_API_URL para el seguimiento en vivo.' })
        return () => {}
      }
      let socket: WebSocket
      try {
        socket = new WebSocket(`${socketBase}${apiPaths.socket(code)}`)
      } catch {
        listener({ type: 'error', message: 'No se pudo abrir el seguimiento.' })
        return () => {}
      }
      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as TrackingEvent
          if (data && typeof data === 'object' && 'type' in data) listener(data)
        } catch {
          listener({ type: 'error', message: 'Llegó un mensaje que no pudimos leer.' })
        }
      }
      socket.onerror = () => {
        listener({ type: 'error', message: 'Se cortó el seguimiento en vivo.' })
      }
      return () => socket.close()
    },
    cotizar(pedido) {
      return datos(apiPaths.cotizaciones, { method: 'POST', body: JSON.stringify(pedido) })
    },
    crearEnvio(pedido) {
      return datos(apiPaths.enviosContrato, { method: 'POST', body: JSON.stringify(pedido) })
    },
    confirmarEnvio(envioId) {
      return datos(apiPaths.confirmarEnvio(envioId), { method: 'POST', body: '{}' })
    },
    obtenerEnvio(envioId) {
      return datos(apiPaths.envioContrato(envioId))
    },
    rastrear(token) {
      return datos(apiPaths.rastreo(token))
    },
    listarMesa(filtro) {
      const params = new URLSearchParams()
      if (filtro?.estado) params.set('estado', filtro.estado)
      if (filtro?.desde) params.set('desde', filtro.desde)
      if (filtro?.hasta) params.set('hasta', filtro.hasta)
      const query = params.toString()
      return datos(`${apiPaths.adminEnvios}${query ? `?${query}` : ''}`)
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
    listarEnvios(filtro) {
      const params = new URLSearchParams()
      if (filtro?.estado) params.set('estado', filtro.estado)
      if (filtro?.desde) params.set('desde', filtro.desde)
      if (filtro?.hasta) params.set('hasta', filtro.hasta)
      if (filtro?.q) params.set('q', filtro.q)
      const query = params.toString()
      return datos<Envio[]>(`${apiPaths.enviosContrato}${query ? `?${query}` : ''}`)
    },
    pedirAyuda(envioId, ayuda) {
      return datos<TicketContrato>(apiPaths.ayuda(envioId), { method: 'POST', body: JSON.stringify(ayuda) })
    },
    listarTickets(filtro) {
      const query = filtro?.estado ? `?estado=${encodeURIComponent(filtro.estado)}` : ''
      return datos<TicketContrato[]>(`${apiPaths.tickets}${query}`)
    },
    obtenerTicket(ticketId) {
      return datos<TicketContrato>(apiPaths.ticket(ticketId))
    },
    async escribirEnTicket(ticketId, cuerpo) {
      await request<unknown>(apiPaths.ticketMensajes(ticketId), { method: 'POST', body: JSON.stringify({ cuerpo }) })
      return datos<TicketContrato>(apiPaths.ticket(ticketId))
    },
    async cambiarTicket(ticketId, cambio) {
      const respuesta = await datos<TicketContrato>(apiPaths.ticket(ticketId), {
        method: 'PATCH',
        body: JSON.stringify(cambio),
      })
      return respuesta && Array.isArray(respuesta.mensajes) ? respuesta : datos<TicketContrato>(apiPaths.ticket(ticketId))
    },
    iniciarSesion(correo, contrasena) {
      return datos<Sesion>(apiPaths.login, {
        method: 'POST',
        body: JSON.stringify({ correo, contrasena }),
      })
    },
    asignarEnvio(envioId, repartidorId) {
      return datos(`${apiPaths.envioContrato(envioId)}/asignar`, {
        method: 'POST',
        body: JSON.stringify({ modo: 'manual', repartidor_id: repartidorId }),
      })
    },
    suscribirRastreo(token, oyente) {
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
      const abrir = () => {
        if (cerrado) return
        socket = new WebSocket(`${socketBase}${apiPaths.ws(token)}`)
        socket.onopen = () => {
          intento = 0
          oyente({
            tipo: 'seguimiento.listo',
            ocurrido_en: new Date().toISOString(),
            datos: {},
          })
        }
        let rechazado = false
        socket.onmessage = (event) => {
          try {
            const marco = JSON.parse(String(event.data)) as MarcoWs
            if (marco.tipo === 'suscripcion.rechazada') rechazado = true
            oyente(marco)
          } catch {
            oyente({
              tipo: 'suscripcion.rechazada',
              ocurrido_en: new Date().toISOString(),
              datos: { mensaje: 'Llegó un mensaje que no pudimos leer.' },
            })
          }
        }
        socket.onclose = (event) => {
          if (ping) clearInterval(ping)
          const codigo = event?.code ?? 0
          if (rechazado || (codigo >= 4000 && codigo < 5000)) {
            cerrado = true
            return
          }
          if (cerrado || reabriendo) return
          reabriendo = true
          intento += 1
          oyente({
            tipo: 'seguimiento.reconectando',
            ocurrido_en: new Date().toISOString(),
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
    },
  }
}
