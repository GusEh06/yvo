package domain

import "testing"

func TestCeldaH3Obarrio(t *testing.T) {
	got, err := CeldaH3(8.9824, -79.5196)
	if err != nil {
		t.Fatal(err)
	}
	if got != "8966a50684bffff" {
		t.Fatalf("celda = %s", got)
	}
}

func TestCentroCeldaSanFrancisco(t *testing.T) {
	lat, lng, err := CentroCelda("8966a5068d7ffff")
	if err != nil {
		t.Fatal(err)
	}
	celda, err := CeldaH3(lat, lng)
	if err != nil {
		t.Fatal(err)
	}
	if celda != "8966a5068d7ffff" {
		t.Fatalf("centro cayó en %s", celda)
	}
}
