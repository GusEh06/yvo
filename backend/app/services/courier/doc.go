// Package courier is the flow of the assigned courier (issue #11): the
// active shipment, pickup with a photo, en camino, GPS points (at least 4 s
// apart), delivery with the recipient PIN plus a photo, incidents, and the
// PIN regeneration for soporte and admin.
//
// Photos are stored on local disk (ARCHIVOS_DIR, storage/app/public by
// default) and served by URL. Every state change goes through
// shipments.Service.Operar: row lock, conditional UPDATE, timeline, and the
// listeners after commit (#12 broadcasts them).
package courier
