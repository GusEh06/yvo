package negocios

import (
	"testing"
	"time"

	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

func TestRangoDelMes(t *testing.T) {
	inicio, fin, etiqueta, err := RangoDelMes("2026-12", time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if etiqueta != "2026-12" || inicio.Format(time.RFC3339) != "2026-12-01T00:00:00-05:00" || fin.Format(time.RFC3339) != "2027-01-01T00:00:00-05:00" {
		t.Fatalf("%s %s %s", etiqueta, inicio, fin)
	}
	// 2027-01-01 02:00 UTC is still December 31 in Panamá.
	_, _, etiqueta, err = RangoDelMes("", time.Date(2027, 1, 1, 2, 0, 0, 0, time.UTC))
	if err != nil || etiqueta != "2026-12" {
		t.Fatalf("default month = %s, %v", etiqueta, err)
	}
	_, _, etiqueta, err = RangoDelMes("", time.Date(2027, 1, 1, 5, 0, 0, 0, time.UTC))
	if err != nil || etiqueta != "2027-01" {
		t.Fatalf("default month = %s, %v", etiqueta, err)
	}
	for _, bad := range []string{"2026-13", "2026-1", "2026-12-01", "diciembre", "2026/12", " 2026-12"} {
		_, _, _, err := RangoDelMes(bad, time.Now())
		se, ok := err.(*shipments.Error)
		if !ok || se.Status != 422 || se.Code != "VALIDACION" {
			t.Fatalf("%q: err = %#v", bad, err)
		}
	}
}
