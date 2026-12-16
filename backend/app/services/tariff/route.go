package tariff

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// RoutePath is the stored polyline for one cell pair.
type RoutePath struct {
	Km     string
	Points []LatLng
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
	return RoutePath{
		Km:     base.Mul(f).StringN(3),
		Points: []LatLng{origin, destination},
	}, nil
}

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
	req.Header.Set("X-Goog-FieldMask", "routes.distanceMeters,routes.polyline.geoJsonLinestring")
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
	return RoutePath{Km: km, Points: points}, nil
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
		DistanceMeters int `json:"distanceMeters"`
		Polyline       struct {
			GeoJSON lineString `json:"geoJsonLinestring"`
		} `json:"polyline"`
	} `json:"routes"`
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
