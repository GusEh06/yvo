package tariff

// demoPair is a published polyline. Its length is the contract figure, not a
// fresh sum of the segments, so the example totals stay reproducible.
type demoPair struct {
	km     string
	points []LatLng
}

func demoRoute(originCell, destCell string) (demoPair, bool) {
	switch originCell + ">" + destCell {
	case "8966a50684bffff>8966a504c47ffff":
		return demoPair{km: "6.076", points: obarrioCasco()}, true
	case "8966a5068d7ffff>8966a50684bffff":
		return demoPair{km: "1.820", points: sanFranciscoObarrio()}, true
	default:
		return demoPair{}, false
	}
}

// Celdas H3 de los extremos de la polilínea publicada de Obarrio a Casco Antiguo.
const (
	DemoCeldaOrigen  = "8966a50684bffff"
	DemoCeldaDestino = "8966a504c47ffff"
)

// RutaDemo returns the published Obarrio to Casco Antiguo polyline and its
// contract length in km. The server-side simulator (#52) walks it. The slice
// is a copy.
func RutaDemo() (string, []LatLng) {
	pair, _ := demoRoute(DemoCeldaOrigen, DemoCeldaDestino)
	return pair.km, append([]LatLng(nil), pair.points...)
}

func obarrioCasco() []LatLng {
	return []LatLng{
		{Lat: 8.9824, Lng: -79.5196},
		{Lat: 8.9835, Lng: -79.52075},
		{Lat: 8.9846, Lng: -79.5219},
		{Lat: 8.9857, Lng: -79.52305},
		{Lat: 8.9868, Lng: -79.5242},
		{Lat: 8.98728, Lng: -79.52552},
		{Lat: 8.98776, Lng: -79.52684},
		{Lat: 8.98824, Lng: -79.52816},
		{Lat: 8.98872, Lng: -79.52948},
		{Lat: 8.9892, Lng: -79.5308},
		{Lat: 8.98806, Lng: -79.53174},
		{Lat: 8.98692, Lng: -79.53268},
		{Lat: 8.98578, Lng: -79.53362},
		{Lat: 8.98464, Lng: -79.53456},
		{Lat: 8.9835, Lng: -79.5355},
		{Lat: 8.98205, Lng: -79.53595},
		{Lat: 8.9806, Lng: -79.5364},
		{Lat: 8.97915, Lng: -79.53685},
		{Lat: 8.9777, Lng: -79.5373},
		{Lat: 8.97625, Lng: -79.53775},
		{Lat: 8.9748, Lng: -79.5382},
		{Lat: 8.973367, Lng: -79.538633},
		{Lat: 8.971933, Lng: -79.539067},
		{Lat: 8.9705, Lng: -79.5395},
		{Lat: 8.969067, Lng: -79.539933},
		{Lat: 8.967633, Lng: -79.540367},
		{Lat: 8.9662, Lng: -79.5408},
		{Lat: 8.96472, Lng: -79.54056},
		{Lat: 8.96324, Lng: -79.54032},
		{Lat: 8.96176, Lng: -79.54008},
		{Lat: 8.96028, Lng: -79.53984},
		{Lat: 8.9588, Lng: -79.5396},
		{Lat: 8.9575, Lng: -79.5389},
		{Lat: 8.9562, Lng: -79.5382},
		{Lat: 8.9549, Lng: -79.5375},
		{Lat: 8.9536, Lng: -79.5368},
		{Lat: 8.95285, Lng: -79.53575},
		{Lat: 8.9521, Lng: -79.5347},
	}
}

func sanFranciscoObarrio() []LatLng {
	return []LatLng{
		{Lat: 8.9925, Lng: -79.5078},
		{Lat: 8.990928, Lng: -79.5137},
		{Lat: 8.9824, Lng: -79.5196},
	}
}
