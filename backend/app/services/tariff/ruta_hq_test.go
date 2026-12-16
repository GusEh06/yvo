package tariff

import (
	"context"
	"testing"
	"time"
)

// streetRoute is a real-provider stand-in: a dense HIGH_QUALITY polyline.
type streetRoute struct {
	calls  int
	puntos int
}

func (s *streetRoute) CallesReales() bool { return true }

func (s *streetRoute) Route(_ context.Context, straightKm string, origin, destination LatLng) (RoutePath, error) {
	s.calls++
	pts := make([]LatLng, s.puntos)
	for i := range pts {
		f := float64(i) / float64(s.puntos-1)
		pts[i] = LatLng{Lat: origin.Lat + (destination.Lat-origin.Lat)*f, Lng: origin.Lng + (destination.Lng-origin.Lng)*f}
	}
	return RoutePath{Km: straightKm, Points: pts, DuracionS: 600}, nil
}

func nuevoServicio(t *testing.T, store *Memory, routes RouteProvider) *Service {
	t.Helper()
	now := time.Date(2026, 12, 15, 19, 2, 0, 0, time.UTC)
	return NewService(store, routes, func() time.Time { return now }, 30*time.Minute)
}

// The served route keeps every point of the provider's polyline (no downsample),
// and a pair cached as a straight line or the hand-drawn demo route is
// re-measured once.
func TestRutaCompletaYRemedidaUnaVez(t *testing.T) {
	ctx := context.Background()
	store := &Memory{}
	if _, err := store.CreateVersion(ctx, time.Date(2026, 12, 1, 0, 0, 0, 0, Panama), DefaultConfig(), "seed", time.Date(2026, 12, 1, 12, 0, 0, 0, Panama)); err != nil {
		t.Fatal(err)
	}
	actor := Actor{UsuarioID: "a1000002-0000-4000-8000-000000000002", Rol: "persona"}
	obarrio := Direccion{Direccion: "Calle 50, Obarrio", Lat: 8.9824, Lng: -79.5196}
	cerca := Direccion{Direccion: "Bella Vista", Lat: 8.9700, Lng: -79.5300}
	casco := Direccion{Direccion: "Casco Antiguo", Lat: 8.9521, Lng: -79.5347}
	pedir := func(svc *Service, destino Direccion) Cotizacion {
		t.Helper()
		q, err := svc.Cotizar(ctx, actor, Solicitud{Origen: obarrio, Destino: destino, Tamano: "sobre"})
		if err != nil {
			t.Fatal(err)
		}
		return q
	}

	// Cached before a real provider: a straight line (mock) and the demo route.
	mock := nuevoServicio(t, store, MockProvider{Factor: "1.3"})
	if q := pedir(mock, cerca); len(q.Ruta) != 2 {
		t.Fatalf("mock ruta = %d puntos", len(q.Ruta))
	}
	demoMock := pedir(mock, casco)
	if len(demoMock.Ruta) != 38 {
		t.Fatalf("demo ruta = %d puntos", len(demoMock.Ruta))
	}

	calles := &streetRoute{puntos: 300}
	real := nuevoServicio(t, store, calles)
	q := pedir(real, cerca)
	if len(q.Ruta) != 300 {
		t.Fatalf("la ruta de calle perdió puntos: %d de 300", len(q.Ruta))
	}
	d := pedir(real, casco)
	if len(d.Ruta) != 300 || d.KmRuta != "6.076" || d.MontoTotal != demoMock.MontoTotal {
		t.Fatalf("demo: %d puntos, km %s, monto %s (antes %s)", len(d.Ruta), d.KmRuta, d.MontoTotal, demoMock.MontoTotal)
	}
	if calles.calls != 2 {
		t.Fatalf("llamadas a Routes = %d, quería 2", calles.calls)
	}
	// Both pairs are HIGH_QUALITY now: no more calls, and every point is served.
	for _, destino := range []Direccion{cerca, casco} {
		if again := pedir(real, destino); len(again.Ruta) != 300 {
			t.Fatalf("segunda cotización: %d puntos", len(again.Ruta))
		}
	}
	if calles.calls != 2 {
		t.Fatalf("volvió a pedir la ruta: %d llamadas", calles.calls)
	}

	// A new pair measured by the real provider is stored as HIGH_QUALITY with all its points.
	otro := Direccion{Direccion: "Calidonia", Lat: 8.9600, Lng: -79.5450}
	pedir(real, otro)
	if calles.calls != 3 {
		t.Fatalf("llamadas = %d, quería 3", calles.calls)
	}
	pedir(real, otro)
	if calles.calls != 3 {
		t.Fatalf("un par nuevo de calle se volvió a medir: %d llamadas", calles.calls)
	}
}
