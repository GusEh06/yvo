package recorrido

import (
	"math"
	"testing"
)

var (
	obarrio = Punto{Lat: 8.9824, Lng: -79.5196}
	casco   = Punto{Lat: 8.9521, Lng: -79.5347}
)

func cerca(t *testing.T, nombre string, got, want, tol float64) {
	t.Helper()
	if math.Abs(got-want) > tol {
		t.Errorf("%s = %.3f; esperaba %.3f ± %.3f", nombre, got, want, tol)
	}
}

func TestDistanciaYRumbo(t *testing.T) {
	// One thousandth of a degree of latitude is about 110.6 m.
	cerca(t, "1 milésima de latitud", Distancia(Punto{Lat: 9, Lng: -79.5}, Punto{Lat: 9.001, Lng: -79.5}), 111.2, 1)
	cerca(t, "Obarrio-Casco", Distancia(obarrio, casco), 3747, 40)
	cerca(t, "norte", Rumbo(Punto{Lat: 9, Lng: -79.5}, Punto{Lat: 9.01, Lng: -79.5}), 0, 0.1)
	cerca(t, "este", Rumbo(Punto{Lat: 9, Lng: -79.5}, Punto{Lat: 9, Lng: -79.49}), 90, 0.1)
	cerca(t, "sur", Rumbo(Punto{Lat: 9, Lng: -79.5}, Punto{Lat: 8.99, Lng: -79.5}), 180, 0.1)
	cerca(t, "oeste", Rumbo(Punto{Lat: 9, Lng: -79.5}, Punto{Lat: 9, Lng: -79.51}), 270, 0.1)
	r := Rumbo(obarrio, casco)
	if r < 180 || r > 270 {
		t.Errorf("Obarrio a Casco va al suroeste, salió %.1f", r)
	}
}

func TestInterpolarSigueLaPolilinea(t *testing.T) {
	// An L: 1 km north, then 1 km east. A straight line would cut the corner.
	a := Punto{Lat: 9, Lng: -79.5}
	b := Punto{Lat: 9.009, Lng: -79.5}
	c := Punto{Lat: 9.009, Lng: -79.4909}
	poly := []Punto{a, b, c}
	pts := Interpolar(poly, 25)
	if pts[0] != a || pts[len(pts)-1] != c {
		t.Fatal("la interpolación empieza y termina en las puntas")
	}
	total := Largo(poly)
	cerca(t, "puntos", float64(len(pts)), math.Ceil(total/25)+1, 1)
	for i := 1; i < len(pts); i++ {
		d := Distancia(pts[i-1], pts[i])
		if d > 25.01 {
			t.Fatalf("paso %d de %.2f m > 25 m", i, d)
		}
		// Every point is on one of the two legs: never inside the corner.
		if !(math.Abs(pts[i].Lng-a.Lng) < 1e-9 || math.Abs(pts[i].Lat-b.Lat) < 1e-9) {
			t.Fatalf("el punto %d se sale de la polilínea: %+v", i, pts[i])
		}
	}
	if got := Interpolar(poly, 0); len(got) != 3 {
		t.Fatalf("paso 0 devuelve los vértices, salió %d", len(got))
	}
	if Interpolar(nil, 10) != nil {
		t.Fatal("sin puntos no hay interpolación")
	}
}

func TestProyectarYETA(t *testing.T) {
	a := Punto{Lat: 9, Lng: -79.5}
	b := Punto{Lat: 9.009, Lng: -79.5}
	c := Punto{Lat: 9.009, Lng: -79.4909}
	poly := []Punto{a, b, c}
	total := Largo(poly)

	// 20 m east of the middle of the first leg.
	p := Punto{Lat: 9.0045, Lng: -79.5 + 20/(math.Cos(9*math.Pi/180)*111320)}
	pr, ok := Proyectar(poly, p)
	if !ok {
		t.Fatal("proyectar")
	}
	cerca(t, "desvío", pr.Desvio, 20, 1)
	cerca(t, "recorrido", pr.Recorrido, total/4, 5)
	cerca(t, "restante", pr.Restante, total*3/4, 5)
	cerca(t, "rumbo del tramo", pr.RumboTramo, 0, 0.1)
	if pr.Tramo != 0 {
		t.Errorf("tramo %d", pr.Tramo)
	}
	cerca(t, "ETA a 3/4", float64(ETA(1200, pr.Restante, pr.Total)), 900, 3)

	fin, _ := Proyectar(poly, Punto{Lat: 9.0095, Lng: -79.49})
	cerca(t, "al final no falta nada", fin.Restante, 0, 1)
	if ETA(1200, fin.Restante, fin.Total) != 0 {
		t.Error("ETA al final es 0")
	}
	ini, _ := Proyectar(poly, a)
	if ETA(1200, ini.Restante, ini.Total) != 1200 {
		t.Error("ETA al inicio es la duración completa")
	}
	if ETA(0, 10, 100) != 0 || ETA(100, 10, 0) != 0 {
		t.Error("sin duración o sin largo, ETA 0")
	}
	if _, ok := Proyectar([]Punto{a}, a); ok {
		t.Error("con un solo punto no hay proyección")
	}
}

func TestConPuertasYDuracion(t *testing.T) {
	poly := []Punto{{Lat: 9.0001, Lng: -79.5}, {Lat: 9.01, Lng: -79.5}}
	if got := ConPuertas(Punto{Lat: 9.00005, Lng: -79.5}, Punto{Lat: 9.01, Lng: -79.5}, poly); len(got) != 2 {
		t.Fatalf("a menos de 15 m no se agregan puertas: %d", len(got))
	}
	got := ConPuertas(Punto{Lat: 8.999, Lng: -79.5}, Punto{Lat: 9.011, Lng: -79.5}, poly)
	if len(got) != 4 || got[0].Lat != 8.999 || got[3].Lat != 9.011 {
		t.Fatalf("puertas lejanas van en las puntas: %+v", got)
	}
	if len(ConPuertas(obarrio, casco, nil)) != 2 {
		t.Fatal("sin ruta, recta entre puertas")
	}
	if DuracionEstimada(25000) != 3600 {
		t.Fatalf("25 km a 25 km/h es una hora, salió %d", DuracionEstimada(25000))
	}
}
