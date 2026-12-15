// Package simulator is the server-side courier of the demo (issue #52,
// HU-14). The simulated courier (repartidores.es_simulado) accepts an offer,
// uploads a sample pickup photo and walks the Ciudad de Panamá polyline,
// emitting one GPS point per interval through the same code the app uses, so
// the WebSocket (#12) carries the points to the web and the mobile app. It
// stops at en_camino: the PIN is typed by a person.
package simulator
