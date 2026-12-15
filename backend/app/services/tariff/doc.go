// Package tariff prices a shipment from H3 resolution 9 cell centers.
//
// Amounts come from the active tariff version (table tarifas), not from
// constants in the formula. Route length comes from a RouteProvider selected
// by MAPS_PROVIDER. The Obarrio → Casco Antiguo pair, and the short San
// Francisco → Obarrio pair published in the contract mocks, reuse a seeded
// polyline. Every other pair uses the provider and is cached per version.
package tariff

// H3Resolution is the Uber H3 resolution fixed for origin and destination cells.
const H3Resolution = 9
