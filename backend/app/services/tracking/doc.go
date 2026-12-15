// Package tracking is the real-time and public side of a shipment (issue #12).
//
//   - GET /api/v1/rastreo/{token}: the public cut of a shipment, no auth.
//   - GET /api/v1/ws: the WebSocket. The query carries access_token (JWT) or
//     token_rastreo. Clients subscribe to the channels of specs/api.md.
//
// Courier GPS points (#11) and every committed state change reach the
// sockets through shipments.Escuchar: Difusor turns each shipments.Cambio
// into frames. The public cut (Recorte) is the only shape that ever leaves
// on a rastreo channel: no amount, content, declared value, PIN, phone or
// internal id.
package tracking
