package tariff

import "testing"

func TestH3Resolution(t *testing.T) {
	if H3Resolution != 9 {
		t.Fatalf("H3Resolution = %d, want 9", H3Resolution)
	}
}
