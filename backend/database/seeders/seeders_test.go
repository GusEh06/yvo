package seeders

import (
	"testing"
	"time"
)

var panama = time.FixedZone("America/Panama", -5*60*60)

// A demo seeded on the first days of the month keeps YVO-8H2C inside the
// month, because the monthly summary counts by confirmado_en.
func TestDentroDelMes(t *testing.T) {
	casos := []struct {
		nombre   string
		now, ask time.Time
		want     time.Time
	}{
		{
			"mitad de mes: no cambia",
			time.Date(2026, 12, 15, 10, 0, 0, 0, panama),
			time.Date(2026, 12, 10, 8, 0, 0, 0, panama),
			time.Date(2026, 12, 10, 8, 0, 0, 0, panama),
		},
		{
			"día 2: sube a la primera hora del mes",
			time.Date(2026, 12, 2, 10, 0, 0, 0, panama),
			time.Date(2026, 11, 27, 8, 0, 0, 0, panama),
			time.Date(2026, 12, 1, 1, 0, 0, 0, panama),
		},
		{
			"el reloj en UTC cuenta el mes de Panamá",
			time.Date(2026, 12, 1, 3, 0, 0, 0, time.UTC), // 30 nov 22:00 en Panamá
			time.Date(2026, 10, 25, 8, 0, 0, 0, panama),
			time.Date(2026, 11, 1, 1, 0, 0, 0, panama),
		},
	}
	for _, c := range casos {
		if got := dentroDelMes(c.now, c.ask); !got.Equal(c.want) {
			t.Errorf("%s: dentroDelMes = %s, quería %s", c.nombre, got, c.want)
		}
	}
}
