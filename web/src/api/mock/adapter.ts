import type { YvoApi } from '@/api/types'
import { actorDeMock, cambiarTicket, escribirEnTicket, listarTickets, obtenerTicket, pedirAyuda } from '@/contrato/tickets'
import {
  asignarRepartidor,
  confirmarEnvio,
  crearEnvio,
  lineaDelEnvio,
  listarParaMesa,
  listarRepartidores,
  obtenerEnvio,
  obtenerRastreo,
  pedirCotizacion,
  suscribirRastreo,
} from '@/contrato/envios'
import { searchPlaceList, stopEnPunto } from '@/domain/places'
import { actualizarRepartidorMock, crearUsuarioMock, listarUsuariosMock } from '@/api/mock/admin'
import { armarResumen, filtrarEnvios, NEGOCIO_DEMO } from '@/negocio/gasto'
import { registroDemo, sesionDemo } from '@/session/demo'
import { usuarioActual } from '@/session/sesion'

const wait = (ms = 220) => new Promise((resolve) => setTimeout(resolve, ms))

export function createMockApi(): YvoApi {
  return {
    async searchPlaces(query) {
      await wait(120)
      return searchPlaceList(query)
    },
    async resolvePoint(point) {
      await wait(80)
      return stopEnPunto(point)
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
    async lineaDeTiempo(envioId) {
      await wait(160)
      return lineaDelEnvio(envioId)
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
    async registrar(datos) {
      await wait(160)
      return registroDemo(datos)
    },
    async obtenerYo() {
      await wait(60)
      const yo = usuarioActual()
      if (!yo) throw new Error('Entra para seguir.')
      return yo
    },
    async salir() {
      await wait(20)
    },
    async obtenerNegocio() {
      await wait()
      return NEGOCIO_DEMO
    },
    async resumenMes(mes) {
      await wait()
      return armarResumen(mes, listarParaMesa())
    },
    async listarUsuarios(filtro) {
      await wait()
      return listarUsuariosMock(filtro)
    },
    async crearUsuario(pedido) {
      await wait(280)
      return crearUsuarioMock(pedido)
    },
    async actualizarRepartidor(usuarioId, cambio) {
      await wait(240)
      return actualizarRepartidorMock(usuarioId, cambio)
    },
    async listarEnvios(filtro) {
      await wait()
      return filtrarEnvios(listarParaMesa(), filtro)
    },
  }
}

