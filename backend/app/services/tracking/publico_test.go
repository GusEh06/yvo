package tracking

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

func ptr[T any](v T) *T { return &v }

func envioDePrueba() shipments.Envio {
	token := "trk_K7mQ2pL9xW4nR8sT1aB3cD"
	monto := "8.25"
	return shipments.Envio{
		ID: "f6000001-0000-4000-8000-000000000001", Codigo: "YVO-4K7M", TokenRastreo: &token,
		Estado: "en_camino", FaseMapa: "en_camino", EstadoTexto: "José va en camino a Casco Antiguo.",
		UsuarioID: "a1000001-0000-4000-8000-000000000001", MontoTotal: &monto, Moneda: "PAB",
		Origen: shipments.Direccion{
			Direccion: "Calle 50, edificio 12", Referencia: ptr("Piso 3"), Barrio: ptr("Obarrio"),
			Lat: 8.9824, Lng: -79.5196, H3: "8966a50684bffff", ContactoNombre: ptr("Ana"), ContactoTelefono: ptr("+50760001111"),
		},
		Destino: shipments.Direccion{
			Direccion: "Calle 3, casa 4", Barrio: ptr("Casco Antiguo"), Lat: 8.9521, Lng: -79.5347,
			ContactoNombre: ptr("Luis"), ContactoTelefono: ptr("+50760002222"),
		},
		DestinatarioNombre: "Luis Pérez", DestinatarioTelefono: "+50760002222", Contenido: "Llaves de la casa",
		ValorDeclarado: "80.00", PinIntentos: 2,
		Repartidor:      &shipments.Repartidor{ID: "a1000004-0000-4000-8000-000000000004", Nombre: "José", Vehiculo: "moto"},
		FotoRecogidaURL: ptr("/api/v1/archivos/fotos/x.png"),
		UbicacionActual: &shipments.Ubicacion{Lat: 8.9748, Lng: -79.5382, Rumbo: ptr(200.0), VelocidadKmh: ptr(28.0), PrecisionM: ptr(5.0), RegistradoEn: "2026-12-15T14:24:00-05:00"},
		ActualizadoEn:   "2026-12-15T14:19:00-05:00",
	}
}

func TestRecorteNoFiltraNadaPrivado(t *testing.T) {
	corte, ok := Recorte(envioDePrueba())
	require.True(t, ok)
	raw, err := json.Marshal(corte)
	require.NoError(t, err)
	body := string(raw)
	for _, secreto := range []string{
		"8.25", "monto", "Llaves", "contenido", "80.00", "valor", "pin", "+5076", "telefono",
		"Calle 50", "Calle 3", "Piso 3", "H3", "h3", "a1000004", "a1000001", "Luis", "Ana", "precision", "foto", "token", "trk_",
	} {
		require.NotContains(t, strings.ToLower(body), strings.ToLower(secreto), secreto)
	}
	require.Contains(t, body, "Obarrio")
	require.Contains(t, body, "José")
	require.Equal(t, "2026-12-15T14:24:00-05:00", corte.ActualizadoEn)
}

func TestRecorteSinRostroPublico(t *testing.T) {
	e := envioDePrueba()
	e.TokenRastreo = nil
	_, ok := Recorte(e)
	require.False(t, ok)
	for _, estado := range []string{"borrador", "cotizado"} {
		e = envioDePrueba()
		e.Estado = estado
		_, ok = Recorte(e)
		require.False(t, ok, estado)
	}
}

func TestRecorteEvento(t *testing.T) {
	_, ok := RecorteEvento(shipments.Evento{Tipo: "pin_regenerado", Publico: false})
	require.False(t, ok)

	cot, ok := RecorteEvento(shipments.Evento{ID: "1", Tipo: "cotizado", Mensaje: "La tarifa quedó en B/. 8.25.", Publico: true})
	require.True(t, ok)
	require.NotContains(t, cot.Mensaje, "8.25")
	require.Equal(t, MensajeCotizado, cot.Mensaje)

	rech, ok := RecorteEvento(shipments.Evento{
		ID: "2", Tipo: "rechazado", Mensaje: "Estamos buscando un repartidor.", Publico: true,
		Metadatos: map[string]any{"motivo": "me queda lejos de mi casa en Calle 9", "modo": "automatico"},
	})
	require.True(t, ok)
	require.Equal(t, map[string]any{"modo": "automatico"}, rech.Metadatos)
}

func TestTokenValido(t *testing.T) {
	require.True(t, TokenValido("trk_K7mQ2pL9xW4nR8sT1aB3cD"))
	require.True(t, TokenValido("trk_K7mQ2pL9xW4nR8sT1a_-cD"))
	for _, malo := range []string{"", "trk_", "trk_corto", "K7mQ2pL9xW4nR8sT1aB3cD", "trk_K7mQ2pL9xW4nR8sT1aB3cDx", "trk_K7mQ2pL9xW4nR8sT1aB3c!", "trk_K7mQ2pL9xW4nR8sT1aB3c ", "../trk_K7mQ2pL9xW4nR8sT1aB3cD"} {
		require.False(t, TokenValido(malo), malo)
	}
}

func TestLimiteVentanaFija(t *testing.T) {
	now := time.Date(2026, 12, 15, 10, 0, 0, 0, time.UTC)
	l := NuevoLimite(3, time.Minute, func() time.Time { return now })
	for i := 0; i < 3; i++ {
		ok, _ := l.Permitir("a")
		require.True(t, ok)
	}
	ok, espera := l.Permitir("a")
	require.False(t, ok)
	require.Equal(t, time.Minute, espera)
	ok, _ = l.Permitir("b")
	require.True(t, ok, "otro token tiene su propia ventana")
	now = now.Add(30 * time.Second)
	ok, espera = l.Permitir("a")
	require.False(t, ok)
	require.Equal(t, 30*time.Second, espera)
	now = now.Add(30 * time.Second)
	ok, _ = l.Permitir("a")
	require.True(t, ok, "la ventana se renueva")
}
