package domain

import "math"

const radioTierraKm = 6371.0

// DistanciaKm is the great-circle distance in kilometers between two points.
// The assignment and the "cerca" phase use it; the tariff keeps its own
// decimal haversine between H3 cell centers.
func DistanciaKm(lat1, lng1, lat2, lng2 float64) float64 {
	rad := math.Pi / 180
	dLat := (lat2 - lat1) * rad
	dLng := (lng2 - lng1) * rad
	a := math.Sin(dLat/2)*math.Sin(dLat/2) +
		math.Cos(lat1*rad)*math.Cos(lat2*rad)*math.Sin(dLng/2)*math.Sin(dLng/2)
	return 2 * radioTierraKm * math.Asin(math.Min(1, math.Sqrt(a)))
}

// MetrosRedondeados is the distance rounded to whole meters (km with 3
// decimals), the precision ties are decided at.
func MetrosRedondeados(km float64) int64 {
	return int64(math.Round(km * 1000))
}
