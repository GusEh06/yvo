package shipments

import (
	"strings"
	"testing"

	"github.com/GusEh06/yvo/backend/app/domain"
)

func ptr(s string) *string { return &s }

func TestFaseYTexto(t *testing.T) {
	cases := []struct {
		estado domain.ShipmentStatus
		cerca  bool
		fase   string
		texto  string
	}{
		{domain.ShipmentDraft, false, "reposo", "Este envío todavía es un borrador."},
		{domain.ShipmentQuoted, false, "reposo", "La tarifa quedó en B/. 8.25."},
		{domain.ShipmentConfirmed, false, "buscando", "Estamos buscando un repartidor."},
		{domain.ShipmentAssigned, false, "buscando", "Le ofrecimos el envío a José."},
		{domain.ShipmentAccepted, false, "va_al_origen", "José va hacia el punto de recogida."},
		{domain.ShipmentPickedUp, false, "recogido", "José ya recogió el paquete."},
		{domain.ShipmentInTransit, false, "en_camino", "José va en camino a Casco Antiguo."},
		{domain.ShipmentInTransit, true, "cerca", "José está llegando."},
		{domain.ShipmentIncident, false, "retraso", "Hay un problema con este envío."},
		{domain.ShipmentDelivered, false, "entregado", "Entregado."},
		{domain.ShipmentCancelled, false, "reposo", "Este envío se canceló."},
	}
	for _, tc := range cases {
		fase, texto := FaseYTexto(tc.estado, ptr("8.25"), "José", "Casco Antiguo", tc.cerca)
		if fase != tc.fase || texto != tc.texto {
			t.Errorf("%s: got %q %q", tc.estado, fase, texto)
		}
	}
	if _, texto := FaseYTexto(domain.ShipmentAccepted, nil, "", "", false); texto != "El repartidor va hacia el punto de recogida." {
		t.Errorf("fallback name: %q", texto)
	}
	if PrimerNombre("  José Antonio Mendoza ") != "José" {
		t.Error("PrimerNombre")
	}
}

func TestCodigosTokenPin(t *testing.T) {
	seen := map[string]bool{}
	for i := 0; i < 200; i++ {
		c, err := NuevoCodigo()
		if err != nil || !CodigoValido(c) {
			t.Fatalf("codigo %q %v", c, err)
		}
		if strings.ContainsAny(c[4:], "01IO") {
			t.Fatalf("ambiguous char in %q", c)
		}
		tok, err := NuevoTokenRastreo()
		if err != nil || !TokenValido(tok) || len(tok) != 26 {
			t.Fatalf("token %q %v", tok, err)
		}
		if seen[tok] {
			t.Fatal("token repeated")
		}
		seen[tok] = true
		pin, err := NuevoPin()
		if err != nil || !PinValido(pin) {
			t.Fatalf("pin %q %v", pin, err)
		}
	}
	if CodigoValido("YVO-0000") || CodigoValido("YVO-ABC") || TokenValido("trk_short") {
		t.Fatal("invalid shapes accepted")
	}
}

func query(values map[string]string) func(string) string {
	return func(k string) string { return values[k] }
}

