package tariff

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestQuoteExamplesCacheAndVersion(t *testing.T) {
	ctx := context.Background()
	store := &Memory{}
	cfg := DefaultConfig()
	seededAt := time.Date(2026, 12, 1, 12, 0, 0, 0, Panama)
	if _, err := store.CreateVersion(ctx, time.Date(2026, 12, 1, 0, 0, 0, 0, Panama), cfg, "seed", seededAt); err != nil {
		t.Fatal(err)
	}
	routes := &countingRoute{factor: "1.3"}
	now := time.Date(2026, 12, 15, 19, 2, 0, 0, time.UTC)
	svc := NewService(store, routes, func() time.Time { return now }, 30*time.Minute)
	actor := Actor{UsuarioID: "a1000002-0000-4000-8000-000000000002", Rol: "persona"}

	obarrio := Direccion{Direccion: "Calle 50, Obarrio, Ciudad de Panamá", Lat: 8.9824, Lng: -79.5196}
	casco := Direccion{Direccion: "Plaza de la Independencia, Casco Antiguo, Ciudad de Panamá", Lat: 8.9521, Lng: -79.5347}
	quote, err := svc.Cotizar(ctx, actor, Solicitud{
		Origen: obarrio, Destino: casco, Tamano: "mediano", ValorDeclarado: "80.00", QuiereSeguro: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	if quote.MontoTotal != "8.25" || quote.KmRecta != "3.892" || quote.KmRuta != "6.076" || quote.H3Origen != "8966a50684bffff" || quote.H3Destino != "8966a504c47ffff" {
		t.Fatalf("obarrio quote = %+v", quote)
	}
	if quote.VenceEn != "2026-12-15T14:32:00-05:00" || quote.CreadoEn != "2026-12-15T14:02:00-05:00" {
		t.Fatalf("times creado %s vence %s", quote.CreadoEn, quote.VenceEn)
	}
	if routes.calls != 0 {
		t.Fatalf("demo pair called the provider %d times", routes.calls)
	}
	if len(quote.Ruta) != 38 {
		t.Fatalf("polyline points = %d", len(quote.Ruta))
	}

	again, err := svc.Cotizar(ctx, actor, Solicitud{Origen: obarrio, Destino: casco, Tamano: "sobre", ValorDeclarado: "0", QuiereSeguro: false})
	if err != nil || again.MontoTotal != "4.75" || again.KmRuta != "6.076" || again.ParCeldaID != quote.ParCeldaID {
		t.Fatalf("second quote = %+v %v", again, err)
	}

	sf := Direccion{Direccion: "Vía España, San Francisco, Ciudad de Panamá", Lat: 8.9925, Lng: -79.5078}
	short, err := svc.Cotizar(ctx, actor, Solicitud{Origen: sf, Destino: obarrio, Tamano: "sobre"})
	if err != nil || short.KmRecta != "1.509" || short.KmRuta != "1.820" || short.MontoTotal != "3.50" || routes.calls != 0 {
		t.Fatalf("short = %+v calls %d err %v", short, routes.calls, err)
	}

	tocumen := Direccion{Direccion: "Aeropuerto Internacional de Tocumen, Panamá", Lat: 9.0645, Lng: -79.3833}
	_, err = svc.Cotizar(ctx, actor, Solicitud{Origen: obarrio, Destino: tocumen, Tamano: "sobre"})
	var covered *Error
	if !errors.As(err, &covered) || covered.Code != "FUERA_DE_COBERTURA" {
		t.Fatalf("coverage err = %v", err)
	}
	if routes.calls != 0 {
		t.Fatal("out of coverage must not call the provider")
	}
	if _, ok, _ := store.FindPair(ctx, quote.TarifaID, "8966a50684bffff", "8966a5aaed3ffff"); ok {
		t.Fatal("out of coverage was stored")
	}

	// Reverse of the demo pair is not seeded, so the mock factor applies.
	reverse, err := svc.Cotizar(ctx, actor, Solicitud{Origen: casco, Destino: obarrio, Tamano: "sobre"})
	if err != nil {
		t.Fatal(err)
	}
	if routes.calls != 1 || reverse.KmRuta != "5.060" || reverse.KmExceso != "0.000" || reverse.MontoTotal != "4.50" {
		t.Fatalf("factor 1.3 reverse = %+v calls %d", reverse, routes.calls)
	}
	_, err = svc.Cotizar(ctx, actor, Solicitud{Origen: casco, Destino: obarrio, Tamano: "grande", ValorDeclarado: "80", QuiereSeguro: true})
	if err != nil {
		t.Fatal(err)
	}
	if routes.calls != 1 {
		t.Fatalf("cache miss, calls = %d", routes.calls)
	}

	routes.factor = "1.5"
	if _, err := store.CreateVersion(ctx, now, cfg, actor.UsuarioID, now); err != nil {
		t.Fatal(err)
	}
	bumped, err := svc.Cotizar(ctx, actor, Solicitud{Origen: casco, Destino: obarrio, Tamano: "sobre"})
	if err != nil {
		t.Fatal(err)
	}
	if routes.calls != 2 || bumped.TarifaVersion != 2 || bumped.KmRuta != "5.838" || bumped.MontoRecargo != "0.1362" || bumped.MontoTotal != "4.75" {
		t.Fatalf("version 2 = %+v calls %d", bumped, routes.calls)
	}

	seen, err := svc.Ver(ctx, actor, quote.ID)
	if err != nil || seen.MontoTotal != "8.25" {
		t.Fatalf("ver = %+v %v", seen, err)
	}
	if _, err := svc.Ver(ctx, Actor{UsuarioID: "otro", Rol: "persona"}, quote.ID); err == nil {
		t.Fatal("another user should not see the quote")
	}
	if _, err := svc.Cotizar(ctx, Actor{UsuarioID: "r", Rol: "repartidor"}, Solicitud{Origen: obarrio, Destino: casco, Tamano: "sobre"}); err == nil {
		t.Fatal("courier should be forbidden")
	}
}

func TestMockFactorDoesNotChargeUntilOnePointFive(t *testing.T) {
	cfg, err := ParseConfig(DefaultConfig())
	if err != nil {
		t.Fatal(err)
	}
	for _, factor := range []string{"1.3", "1.5"} {
		path, err := (MockProvider{Factor: factor}).Route(t.Context(), "3.892", LatLng{}, LatLng{})
		if err != nil {
			t.Fatal(err)
		}
		leg, err := cfg.DistanceLeg("3.892", path.Km)
		if err != nil {
			t.Fatal(err)
		}
		if factor == "1.3" && (leg.KmRuta != "5.060" || leg.KmExceso != "0.000") {
			t.Fatalf("1.3 leg = %+v", leg)
		}
		if factor == "1.5" && (leg.KmRuta != "5.838" || leg.KmExceso != "0.389" || leg.MontoRecargo != "0.1362") {
			t.Fatalf("1.5 leg = %+v", leg)
		}
	}
}

func TestScheduledVersionExpiryAndBadID(t *testing.T) {
	ctx := context.Background()
	store := &Memory{}
	cfg := DefaultConfig()
	start := time.Date(2026, 12, 1, 0, 0, 0, 0, Panama)
	recorded := time.Date(2026, 12, 15, 14, 0, 0, 0, Panama)
	if _, err := store.CreateVersion(ctx, start, cfg, "seed", start); err != nil {
		t.Fatal(err)
	}
	future := time.Date(2026, 12, 16, 0, 0, 0, 0, Panama)
	created, err := store.CreateVersion(ctx, future, cfg, "admin", recorded)
	if err != nil {
		t.Fatal(err)
	}
	if !created.CreadaEn.Equal(recorded) || created.CreadaEn.Equal(created.VigenteDesde) {
		t.Fatalf("creada_en = %s desde = %s", created.CreadaEn, created.VigenteDesde)
	}
	if _, err := store.CreateVersion(ctx, start, cfg, "admin", recorded); err == nil {
		t.Fatal("a start that is not after the open version should fail")
	}

	clock := time.Date(2026, 12, 15, 14, 2, 0, 0, Panama)
	svc := NewService(store, &countingRoute{factor: "1.3"}, func() time.Time { return clock }, 30*time.Minute)
	actor := Actor{UsuarioID: "a1000002-0000-4000-8000-000000000002", Rol: "persona"}
	obarrio := Direccion{Direccion: "Calle 50, Obarrio", Lat: 8.9824, Lng: -79.5196}
	casco := Direccion{Direccion: "Casco Antiguo", Lat: 8.9521, Lng: -79.5347}
	quote, err := svc.Cotizar(ctx, actor, Solicitud{
		Origen: obarrio, Destino: casco, Tamano: "mediano", ValorDeclarado: "80.00", QuiereSeguro: true,
	})
	if err != nil || quote.TarifaVersion != 1 || quote.MontoTotal != "8.25" {
		t.Fatalf("future version changed the price: %+v %v", quote, err)
	}
	seen, err := svc.Ver(ctx, actor, quote.ID)
	if err != nil || seen.Estado != "vigente" {
		t.Fatalf("fresh quote = %+v %v", seen, err)
	}
	clock = quoteExpiry(t, quote.VenceEn).Add(time.Minute)
	seen, err = svc.Ver(ctx, actor, quote.ID)
	if err != nil || seen.Estado != "vencida" {
		t.Fatalf("expired quote = %+v %v", seen, err)
	}
	var missing *Error
	if _, err := svc.Ver(ctx, actor, "no-es-uuid"); !errors.As(err, &missing) || missing.Status != 404 || missing.Code != "NO_ENCONTRADO" {
		t.Fatalf("bad id = %v", err)
	}
}

func quoteExpiry(t *testing.T, raw string) time.Time {
	t.Helper()
	parsed, err := time.Parse(time.RFC3339, raw)
	if err != nil {
		t.Fatal(err)
	}
	return parsed
}

type countingRoute struct {
	calls  int
	factor string
}

func (c *countingRoute) Route(ctx context.Context, straightKm string, origin, destination LatLng) (RoutePath, error) {
	c.calls++
	return MockProvider{Factor: c.factor}.Route(ctx, straightKm, origin, destination)
}
