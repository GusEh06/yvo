import { afterEach, describe, expect, it, vi } from 'vitest'

import { resetContratoForTests } from '@/contrato/envios'
import {
  actorDeMock,
  ADMIN,
  ANA,
  cambiarTicket,
  CARLA,
  escribirEnTicket,
  listarTickets,
  obtenerTicket,
  pedirAyuda,
  resetTicketsForTests,
  type Actor,
} from '@/contrato/tickets'
import { CLAVE_DEMO, sesionDemo } from '@/session/demo'
import { guardarSesion } from '@/session/sesion'

const CLAVE = 'yvo.contrato.tickets.v3'
const memory = new Map<string, string>()

function installStorage() {
  memory.clear()
  const caja = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value)
    },
    removeItem: (key: string) => memory.delete(key),
    clear: () => memory.clear(),
    key: (index: number) => [...memory.keys()][index] ?? null,
    get length() {
      return memory.size
    },
  }
  vi.stubGlobal('localStorage', caja)
  vi.stubGlobal('sessionStorage', caja)
}

const OTRA: Actor = { id: 'a1000009-0000-4000-8000-000000000009', nombre: 'Marta', rol: 'persona' }

afterEach(() => {
  resetTicketsForTests()
  resetContratoForTests()
  vi.unstubAllGlobals()
})

