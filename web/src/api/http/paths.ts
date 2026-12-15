/**
 * Rutas supuestas hasta que llegue specs/api.md.
 * El prefijo /api/v1 coincide con el health del backend (GET /api/v1/health).
 * El cliente móvil, por ahora, anota las mismas rutas sin el segmento /api.
 */
const root = '/api/v1'

export const apiPaths = {
  rates: `${root}/rates`,
  places: (query: string) => `${root}/places?q=${encodeURIComponent(query)}`,
  resolve: `${root}/places/resolve`,
  quotes: `${root}/quotes`,
  shipments: `${root}/shipments`,
  shipment: (id: string) => `${root}/shipments/${id}`,
  tracking: (code: string) => `${root}/tracking/${encodeURIComponent(code)}`,
  couriers: `${root}/couriers`,
  assign: (id: string) => `${root}/shipments/${id}/assign`,
  business: `${root}/business/summary`,
  tickets: `${root}/tickets`,
  ticket: (id: string) => `${root}/tickets/${encodeURIComponent(id)}`,
  ticketMensajes: (id: string) => `${root}/tickets/${encodeURIComponent(id)}/mensajes`,
  ayuda: (envioId: string) => `${root}/envios/${encodeURIComponent(envioId)}/ayuda`,
  socket: (code: string) => `${root}/tracking?code=${encodeURIComponent(code)}`,
  cotizaciones: `${root}/cotizaciones`,
  enviosContrato: `${root}/envios`,
  envioContrato: (id: string) => `${root}/envios/${id}`,
  confirmarEnvio: (id: string) => `${root}/envios/${id}/confirmar`,
  adminEnvios: `${root}/admin/envios`,
  login: `${root}/auth/login`,
  negocioMio: `${root}/negocios/mio`,
  resumenNegocio: (mes: string) => `${root}/negocios/mio/resumen?mes=${encodeURIComponent(mes)}`,
  repartidores: (lat: number, lng: number) =>
    `${root}/admin/repartidores/disponibles?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`,
  rastreo: (token: string) => `${root}/rastreo/${encodeURIComponent(token)}`,
  ws: (token: string) => `${root}/ws?token_rastreo=${encodeURIComponent(token)}`,
}
