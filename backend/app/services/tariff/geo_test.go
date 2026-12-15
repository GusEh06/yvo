package tariff

import "testing"

func TestContractCellsAndStraightLine(t *testing.T) {
	cases := []struct {
		name        string
		origin      LatLng
		dest        LatLng
		oCell       string
		dCell       string
		oCenter     LatLng
		dCenter     LatLng
		km          string
		checkCenter bool
	}{
		{
			name:   "obarrio-casco",
			origin: LatLng{Lat: 8.9824, Lng: -79.5196}, dest: LatLng{Lat: 8.9521, Lng: -79.5347},
			oCell: "8966a50684bffff", dCell: "8966a504c47ffff",
			oCenter: LatLng{Lat: 8.981886, Lng: -79.518407}, dCenter: LatLng{Lat: 8.951542, Lng: -79.536060},
			km: "3.892", checkCenter: true,
		},
		{
			name:   "san-francisco-obarrio",
			origin: LatLng{Lat: 8.9925, Lng: -79.5078}, dest: LatLng{Lat: 8.9824, Lng: -79.5196},
			oCell: "8966a5068d7ffff", dCell: "8966a50684bffff",
			km: "1.509",
		},
		{
			name:   "obarrio-tocumen",
			origin: LatLng{Lat: 8.9824, Lng: -79.5196}, dest: LatLng{Lat: 9.0645, Lng: -79.3833},
			oCell: "8966a50684bffff", dCell: "8966a5aaed3ffff",
			km: "17.445",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			oCell, dCell, oCenter, dCenter, km, err := Cells(tc.origin, tc.dest)
			if err != nil {
				t.Fatal(err)
			}
			if oCell != tc.oCell || dCell != tc.dCell || km != tc.km {
				t.Fatalf("cells %s -> %s km %s, want %s -> %s km %s", oCell, dCell, km, tc.oCell, tc.dCell, tc.km)
			}
			if tc.checkCenter && (oCenter != tc.oCenter || dCenter != tc.dCenter) {
				t.Fatalf("centers %+v %+v, want %+v %+v", oCenter, dCenter, tc.oCenter, tc.dCenter)
			}
		})
	}
}
