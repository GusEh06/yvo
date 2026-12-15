package domain

import "testing"

func TestShipmentStatusesAreTheTen(t *testing.T) {
	all := AllShipmentStatuses()
	if len(all) != 10 {
		t.Fatalf("want 10 states, got %d", len(all))
	}
	for _, s := range all {
		if !s.Valid() {
			t.Fatalf("%s should be valid", s)
		}
	}
	if ShipmentStatus("creado").Valid() {
		t.Fatal("creado is not a contract state")
	}
}

func TestFinalStatesNeverMove(t *testing.T) {
	for _, final := range []ShipmentStatus{ShipmentDelivered, ShipmentCancelled} {
		if !final.Final() {
			t.Fatalf("%s should be final", final)
		}
		for _, to := range AllShipmentStatuses() {
			if CanTransition(final, to) {
				t.Fatalf("%s -> %s must be invalid", final, to)
			}
		}
	}
}

func TestTransitionTable(t *testing.T) {
	valid := map[[2]ShipmentStatus]bool{
		{ShipmentDraft, ShipmentQuoted}:        true,
		{ShipmentDraft, ShipmentCancelled}:     true,
		{ShipmentQuoted, ShipmentQuoted}:       true,
		{ShipmentQuoted, ShipmentConfirmed}:    true,
		{ShipmentQuoted, ShipmentCancelled}:    true,
		{ShipmentConfirmed, ShipmentAssigned}:  true,
		{ShipmentConfirmed, ShipmentCancelled}: true,
		{ShipmentAssigned, ShipmentAccepted}:   true,
		{ShipmentAssigned, ShipmentConfirmed}:  true,
		{ShipmentAssigned, ShipmentCancelled}:  true,
		{ShipmentAccepted, ShipmentPickedUp}:   true,
		{ShipmentAccepted, ShipmentConfirmed}:  true,
		{ShipmentAccepted, ShipmentCancelled}:  true,
		{ShipmentPickedUp, ShipmentInTransit}:  true,
		{ShipmentPickedUp, ShipmentIncident}:   true,
		{ShipmentInTransit, ShipmentDelivered}: true,
		{ShipmentInTransit, ShipmentIncident}:  true,
		{ShipmentIncident, ShipmentInTransit}:  true,
		{ShipmentIncident, ShipmentCancelled}:  true,
	}
	for _, from := range AllShipmentStatuses() {
		for _, to := range AllShipmentStatuses() {
			if got := CanTransition(from, to); got != valid[[2]ShipmentStatus{from, to}] {
				t.Errorf("CanTransition(%s, %s) = %v", from, to, got)
			}
		}
	}
}

func TestCancelMatrix(t *testing.T) {
	creator := ShipmentActor{Role: RolePersona, Creator: true}
	owner := ShipmentActor{Role: RoleNegocio, Business: true}
	branch := ShipmentActor{Role: RoleSucursal, Branch: true}
	stranger := ShipmentActor{Role: RolePersona}
	courier := ShipmentActor{Role: RoleRepartidor, Courier: true}
	soporte := ShipmentActor{Role: RoleSoporte}
	admin := ShipmentActor{Role: RoleAdmin}

	cases := []struct {
		name  string
		from  ShipmentStatus
		who   ShipmentActor
		photo bool
		want  bool
	}{
		{"creador cancela borrador", ShipmentDraft, creator, false, true},
		{"dueño cancela cotizado", ShipmentQuoted, owner, false, true},
		{"sucursal cancela confirmado", ShipmentConfirmed, branch, false, true},
		{"creador cancela asignado", ShipmentAssigned, creator, false, true},
		{"ajeno no cancela", ShipmentQuoted, stranger, false, false},
		{"repartidor no cancela", ShipmentAssigned, courier, false, false},
		{"creador no cancela aceptado", ShipmentAccepted, creator, false, false},
		{"soporte cancela aceptado sin foto", ShipmentAccepted, soporte, false, true},
		{"soporte no cancela aceptado con foto", ShipmentAccepted, soporte, true, false},
		{"admin no cancela recogido", ShipmentPickedUp, admin, true, false},
		{"admin no cancela en camino", ShipmentInTransit, admin, true, false},
		{"soporte no cancela incidencia", ShipmentIncident, soporte, true, false},
		{"admin cancela incidencia", ShipmentIncident, admin, true, true},
		{"nadie cancela entregado", ShipmentDelivered, admin, true, false},
	}
	for _, tc := range cases {
		if got := TransitionAllowed(tc.from, ShipmentCancelled, tc.who, tc.photo); got != tc.want {
			t.Errorf("%s: got %v", tc.name, got)
		}
	}
}

