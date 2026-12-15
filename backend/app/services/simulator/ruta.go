package simulator

import (
	"math"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// Facts of the published route, as in docs/mocks/ruta-simulador-panama.json.
const (
	rutaNombre      = "Obarrio a Casco Antiguo"
	rutaCiudad      = "Ciudad de Panamá"
	rutaDescripcion = "Recorrido de demostración por El Cangrejo y Bella Vista. La moto no usa el tráfico."
	// puntoDemoActual is the point the mocks draw the moto at.
	puntoDemoActual = 20
)

// Punto is one polyline point of GET /demo/ruta-ciudad-de-panama.
type Punto struct {
	Orden int     `json:"orden"`
	Lat   float64 `json:"lat"`
	Lng   float64 `json:"lng"`
}

// Ruta is the body of GET /demo/ruta-ciudad-de-panama.
type Ruta struct {
	Nombre          string  `json:"nombre"`
	Ciudad          string  `json:"ciudad"`
	Descripcion     string  `json:"descripcion"`
	H3Origen        string  `json:"h3_origen"`
	H3Destino       string  `json:"h3_destino"`
	KmRuta          string  `json:"km_ruta"`
	IntervaloMS     int     `json:"intervalo_ms"`
	PuntoDemoActual int     `json:"punto_demo_actual"`
	Puntos          []Punto `json:"puntos"`
}

// RutaDemo is the published route the simulator walks.
func RutaDemo() Ruta {
	km, puntos := tariff.RutaDemo()
	out := make([]Punto, len(puntos))
	for i, p := range puntos {
		out[i] = Punto{Orden: i, Lat: p.Lat, Lng: p.Lng}
	}
	return Ruta{
		Nombre: rutaNombre, Ciudad: rutaCiudad, Descripcion: rutaDescripcion,
		H3Origen: tariff.DemoCeldaOrigen, H3Destino: tariff.DemoCeldaDestino,
		KmRuta: km, IntervaloMS: IntervaloPorDefectoMS, PuntoDemoActual: puntoDemoActual,
		Puntos: out,
	}
}

// rumbo is the compass bearing, 0 to 360 degrees with one decimal, from a to b.
func rumbo(a, b tariff.LatLng) float64 {
	lat1, lat2 := a.Lat*math.Pi/180, b.Lat*math.Pi/180
	dLng := (b.Lng - a.Lng) * math.Pi / 180
	y := math.Sin(dLng) * math.Cos(lat2)
	x := math.Cos(lat1)*math.Sin(lat2) - math.Sin(lat1)*math.Cos(lat2)*math.Cos(dLng)
	deg := math.Mod(math.Atan2(y, x)*180/math.Pi+360, 360)
	return math.Round(deg*10) / 10
}

// rumboEn is the bearing at point i: toward the next one, or the previous
// leg's at the end of the route.
func rumboEn(ruta []tariff.LatLng, i int) *float64 {
	if len(ruta) < 2 {
		return nil
	}
	var r float64
	if i >= len(ruta)-1 {
		r = rumbo(ruta[len(ruta)-2], ruta[len(ruta)-1])
	} else {
		r = rumbo(ruta[i], ruta[i+1])
	}
	return &r
}

// celdasDeLaRuta checks the published cells really are the ends of the line.
func celdasDeLaRuta(ruta []tariff.LatLng) (string, string, error) {
	origen, err := domain.CeldaH3(ruta[0].Lat, ruta[0].Lng)
	if err != nil {
		return "", "", err
	}
	destino, err := domain.CeldaH3(ruta[len(ruta)-1].Lat, ruta[len(ruta)-1].Lng)
	return origen, destino, err
}
