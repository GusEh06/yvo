// Package tracking will stream courier position and status changes for one
// shipment, including the public unauthenticated tracking link (issue #12).
//
// Planned surfaces, not mounted in F0:
//   - courier GPS ingest on the authenticated API
//   - one WebSocket channel per shipment
//   - GET /api/v1/tracking/{token} without auth, hiding sensitive fields
package tracking
