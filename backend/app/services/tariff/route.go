package tariff

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// RoutePath is the stored polyline for one cell pair.
type RoutePath struct {
	Km     string
	Points []LatLng
	// DuracionS is the route duration in seconds without traffic (0: unknown).
	DuracionS int
	// HQ is set by the service when Points is a HIGH_QUALITY street polyline.
	HQ bool
}

// RouteProvider measures a route without using traffic.
type RouteProvider interface {
	Route(ctx context.Context, straightKm string, origin, destination LatLng) (RoutePath, error)
}

// MockProvider estimates the route as straightKm times Factor.
// Factor 1.3 stays under the 1.4 detour threshold.
type MockProvider struct {
	Factor string
}

// Route implements RouteProvider.
func (m MockProvider) Route(_ context.Context, straightKm string, origin, destination LatLng) (RoutePath, error) {
	factor := m.Factor
	if strings.TrimSpace(factor) == "" {
		factor = "1.3"
	}
	base, err := Parse(straightKm)
	if err != nil {
		return RoutePath{}, err
	}
	f, err := Parse(factor)
	if err != nil || f.Sign() <= 0 {
		return RoutePath{}, fmt.Errorf("tariff: MAPS_MOCK_DETOUR_FACTOR is invalid")
	}
	km := base.Mul(f)
	// Only in mock the route may be the straight line between the doors.
	// The duration is the route length at 25 km/h.
	return RoutePath{
		Km:        km.StringN(3),
		Points:    []LatLng{origin, destination},
		DuracionS: duracionEstimada(km.StringN(3)),
	}, nil
}

// CallesReales is a route provider that follows the streets (not the mock's
// straight line). A wrapping provider implements it to pass the answer on.
type CallesReales interface {
	CallesReales() bool
}

// CallesReales implements CallesReales: Routes API follows the streets.
func (GoogleProvider) CallesReales() bool { return true }

// GoogleProvider calls Routes API computeRoutes. It sends no traffic fields, so
// the distance is the one of the plain road route.
//
// travelMode is DRIVE: Routes API answers TWO_WHEELER with an empty body in Panamá,
// and without polylineEncoding GEO_JSON_LINESTRING it returns an encoded polyline
// and no geoJsonLinestring (checked against the real API on 2026-12-15).
type GoogleProvider struct {
	Key      string
	Endpoint string
	Client   *http.Client
}

