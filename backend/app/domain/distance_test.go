package domain

import "testing"

func TestDistanciaKm(t *testing.T) {
	if d := DistanciaKm(8.9824, -79.5196, 8.9824, -79.5196); d != 0 {
		t.Fatalf("same point = %v", d)
	}
	// Obarrio to Casco Antiguo doors, about 3.75 km.
	d := DistanciaKm(8.9824, -79.5196, 8.9521, -79.5347)
	if d < 3.6 || d > 3.9 {
		t.Fatalf("Obarrio-Casco = %v", d)
	}
	if MetrosRedondeados(0.4004) != 400 || MetrosRedondeados(0.4006) != 401 {
		t.Fatal("rounding to meters")
	}
}
