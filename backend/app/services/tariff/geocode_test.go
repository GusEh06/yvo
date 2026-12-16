package tariff

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// The mock answers exactly docs/mocks/geo-ejemplos.json, and every H3 index in
// it is the cell of its own coordinates.
func TestMockGeocoderMatchesContractMock(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "..", "docs", "mocks", "geo-ejemplos.json"))
	if err != nil {
		t.Fatal(err)
	}
	var file struct {
		Datos []struct {
			Consulta  string    `json:"consulta"`
			Direccion Direccion `json:"direccion"`
		} `json:"datos"`
	}
	if err := json.Unmarshal(raw, &file); err != nil {
		t.Fatal(err)
	}
	if len(file.Datos) != 4 {
		t.Fatalf("the mock has %d queries, want 4", len(file.Datos))
	}
	for _, item := range file.Datos {
		got, err := MockGeocoder{}.Geocode(t.Context(), item.Consulta)
		if err != nil {
			t.Fatalf("%s: %v", item.Consulta, err)
		}
		want, _ := json.Marshal(item.Direccion)
		have, _ := json.Marshal(got)
		if string(want) != string(have) {
			t.Fatalf("%s:\n got %s\nwant %s", item.Consulta, have, want)
		}
		cell, _, err := cellOf(LatLng{Lat: got.Lat, Lng: got.Lng})
		if err != nil || cell != got.H3 {
			t.Fatalf("%s: h3 %s, cell of the point %s (%v)", item.Consulta, got.H3, cell, err)
		}
	}
}

func TestMockGeocoderIgnoresCaseAndSpacesOnly(t *testing.T) {
	got, err := MockGeocoder{}.Geocode(t.Context(), "  calle 50,   OBARRIO, ciudad de panamá ")
	if err != nil || got.H3 != "8966a50684bffff" {
		t.Fatalf("got %+v, %v", got, err)
	}
	for _, other := range []string{"", "Calle 51, Obarrio", "Calle 50", "Calle 50, Obarrio, Ciudad de Panama"} {
		_, err := MockGeocoder{}.Geocode(t.Context(), other)
		te, ok := err.(*Error)
		if !ok || te.Status != 503 || te.Code != "PROVEEDOR_NO_DISPONIBLE" || te.Message != "Sin clave de mapas. Usa una dirección de la demo." {
			t.Fatalf("%q: err = %#v", other, err)
		}
	}
}

func TestGoogleGeocoder(t *testing.T) {
	var seen map[string]string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seen = map[string]string{}
		for _, name := range []string{"address", "components", "region", "language", "key"} {
			seen[name] = r.URL.Query().Get(name)
		}
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Query().Get("address") {
		case "vacío":
			_, _ = w.Write([]byte(`{"status":"ZERO_RESULTS","results":[]}`))
		case "cuota":
			_, _ = w.Write([]byte(`{"status":"OVER_QUERY_LIMIT","results":[]}`))
		case "caído":
			w.WriteHeader(http.StatusBadGateway)
		default:
			_, _ = w.Write([]byte(`{"status":"OK","results":[{
				"formatted_address":"Calle 50, Obarrio, Panamá, Provincia de Panamá, Panamá",
				"address_components":[
					{"long_name":"Calle 50","types":["route"]},
					{"long_name":"Obarrio","types":["sublocality_level_1","sublocality","political"]}],
				"geometry":{"location":{"lat":8.9824,"lng":-79.5196}}}]}`))
		}
	}))
	defer server.Close()
	g := GoogleGeocoder{Key: "test-key", Endpoint: server.URL, Client: server.Client()}

	got, err := g.Geocode(t.Context(), "Calle 50 Obarrio")
	if err != nil {
		t.Fatal(err)
	}
	if got.Direccion != "Calle 50, Obarrio, Panamá, Provincia de Panamá, Panamá" || got.Lat != 8.9824 || got.Lng != -79.5196 ||
		got.H3 != "8966a50684bffff" || got.Barrio == nil || *got.Barrio != "Obarrio" || got.Referencia != nil || got.ContactoNombre != nil {
		t.Fatalf("got %+v", got)
	}
	if seen["address"] != "Calle 50 Obarrio" || seen["components"] != "country:PA" || seen["region"] != "pa" || seen["key"] != "test-key" || seen["language"] != "es" {
		t.Fatalf("request = %v", seen)
	}

	_, err = g.Geocode(t.Context(), "vacío")
	if te, ok := err.(*Error); !ok || te.Status != 422 || te.Code != "VALIDACION" {
		t.Fatalf("zero results: %#v", err)
	}
	for _, query := range []string{"cuota", "caído"} {
		_, err = g.Geocode(t.Context(), query)
		if te, ok := err.(*Error); !ok || te.Status != 503 || te.Code != "PROVEEDOR_NO_DISPONIBLE" {
			t.Fatalf("%s: %#v", query, err)
		}
	}
	_, err = (GoogleGeocoder{}).Geocode(t.Context(), "Calle 50")
	if te, ok := err.(*Error); !ok || te.Status != 503 {
		t.Fatalf("empty key: %#v", err)
	}
}

