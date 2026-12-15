package domain

import (
	"fmt"

	"github.com/uber/h3-go/v4"
)

// H3Resolution is the cell resolution fixed by the tariff contract.
const H3Resolution = 9

// CeldaH3 returns the lowercase H3 index at resolution 9 for a door.
func CeldaH3(lat, lng float64) (string, error) {
	cell, err := h3.NewLatLng(lat, lng).Cell(H3Resolution)
	if err != nil {
		return "", err
	}
	if !cell.IsValid() {
		return "", fmt.Errorf("h3 inválida para %.6f, %.6f", lat, lng)
	}
	return cell.String(), nil
}

// CentroCelda returns the center of an H3 index. The demo seed uses it for
// the San Francisco cell named in the business rules.
func CentroCelda(indice string) (lat, lng float64, err error) {
	cell := h3.Cell(h3.IndexFromString(indice))
	if !cell.IsValid() {
		return 0, 0, fmt.Errorf("h3 inválida: %s", indice)
	}
	punto, err := cell.LatLng()
	if err != nil {
		return 0, 0, err
	}
	return punto.Lat, punto.Lng, nil
}
