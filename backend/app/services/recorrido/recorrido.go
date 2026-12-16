// Package recorrido is the geometry of a shipment's route: distances,
// bearings, interpolation along the polyline, the projection of a GPS point
// onto it and the ETA by remaining fraction. It has no I/O.
package recorrido

import (
	"math"

	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// Punto is a lat/lng in decimal degrees.
type Punto = tariff.LatLng

const radioTierraM = 6371000.0

// VelocidadEstimadaKmh estimates a duration when the provider gives none.
const VelocidadEstimadaKmh = 25.0

// Distancia is the haversine distance in meters.
func Distancia(a, b Punto) float64 {
	lat1, lat2 := a.Lat*math.Pi/180, b.Lat*math.Pi/180
	dLat := lat2 - lat1
	dLng := (b.Lng - a.Lng) * math.Pi / 180
	h := math.Sin(dLat/2)*math.Sin(dLat/2) + math.Cos(lat1)*math.Cos(lat2)*math.Sin(dLng/2)*math.Sin(dLng/2)
	return 2 * radioTierraM * math.Asin(math.Min(1, math.Sqrt(h)))
}

// Rumbo is the compass bearing from a to b, 0 to 360 with one decimal.
func Rumbo(a, b Punto) float64 {
	lat1, lat2 := a.Lat*math.Pi/180, b.Lat*math.Pi/180
	dLng := (b.Lng - a.Lng) * math.Pi / 180
	y := math.Sin(dLng) * math.Cos(lat2)
	x := math.Cos(lat1)*math.Sin(lat2) - math.Sin(lat1)*math.Cos(lat2)*math.Cos(dLng)
	deg := math.Mod(math.Atan2(y, x)*180/math.Pi+360, 360)
	deg = math.Round(deg*10) / 10
	if deg >= 360 {
		deg = 0
	}
	return deg
}

// acumulado returns the distance from the start to every vertex.
func acumulado(poly []Punto) []float64 {
	out := make([]float64, len(poly))
	for i := 1; i < len(poly); i++ {
		out[i] = out[i-1] + Distancia(poly[i-1], poly[i])
	}
	return out
}

// Largo is the polyline length in meters.
func Largo(poly []Punto) float64 {
	if len(poly) < 2 {
		return 0
	}
	a := acumulado(poly)
	return a[len(a)-1]
}

func mezclar(a, b Punto, t float64) Punto {
	return Punto{Lat: a.Lat + (b.Lat-a.Lat)*t, Lng: a.Lng + (b.Lng-a.Lng)*t}
}

// Interpolar returns points every paso meters along poly, always including
// the first and the last vertex. Every point lies on the polyline, so the
// path never cuts a corner (or a bay) between two far vertices.
func Interpolar(poly []Punto, paso float64) []Punto {
	if len(poly) == 0 {
		return nil
	}
	if len(poly) == 1 || paso <= 0 {
		return append([]Punto(nil), poly...)
	}
	acc := acumulado(poly)
	total := acc[len(acc)-1]
	out := []Punto{poly[0]}
	tramo := 1
	for d := paso; d < total; d += paso {
		for tramo < len(poly)-1 && acc[tramo] < d {
			tramo++
		}
		largo := acc[tramo] - acc[tramo-1]
		t := 0.0
		if largo > 0 {
			t = (d - acc[tramo-1]) / largo
		}
		out = append(out, mezclar(poly[tramo-1], poly[tramo], t))
	}
	if Distancia(out[len(out)-1], poly[len(poly)-1]) > 0.01 {
		out = append(out, poly[len(poly)-1])
	}
	return out
}

// Proyeccion is a GPS point snapped onto the polyline.
type Proyeccion struct {
	Recorrido  float64 // meters from the start to the snapped point
	Restante   float64 // meters from the snapped point to the end
	Total      float64
	Tramo      int     // index of the segment start
	Desvio     float64 // meters between the GPS point and the polyline
	RumboTramo float64 // bearing of that segment
}

// Proyectar snaps p onto the nearest segment of poly. It needs two points.
func Proyectar(poly []Punto, p Punto) (Proyeccion, bool) {
	if len(poly) < 2 {
		return Proyeccion{}, false
	}
	acc := acumulado(poly)
	total := acc[len(acc)-1]
	// Local plane in meters around p: plenty at city scale.
	kx := math.Cos(p.Lat*math.Pi/180) * 111320.0
	const ky = 110540.0
	xy := func(q Punto) (float64, float64) { return (q.Lng - p.Lng) * kx, (q.Lat - p.Lat) * ky }
	mejor := Proyeccion{Desvio: math.Inf(1)}
	for i := 0; i < len(poly)-1; i++ {
		ax, ay := xy(poly[i])
		bx, by := xy(poly[i+1])
		dx, dy := bx-ax, by-ay
		l2 := dx*dx + dy*dy
		t := 0.0
		if l2 > 0 {
			t = math.Max(0, math.Min(1, -(ax*dx+ay*dy)/l2))
		}
		cx, cy := ax+t*dx, ay+t*dy
		d := math.Hypot(cx, cy)
		if d < mejor.Desvio {
			recorrido := acc[i] + t*(acc[i+1]-acc[i])
			mejor = Proyeccion{
				Recorrido: recorrido, Restante: math.Max(0, total-recorrido), Total: total,
				Tramo: i, Desvio: d, RumboTramo: Rumbo(poly[i], poly[i+1]),
			}
		}
	}
	return mejor, true
}

// ETA is duracionS times the remaining fraction, in whole seconds.
func ETA(duracionS int, restante, total float64) int {
	if duracionS <= 0 || total <= 0 {
		return 0
	}
	f := math.Max(0, math.Min(1, restante/total))
	return int(math.Round(float64(duracionS) * f))
}

// DuracionEstimada is the duration of metros at VelocidadEstimadaKmh.
func DuracionEstimada(metros float64) int {
	return int(math.Round(metros / (VelocidadEstimadaKmh / 3.6)))
}

// ConPuertas puts the origin and destination doors at the ends of the route
// when they are more than 15 m away from them: the cached route of a cell
// pair was measured for the first quote's doors.
func ConPuertas(origen, destino Punto, poly []Punto) []Punto {
	if len(poly) == 0 {
		return []Punto{origen, destino}
	}
	out := make([]Punto, 0, len(poly)+2)
	if Distancia(origen, poly[0]) > 15 {
		out = append(out, origen)
	}
	out = append(out, poly...)
	if Distancia(destino, poly[len(poly)-1]) > 15 {
		out = append(out, destino)
	}
	return out
}
