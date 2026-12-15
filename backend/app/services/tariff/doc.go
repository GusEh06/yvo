// Package tariff is reserved for the fixed-price engine (issue #8).
//
// The product grid is H3 resolution 9. Distance rings, the 1.4x detour
// surcharge, size multipliers, insurance and B/.0.25 rounding are
// configuration, not constants in this package. F0 does not price anything.
package tariff

// H3Resolution is the Uber H3 resolution fixed for origin and destination cells.
const H3Resolution = 9
