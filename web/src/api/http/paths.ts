/** Solo rutas de specs/api.md. Todas viven bajo /api/v1, incluido el WebSocket. */
const root = '/api/v1'

const id = encodeURIComponent

export const apiPaths = {
  login: root + '/auth/login',
  registro: root + '/auth/registro',
  refresh: root + '/auth/refresh',
  logout: root + '/auth/logout',
  yo: root + '/auth/yo',
  negocioMio: root + '/negocios/mio',
  resumenNegocio: (mes: string) => root + '/negocios/mio/resumen?mes=' + id(mes),
  geocodificar: root + '/geo/geocodificar',
  cotizaciones: root + '/cotizaciones',
  envios: root + '/envios',
  envio: (envioId: string) => root + '/envios/' + id(envioId),
  confirmarEnvio: (envioId: string) => root + '/envios/' + id(envioId) + '/confirmar',
  asignarEnvio: (envioId: string) => root + '/envios/' + id(envioId) + '/asignar',
  lineaDeTiempo: (envioId: string) => root + '/envios/' + id(envioId) + '/linea-de-tiempo',
  ayuda: (envioId: string) => root + '/envios/' + id(envioId) + '/ayuda',
  adminEnvios: root + '/admin/envios',
  adminUsuarios: root + '/admin/usuarios',
  adminRepartidor: (usuarioId: string) => root + '/admin/repartidores/' + id(usuarioId),
  repartidores: (lat: number, lng: number) =>
    root + '/admin/repartidores/disponibles?lat=' + id(String(lat)) + '&lng=' + id(String(lng)),
  rastreo: (token: string) => root + '/rastreo/' + id(token),
  ws: (token: string) => root + '/ws?token_rastreo=' + id(token),
  tickets: root + '/tickets',
  ticket: (ticketId: string) => root + '/tickets/' + id(ticketId),
  ticketMensajes: (ticketId: string) => root + '/tickets/' + id(ticketId) + '/mensajes',
}

