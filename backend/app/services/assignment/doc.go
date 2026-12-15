// Package assignment offers a confirmed shipment to a courier, manually or
// with the automatic policy of business-rules (nearest disponible courier in
// a straight line, ties to the lowest usuario_id), and runs the courier side
// of the offer: list, accept, reject and the 180 s expiry (issue #10).
//
// Every change goes through shipments.Service.Operar, so the shipment row is
// locked with FOR UPDATE, the state moves with a conditional UPDATE and the
// listeners hear about it after commit.
package assignment