describe('tickets del mock', () => {
  it('siembra tres tickets: soporte los ve todos y Ana los suyos', () => {
    installStorage()
    expect(listarTickets(CARLA).map((item) => item.codigo_envio).sort()).toEqual(['YVO-2219', 'YVO-4K7M', 'YVO-8D4C'])
    expect(listarTickets(ANA)).toHaveLength(3)
    expect(listarTickets(OTRA)).toHaveLength(0)
    expect(listarTickets(CARLA, { estado: 'resuelto' }).map((item) => item.codigo_envio)).toEqual(['YVO-8D4C'])
  })

  it('AC-43: pedir ayuda crea un ticket abierto con el mensaje de Ana', () => {
    installStorage()
    const nuevo = pedirAyuda(ANA, 'env_YVO-3N1A', { categoria: 'dano', mensaje: '  Llegó con la caja abierta.  ' })
    expect(nuevo.estado).toBe('abierto')
    expect(nuevo.asunto).toBe('Ayuda con YVO-3N1A')
    expect(nuevo.categoria).toBe('dano')
    expect(nuevo.prioridad).toBe('normal')
    expect(nuevo.abierto_por.nombre).toBe('Ana')
    expect(nuevo.mensajes.map((item) => item.cuerpo)).toEqual(['Llegó con la caja abierta.'])
    expect(listarTickets(CARLA, { estado: 'abierto' }).map((item) => item.id)).toContain(nuevo.id)
  })

  it('AC-44: pedir ayuda otra vez devuelve el mismo ticket y no crea otro', () => {
    installStorage()
    const primero = pedirAyuda(ANA, 'env_YVO-3N1A', { categoria: 'dano', mensaje: 'Llegó con la caja abierta.' })
    const total = listarTickets(CARLA).length
    const segundo = pedirAyuda(ANA, 'env_YVO-3N1A', { categoria: 'otro', mensaje: 'Otra cosa distinta.' })
    expect(segundo.id).toBe(primero.id)
    expect(segundo.mensajes).toHaveLength(1)
    expect(listarTickets(CARLA)).toHaveLength(total)
  })

  it('el envío con ticket en atención también devuelve ese', () => {
    installStorage()
    const existente = pedirAyuda(ANA, 'env_demo_espera', { categoria: 'otro', mensaje: 'Sigue sin repartidor.' })
    expect(existente.id).toBe('tk_demo_espera')
    expect(existente.estado).toBe('en_atencion')
  })

  it('después de resuelto y cerrado, un envío puede abrir un ticket nuevo', () => {
    installStorage()
    const resuelto = obtenerTicket(ANA, 'tk_demo_pago')
    expect(resuelto.estado).toBe('resuelto')
    const nuevo = pedirAyuda(ANA, resuelto.envio_id, { categoria: 'pago', mensaje: 'Otro cobro raro.' })
    expect(nuevo.id).not.toBe(resuelto.id)
    expect(nuevo.estado).toBe('abierto')
  })

  it('rechaza lo que no se puede: categoría, mensaje, envío y soporte pidiendo ayuda', () => {
    installStorage()
    expect(() => pedirAyuda(ANA, 'env_YVO-3N1A', { categoria: 'raro' as never, mensaje: 'Hola, hay un problema.' })).toThrow('Elige qué pasa.')
    expect(() => pedirAyuda(ANA, 'env_YVO-3N1A', { categoria: 'otro', mensaje: ' ' })).toThrow('Escribe un mensaje.')
    expect(() => pedirAyuda(ANA, 'env_no_existe', { categoria: 'otro', mensaje: 'Hola, hay un problema.' })).toThrow('Ese envío no está.')
    expect(() => pedirAyuda(CARLA, 'env_YVO-3N1A', { categoria: 'otro', mensaje: 'Hola, hay un problema.' })).toThrow('PROHIBIDO')
  })

  it('soporte que escribe en uno abierto lo pasa a en atención', () => {
    installStorage()
    const respuesta = escribirEnTicket(CARLA, 'tk_demo_donde', 'Ya lo estoy viendo.')
    expect(respuesta.estado).toBe('en_atencion')
    expect(respuesta.mensajes).toHaveLength(2)
    expect(respuesta.mensajes[1].autor.nombre).toBe('Carla')
    expect(obtenerTicket(ANA, 'tk_demo_donde').estado).toBe('en_atencion')
  })

  it('AC-46: Carla lo marca resuelto y Ana lo ve resuelto', () => {
    installStorage()
    const movido = cambiarTicket(CARLA, 'tk_demo_donde', { estado: 'resuelto' })
    expect(movido.estado).toBe('resuelto')
    expect(obtenerTicket(ANA, 'tk_demo_donde').estado).toBe('resuelto')
  })

  it('el flujo no retrocede ni salta a un estado que no toca', () => {
    installStorage()
    expect(() => cambiarTicket(CARLA, 'tk_demo_pago', { estado: 'abierto' })).toThrow('TRANSICION_INVALIDA')
    expect(() => cambiarTicket(CARLA, 'tk_demo_espera', { estado: 'cerrado' })).toThrow('TRANSICION_INVALIDA')
    expect(cambiarTicket(ADMIN, 'tk_demo_pago', { estado: 'cerrado' }).estado).toBe('cerrado')
    expect(() => escribirEnTicket(CARLA, 'tk_demo_pago', 'Una última cosa.')).toThrow('cerrado')
  })

  it('Ana reabre un ticket resuelto o cerrado escribiendo', () => {
    installStorage()
    const reabierto = escribirEnTicket(ANA, 'tk_demo_pago', 'Sigue sin cuadrarme.')
    expect(reabierto.estado).toBe('abierto')
    cambiarTicket(CARLA, 'tk_demo_pago', { estado: 'resuelto' })
    cambiarTicket(CARLA, 'tk_demo_pago', { estado: 'cerrado' })
    expect(escribirEnTicket(ANA, 'tk_demo_pago', 'Quiero que lo vean otra vez.').estado).toBe('abierto')
  })

  it('solo soporte y admin mueven un ticket, y una persona no ve los de otra', () => {
    installStorage()
    expect(() => cambiarTicket(ANA, 'tk_demo_donde', { estado: 'resuelto' })).toThrow('PROHIBIDO')
    expect(() => obtenerTicket(OTRA, 'tk_demo_donde')).toThrow('Ese ticket no está.')
    expect(() => escribirEnTicket(OTRA, 'tk_demo_donde', 'Yo también.')).toThrow('Ese ticket no está.')
  })

  it('cambia prioridad y asignación, y no acepta a quien no es de soporte', () => {
    installStorage()
    const alto = cambiarTicket(CARLA, 'tk_demo_donde', { prioridad: 'alta', asignado_a: CARLA.id })
    expect(alto.prioridad).toBe('alta')
    expect(alto.asignado_a).toEqual({ id: CARLA.id, nombre: 'Carla' })
    expect(cambiarTicket(CARLA, 'tk_demo_donde', { asignado_a: null }).asignado_a).toBeNull()
    expect(() => cambiarTicket(CARLA, 'tk_demo_donde', { asignado_a: ANA.id })).toThrow('Esa persona no está en soporte.')
  })

  it('guarda en localStorage y lo recupera después de recargar', () => {
    installStorage()
    const nuevo = pedirAyuda(ANA, 'env_YVO-3N1A', { categoria: 'pago', mensaje: 'No me llegó el recibo.' })
    expect(memory.has(CLAVE)).toBe(true)
    resetTicketsForTests()
    expect(obtenerTicket(ANA, nuevo.id).mensajes[0].cuerpo).toBe('No me llegó el recibo.')
  })

  it('sin localStorage sigue en memoria', () => {
    vi.stubGlobal('localStorage', undefined)
    const nuevo = pedirAyuda(ANA, 'env_YVO-3N1A', { categoria: 'otro', mensaje: 'Una duda sobre el envío.' })
    expect(obtenerTicket(ANA, nuevo.id).id).toBe(nuevo.id)
  })

  it('no reabre un ticket resuelto si el envío ya tiene otro abierto', () => {
    installStorage()
    const resuelto = obtenerTicket(ANA, 'tk_demo_pago')
    const nuevo = pedirAyuda(ANA, resuelto.envio_id, { categoria: 'pago', mensaje: 'Otro cobro raro.' })
    expect(() => escribirEnTicket(ANA, resuelto.id, 'Quiero reabrir este.')).toThrow(/CONFLICTO.*otra ayuda abierta/)
    expect(obtenerTicket(ANA, resuelto.id).estado).toBe('resuelto')
    expect(obtenerTicket(ANA, resuelto.id).mensajes).toHaveLength(2)
    // Cuando el otro se cierra, ya se puede reabrir este.
    cambiarTicket(CARLA, nuevo.id, { estado: 'resuelto' })
    cambiarTicket(CARLA, nuevo.id, { estado: 'cerrado' })
    expect(escribirEnTicket(ANA, resuelto.id, 'Ahora sí, reábrelo.').estado).toBe('abierto')
  })

  it('tampoco reabre uno cerrado, y soporte puede escribir en uno resuelto sin reabrirlo', () => {
    installStorage()
    const resuelto = obtenerTicket(ANA, 'tk_demo_pago')
    cambiarTicket(CARLA, resuelto.id, { estado: 'cerrado' })
    pedirAyuda(ANA, resuelto.envio_id, { categoria: 'otro', mensaje: 'Una duda distinta.' })
    expect(() => escribirEnTicket(ANA, resuelto.id, 'Reábrelo.')).toThrow('CONFLICTO')
    const ticket = obtenerTicket(ANA, 'tk_demo_espera')
    expect(escribirEnTicket(CARLA, ticket.id, 'Sigo con esto.').estado).toBe('en_atencion')
  })

  it('si el envío ya tiene un ticket abierto, pedir ayuda devuelve ese con éxito y no crea otro', () => {
    installStorage()
    const total = listarTickets(CARLA).length
    const existente = pedirAyuda(ANA, 'env_demo_4k7m', { categoria: 'dano', mensaje: 'Otra cosa distinta que contar.' })
    expect(existente.id).toBe('tk_demo_donde')
    expect(existente.categoria).toBe('donde_esta')
    expect(existente.mensajes.map((item) => item.cuerpo)).toEqual(['Lleva un rato sin moverse en el mapa.'])
    expect(listarTickets(CARLA)).toHaveLength(total)
  })

  it('quien no participa en el envío recibe NO_ENCONTRADO, haya o no un ticket abierto, y no se crea nada', () => {
    installStorage()
    const total = listarTickets(CARLA).length
    // env_demo_4k7m tiene un ticket abierto; env_YVO-3N1A no tiene ninguno.
    expect(() => pedirAyuda(OTRA, 'env_demo_4k7m', { categoria: 'otro', mensaje: 'Yo también tengo un problema.' })).toThrow(/NO_ENCONTRADO.*Ese envío no está/)
    expect(() => pedirAyuda(OTRA, 'env_YVO-3N1A', { categoria: 'otro', mensaje: 'Yo también tengo un problema.' })).toThrow('NO_ENCONTRADO')
    expect(() => pedirAyuda(OTRA, 'env_demo_4k7m', { categoria: 'otro', mensaje: 'Yo también tengo un problema.' })).not.toThrow(/CONFLICTO/)
    expect(listarTickets(CARLA)).toHaveLength(total)
    expect(listarTickets(OTRA)).toHaveLength(0)
  })

  it('el actor del mock sale del rol de la mesa: sin rol es Ana', () => {
    installStorage()
    expect(actorDeMock().nombre).toBe('Ana')
    guardarSesion(sesionDemo('carla@yvo.pa', CLAVE_DEMO))
    expect(actorDeMock()).toMatchObject({ nombre: 'Carla', rol: 'soporte' })
    guardarSesion(sesionDemo('admin@yvo.pa', CLAVE_DEMO))
    expect(actorDeMock()).toMatchObject({ nombre: 'Admin', rol: 'admin' })
    guardarSesion(sesionDemo('ana@ferreteriaelpuente.pa', CLAVE_DEMO))
    expect(actorDeMock()).toMatchObject({ nombre: 'Ana', rol: 'negocio' })
  })
})
