// Package tracking will stream courier position and status changes for one
// shipment, including the public unauthenticated tracking link (issue #12).
//
// Already in place (issue #11): couriers post GPS points with
// POST /api/v1/envios/{id}/ubicacion (package courier), stored in the
// ubicaciones table, and shipment reads expose ubicacion_actual and the
// "cerca" phase. Every point also reaches shipments listeners as a Cambio
// with Ubicacion set, ready for a broadcaster.
//
// Still planned:
//   - one WebSocket channel per shipment
//   - GET /api/v1/tracking/{token} without auth, hiding sensitive fields
package tracking
