package simulator

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/GusEh06/yvo/backend/app/services/recorrido"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// The walk follows the shipment's route in steps of what the courier drives
// in one interval, at least 2 s of driving, and falls back to the demo route.
func TestRecorridoSigueLaRuta(t *testing.T) {
	_, demo := tariff.RutaDemo()
	s := &Service{ruta: demo}
	require.Equal(t, demo, s.recorrido(nil, 2000, 35))
	require.Equal(t, demo, s.recorrido(&shipments.Ruta{Polyline: []tariff.LatLng{{Lat: 8.98, Lng: -79.52}}}, 2000, 35))

	// An L: 1 km north, then 1 km east.
	ruta := &shipments.Ruta{Polyline: []tariff.LatLng{{Lat: 8.98, Lng: -79.52}, {Lat: 8.988993, Lng: -79.52}, {Lat: 8.988993, Lng: -79.510895}}}
	largo := recorrido.Largo(ruta.Polyline)

	// 36 km/h for 2 s = 20 m a step; 150 ms counts as 2 s.
	for _, ms := range []int{150, 2000} {
		pts := s.recorrido(ruta, ms, 36)
		require.InDelta(t, largo/20+1, float64(len(pts)), 2)
		require.Equal(t, ruta.Polyline[0], pts[0])
		require.Equal(t, ruta.Polyline[2], pts[len(pts)-1])
		for i := 1; i < len(pts); i++ {
			require.LessOrEqual(t, recorrido.Distancia(pts[i-1], pts[i]), 20.5)
			// Every point stays on the route: no shortcut across the corner.
			pr, ok := recorrido.Proyectar(ruta.Polyline, pts[i])
			require.True(t, ok)
			require.Less(t, pr.Desvio, 1.0)
		}
	}
	// Faster means fewer points.
	require.Less(t, len(s.recorrido(ruta, 2000, 72)), len(s.recorrido(ruta, 2000, 36)))
}
