package simulator

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

func TestRutaDemoTrae38Puntos(t *testing.T) {
	r := RutaDemo()
	require.Len(t, r.Puntos, 38)
	require.Equal(t, "6.076", r.KmRuta)
	require.Equal(t, 2000, r.IntervaloMS)
	for i, p := range r.Puntos {
		require.Equal(t, i, p.Orden)
	}
	// The published cells are the ends of the line.
	_, puntos := tariff.RutaDemo()
	origen, destino, err := celdasDeLaRuta(puntos)
	require.NoError(t, err)
	require.Equal(t, r.H3Origen, origen)
	require.Equal(t, r.H3Destino, destino)
}

// The route of the API is the one of the mock the clients use.
func TestRutaDemoIgualAlMock(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "..", "docs", "mocks", "ruta-simulador-panama.json"))
	if err != nil {
		t.Skip("docs/mocks is not part of this checkout")
	}
	var want struct {
		Datos Ruta `json:"datos"`
	}
	require.NoError(t, json.Unmarshal(raw, &want))
	require.Equal(t, want.Datos, RutaDemo())
}

func TestRutaDemoEsUnaCopia(t *testing.T) {
	_, a := tariff.RutaDemo()
	a[0].Lat = 0
	_, b := tariff.RutaDemo()
	require.NotZero(t, b[0].Lat)
}

func TestRumbo(t *testing.T) {
	origen := tariff.LatLng{Lat: 8.98, Lng: -79.52}
	require.InDelta(t, 0, rumbo(origen, tariff.LatLng{Lat: 8.99, Lng: -79.52}), 0.05)
	require.InDelta(t, 90, rumbo(origen, tariff.LatLng{Lat: 8.98, Lng: -79.51}), 0.1)
	require.InDelta(t, 180, rumbo(origen, tariff.LatLng{Lat: 8.97, Lng: -79.52}), 0.05)
	require.InDelta(t, 270, rumbo(origen, tariff.LatLng{Lat: 8.98, Lng: -79.53}), 0.1)

	_, ruta := tariff.RutaDemo()
	for i := range ruta {
		r := rumboEn(ruta, i)
		require.NotNil(t, r)
		require.GreaterOrEqual(t, *r, 0.0)
		require.Less(t, *r, 360.0)
	}
	require.Nil(t, rumboEn(ruta[:1], 0))
}

func TestFotoEjemploEsUnPNGValido(t *testing.T) {
	f := FotoEjemplo()
	require.Equal(t, "image/png", f.Tipo)
	require.Equal(t, "\x89PNG", string(f.Datos[:4]))
	require.Less(t, len(f.Datos), 5<<20)
	f.Datos[0] = 0
	require.Equal(t, byte(0x89), FotoEjemplo().Datos[0])
}

func TestValidarIniciar(t *testing.T) {
	id := "f6000001-0000-4000-8000-000000000001"
	p, err := IniciarInput{EnvioID: id}.Validar()
	require.NoError(t, err)
	require.Equal(t, Parametros{EnvioID: id, AutoAceptar: true, IntervaloMS: 2000, Hasta: "en_camino", VelocidadKmh: 35}, p)

	no, ms := false, 250
	vel := 60
	p, err = IniciarInput{EnvioID: " " + id + " ", AutoAceptar: &no, IntervaloMS: &ms, Hasta: "recogido", VelocidadKmh: &vel}.Validar()
	require.NoError(t, err)
	require.Equal(t, Parametros{EnvioID: id, AutoAceptar: false, IntervaloMS: 250, Hasta: "recogido", VelocidadKmh: 60}, p)

	for _, mala := range []int{4, 121} {
		v := mala
		_, err = IniciarInput{EnvioID: id, VelocidadKmh: &v}.Validar()
		require.Error(t, err, mala)
	}

	for nombre, in := range map[string]IniciarInput{
		"envio_id":      {},
		"envio_id uuid": {EnvioID: "YVO-4K7M"},
		"hasta":         {EnvioID: id, Hasta: "entregado"},
	} {
		_, err := in.Validar()
		var se *shipments.Error
		require.ErrorAs(t, err, &se, nombre)
		require.Equal(t, 422, se.Status, nombre)
		require.Equal(t, "VALIDACION", se.Code, nombre)
	}
	for _, ms := range []int{0, 99, 60001, -5} {
		ms := ms
		_, err := IniciarInput{EnvioID: id, IntervaloMS: &ms}.Validar()
		var se *shipments.Error
		require.ErrorAs(t, err, &se, ms)
		require.Equal(t, 422, se.Status)
	}
	_, err = DetenerInput{}.Validar()
	require.Error(t, err)
	got, err := DetenerInput{EnvioID: id}.Validar()
	require.NoError(t, err)
	require.Equal(t, id, got)
}
