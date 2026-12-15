package tariff

import (
	"math"
	"strconv"

	"github.com/uber/h3-go/v4"
)

// earthRadiusKm is the mean radius that reproduces the contract distances.
const earthRadiusKm = 6371.0

// LatLng is a WGS84 point. JSON uses numbers, as the contract requires.
type LatLng struct {
	Lat float64 `json:"lat"`
	Lng float64 `json:"lng"`
}

// Cells maps two doors to H3 resolution 9 and the straight-line kilometres
// between the cell centers, already rounded half-up to 3 decimals.
func Cells(origin, destination LatLng) (originCell, destCell string, originCenter, destCenter LatLng, kmRecta string, err error) {
	if err = validateLatLng("origen", origin); err != nil {
		return "", "", LatLng{}, LatLng{}, "", err
	}
	if err = validateLatLng("destino", destination); err != nil {
		return "", "", LatLng{}, LatLng{}, "", err
	}
	originCell, originCenter, err = cellOf(origin)
	if err != nil {
		return "", "", LatLng{}, LatLng{}, "", err
	}
	destCell, destCenter, err = cellOf(destination)
	if err != nil {
		return "", "", LatLng{}, LatLng{}, "", err
	}
	km := haversine(originCenter, destCenter).Round(3)
	return originCell, destCell, originCenter, destCenter, km.StringN(3), nil
}

func cellOf(p LatLng) (string, LatLng, error) {
	cell, err := h3.NewLatLng(p.Lat, p.Lng).Cell(H3Resolution)
	if err != nil || !cell.IsValid() {
		return "", LatLng{}, errField("lat", "No pudimos ubicar ese punto en el mapa.")
	}
	center, err := cell.LatLng()
	if err != nil {
		return "", LatLng{}, errField("lat", "No pudimos ubicar ese punto en el mapa.")
	}
	return cell.String(), LatLng{Lat: roundCoord(center.Lat), Lng: roundCoord(center.Lng)}, nil
}

func validateLatLng(field string, p LatLng) error {
	if math.IsNaN(p.Lat) || math.IsInf(p.Lat, 0) || p.Lat < -90 || p.Lat > 90 {
		return errField(field+".lat", "La latitud tiene que estar entre -90 y 90.")
	}
	if math.IsNaN(p.Lng) || math.IsInf(p.Lng, 0) || p.Lng < -180 || p.Lng > 180 {
		return errField(field+".lng", "La longitud tiene que estar entre -180 y 180.")
	}
	return nil
}

func roundCoord(v float64) float64 {
	raw := strconv.FormatFloat(v, 'f', 10, 64)
	d, err := Parse(raw)
	if err != nil {
		return v
	}
	f, _ := d.Round(6).rat().Float64()
	return f
}

func haversine(a, b LatLng) Decimal {
	const rad = math.Pi / 180
	lat1 := a.Lat * rad
	lat2 := b.Lat * rad
	dLat := (b.Lat - a.Lat) * rad
	dLng := (b.Lng - a.Lng) * rad
	h := math.Sin(dLat/2)*math.Sin(dLat/2) + math.Cos(lat1)*math.Cos(lat2)*math.Sin(dLng/2)*math.Sin(dLng/2)
	km := 2 * earthRadiusKm * math.Atan2(math.Sqrt(h), math.Sqrt(1-h))
	raw := strconv.FormatFloat(km, 'f', 8, 64)
	d, err := Parse(raw)
	if err != nil {
		return MustParse("0")
	}
	return d
}