func TestParseFiltro(t *testing.T) {
	f, err := ParseFiltro(query(nil))
	if err != nil || f.Pagina != 1 || f.PorPagina != 20 || f.Orden != "creado_en" || f.Dir != "desc" {
		t.Fatalf("defaults: %+v %v", f, err)
	}
	f, err = ParseFiltro(query(map[string]string{
		"estado": "cotizado,en_camino", "desde": "2026-12-15", "hasta": "2026-12-15", "q": "4k7m",
		"pagina": "2", "por_pagina": "100", "orden": "monto_total", "dir": "ASC",
		"sucursal_id": "c3000001-0000-4000-8000-000000000001",
	}))
	if err != nil {
		t.Fatal(err)
	}
	if len(f.Estados) != 2 || f.Q != "4K7M" || f.PorPagina != 100 || f.Dir != "asc" || f.SucursalID == nil {
		t.Fatalf("parsed: %+v", f)
	}
	if got := f.Desde.Format("2006-01-02T15:04:05-07:00"); got != "2026-12-15T00:00:00-05:00" {
		t.Fatalf("desde %s", got)
	}
	if got := f.Hasta.Format("2006-01-02T15:04:05-07:00"); got != "2026-12-16T00:00:00-05:00" {
		t.Fatalf("hasta is exclusive next day: %s", got)
	}
	for _, bad := range []map[string]string{
		{"por_pagina": "101"}, {"pagina": "0"}, {"estado": "perdido"}, {"orden": "pin_hash"},
		{"dir": "up"}, {"desde": "15/12/2026"}, {"sucursal_id": "x"},
		{"desde": "2026-12-16", "hasta": "2026-12-15"},
	} {
		_, err := ParseFiltro(query(bad))
		var se *Error
		if err == nil {
			t.Fatalf("%v should fail", bad)
		}
		if e, ok := err.(*Error); ok {
			se = e
		}
		if se == nil || se.Status != 422 || se.Code != "VALIDACION" {
			t.Fatalf("%v: %v", bad, err)
		}
	}
	args := &sqlArgs{}
	f, _ = ParseFiltro(query(map[string]string{"q": "a%_"}))
	conds := f.where(args)
	if len(conds) != 1 || args.vals[0] != "%A\\%\\_%" {
		t.Fatalf("LIKE escape: %v %v", conds, args.vals)
	}
}

func TestRelacionYVisibilidad(t *testing.T) {
	negocio := "b2000001-0000-4000-8000-000000000001"
	obarrio := "c3000001-0000-4000-8000-000000000001"
	jose := "a1000004-0000-4000-8000-000000000004"
	e := Envio{UsuarioID: "luis", NegocioID: &negocio, SucursalID: &obarrio, OfertaRepartidorID: &jose}

	owner := Actor{UsuarioID: "ana", Rol: "negocio", NegocioID: &negocio}
	if !Relacion(owner, e).Business || !PuedeVer(owner, e) {
		t.Error("owner sees the business shipment")
	}
	branch := Actor{UsuarioID: "otro", Rol: "sucursal", NegocioID: &negocio, SucursalIDs: []string{obarrio}}
	if !Relacion(branch, e).Branch {
		t.Error("branch member")
	}
	otherBranch := Actor{UsuarioID: "otro", Rol: "sucursal", NegocioID: &negocio, SucursalIDs: []string{"c3000002"}}
	if PuedeVer(otherBranch, e) {
		t.Error("other branch must not see it")
	}
	courier := Actor{UsuarioID: jose, Rol: "repartidor"}
	if !Relacion(courier, e).Courier {
		t.Error("offered courier is a participant")
	}
	persona := Actor{UsuarioID: "maria", Rol: "persona"}
	if PuedeVer(persona, e) {
		t.Error("stranger")
	}
	if !PuedeVer(Actor{UsuarioID: "carla", Rol: "soporte"}, e) {
		t.Error("soporte sees all")
	}

	args := &sqlArgs{}
	if got := visibilidad(Actor{Rol: "admin", UsuarioID: "x"}, args); got != "TRUE" || len(args.vals) != 0 {
		t.Errorf("admin: %s", got)
	}
	args = &sqlArgs{}
	if got := visibilidad(persona, args); got != "e.usuario_id = $1" {
		t.Errorf("persona: %s", got)
	}
	args = &sqlArgs{}
	if got := visibilidad(branch, args); !strings.Contains(got, "ANY($2::text[])") {
		t.Errorf("sucursal: %s", got)
	}
	args = &sqlArgs{}
	if got := visibilidad(Actor{Rol: "persona"}, args); got != "FALSE" {
		t.Errorf("anonymous: %s", got)
	}
}