// Route implements RouteProvider.
func (g GoogleProvider) Route(ctx context.Context, _ string, origin, destination LatLng) (RoutePath, error) {
	if strings.TrimSpace(g.Key) == "" {
		return RoutePath{}, &Error{
			Status:  503,
			Code:    "PROVEEDOR_NO_DISPONIBLE",
			Message: "Falta la clave de mapas del servidor.",
		}
	}
	endpoint := g.Endpoint
	if endpoint == "" {
		endpoint = "https://routes.googleapis.com/directions/v2:computeRoutes"
	}
	body, err := json.Marshal(map[string]any{
		"origin":           latLngBody(origin),
		"destination":      latLngBody(destination),
		"travelMode":       "DRIVE",
		"polylineEncoding": "GEO_JSON_LINESTRING",
		// Without it Routes answers the OVERVIEW polyline (about a third of the
		// points), which the map draws as a few straight segments across blocks.
		"polylineQuality": "HIGH_QUALITY",
	})
	if err != nil {
		return RoutePath{}, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return RoutePath{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Goog-Api-Key", g.Key)
	req.Header.Set("X-Goog-FieldMask", "routes.distanceMeters,routes.duration,routes.polyline.geoJsonLinestring")
	client := g.Client
	if client == nil {
		client = &http.Client{Timeout: 10 * time.Second}
	}
	res, err := client.Do(req)
	if err != nil {
		return RoutePath{}, providerDown()
	}
	defer func() { _ = res.Body.Close() }()
	payload, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil || res.StatusCode != http.StatusOK {
		return RoutePath{}, providerDown()
	}
	var parsed routesResponse
	if err := json.Unmarshal(payload, &parsed); err != nil || len(parsed.Routes) == 0 {
		return RoutePath{}, providerDown()
	}
	meters := parsed.Routes[0].DistanceMeters
	if meters < 0 {
		return RoutePath{}, providerDown()
	}
	points := decodeLine(parsed.Routes[0].Polyline.GeoJSON)
	if len(points) == 0 {
		points = []LatLng{origin, destination}
	}
	km := MustParse(fmt.Sprintf("%d", meters)).Div(MustParse("1000")).StringN(3)
	duracion := segundosDeDuracion(parsed.Routes[0].Duration)
	if duracion <= 0 {
		duracion = duracionEstimada(km)
	}
	return RoutePath{Km: km, Points: points, DuracionS: duracion}, nil
}

func latLngBody(p LatLng) map[string]any {
	return map[string]any{
		"location": map[string]any{
			"latLng": map[string]float64{"latitude": p.Lat, "longitude": p.Lng},
		},
	}
}

func providerDown() *Error {
	return &Error{
		Status:  503,
		Code:    "PROVEEDOR_NO_DISPONIBLE",
		Message: "No pudimos calcular la ruta con el mapa. Inténtalo de nuevo.",
	}
}

type routesResponse struct {
	Routes []struct {
		DistanceMeters int    `json:"distanceMeters"`
		Duration       string `json:"duration"`
		Polyline       struct {
			GeoJSON lineString `json:"geoJsonLinestring"`
		} `json:"polyline"`
	} `json:"routes"`
}

// segundosDeDuracion reads a Routes API duration such as "1234s".
func segundosDeDuracion(raw string) int {
	raw = strings.TrimSuffix(strings.TrimSpace(raw), "s")
	if raw == "" {
		return 0
	}
	f, err := strconv.ParseFloat(raw, 64)
	if err != nil || f < 0 {
		return 0
	}
	return int(math.Round(f))
}

// duracionEstimada is km at 25 km/h, in seconds.
func duracionEstimada(km string) int {
	f, err := strconv.ParseFloat(strings.TrimSpace(km), 64)
	if err != nil || f <= 0 {
		return 0
	}
	return int(math.Round(f * 1000 / (25.0 / 3.6)))
}

type lineString struct {
	Type        string      `json:"type"`
	Coordinates [][]float64 `json:"coordinates"`
}

func decodeLine(line lineString) []LatLng {
	out := make([]LatLng, 0, len(line.Coordinates))
	for _, pair := range line.Coordinates {
		if len(pair) < 2 {
			continue
		}
		out = append(out, LatLng{Lat: pair[1], Lng: pair[0]})
	}
	return out
}

// ProviderFromEnv selects the route provider. Empty MAPS_PROVIDER is mock.
func ProviderFromEnv(getenv func(string) string, client *http.Client) (RouteProvider, error) {
	if getenv == nil {
		getenv = func(string) string { return "" }
	}
	name := strings.ToLower(strings.TrimSpace(getenv("MAPS_PROVIDER")))
	if name == "" {
		name = "mock"
	}
	switch name {
	case "mock":
		factor := strings.TrimSpace(getenv("MAPS_MOCK_DETOUR_FACTOR"))
		if factor == "" {
			factor = "1.3"
		}
		if _, err := Parse(factor); err != nil {
			return nil, fmt.Errorf("tariff: MAPS_MOCK_DETOUR_FACTOR is invalid")
		}
		return MockProvider{Factor: factor}, nil
	case "google":
		return GoogleProvider{
			Key:    strings.TrimSpace(getenv("GOOGLE_MAPS_SERVER_KEY")),
			Client: client,
		}, nil
	default:
		return nil, &Error{
			Status:  503,
			Code:    "PROVEEDOR_NO_DISPONIBLE",
			Message: "MAPS_PROVIDER tiene que ser mock o google.",
		}
	}
}
