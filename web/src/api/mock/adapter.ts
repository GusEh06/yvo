import { actorDeMock, cambiarTicket, escribirEnTicket, listarTickets, obtenerTicket, pedirAyuda } from '@/contrato/tickets'
import type { ShipmentFilter, TrackingEvent, YvoApi } from '@/api/types'
import { sesionDemo } from '@/session/sesion'
import { asignarRepartidor, confirmarEnvio, crearEnvio, listarParaMesa, listarRepartidores, obtenerEnvio, obtenerRastreo, pedirCotizacion, suscribirRastreo } from '@/contrato/envios'
import { armarResumen, filtrarEnvios, NEGOCIO_DEMO } from '@/negocio/gasto'
import {
  assignCourier,
  bootMock,
  createShipment,
  createTicket,
  ensureMockClock,
  readBusinessSummary,
  readCouriers,
  readPlaces,
  readPoint,
  readQuote,
  readRates,
  readShipmentByCode,
  readShipments,
  readTickets,
  readTracking,
  watch,
} from '@/api/mock/store'

const wait = (ms = 220) => new Promise((resolve) => setTimeout(resolve, ms))

export function createMockApi(): YvoApi {
  bootMock()
  return {
    async getRates() {
      await wait()
      return readRates()
    },
    async searchPlaces(query) {
      await wait(120)
      return readPlaces(query)
    },
    async resolvePoint(point) {
      await wait(80)
      return readPoint(point)
    },
    async createQuote(input) {
      await wait()
      return readQuote(input)
    },
    async createShipment(input) {
      await wait(280)
      return createShipment(input)
    },
    async listShipments(filter) {
      await wait()
      return readShipments(filter)
    },
    watchShipments(filter: ShipmentFilter | undefined, listener) {
      const emit = () => listener(readShipments(filter))
      emit()
      const stop = watch(emit)
      ensureMockClock()
      return stop
    },
    async getShipmentByCode(code) {
      await wait(160)
      return readShipmentByCode(code)
    },
    async listCouriers() {
      await wait()
      return readCouriers()
    },
    watchCouriers(listener) {
      const emit = () => listener(readCouriers())
      emit()
      const stop = watch(emit)
      ensureMockClock()
      return stop
    },
    async assignCourier(shipmentId, courierId) {
      await wait(240)
      return assignCourier(shipmentId, courierId)
    },
    async getBusinessSummary() {
      await wait()
      return readBusinessSummary()
    },
    async listTickets() {
      await wait()
      return readTickets()
    },
    watchTickets(listener) {
      const emit = () => listener(readTickets())
      emit()
      return watch(emit)
    },
    async createTicket(input) {
      await wait(240)
      return createTicket(input)
    },
    subscribeTracking(code, listener) {
      let shipment: ReturnType<typeof readTracking> | null = null
      try {
        shipment = readTracking(code)
      } catch (error) {
        const message = error instanceof Error ? error.message : 'No pudimos abrir el seguimiento.'
        listener({ type: 'error', message })
        return () => {}
      }
      const emit = () => {
        try {
          const next = readTracking(code)
          const event: TrackingEvent = { type: 'snapshot', shipment: next }
          listener(event)
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Se cortó el seguimiento.'
          listener({ type: 'error', message })
        }
      }
      listener({ type: 'snapshot', shipment })
      const stop = watch(emit)
      ensureMockClock()
      return stop
    },
    async cotizar(pedido) {
      await wait()
      return pedirCotizacion(pedido)
    },
    async crearEnvio(pedido) {
      await wait(280)
      return crearEnvio(pedido)
    },
    async confirmarEnvio(envioId) {
      await wait(240)
      return confirmarEnvio(envioId)
    },
    async obtenerEnvio(envioId) {
      await wait(160)
      return obtenerEnvio(envioId)
    },
    async rastrear(token) {
      await wait(160)
      return obtenerRastreo(token)
    },
    suscribirRastreo(token, oyente) {
      return suscribirRastreo(token, oyente)
    },
    async listarMesa(filtro) {
      await wait()
      return listarParaMesa(filtro)
    },
    async listarRepartidores(lat, lng) {
      await wait()
      return listarRepartidores(lat, lng)
    },
    async asignarEnvio(envioId, repartidorId) {
      await wait(240)
      return asignarRepartidor(envioId, repartidorId)
    },
    async pedirAyuda(envioId, ayuda) {
      await wait(240)
      return pedirAyuda(actorDeMock(), envioId, ayuda)
    },
    async listarTickets(filtro) {
      await wait()
      return listarTickets(actorDeMock(), filtro)
    },
    async obtenerTicket(ticketId) {
      await wait(120)
      return obtenerTicket(actorDeMock(), ticketId)
    },
    async escribirEnTicket(ticketId, cuerpo) {
      await wait(200)
      return escribirEnTicket(actorDeMock(), ticketId, cuerpo)
    },
    async cambiarTicket(ticketId, cambio) {
      await wait(200)
      return cambiarTicket(actorDeMock(), ticketId, cambio)
    },
    async iniciarSesion(correo, contrasena) {
      await wait(120)
      return sesionDemo(correo, contrasena)
    },
    async obtenerNegocio() {
      await wait()
      return NEGOCIO_DEMO
    },
    async resumenMes(mes) {
      await wait()
      return armarResumen(mes, listarParaMesa())
    },
    async listarEnvios(filtro) {
      await wait()
      return filtrarEnvios(listarParaMesa(), filtro)
    },
  }
}