func TestOtherTransitionsByRole(t *testing.T) {
	creator := ShipmentActor{Role: RolePersona, Creator: true}
	owner := ShipmentActor{Role: RoleNegocio, Business: true}
	courier := ShipmentActor{Role: RoleRepartidor, Courier: true}
	otherCourier := ShipmentActor{Role: RoleRepartidor}
	soporte := ShipmentActor{Role: RoleSoporte}
	admin := ShipmentActor{Role: RoleAdmin}
	system := ShipmentActor{System: true}

	check := func(name string, got, want bool) {
		t.Helper()
		if got != want {
			t.Errorf("%s: got %v want %v", name, got, want)
		}
	}
	check("creador cotiza borrador", TransitionAllowed(ShipmentDraft, ShipmentQuoted, creator, false), true)
	check("soporte no cotiza borrador ajeno", TransitionAllowed(ShipmentDraft, ShipmentQuoted, soporte, false), false)
	check("creador confirma", TransitionAllowed(ShipmentQuoted, ShipmentConfirmed, creator, false), true)
	check("dueño confirma", TransitionAllowed(ShipmentQuoted, ShipmentConfirmed, owner, false), true)
	check("admin confirma", TransitionAllowed(ShipmentQuoted, ShipmentConfirmed, admin, false), true)
	check("soporte no confirma", TransitionAllowed(ShipmentQuoted, ShipmentConfirmed, soporte, false), false)
	check("soporte asigna", TransitionAllowed(ShipmentConfirmed, ShipmentAssigned, soporte, false), true)
	check("sistema asigna", TransitionAllowed(ShipmentConfirmed, ShipmentAssigned, system, false), true)
	check("creador no asigna", TransitionAllowed(ShipmentConfirmed, ShipmentAssigned, creator, false), false)
	check("repartidor de la oferta acepta", TransitionAllowed(ShipmentAssigned, ShipmentAccepted, courier, false), true)
	check("otro repartidor no acepta", TransitionAllowed(ShipmentAssigned, ShipmentAccepted, otherCourier, false), false)
	check("vencimiento devuelve a confirmado", TransitionAllowed(ShipmentAssigned, ShipmentConfirmed, system, false), true)
	check("soporte suelta aceptado sin foto", TransitionAllowed(ShipmentAccepted, ShipmentConfirmed, soporte, false), true)
	check("soporte no suelta con foto", TransitionAllowed(ShipmentAccepted, ShipmentConfirmed, soporte, true), false)
	check("repartidor recoge", TransitionAllowed(ShipmentAccepted, ShipmentPickedUp, courier, false), true)
	check("repartidor en camino", TransitionAllowed(ShipmentPickedUp, ShipmentInTransit, courier, true), true)
	check("soporte incidencia", TransitionAllowed(ShipmentInTransit, ShipmentIncident, soporte, true), true)
	check("repartidor entrega", TransitionAllowed(ShipmentInTransit, ShipmentDelivered, courier, true), true)
	check("admin no entrega", TransitionAllowed(ShipmentInTransit, ShipmentDelivered, admin, true), false)
	check("soporte resuelve incidencia", TransitionAllowed(ShipmentIncident, ShipmentInTransit, soporte, true), true)
	check("repartidor no resuelve incidencia", TransitionAllowed(ShipmentIncident, ShipmentInTransit, courier, true), false)
}
