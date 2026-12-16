package tariff

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// Google is a street provider by value and by pointer; the mock is not.
func TestCallesReales(t *testing.T) {
	for _, p := range []RouteProvider{GoogleProvider{}, &GoogleProvider{}} {
		real, ok := p.(CallesReales)
		if !ok || !real.CallesReales() {
			t.Fatalf("%T no sigue calles", p)
		}
	}
	if _, ok := RouteProvider(MockProvider{}).(CallesReales); ok {
		t.Fatal("el mock no sigue calles")
	}
}

func TestGoogleRouteIgnoresTraffic(t *testing.T) {
	var body string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		body = string(raw)
		if r.Header.Get("X-Goog-FieldMask") != "routes.distanceMeters,routes.duration,routes.polyline.geoJsonLinestring" {
			t.Errorf("field mask %s", r.Header.Get("X-Goog-FieldMask"))
		}
		if r.Header.Get("X-Goog-Api-Key") != "test-key" {
			t.Errorf("missing key header")
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"routes":[{"distanceMeters":6076,"duration":"780s","polyline":{"geoJsonLinestring":{"type":"LineString","coordinates":[[-79.5196,8.9824],[-79.5347,8.9521]]}}}]}`))
	}))
	defer server.Close()

	path, err := (GoogleProvider{Key: "test-key", Endpoint: server.URL, Client: server.Client()}).Route(
		t.Context(), "3.892", LatLng{Lat: 8.9824, Lng: -79.5196}, LatLng{Lat: 8.9521, Lng: -79.5347},
	)
	if err != nil {
		t.Fatal(err)
	}
	if path.Km != "6.076" || len(path.Points) != 2 || path.Points[0].Lat != 8.9824 || path.DuracionS != 780 {
		t.Fatalf("path = %+v", path)
	}
	if strings.Contains(body, "traffic") || strings.Contains(body, "departureTime") || strings.Contains(body, "routingPreference") {
		t.Fatalf("request asked for traffic: %s", body)
	}
	// Routes API no devuelve nada para TWO_WHEELER en Panamá (respuesta `{}`), así que va DRIVE.
	// Y sin polylineEncoding la respuesta trae encodedPolyline, no geoJsonLinestring.
	// Without HIGH_QUALITY Routes answers the OVERVIEW polyline: a third of the points.
	if !strings.Contains(body, `"polylineQuality":"HIGH_QUALITY"`) {
		t.Fatalf("request lacks polylineQuality HIGH_QUALITY: %s", body)
	}
	if !strings.Contains(body, `"travelMode":"DRIVE"`) || strings.Contains(body, "TWO_WHEELER") {
		t.Fatalf("body = %s", body)
	}
	if !strings.Contains(body, `"polylineEncoding":"GEO_JSON_LINESTRING"`) {
		t.Fatalf("body = %s", body)
	}

	if _, err := (GoogleProvider{}).Route(t.Context(), "1", LatLng{}, LatLng{}); err == nil {
		t.Fatal("empty key should fail")
	}
}

// Respuestas de Routes API como las devuelve de verdad (grabadas el 2026-12-15 y recortadas):
// una ruta, el vacío `{}` y el error de permisos. Ninguna lleva claves.
func TestGoogleRouteResponses(t *testing.T) {
	respuesta := map[string]struct {
		status int
		body   string
	}{
		"ok":            {http.StatusOK, `{"routes":[{"distanceMeters":6686,"polyline":{"geoJsonLinestring":{"type":"LineString","coordinates":[[-79.51695,8.98414],[-79.5168,8.9838],[-79.53472,8.95246]]}}}]}`},
		"sin-polilinea": {http.StatusOK, `{"routes":[{"distanceMeters":6686,"polyline":{"encodedPolyline":"abc"}}]}`},
		"vacio":         {http.StatusOK, `{}`},
		"permisos":      {http.StatusForbidden, `{"error":{"code":403,"message":"Routes API has not been used in project 0 before or it is disabled.","status":"PERMISSION_DENIED"}}`},
		"cuota":         {http.StatusTooManyRequests, `{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}`},
		"roto":          {http.StatusOK, `no es json`},
	}
	current := "ok"
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		item := respuesta[current]
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(item.status)
		_, _ = w.Write([]byte(item.body))
	}))
	defer server.Close()
	provider := GoogleProvider{Key: "test-key", Endpoint: server.URL, Client: server.Client()}
	origin, destination := LatLng{Lat: 8.984137, Lng: -79.516951}, LatLng{Lat: 8.952461, Lng: -79.534718}

	path, err := provider.Route(t.Context(), "3.5", origin, destination)
	if err != nil || path.Km != "6.686" || len(path.Points) != 3 || path.Points[2].Lat != 8.95246 || path.Points[2].Lng != -79.53472 {
		t.Fatalf("ok: %+v, %v", path, err)
	}
	// Sin geoJsonLinestring la distancia sirve y la polilínea es la recta entre los dos puntos.
	current = "sin-polilinea"
	path, err = provider.Route(t.Context(), "3.5", origin, destination)
	if err != nil || path.Km != "6.686" || len(path.Points) != 2 {
		t.Fatalf("sin-polilinea: %+v, %v", path, err)
	}
	// Todo lo demás es 503 PROVEEDOR_NO_DISPONIBLE con el mensaje del contrato.
	for _, name := range []string{"vacio", "permisos", "cuota", "roto"} {
		current = name
		_, err = provider.Route(t.Context(), "3.5", origin, destination)
		te, ok := err.(*Error)
		if !ok || te.Status != 503 || te.Code != "PROVEEDOR_NO_DISPONIBLE" {
			t.Fatalf("%s: err = %#v", name, err)
		}
		if strings.Contains(te.Message, "Routes API") || strings.Contains(te.Message, "project") {
			t.Fatalf("%s: el mensaje filtra el error de Google: %q", name, te.Message)
		}
	}
}

func TestProviderFromEnv(t *testing.T) {
	mock, err := ProviderFromEnv(func(string) string { return "" }, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := mock.(MockProvider); !ok {
		t.Fatalf("default provider = %T", mock)
	}
	google, err := ProviderFromEnv(func(k string) string {
		if k == "MAPS_PROVIDER" {
			return "google"
		}
		return ""
	}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := google.(GoogleProvider); !ok {
		t.Fatalf("google provider = %T", google)
	}
	if _, err := ProviderFromEnv(func(k string) string {
		if k == "MAPS_PROVIDER" {
			return "stripe"
		}
		return ""
	}, nil); err == nil {
		t.Fatal("unknown provider should fail")
	}
}
