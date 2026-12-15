// Package shipments creates shipments from a fixed quote, scopes them by role,
// moves them through the state machine of specs/business-rules.md and writes
// the timeline (issue #9).
//
// The courier flow (#11) and WebSockets/public tracking (#12) plug in through
// Escuchar, which receives every committed state change, and through
// Service.Transicionar, the locked and conditional state change used here.
package shipments
