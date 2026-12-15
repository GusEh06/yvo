package tariff

import "testing"

func TestRoundHalfUp(t *testing.T) {
	cases := []struct {
		in    string
		scale int
		want  string
	}{
		{"8.125", 2, "8.13"},
		{"8.124", 2, "8.12"},
		{"0.21945", 4, "0.2195"},
		{"7.07925", 4, "7.0793"},
		{"5.4488", 3, "5.449"},
		{"2.1126", 3, "2.113"},
		{"1.005", 2, "1.01"},
		{"1.004", 2, "1.00"},
		{"0.00015", 2, "0.00"},
		{"0", 3, "0.000"},
	}
	for _, tc := range cases {
		got := MustParse(tc.in).StringN(tc.scale)
		if got != tc.want {
			t.Errorf("round %s to %d = %s, want %s", tc.in, tc.scale, got, tc.want)
		}
	}
}

// TestRoundQuarterHalfUp documents the B/.0.25 total for the web client.
// Positive amounts match JavaScript Math.round(amount / 0.25) * 0.25.
// The arithmetic here is exact (rational), not binary float64.
//
// Midpoints (exactly halfway between two quarters) go up:
//
//	8.125 -> 8.25
//	8.375 -> 8.50
//	0.125 -> 0.25
//
// Just below or above a midpoint:
//
//	8.124 -> 8.00
//	8.126 -> 8.25
func TestRoundQuarterHalfUp(t *testing.T) {
	step := MustParse("0.25")
	cases := []struct {
		in, want string
	}{
		{"8.125", "8.25"},
		{"8.375", "8.50"},
		{"8.124", "8.00"},
		{"8.126", "8.25"},
		{"0.125", "0.25"},
		{"0.124", "0.00"},
		{"8.00", "8.00"},
		{"8.25", "8.25"},
		{"8.2793", "8.25"},
		{"6.35", "6.25"},
		{"4.7195", "4.75"},
		{"3.50", "3.50"},
		{"3.5000", "3.50"},
		{"7.99", "8.00"},
		{"1.00", "1.00"},
	}
	for _, tc := range cases {
		got := MustParse(tc.in).RoundStep(step).StringN(2)
		if got != tc.want {
			t.Errorf("quarter %s = %s, want %s", tc.in, got, tc.want)
		}
	}
}
