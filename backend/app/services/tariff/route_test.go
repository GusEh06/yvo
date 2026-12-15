package tariff

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestGoogleRouteIgnoresTraffic(t *testing.T) {
	var body string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		body = string(raw)
		if r.Header.Get("X-Goog-FieldMask") != "routes.distanceMeters,routes.polyline.geoJsonLinestring" {
			t.Errorf("field mask %s", r.Header.Get("X-Goog-FieldMask"))
		}
		if r.Header.Get("X-Goog-Api-Key") != "test-key" {
			t.Errorf("missing key header")
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"routes":[{"distanceMeters":6076,"polyline":{"geoJsonLinestring":{"type":"LineString","coordinates":[[-79.5196,8.9824],[-79.5347,8.9521]]}}}]}`))
	}))
	defer server.Close()

	path, err := (GoogleProvider{Key: "test-key", Endpoint: server.URL, Client: server.Client()}).Route(
		t.Context(), "3.892", LatLng{Lat: 8.9824, Lng: -79.5196}, LatLng{Lat: 8.9521, Lng: -79.5347},
	)
	if err != nil {
		t.Fatal(err)
	}
	if path.Km != "6.076" || len(path.Points) != 2 || path.Points[0].Lat != 8.9824 {
		t.Fatalf("path = %+v", path)
	}
	if strings.Contains(body, "traffic") || strings.Contains(body, "departureTime") || strings.Contains(body, "routingPreference") {
		t.Fatalf("request asked for traffic: %s", body)
	}
	if !strings.Contains(body, `"travelMode":"TWO_WHEELER"`) {
		t.Fatalf("body = %s", body)
	}

	if _, err := (GoogleProvider{}).Route(t.Context(), "1", LatLng{}, LatLng{}); err == nil {
		t.Fatal("empty key should fail")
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
