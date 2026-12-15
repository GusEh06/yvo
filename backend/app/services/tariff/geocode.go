package tariff

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// Geocoder turns a free-text address into a Direccion with its H3 cell.
type Geocoder interface {
	Geocode(ctx context.Context, query string) (Direccion, error)
}

// MockGeocoder resolves only the demo addresses of specs/api.md, the ones in
// docs/mocks/geo-ejemplos.json. Anything else is 503, as the contract says.
type MockGeocoder struct{}

// mockDirecciones is keyed by the normalized query.
var mockDirecciones = map[string]Direccion{
	normalizeQuery("Calle 50, Obarrio, Ciudad de Panamá"): {
		Direccion: "Calle 50, Obarrio, Ciudad de Panamá", Referencia: geoText("Frente al local 2"), Barrio: geoText("Obarrio"),
		Lat: 8.9824, Lng: -79.5196, H3: "8966a50684bffff",
		ContactoNombre: geoText("Ana Pérez"), ContactoTelefono: geoText("+50760002222"),
	},
	normalizeQuery("Plaza de la Independencia, Casco Antiguo, Ciudad de Panamá"): {
		Direccion: "Plaza de la Independencia, Casco Antiguo, Ciudad de Panamá", Barrio: geoText("Casco Antiguo"),
		Lat: 8.9521, Lng: -79.5347, H3: "8966a504c47ffff",
		ContactoNombre: geoText("Luis Gómez"), ContactoTelefono: geoText("+50760003333"),
	},
	normalizeQuery("Vía España, San Francisco, Ciudad de Panamá"): {
		Direccion: "Vía España, San Francisco, Ciudad de Panamá", Referencia: geoText("Casa 12"), Barrio: geoText("San Francisco"),
		Lat: 8.9925, Lng: -79.5078, H3: "8966a5068d7ffff",
		ContactoNombre: geoText("María Delgado"), ContactoTelefono: geoText("+50760001111"),
	},
	normalizeQuery("Aeropuerto Internacional de Tocumen, Panamá"): {
		Direccion: "Aeropuerto Internacional de Tocumen, Panamá", Barrio: geoText("Tocumen"),
		Lat: 9.0645, Lng: -79.3833, H3: "8966a5aaed3ffff",
	},
}

// Geocode implements Geocoder.
func (MockGeocoder) Geocode(_ context.Context, query string) (Direccion, error) {
	if found, ok := mockDirecciones[normalizeQuery(query)]; ok {
		return found, nil
	}
	return Direccion{}, &Error{
		Status:  http.StatusServiceUnavailable,
		Code:    "PROVEEDOR_NO_DISPONIBLE",
		Message: "Sin clave de mapas. Usa una dirección de la demo.",
	}
}

// GoogleGeocoder calls the Geocoding API, limited to Panamá.
type GoogleGeocoder struct {
	Key      string
	Endpoint string
	Client   *http.Client
}

// Geocode implements Geocoder.
func (g GoogleGeocoder) Geocode(ctx context.Context, query string) (Direccion, error) {
	if strings.TrimSpace(g.Key) == "" {
		return Direccion{}, &Error{
			Status:  http.StatusServiceUnavailable,
			Code:    "PROVEEDOR_NO_DISPONIBLE",
			Message: "Falta la clave de mapas del servidor.",
		}
	}
	endpoint := g.Endpoint
	if endpoint == "" {
		endpoint = "https://maps.googleapis.com/maps/api/geocode/json"
	}
	target, err := url.Parse(endpoint)
	if err != nil {
		return Direccion{}, geocodeDown()
	}
	params := target.Query()
	params.Set("address", query)
	params.Set("components", "country:PA")
	params.Set("region", "pa")
	params.Set("language", "es")
	params.Set("key", g.Key)
	target.RawQuery = params.Encode()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target.String(), nil)
	if err != nil {
		return Direccion{}, geocodeDown()
	}
	client := g.Client
	if client == nil {
		client = &http.Client{Timeout: 10 * time.Second}
	}
	res, err := client.Do(req)
	if err != nil {
		return Direccion{}, geocodeDown()
	}
	defer func() { _ = res.Body.Close() }()
	payload, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil || res.StatusCode != http.StatusOK {
		return Direccion{}, geocodeDown()
	}
	var parsed geocodeResponse
	if err := json.Unmarshal(payload, &parsed); err != nil {
		return Direccion{}, geocodeDown()
	}
	switch parsed.Status {
	case "OK":
	case "ZERO_RESULTS":
		return Direccion{}, errField("consulta", "No encontramos esa dirección en Panamá.")
	default:
		return Direccion{}, geocodeDown()
	}
	if len(parsed.Results) == 0 {
		return Direccion{}, errField("consulta", "No encontramos esa dirección en Panamá.")
	}
	found := parsed.Results[0]
	point := LatLng{Lat: roundCoord(found.Geometry.Location.Lat), Lng: roundCoord(found.Geometry.Location.Lng)}
	cell, _, err := cellOf(point)
	if err != nil {
		return Direccion{}, geocodeDown()
	}
	out := Direccion{Direccion: found.FormattedAddress, Lat: point.Lat, Lng: point.Lng, H3: cell}
	if out.Direccion == "" {
		out.Direccion = strings.TrimSpace(query)
	}
	out.Barrio = barrioDe(found.AddressComponents)
	return out, nil
}

type geocodeResponse struct {
	Status  string `json:"status"`
	Results []struct {
		FormattedAddress  string             `json:"formatted_address"`
		AddressComponents []addressComponent `json:"address_components"`
		Geometry          struct {
			Location struct {
				Lat float64 `json:"lat"`
				Lng float64 `json:"lng"`
			} `json:"location"`
		} `json:"geometry"`
	} `json:"results"`
}

type addressComponent struct {
	LongName string   `json:"long_name"`
	Types    []string `json:"types"`
}

// barrioDe picks the neighborhood: a sublocality or neighborhood component.
func barrioDe(components []addressComponent) *string {
	for _, wanted := range []string{"sublocality_level_1", "sublocality", "neighborhood"} {
		for _, component := range components {
			for _, kind := range component.Types {
				if kind == wanted && strings.TrimSpace(component.LongName) != "" {
					return geoText(component.LongName)
				}
			}
		}
	}
	return nil
}

func geocodeDown() *Error {
	return &Error{
		Status:  http.StatusServiceUnavailable,
		Code:    "PROVEEDOR_NO_DISPONIBLE",
		Message: "No pudimos buscar la dirección con el mapa. Inténtalo de nuevo.",
	}
}

// GeocoderFromEnv selects the geocoder. Empty MAPS_PROVIDER is mock.
func GeocoderFromEnv(getenv func(string) string, client *http.Client) (Geocoder, error) {
	if getenv == nil {
		getenv = func(string) string { return "" }
	}
	name := strings.ToLower(strings.TrimSpace(getenv("MAPS_PROVIDER")))
	if name == "" {
		name = "mock"
	}
	switch name {
	case "mock":
		return MockGeocoder{}, nil
	case "google":
		return GoogleGeocoder{Key: strings.TrimSpace(getenv("GOOGLE_MAPS_SERVER_KEY")), Client: client}, nil
	default:
		return nil, &Error{
			Status:  http.StatusServiceUnavailable,
			Code:    "PROVEEDOR_NO_DISPONIBLE",
			Message: "MAPS_PROVIDER tiene que ser mock o google.",
		}
	}
}

// normalizeQuery ignores case and repeated spaces, nothing more.
func normalizeQuery(query string) string {
	return strings.ToLower(strings.Join(strings.Fields(query), " "))
}

func geoText(value string) *string { return &value }