// Respuestas de Geocoding como las devuelve de verdad con components=country:PA
// (grabadas el 2026-12-15 y recortadas). Una consulta que Google no entiende no da
// ZERO_RESULTS: da el centroide del país, y eso no es una dirección.
func TestGoogleGeocoderRealShapes(t *testing.T) {
	respuestas := map[string]string{
		"calle": `{"status":"OK","results":[{"formatted_address":"C. 50, Panamá, Provincia de Panamá, Panamá","types":["route"],
			"address_components":[{"long_name":"Calle 50","types":["route"]},{"long_name":"Panamá","types":["locality","political"]},{"long_name":"Panamá","types":["country","political"]}],
			"geometry":{"location":{"lat":8.984137,"lng":-79.516951},"location_type":"GEOMETRIC_CENTER"}}]}`,
		"plaza": `{"status":"OK","results":[{"formatted_address":"XF28+X4M Plaza de la Independencia, C. 6a Este, Panamá, Provincia de Panamá, Panamá",
			"types":["establishment","park","point_of_interest","tourist_attraction"],
			"address_components":[{"long_name":"XF28+X4M","types":["plus_code"]},{"long_name":"Calle 6a Este","types":["route"]}],
			"geometry":{"location":{"lat":8.952461,"lng":-79.534718},"location_type":"ROOFTOP"}}]}`,
		"barrio": `{"status":"OK","results":[{"formatted_address":"Obarrio, Panamá, Provincia de Panamá, Panamá","types":["neighborhood","political"],
			"address_components":[{"long_name":"Obarrio","types":["neighborhood","political"]}],
			"geometry":{"location":{"lat":8.9885,"lng":-79.5207},"location_type":"APPROXIMATE"}}]}`,
		"pais":      `{"status":"OK","results":[{"formatted_address":"Panamá","types":["country","political"],"partial_match":true,"geometry":{"location":{"lat":8.537981,"lng":-80.782127},"location_type":"APPROXIMATE"}}]}`,
		"provincia": `{"status":"OK","results":[{"formatted_address":"Provincia de Panamá, Panamá","types":["administrative_area_level_1","political"],"geometry":{"location":{"lat":9.1,"lng":-79.4}}}]}`,
		"distrito":  `{"status":"OK","results":[{"formatted_address":"Distrito de Panamá, Panamá","types":["administrative_area_level_2","political"],"geometry":{"location":{"lat":9.0,"lng":-79.5}}}]}`,
		"ciudad":    `{"status":"OK","results":[{"formatted_address":"Panamá, Provincia de Panamá, Panamá","types":["locality","political"],"geometry":{"location":{"lat":8.98,"lng":-79.52}}}]}`,
		"denegado":  `{"status":"REQUEST_DENIED","error_message":"The provided API key is invalid.","results":[]}`,
		"sin-nada":  `{"status":"OK","results":[]}`,
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(respuestas[r.URL.Query().Get("address")]))
	}))
	defer server.Close()
	g := GoogleGeocoder{Key: "test-key", Endpoint: server.URL, Client: server.Client()}

	calle, err := g.Geocode(t.Context(), "calle")
	if err != nil || calle.Direccion != "C. 50, Panamá, Provincia de Panamá, Panamá" || calle.Lat != 8.984137 || calle.H3 != "8966a50685bffff" || calle.Barrio != nil {
		t.Fatalf("calle: %+v, %v", calle, err)
	}
	// El Plus Code del principio no es parte de la dirección.
	plaza, err := g.Geocode(t.Context(), "plaza")
	if err != nil || plaza.Direccion != "Plaza de la Independencia, C. 6a Este, Panamá, Provincia de Panamá, Panamá" || plaza.H3 != "8966a504c47ffff" {
		t.Fatalf("plaza: %+v, %v", plaza, err)
	}
	// Un barrio sí vale.
	barrio, err := g.Geocode(t.Context(), "barrio")
	if err != nil || barrio.Barrio == nil || *barrio.Barrio != "Obarrio" {
		t.Fatalf("barrio: %+v, %v", barrio, err)
	}
	// País, provincia, distrito y ciudad: 422 en el campo consulta.
	for _, query := range []string{"pais", "provincia", "distrito", "ciudad", "sin-nada"} {
		_, err = g.Geocode(t.Context(), query)
		te, ok := err.(*Error)
		if !ok || te.Status != 422 || te.Code != "VALIDACION" {
			t.Fatalf("%s: err = %#v", query, err)
		}
		campos, _ := te.Details.(map[string]any)["campos"].([]Campo)
		if len(campos) != 1 || campos[0].Campo != "consulta" || campos[0].Mensaje != "No encontramos esa dirección en Panamá." {
			t.Fatalf("%s: details = %+v", query, te.Details)
		}
	}
	// Clave rechazada: 503, sin repetir el texto de Google.
	_, err = g.Geocode(t.Context(), "denegado")
	te, ok := err.(*Error)
	if !ok || te.Status != 503 || te.Code != "PROVEEDOR_NO_DISPONIBLE" || strings.Contains(te.Message, "API key") {
		t.Fatalf("denegado: %#v", err)
	}
}

func TestGeocoderFromEnv(t *testing.T) {
	env := func(values map[string]string) func(string) string {
		return func(k string) string { return values[k] }
	}
	mock, err := GeocoderFromEnv(env(nil), nil)
	if _, ok := mock.(MockGeocoder); err != nil || !ok {
		t.Fatalf("default = %T, %v", mock, err)
	}
	google, err := GeocoderFromEnv(env(map[string]string{"MAPS_PROVIDER": "Google", "GOOGLE_MAPS_SERVER_KEY": " k "}), nil)
	if g, ok := google.(GoogleGeocoder); err != nil || !ok || g.Key != "k" {
		t.Fatalf("google = %#v, %v", google, err)
	}
	if _, err := GeocoderFromEnv(env(map[string]string{"MAPS_PROVIDER": "osm"}), nil); err == nil {
		t.Fatal("unknown provider should fail")
	}
}
